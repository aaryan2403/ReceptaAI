// One Gemini Live conversation: token from our server, WebSocket straight to Google, microphone in, speaker out.
// Shared by the private prototype page and the AI Experience Centre, so both use the identical audio pipeline,
// connection and model setup. Measures connection startup and reply latency separately.
import { supabase } from '../supabase'
import { createAudioContext, MicrophoneCapture, PcmPlayer } from './audio'
import { audioMessage, classifyClose, parseServerMessage, textMessage, toolResponseMessage, type FunctionCall } from './protocol'

export type LiveStatus = 'idle' | 'connecting' | 'live' | 'ended' | 'error'
export type EndReason = 'timeout' | 'user' | 'error' | 'quota' | 'navigation'
export type TranscriptLine = { role: 'caller' | 'agent'; text: string }
export type LiveMetrics = {
  tokenMs?: number
  socketMs?: number
  setupMs?: number
  // Tap on Start until the agent is ready to talk (token + microphone + connection + setup).
  startupMs?: number
  replyLatenciesMs: number[]
  audioSecondsReceived: number
  totalTokens?: number
  captureMode?: string
  inputSampleRate?: number
}
export type LiveCallbacks = {
  onStatus: (status: LiveStatus, message?: string, reason?: EndReason) => void
  onTranscript: (lines: TranscriptLine[]) => void
  onMetrics: (metrics: LiveMetrics) => void
  onLevel: (level: number) => void
  // Ready to talk (setup complete); the countdown starts here.
  onReady?: (startupMs: number) => void
  // Microphone unavailable: the session continues with typing only.
  onMicUnavailable?: (message: string) => void
  // Demo actions: return the result object sent back to Gemini for each call.
  onToolCall?: (call: FunctionCall) => Record<string, unknown>
}
export type LiveToken = { token: string; endpoint: string; setup: unknown }
export type LiveStart = { getToken: () => Promise<LiveToken>; maxSeconds: number; greetingPrompt?: string; micOptional?: boolean }
export type LiveOptions = { model: string; voice: string }

const TOKEN_ENDPOINT = '/.netlify/functions/gemini-live-token'
// Microphone level above this counts as the caller speaking (after echo cancellation and noise suppression).
const SPEECH_LEVEL = 0.02

// Private prototype page: admin-only token endpoint with model and voice choice.
export const prototypeStart = (options: LiveOptions): LiveStart => {
  let maxSeconds = 60
  return {
    get maxSeconds() { return maxSeconds },
    getToken: async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) throw new Error('Your admin session has expired. Please sign in again.')
      const response = await fetch(TOKEN_ENDPOINT, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(options),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || 'Could not start a Gemini Live session.')
      maxSeconds = body.maxSessionSeconds ?? maxSeconds
      return body as LiveToken
    },
  }
}

const micErrorMessage = (error: unknown) => {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Microphone access was blocked. You can still type to the agent.'
  if (name === 'NotFoundError') return 'No microphone was found. You can still type to the agent.'
  return 'The microphone could not be opened. You can still type to the agent.'
}

export class GeminiLiveSession {
  private context: AudioContext | null = null
  private mic: MicrophoneCapture | null = null
  private player: PcmPlayer | null = null
  private socket: WebSocket | null = null
  private timer: number | undefined
  private transcript: TranscriptLine[] = []
  private metrics: LiveMetrics = { replyLatenciesMs: [], audioSecondsReceived: 0 }
  private lastSpeechAt = 0
  private awaitingReply = false
  private ended = false
  private live = false

  private readonly callbacks: LiveCallbacks
  constructor(callbacks: LiveCallbacks) { this.callbacks = callbacks }

  get analyser() { return this.player?.analyser ?? null }
  get inputAnalyser() { return this.mic?.analyser ?? null }
  get agentSpeaking() { return !!this.player?.playing }
  get waitingForReply() { return this.live && this.awaitingReply }
  get hasMicrophone() { return !!this.mic }

  // Must run from a tap/click so iOS allows audio.
  async start(source: LiveStart) {
    const started = performance.now()
    this.callbacks.onStatus('connecting')
    try {
      this.context = createAudioContext()
      this.player = new PcmPlayer(this.context)
      const mic = new MicrophoneCapture(this.context, frame => this.onMicFrame(frame.pcm, frame.level))
      // Microphone permission and the token request run in parallel.
      const micReady = mic.start().then(() => { this.mic = mic }, error => {
        mic.stop()
        if (!source.micOptional) throw error
        this.callbacks.onMicUnavailable?.(micErrorMessage(error))
      })

      const t0 = performance.now()
      const token = await source.getToken()
      this.metrics.tokenMs = Math.round(performance.now() - t0)
      await micReady
      this.metrics.captureMode = this.mic?.mode ?? 'none'
      this.metrics.inputSampleRate = this.context.sampleRate
      this.emitMetrics()
      if (this.ended) return

      const t1 = performance.now()
      const socket = new WebSocket(`${token.endpoint}?access_token=${encodeURIComponent(token.token)}`)
      this.socket = socket
      socket.onopen = () => {
        this.metrics.socketMs = Math.round(performance.now() - t1)
        socket.send(JSON.stringify({ setup: token.setup }))
      }
      socket.onmessage = async event => {
        const raw = typeof event.data === 'string' ? event.data : await (event.data as Blob).text()
        for (const liveEvent of parseServerMessage(raw)) this.handle(liveEvent, t1, started, source)
      }
      socket.onerror = () => { /* the close event carries the reason */ }
      socket.onclose = event => {
        if (this.ended) return
        const closed = classifyClose(event.code, event.reason)
        this.finish(closed.kind === 'ended' ? 'ended' : 'error', closed.message, closed.kind === 'quota' ? 'quota' : closed.kind === 'ended' ? 'user' : 'error')
      }
    } catch (error) {
      const message = error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'Microphone permission was denied.'
        : error instanceof Error ? error.message : 'Could not start the session.'
      this.finish('error', message, 'error')
    }
  }

  private handle(event: ReturnType<typeof parseServerMessage>[number], socketStart: number, started: number, source: LiveStart) {
    switch (event.type) {
      case 'setupComplete':
        this.metrics.setupMs = Math.round(performance.now() - socketStart)
        this.metrics.startupMs = Math.round(performance.now() - started)
        this.live = true
        this.callbacks.onStatus('live')
        this.callbacks.onReady?.(this.metrics.startupMs)
        // The countdown starts when the agent is ready to talk, never while connecting.
        this.timer = window.setTimeout(() => this.finish('ended', 'Session time limit reached.', 'timeout'), source.maxSeconds * 1000)
        // Greeting: the receptionist speaks first, like answering a phone.
        this.socket?.send(textMessage(source.greetingPrompt ?? 'A caller has just been connected. Greet them as the receptionist.'))
        this.awaitingReply = true
        this.lastSpeechAt = performance.now()
        break
      case 'audio':
        if (this.awaitingReply) {
          this.metrics.replyLatenciesMs.push(Math.round(performance.now() - this.lastSpeechAt))
          this.awaitingReply = false
        }
        this.metrics.audioSecondsReceived += event.pcm.length / 24000
        this.player?.enqueue(event.pcm)
        break
      case 'interrupted':
        this.player?.interrupt()
        break
      case 'toolCall': {
        const responses = event.calls.map(call => {
          let response: Record<string, unknown>
          try { response = this.callbacks.onToolCall?.(call) ?? { error: 'Not available in this demo.' } } catch { response = { error: 'The demo action failed.' } }
          return { id: call.id, name: call.name, response }
        })
        if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(toolResponseMessage(responses))
        break
      }
      case 'inputTranscript': this.appendTranscript('caller', event.text); break
      case 'outputTranscript': this.appendTranscript('agent', event.text); break
      case 'usage': this.metrics.totalTokens = event.totalTokens; break
      case 'goAway': this.finish('ended', 'Session time limit reached.', 'timeout'); return
      case 'error': this.finish('error', event.message, 'error'); return
      case 'turnComplete': break
    }
    this.emitMetrics()
  }

  private onMicFrame(pcm: Int16Array, level: number) {
    this.callbacks.onLevel(level)
    const now = performance.now()
    // Speech while the agent is silent starts a new caller turn; the reply latency runs from the last loud frame.
    if (level > SPEECH_LEVEL && !this.player?.playing) { this.lastSpeechAt = now; this.awaitingReply = true }
    if (this.live && this.socket?.readyState === WebSocket.OPEN) this.socket.send(audioMessage(pcm))
  }

  private appendTranscript(role: TranscriptLine['role'], text: string) {
    const last = this.transcript.at(-1)
    if (last?.role === role) last.text += text
    else this.transcript.push({ role, text: text.trimStart() })
    this.callbacks.onTranscript(this.transcript.map(line => ({ ...line })))
  }

  private emitMetrics() { this.callbacks.onMetrics({ ...this.metrics, replyLatenciesMs: [...this.metrics.replyLatenciesMs] }) }

  setMuted(muted: boolean) { if (this.mic) this.mic.muted = muted }

  // Stops the agent's audio immediately (it also stops by itself when the caller starts talking).
  interrupt() { this.player?.interrupt() }

  sendText(text: string) {
    if (!this.live || this.socket?.readyState !== WebSocket.OPEN || !text.trim()) return
    this.appendTranscript('caller', text.trim())
    this.player?.interrupt()
    this.socket.send(textMessage(text.trim()))
    this.lastSpeechAt = performance.now()
    this.awaitingReply = true
  }

  stop(message = 'Session ended.', reason: EndReason = 'user') { this.finish('ended', message, reason) }

  private finish(status: LiveStatus, message: string, reason: EndReason) {
    if (this.ended) return
    this.ended = true
    this.live = false
    window.clearTimeout(this.timer)
    if (this.socket && this.socket.readyState <= WebSocket.OPEN) this.socket.close(1000)
    this.mic?.stop()
    this.player?.dispose()
    void this.context?.close()
    this.callbacks.onLevel(0)
    this.callbacks.onStatus(status, message, reason)
  }
}
