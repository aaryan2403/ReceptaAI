// One live demo session: loads what the device needs, runs the listen -> think -> speak loop, enforces the countdown
// and guarantees cleanup (microphone released, speech and audio stopped) however the session ends.
import type { ExperienceAgent, ExperienceSettings } from './types'
import type { DeviceReport, EnginePlan } from './capabilities'
import { commitTurn, createDialogueState, finaliseReply, planTurn, type DialogueState } from './dialogue'
import { loadKokoro, loadLanguageModel, loadWhisper, type LocalLanguageModel } from './runtime'
import { BrowserRecognizer, BrowserSpeaker, describeMicError, KokoroSpeaker, Microphone, WhisperRecognizer, type Recognizer, type Speaker } from './speech'

export type Phase = 'idle' | 'preparing' | 'loading' | 'listening' | 'thinking' | 'speaking' | 'ended' | 'error'
export type TranscriptEntry = { id: number; role: 'agent' | 'caller' | 'system'; text: string; pending?: boolean; action?: { label: string; ref: string } }

export type SessionSnapshot = {
  phase: Phase
  progress: { label: string; fraction: number } | null
  secondsLeft: number
  sessionSeconds: number
  transcript: TranscriptEntry[]
  interim: string
  muted: boolean
  inputMode: 'voice' | 'text'
  notice: string | null
  error: string | null
  endReason: string | null
  actionsCompleted: number
}

export type SessionApi = {
  start(): Promise<{ sessionId: string | null; sessionSeconds: number }>
  ready(sessionId: string | null, details: { mode: string; modelId: string | null; stt: string; tts: string; loadMs: number }): Promise<void>
  end(sessionId: string | null, details: { reason: string; turns: number; actions: number; errorCode: string | null }): void
}

type Options = { agent: ExperienceAgent; settings: ExperienceSettings; device: DeviceReport; plan: EnginePlan; api: SessionApi }

// The CPU fallback is labelled as slower, so it gets longer before the engine answers on the model's behalf.
const GENERATION_TIMEOUT_MS = { webgpu: 25_000, cpu: 45_000 } as const
let sessionCounter = 0

export class ExperienceSession {
  readonly id = ++sessionCounter
  private snapshot: SessionSnapshot
  private listeners = new Set<(snapshot: SessionSnapshot) => void>()
  private readonly options: Options
  private dialogue: DialogueState
  private model: LocalLanguageModel | null = null
  private mic = new Microphone()
  private recognizer: Recognizer | null = null
  private speaker: Speaker | null = null
  private sessionId: string | null = null
  private deadline = 0
  private timer = 0
  private abort: AbortController | null = null
  private turns = 0
  private nextId = 1
  private ended = false
  private turnToken = 0
  private errorCode: string | null = null

  constructor(options: Options) {
    this.options = options
    this.dialogue = createDialogueState(options.agent)
    this.snapshot = {
      phase: 'idle', progress: null, secondsLeft: options.settings.session_seconds, sessionSeconds: options.settings.session_seconds,
      transcript: [], interim: '', muted: false, inputMode: options.plan.stt === 'text' ? 'text' : 'voice', notice: null, error: null,
      endReason: null, actionsCompleted: 0,
    }
  }

  subscribe(listener: (snapshot: SessionSnapshot) => void) {
    this.listeners.add(listener)
    listener(this.snapshot)
    return () => { this.listeners.delete(listener) }
  }
  get state() { return this.snapshot }
  get analysers() { return { input: this.mic.analyser, output: this.mic.outputAnalyser } }

  private set(patch: Partial<SessionSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch }
    for (const listener of this.listeners) listener(this.snapshot)
  }
  private addEntry(entry: Omit<TranscriptEntry, 'id'>) {
    const id = this.nextId++
    this.set({ transcript: [...this.snapshot.transcript, { ...entry, id }] })
    return id
  }
  private updateEntry(id: number, patch: Partial<TranscriptEntry>) {
    this.set({ transcript: this.snapshot.transcript.map(entry => (entry.id === id ? { ...entry, ...patch } : entry)) })
  }

  // Call from the Start button's click handler: browsers only allow audio to start from a user gesture.
  async start() {
    const { plan, agent } = this.options
    const loadStarted = performance.now()
    this.mic.prepareContext()
    if (plan.tts === 'browser') BrowserSpeaker.unlock()
    this.set({ phase: 'preparing', progress: { label: 'Starting demo', fraction: 0 } })
    try {
      const started = await this.options.api.start()
      this.sessionId = started.sessionId
      this.set({ sessionSeconds: started.sessionSeconds, secondsLeft: started.sessionSeconds })
    } catch (error) {
      this.fail(error instanceof Error ? error.message : 'Could not start the demo.', 'start_failed', false)
      return
    }
    if (this.ended) return

    // Microphone first, so a permission prompt appears before any long download.
    let inputMode = this.snapshot.inputMode
    if (inputMode === 'voice') {
      try {
        await this.mic.open()
      } catch (error) {
        const { code, message } = describeMicError(error)
        this.errorCode = code
        inputMode = 'text'
        this.set({ inputMode, notice: message })
      }
    }
    if (this.ended) return

    this.set({ phase: 'loading' })
    try {
      if (plan.mode !== 'scripted' && plan.modelId) {
        this.model = await loadLanguageModel(plan.mode, plan.modelId, progress => { if (!this.ended) this.set({ progress }) })
      }
      if (this.ended) return
      if (inputMode === 'voice' && plan.stt === 'whisper') {
        await loadWhisper(progress => { if (!this.ended) this.set({ progress }) })
      }
      if (plan.tts === 'kokoro') {
        try {
          await loadKokoro(progress => { if (!this.ended) this.set({ progress }) })
          this.speaker = new KokoroSpeaker(this.mic)
        } catch {
          this.set({ notice: 'The natural voice could not load, so your browser\'s voice is used instead.' })
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const gpu = /webgpu|gpu|device|adapter|shader|out of memory|oom/i.test(message)
      this.fail(gpu
        ? 'The AI model could not start on this device\'s graphics hardware. Try closing other tabs, or use a desktop with Chrome or Edge.'
        : /quota|storage|space/i.test(message)
          ? 'There is not enough free storage to download the AI model. Free up space and try again.'
          : /fetch|network|load/i.test(message)
            ? 'The AI model download was interrupted. Check your connection and try again; finished parts are kept.'
            : `The demo could not load: ${message}`, gpu ? 'model_gpu' : 'model_load')
      return
    }
    if (this.ended) return
    if (!this.speaker && plan.tts !== 'none') this.speaker = new BrowserSpeaker()

    if (inputMode === 'voice') {
      const events = {
        onInterim: (text: string) => this.set({ interim: text }),
        onFinal: (text: string) => { this.set({ interim: '' }); void this.handleCaller(text) },
        onError: (code: string, message: string) => this.onRecognizerError(code, message),
      }
      try {
        this.recognizer = plan.stt === 'whisper' ? new WhisperRecognizer(this.mic, events) : new BrowserRecognizer(events)
      } catch {
        this.set({ inputMode: 'text', notice: 'Voice input is unavailable here, so you can type to the agent instead.' })
      }
    }

    // Ready: the countdown starts now, not while models were downloading.
    this.set({ progress: null })
    void this.options.api.ready(this.sessionId, { mode: plan.mode, modelId: plan.modelId, stt: this.snapshot.inputMode === 'text' ? 'text' : plan.stt, tts: this.speaker instanceof KokoroSpeaker ? 'kokoro' : plan.tts, loadMs: Math.round(performance.now() - loadStarted) }).catch(() => undefined)
    this.deadline = Date.now() + this.snapshot.sessionSeconds * 1000
    this.timer = window.setInterval(() => this.tick(), 250)
    if (plan.mode === 'scripted') { void this.runScripted(); return }
    await this.say(agent.greeting)
    this.listen()
  }

  private tick() {
    const left = Math.max(0, Math.ceil((this.deadline - Date.now()) / 1000))
    if (left !== this.snapshot.secondsLeft) this.set({ secondsLeft: left })
    if (left <= 0) this.end('timeout')
  }

  private listen() {
    if (this.ended) return
    this.set({ phase: 'listening', interim: '' })
    if (this.snapshot.inputMode === 'voice' && !this.snapshot.muted) this.recognizer?.start()
  }

  private onRecognizerError(code: string, message: string) {
    if (this.ended) return
    this.errorCode = code
    if (code === 'mic_denied' || code === 'stt_network') {
      this.recognizer?.dispose()
      this.recognizer = null
      this.set({ inputMode: 'text', notice: message })
    } else {
      this.set({ notice: message })
      if (this.snapshot.phase === 'listening') window.setTimeout(() => this.listen(), 500)
    }
  }

  // Typed input works in every mode and is the accessible alternative to speaking.
  sendText(text: string) {
    const clean = text.trim()
    if (!clean || this.ended || this.options.plan.mode === 'scripted') return
    if (this.snapshot.phase === 'speaking') this.interrupt()
    if (this.snapshot.phase !== 'listening') return
    this.recognizer?.stop()
    void this.handleCaller(clean)
  }

  private async handleCaller(text: string) {
    if (this.ended || !this.model) return
    const token = ++this.turnToken
    this.recognizer?.stop()
    this.turns += 1
    this.addEntry({ role: 'caller', text })
    this.set({ phase: 'thinking' })
    const plan = planTurn(this.options.agent, this.dialogue, text)
    let raw = ''
    if (!plan.deterministicReply) {
      this.abort = new AbortController()
      let timedOut = false
      const timeout = window.setTimeout(() => { timedOut = true; this.abort?.abort() }, GENERATION_TIMEOUT_MS[this.options.plan.mode === 'cpu' ? 'cpu' : 'webgpu'])
      const pendingId = this.addEntry({ role: 'agent', text: '', pending: true })
      try {
        raw = await this.model.generate(plan.messages, delta => {
          if (token !== this.turnToken || this.ended) return
          const current = this.snapshot.transcript.find(entry => entry.id === pendingId)
          // Safety-checked turns are only shown once verified.
          if (!plan.safety) this.updateEntry(pendingId, { text: (current?.text ?? '') + delta })
        }, this.abort.signal)
      } catch (error) {
        if (this.ended) return
        const message = error instanceof Error ? error.message : String(error)
        if (/device|lost|gpu/i.test(message)) {
          this.fail('The graphics device stopped responding, so the demo ended. Please start it again.', 'gpu_lost')
          return
        }
        raw = ''
      } finally {
        window.clearTimeout(timeout)
        this.abort = null
      }
      if (timedOut) raw = '' // a cut-off fragment is not used; the engine answers from the business data instead
      if (timedOut && !this.ended && token === this.turnToken) {
        // Say so rather than pass the fallback off as the model's reply.
        this.set({ notice: 'The AI model is running slowly on this device, so that answer came straight from the business information.' })
      }
      this.set({ transcript: this.snapshot.transcript.filter(entry => entry.id !== pendingId) })
    }
    if (this.ended || token !== this.turnToken) return
    const reply = finaliseReply(plan, raw)
    commitTurn(this.dialogue, text, reply)
    if (plan.completed) this.set({ actionsCompleted: this.snapshot.actionsCompleted + 1 })
    await this.say(reply, plan.completed ? { label: plan.completed.label, ref: plan.completed.ref } : undefined)
    if (token === this.turnToken) this.listen()
  }

  private async say(text: string, action?: TranscriptEntry['action']) {
    if (this.ended) return
    this.addEntry({ role: 'agent', text, action })
    if (!this.speaker) return
    this.set({ phase: 'speaking' })
    const token = this.turnToken
    // Speak sentence by sentence: lower latency and avoids browser limits on long utterances.
    const sentences = text.match(/[^.!?]+[.!?]*/g)?.map(part => part.trim()).filter(Boolean) ?? [text]
    for (const sentence of sentences) {
      if (this.ended || token !== this.turnToken) return
      try { await this.speaker.speak(sentence) } catch { /* keep going; the transcript has the text */ }
    }
  }

  // Stop the agent talking and listen straight away.
  interrupt() {
    if (this.snapshot.phase !== 'speaking' && this.snapshot.phase !== 'thinking') return
    this.turnToken++
    this.abort?.abort()
    this.speaker?.cancel()
    this.listen()
  }

  toggleMute() {
    const muted = !this.snapshot.muted
    this.mic.setEnabled(!muted)
    this.set({ muted })
    if (muted) this.recognizer?.stop()
    else if (this.snapshot.phase === 'listening') this.recognizer?.start()
  }

  private async runScripted() {
    const { agent } = this.options
    this.addEntry({ role: 'system', text: 'Scripted preview: the lines below are pre-written examples, not a live AI conversation.' })
    // Each line stays on screen long enough to read, even when the browser has no voice and speech returns at once.
    const paced = async (work: () => Promise<void>, text: string) => {
      const started = Date.now()
      await work()
      const readingMs = Math.min(6000, 900 + text.split(/\s+/).length * 260)
      const left = readingMs - (Date.now() - started)
      if (left > 0) await new Promise(resolve => window.setTimeout(resolve, left))
    }
    await paced(() => this.say(agent.greeting), agent.greeting)
    for (const scenario of agent.scenarios) {
      if (this.ended) return
      await paced(async () => { this.addEntry({ role: 'caller', text: scenario.caller }) }, scenario.caller)
      if (this.ended) return
      await paced(() => this.say(scenario.agent), scenario.agent)
    }
    if (!this.ended) this.end('user')
  }

  private fail(message: string, code: string, report = true) {
    if (this.ended) return
    this.errorCode = code
    this.set({ error: message })
    this.end('error', report)
    this.set({ phase: 'error' })
  }

  end(reason: 'timeout' | 'user' | 'error' | 'navigation' = 'user', report = true) {
    if (this.ended) return
    this.ended = true
    this.turnToken++
    window.clearInterval(this.timer)
    this.abort?.abort()
    this.speaker?.cancel()
    this.recognizer?.dispose()
    this.recognizer = null
    this.mic.close()
    this.set({ phase: 'ended', interim: '', endReason: reason, secondsLeft: reason === 'timeout' ? 0 : this.snapshot.secondsLeft,
      transcript: this.snapshot.transcript.filter(entry => !entry.pending) })
    if (report) this.options.api.end(this.sessionId, { reason, turns: this.turns, actions: this.snapshot.actionsCompleted, errorCode: this.errorCode })
  }
}
