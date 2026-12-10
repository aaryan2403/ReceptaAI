// One live demo session on Gemini Live: the same engine as the approved prototype (src/lib/geminiLive), wrapped in
// the snapshot the existing demo console renders. The countdown starts when the agent is ready; the microphone and
// audio are always released however the session ends.
import { GeminiLiveSession, type EndReason, type LiveMetrics, type LiveToken } from '../geminiLive/session'
import { createActionRunner } from './actions'
import type { ExperienceAgent } from './types'

export type Phase = 'idle' | 'preparing' | 'listening' | 'thinking' | 'speaking' | 'ended' | 'error'
export type TranscriptEntry = { id: number; role: 'agent' | 'caller' | 'system'; text: string; pending?: boolean; action?: { label: string; ref: string } }

export type SessionSnapshot = {
  phase: Phase
  secondsLeft: number
  sessionSeconds: number
  transcript: TranscriptEntry[]
  muted: boolean
  inputMode: 'voice' | 'text'
  notice: string | null
  error: string | null
  endReason: string | null
  actionsCompleted: number
  startupMs: number | null
  replyLatencyMs: number | null
}

export type StartResult = { sessionId: string | null; sessionSeconds: number; live: LiveToken }
export type SessionApi = {
  start(): Promise<StartResult>
  ready(sessionId: string | null, details: { loadMs: number; stt: 'gemini' | 'text' }): Promise<void>
  end(sessionId: string | null, details: { reason: string; turns: number; actions: number; errorCode: string | null; replyLatencyMs: number | null }): void
}

type Options = { agent: ExperienceAgent; api: SessionApi }

const SESSION_SECONDS = 60
let sessionCounter = 0

export const median = (values: number[]) => {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

export class ExperienceSession {
  readonly id = ++sessionCounter
  private snapshot: SessionSnapshot
  private listeners = new Set<(snapshot: SessionSnapshot) => void>()
  private readonly options: Options
  private readonly engine: GeminiLiveSession
  private readonly runAction: ReturnType<typeof createActionRunner>
  private sessionId: string | null = null
  private metrics: LiveMetrics = { replyLatenciesMs: [], audioSecondsReceived: 0 }
  private deadline = 0
  private ticker = 0
  private ended = false
  private errorCode: string | null = null
  private lineIds: number[] = []
  private actions: TranscriptEntry[] = []
  private nextId = 1

  constructor(options: Options) {
    this.options = options
    this.runAction = createActionRunner(options.agent)
    this.snapshot = {
      phase: 'idle', secondsLeft: SESSION_SECONDS, sessionSeconds: SESSION_SECONDS, transcript: [], muted: false,
      inputMode: 'voice', notice: null, error: null, endReason: null, actionsCompleted: 0, startupMs: null, replyLatencyMs: null,
    }
    this.engine = new GeminiLiveSession({
      onStatus: (status, message, reason) => {
        if (status === 'ended' || status === 'error') this.onEngineEnd(status, message ?? '', reason ?? 'error')
      },
      onTranscript: lines => this.onTranscript(lines),
      // The first reply is the greeting (part of startup); conversation latency counts the caller's turns only.
      onMetrics: metrics => { this.metrics = metrics; this.set({ replyLatencyMs: median(metrics.replyLatenciesMs.slice(1)) }) },
      onLevel: () => { /* the waveform reads the analysers directly */ },
      onReady: startupMs => this.onReady(startupMs),
      onMicUnavailable: message => { this.errorCode = 'mic_unavailable'; this.set({ inputMode: 'text', notice: message }) },
      onToolCall: call => {
        const outcome = this.runAction(call.name, call.args)
        if (outcome.completed) {
          const entry: TranscriptEntry = { id: this.nextId++, role: 'system', text: outcome.completed.summary, action: { label: outcome.completed.label, ref: outcome.completed.ref } }
          this.actions.push(entry)
          this.set({ transcript: [...this.snapshot.transcript, entry], actionsCompleted: this.snapshot.actionsCompleted + 1 })
        }
        return outcome.response
      },
    })
  }

  subscribe(listener: (snapshot: SessionSnapshot) => void) {
    this.listeners.add(listener)
    listener(this.snapshot)
    return () => { this.listeners.delete(listener) }
  }
  get state() { return this.snapshot }
  get analysers() { return { input: this.engine.inputAnalyser, output: this.engine.analyser } }

  private set(patch: Partial<SessionSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch }
    for (const listener of this.listeners) listener(this.snapshot)
  }

  // Call from the Start button's click handler: browsers only allow audio to start from a user gesture.
  async start() {
    this.set({ phase: 'preparing' })
    const { agent } = this.options
    // The engine asks our server for a slot and a token, and opens the microphone at the same time.
    await this.engine.start({
      maxSeconds: SESSION_SECONDS,
      micOptional: true,
      greetingPrompt: `A caller has just been connected. Answer the phone now with this greeting, in your own natural voice: "${agent.greeting}"`,
      getToken: async () => {
        try {
          const started = await this.options.api.start()
          this.sessionId = started.sessionId
          return started.live
        } catch (error) {
          this.errorCode = error instanceof StartError ? error.code : 'start_failed'
          throw error
        }
      },
    })
  }

  private onReady(startupMs: number) {
    if (this.ended) return
    this.deadline = Date.now() + SESSION_SECONDS * 1000
    this.set({ phase: 'listening', startupMs })
    void this.options.api.ready(this.sessionId, { loadMs: startupMs ?? 0, stt: this.engine.hasMicrophone ? 'gemini' : 'text' }).catch(() => undefined)
    this.ticker = window.setInterval(() => this.tick(), 150)
  }

  private tick() {
    const secondsLeft = Math.max(0, Math.ceil((this.deadline - Date.now()) / 1000))
    const phase: Phase = this.engine.agentSpeaking ? 'speaking' : this.engine.waitingForReply ? 'thinking' : 'listening'
    if (phase !== this.snapshot.phase || secondsLeft !== this.snapshot.secondsLeft) this.set({ phase, secondsLeft })
  }

  private onTranscript(lines: { role: 'caller' | 'agent'; text: string }[]) {
    // Keep stable ids per line and keep action chips in place after the agent line that led to them.
    while (this.lineIds.length < lines.length) this.lineIds.push(this.nextId++)
    const speech: TranscriptEntry[] = lines.map((line, i) => ({ id: this.lineIds[i], role: line.role, text: line.text.trim() }))
    const merged = [...speech, ...this.actions].sort((a, b) => a.id - b.id)
    this.set({ transcript: merged })
  }

  private onEngineEnd(status: 'ended' | 'error', message: string, reason: EndReason) {
    window.clearInterval(this.ticker)
    const wasEnded = this.ended
    this.ended = true
    const quota = reason === 'quota' || this.errorCode === 'quota' || this.errorCode === 'live_daily_cap'
    const friendly = quota ? QUOTA_MESSAGE : status === 'error' ? message : null
    if (status === 'error' && !this.errorCode) this.errorCode = reason === 'quota' ? 'quota' : 'connection'
    const endReason = reason === 'timeout' ? 'timeout' : reason === 'navigation' ? 'navigation' : status === 'error' ? 'error' : 'user'
    this.set({ phase: status === 'error' ? 'error' : 'ended', endReason, error: friendly, secondsLeft: reason === 'timeout' ? 0 : this.snapshot.secondsLeft })
    if (!wasEnded) {
      this.options.api.end(this.sessionId, {
        reason: endReason, turns: Math.max(0, this.metrics.replyLatenciesMs.length - 1), actions: this.snapshot.actionsCompleted,
        errorCode: this.errorCode, replyLatencyMs: median(this.metrics.replyLatenciesMs.slice(1)) ?? null,
      })
    }
  }

  sendText(text: string) { this.engine.sendText(text.slice(0, 300)) }

  toggleMute() {
    const muted = !this.snapshot.muted
    this.engine.setMuted(muted)
    this.set({ muted })
  }

  interrupt() { this.engine.interrupt() }

  end(reason: 'user' | 'navigation' = 'user') {
    if (this.snapshot.phase === 'idle') { this.ended = true; return }
    this.engine.stop(reason === 'navigation' ? 'Left the page.' : 'Demo ended.', reason)
  }
}

export const QUOTA_MESSAGE = 'Our free demo line has reached its limit for now. Please come back later, or book a call with our team.'

// Start refusals carry a code so the session can show the right friendly message.
export class StartError extends Error {
  readonly code: string
  constructor(message: string, code: string) { super(message); this.code = code }
}
