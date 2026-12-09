// One Gemini Live conversation: token from our server, WebSocket straight to Google, microphone in, speaker out.
// Measures the numbers that matter for a phone receptionist: setup time and reply latency.
import { supabase } from '../supabase'
import { createAudioContext, MicrophoneCapture, PcmPlayer } from './audio'
import { audioMessage, describeClose, parseServerMessage, textMessage } from './protocol'

export type LiveStatus = 'idle' | 'connecting' | 'live' | 'ended' | 'error'
export type TranscriptLine = { role: 'caller' | 'agent'; text: string }
export type LiveMetrics = {
  tokenMs?: number
  socketMs?: number
  setupMs?: number
  replyLatenciesMs: number[]
  audioSecondsReceived: number
  totalTokens?: number
  captureMode?: string
  inputSampleRate?: number
}
export type LiveCallbacks = {
  onStatus: (status: LiveStatus, message?: string) => void
  onTranscript: (lines: TranscriptLine[]) => void
  onMetrics: (metrics: LiveMetrics) => void
  onLevel: (level: number) => void
}
export type LiveOptions = { model: string; voice: string }

type TokenResponse = { token: string; endpoint: string; setup: unknown; maxSessionSeconds: number }

const TOKEN_ENDPOINT = '/.netlify/functions/gemini-live-token'
// Microphone level above this counts as the caller speaking (after echo cancellation and noise suppression).
const SPEECH_LEVEL = 0.02

const fetchToken = async (options: LiveOptions): Promise<TokenResponse> => {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) throw new Error('Your admin session has expired. Please sign in again.')
  const response = await fetch(TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(options),
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body?.error || 'Could not start a Gemini Live session.')
  return body as TokenResponse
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

  // Must run from a tap/click so iOS allows audio.
  async start(options: LiveOptions) {
    this.callbacks.onStatus('connecting')
    try {
      this.context = createAudioContext()
      this.player = new PcmPlayer(this.context)
      this.mic = new MicrophoneCapture(this.context, frame => this.onMicFrame(frame.pcm, frame.level))
      const micReady = this.mic.start()

      const t0 = performance.now()
      const token = await fetchToken(options)
      this.metrics.tokenMs = Math.round(performance.now() - t0)
      await micReady
      this.metrics.captureMode = this.mic.mode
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
        for (const liveEvent of parseServerMessage(raw)) this.handle(liveEvent, t1)
      }
      socket.onerror = () => { /* the close event carries the reason */ }
      socket.onclose = event => { if (!this.ended) this.finish(event.code === 1000 ? 'ended' : 'error', describeClose(event.code, event.reason)) }
      this.timer = window.setTimeout(() => this.stop('Session time limit reached.'), token.maxSessionSeconds * 1000)
    } catch (error) {
      const message = error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'Microphone permission was denied.'
        : error instanceof Error ? error.message : 'Could not start the session.'
      this.finish('error', message)
    }
  }

  private handle(event: ReturnType<typeof parseServerMessage>[number], socketStart: number) {
    switch (event.type) {
      case 'setupComplete':
        this.metrics.setupMs = Math.round(performance.now() - socketStart)
        this.live = true
        this.callbacks.onStatus('live')
        // Greeting: the receptionist speaks first, like answering a phone.
        this.socket?.send(textMessage('A caller has just been connected. Greet them as the receptionist.'))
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
      case 'inputTranscript': this.appendTranscript('caller', event.text); break
      case 'outputTranscript': this.appendTranscript('agent', event.text); break
      case 'usage': this.metrics.totalTokens = event.totalTokens; break
      case 'goAway': this.stop('Gemini is ending the session soon.'); return
      case 'error': this.finish('error', event.message); return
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

  sendText(text: string) {
    if (!this.live || this.socket?.readyState !== WebSocket.OPEN || !text.trim()) return
    this.appendTranscript('caller', text.trim())
    this.socket.send(textMessage(text.trim()))
    this.lastSpeechAt = performance.now()
    this.awaitingReply = true
  }

  stop(message = 'Session ended.') { this.finish('ended', message) }

  private finish(status: LiveStatus, message: string) {
    if (this.ended) return
    this.ended = true
    this.live = false
    window.clearTimeout(this.timer)
    if (this.socket && this.socket.readyState <= WebSocket.OPEN) this.socket.close(1000)
    this.mic?.stop()
    this.player?.dispose()
    void this.context?.close()
    this.callbacks.onLevel(0)
    this.callbacks.onStatus(status, message)
  }
}
