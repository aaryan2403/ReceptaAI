// Microphone, speech recognition and speech output. Two recognisers share one interface:
//  - BrowserRecognizer: the browser's built-in SpeechRecognition (free; Chrome/Edge/Safari). Lowest latency.
//  - WhisperRecognizer: Whisper tiny.en running on the device, with energy-based voice activity detection.
// Speech output uses the browser's speech synthesis, or the optional on-device Kokoro neural voice.
import { synthesiseKokoro, transcribe } from './runtime'

export type RecognizerEvents = {
  onInterim: (text: string) => void
  onFinal: (text: string) => void
  onError: (code: string, message: string) => void
}

export interface Recognizer {
  start(): void
  stop(): void
  dispose(): void
}

// ------------------------------------------------------------------ microphone + level meter

export class Microphone {
  stream: MediaStream | null = null
  context: AudioContext | null = null
  analyser: AnalyserNode | null = null
  outputAnalyser: AnalyserNode | null = null
  private source: MediaStreamAudioSourceNode | null = null

  // Must be called from a user gesture on iOS so the AudioContext may start.
  prepareContext() {
    if (this.context) return this.context
    const Context = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    this.context = new Context()
    void this.context.resume()
    this.outputAnalyser = this.context.createAnalyser()
    this.outputAnalyser.fftSize = 1024
    this.outputAnalyser.connect(this.context.destination)
    return this.context
  }

  async open() {
    const context = this.prepareContext()
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    this.source = context.createMediaStreamSource(this.stream)
    this.analyser = context.createAnalyser()
    this.analyser.fftSize = 1024
    this.source.connect(this.analyser)
  }

  setEnabled(enabled: boolean) { this.stream?.getAudioTracks().forEach(track => { track.enabled = enabled }) }

  close() {
    this.stream?.getTracks().forEach(track => track.stop())
    this.source?.disconnect()
    this.stream = null
    this.source = null
    this.analyser = null
    if (this.context && this.context.state !== 'closed') void this.context.close()
    this.context = null
    this.outputAnalyser = null
  }
}

export const describeMicError = (error: unknown) => {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return { code: 'mic_denied', message: 'Microphone access was blocked. Allow microphone access in your browser settings, or type to the agent instead.' }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return { code: 'mic_missing', message: 'No microphone was found. You can type to the agent instead.' }
  if (name === 'NotReadableError') return { code: 'mic_busy', message: 'Your microphone is being used by another app. Close it and try again, or type instead.' }
  return { code: 'mic_error', message: 'The microphone could not be started. You can type to the agent instead.' }
}

// ------------------------------------------------------------------ browser speech recognition

type SpeechRecognitionLike = {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number
  start(): void; stop(): void; abort(): void
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onerror: ((event: { error: string; message?: string }) => void) | null
  onend: (() => void) | null
}

export class BrowserRecognizer implements Recognizer {
  private recognition: SpeechRecognitionLike
  private active = false
  private finalText = ''
  private silenceTimer = 0
  private events: RecognizerEvents
  constructor(events: RecognizerEvents) {
    this.events = events
    const w = window as Window & { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike }
    const Recognition = w.SpeechRecognition ?? w.webkitSpeechRecognition
    if (!Recognition) throw new Error('Speech recognition is not supported.')
    this.recognition = new Recognition()
    this.recognition.lang = 'en-US'
    // One utterance per turn: more reliable than continuous mode on iOS and Android.
    this.recognition.continuous = false
    this.recognition.interimResults = true
    this.recognition.maxAlternatives = 1
    this.recognition.onresult = event => {
      let interim = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        if (result.isFinal) this.finalText += `${result[0].transcript} `
        else interim += result[0].transcript
      }
      this.events.onInterim((this.finalText + interim).trim())
      // Some mobile browsers are slow to finalise; commit after a short silence.
      window.clearTimeout(this.silenceTimer)
      if (this.finalText.trim()) this.silenceTimer = window.setTimeout(() => this.commit(), 900)
    }
    this.recognition.onerror = event => {
      if (event.error === 'no-speech' || event.error === 'aborted') return
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        this.active = false
        this.events.onError('mic_denied', 'Speech recognition was blocked. Allow microphone access, or type to the agent instead.')
        return
      }
      if (event.error === 'network') {
        this.active = false
        this.events.onError('stt_network', 'Your browser\'s speech recognition service is unreachable. Type to the agent instead, or try again.')
        return
      }
      this.events.onError('stt_error', `Speech recognition error: ${event.error}`)
    }
    this.recognition.onend = () => {
      if (this.finalText.trim()) { this.commit(); return }
      // Restart after silence so the agent keeps listening for the whole turn.
      if (this.active) window.setTimeout(() => { if (this.active) this.safeStart() }, 150)
    }
  }
  private safeStart() { try { this.recognition.start() } catch { /* already started */ } }
  private commit() {
    window.clearTimeout(this.silenceTimer)
    const text = this.finalText.trim()
    this.finalText = ''
    if (!text || !this.active) return
    this.active = false
    try { this.recognition.stop() } catch { /* stopped */ }
    this.events.onFinal(text)
  }
  start() { this.finalText = ''; this.active = true; this.safeStart() }
  stop() { this.active = false; window.clearTimeout(this.silenceTimer); this.finalText = ''; try { this.recognition.abort() } catch { /* stopped */ } }
  dispose() { this.stop(); this.recognition.onresult = null; this.recognition.onend = null; this.recognition.onerror = null }
}

// ------------------------------------------------------------------ Whisper with voice activity detection

export class WhisperRecognizer implements Recognizer {
  private processor: ScriptProcessorNode | null = null
  private listening = false
  private chunks: Float32Array[] = []
  private speechMs = 0
  private silenceMs = 0
  private noiseFloor = 0.008
  private busy = false
  private mic: Microphone
  private events: RecognizerEvents
  constructor(mic: Microphone, events: RecognizerEvents) {
    this.mic = mic
    this.events = events
  }
  start() {
    const context = this.mic.context
    const analyserSource = this.mic.analyser
    if (!context || !analyserSource) { this.events.onError('mic_error', 'Microphone is not ready.'); return }
    this.listening = true
    this.chunks = []
    this.speechMs = 0
    this.silenceMs = 0
    if (!this.processor) {
      this.processor = context.createScriptProcessor(4096, 1, 1)
      this.processor.onaudioprocess = event => this.onAudio(event.inputBuffer.getChannelData(0), context.sampleRate)
      analyserSource.connect(this.processor)
      // A muted sink keeps the processor running in every browser.
      const sink = context.createGain()
      sink.gain.value = 0
      this.processor.connect(sink)
      sink.connect(context.destination)
    }
  }
  private onAudio(input: Float32Array, sampleRate: number) {
    if (!this.listening || this.busy) return
    let sum = 0
    for (let i = 0; i < input.length; i++) sum += input[i] * input[i]
    const rms = Math.sqrt(sum / input.length)
    const ms = (input.length / sampleRate) * 1000
    const speaking = rms > Math.max(0.015, this.noiseFloor * 3)
    if (!speaking && this.speechMs === 0) this.noiseFloor = this.noiseFloor * 0.95 + rms * 0.05
    if (speaking) { this.speechMs += ms; this.silenceMs = 0 } else if (this.speechMs > 0) this.silenceMs += ms
    if (this.speechMs > 0 || speaking) this.chunks.push(new Float32Array(input))
    else this.chunks = this.chunks.slice(-2).concat([new Float32Array(input)]) // keep a little pre-roll
    if (this.speechMs > 250 && (this.silenceMs > 800 || this.speechMs > 12000)) void this.finish(sampleRate)
    if (this.speechMs > 0 && this.speechMs < 250 && this.silenceMs > 600) { this.speechMs = 0; this.silenceMs = 0; this.chunks = [] }
  }
  private async finish(sampleRate: number) {
    this.listening = false
    this.busy = true
    const total = this.chunks.reduce((n, chunk) => n + chunk.length, 0)
    const merged = new Float32Array(total)
    let offset = 0
    for (const chunk of this.chunks) { merged.set(chunk, offset); offset += chunk.length }
    this.chunks = []
    this.events.onInterim('Transcribing…')
    try {
      const text = await transcribe(resample(merged, sampleRate, 16000))
      const clean = text.replace(/\[[^\]]*\]|\([^)]*\)/g, '').trim()
      if (clean && !/^(thank you\.?|you\.?|bye\.?)$/i.test(clean)) this.events.onFinal(clean)
      else { this.events.onInterim(''); this.start() }
    } catch (error) {
      this.events.onError('stt_error', error instanceof Error ? error.message : 'Transcription failed.')
    } finally {
      this.busy = false
    }
  }
  stop() { this.listening = false; this.chunks = [] }
  dispose() {
    this.stop()
    if (this.processor) { this.processor.onaudioprocess = null; this.processor.disconnect() }
    this.processor = null
  }
}

export const resample = (input: Float32Array, from: number, to: number) => {
  if (from === to) return input
  const ratio = from / to
  const length = Math.floor(input.length / ratio)
  const output = new Float32Array(length)
  for (let i = 0; i < length; i++) {
    const start = Math.floor(i * ratio)
    const end = Math.min(input.length, Math.floor((i + 1) * ratio))
    let sum = 0
    for (let j = start; j < end; j++) sum += input[j]
    output[i] = end > start ? sum / (end - start) : input[start] ?? 0
  }
  return output
}

// ------------------------------------------------------------------ speech output

export interface Speaker {
  speak(text: string): Promise<void>
  cancel(): void
}

const PREFERRED_VOICES = [/natural/i, /neural/i, /premium|enhanced/i, /google us english/i, /samantha|ava|allison|zoe/i, /aria|jenny|guy/i, /en-us/i]

export const pickVoice = () => {
  const voices = window.speechSynthesis.getVoices().filter(voice => /^en(-|_|$)/i.test(voice.lang))
  for (const pattern of PREFERRED_VOICES) {
    const match = voices.find(voice => pattern.test(voice.name) || pattern.test(voice.lang))
    if (match) return match
  }
  return voices[0] ?? null
}

export class BrowserSpeaker implements Speaker {
  private voice: SpeechSynthesisVoice | null = null
  private cancelled = false
  constructor() {
    this.voice = pickVoice()
    window.speechSynthesis.onvoiceschanged = () => { this.voice = pickVoice() }
  }
  // iOS only allows speech after a user gesture: call this inside the Start click handler.
  static unlock() {
    if (!('speechSynthesis' in window)) return
    const utterance = new SpeechSynthesisUtterance(' ')
    utterance.volume = 0
    window.speechSynthesis.speak(utterance)
  }
  speak(text: string) {
    this.cancelled = false
    return new Promise<void>(resolve => {
      if (this.cancelled || !text.trim()) { resolve(); return }
      const utterance = new SpeechSynthesisUtterance(text)
      if (this.voice) utterance.voice = this.voice
      utterance.rate = 1.04
      // Chrome occasionally never fires onend; fall back to an estimate of the speaking time.
      const timeout = window.setTimeout(resolve, 1500 + text.length * 90)
      utterance.onend = () => { window.clearTimeout(timeout); resolve() }
      utterance.onerror = () => { window.clearTimeout(timeout); resolve() }
      window.speechSynthesis.speak(utterance)
    })
  }
  cancel() { this.cancelled = true; window.speechSynthesis.cancel() }
}

export class KokoroSpeaker implements Speaker {
  private source: AudioBufferSourceNode | null = null
  private generation = 0
  private mic: Microphone
  constructor(mic: Microphone) { this.mic = mic }
  async speak(text: string) {
    const generation = ++this.generation
    const { samples, sampleRate } = await synthesiseKokoro(text)
    const context = this.mic.context
    if (generation !== this.generation || !context || !this.mic.outputAnalyser) return
    const buffer = context.createBuffer(1, samples.length, sampleRate)
    buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0)
    await new Promise<void>(resolve => {
      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(this.mic.outputAnalyser!)
      source.onended = () => resolve()
      this.source = source
      source.start()
    })
  }
  cancel() {
    this.generation++
    try { this.source?.stop() } catch { /* not started */ }
    this.source = null
  }
}
