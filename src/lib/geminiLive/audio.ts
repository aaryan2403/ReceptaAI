// Browser audio for the Gemini Live prototype: microphone capture (to 16 kHz PCM) and gapless playback of 24 kHz PCM.
import { floatToInt16, INPUT_RATE, int16ToFloat, OUTPUT_RATE, Resampler, rms } from './protocol'

type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext }

// Created inside the user's tap: iOS only lets an AudioContext start from a gesture.
export const createAudioContext = () => {
  const Context = window.AudioContext || (window as WebkitWindow).webkitAudioContext
  if (!Context) throw new Error('This browser has no Web Audio support.')
  const context = new Context()
  void context.resume()
  return context
}

// The worklet posts raw Float32 frames to the main thread; resampling and encoding happen there.
const WORKLET_SOURCE = `
class CaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0]
    if (channel && channel.length) this.port.postMessage(channel.slice(0))
    return true
  }
}
registerProcessor('gemini-live-capture', CaptureProcessor)
`

export type CaptureFrame = { pcm: Int16Array; level: number }

export class MicrophoneCapture {
  private stream: MediaStream | null = null
  private source: MediaStreamAudioSourceNode | null = null
  private node: AudioNode | null = null
  private sink: GainNode | null = null
  private resampler: Resampler | null = null
  analyser: AnalyserNode | null = null
  private pending: number[] = []
  muted = false
  mode: 'worklet' | 'script-processor' = 'worklet'

  // ~40 ms per message keeps latency low without flooding the socket.
  private readonly context: AudioContext
  private readonly onFrame: (frame: CaptureFrame) => void
  private readonly frameSamples: number
  constructor(context: AudioContext, onFrame: (frame: CaptureFrame) => void, frameSamples = 640) {
    this.context = context
    this.onFrame = onFrame
    this.frameSamples = frameSamples
  }

  async start() {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone access needs HTTPS and a modern browser.')
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    })
    this.source = this.context.createMediaStreamSource(this.stream)
    // Read-only tap for the on-screen level display; it does not alter the audio sent to Gemini.
    this.analyser = this.context.createAnalyser()
    this.analyser.fftSize = 1024
    this.source.connect(this.analyser)
    this.resampler = new Resampler(this.context.sampleRate, INPUT_RATE)
    // A muted sink keeps the graph pulling audio without playing the microphone back to the speaker.
    this.sink = this.context.createGain()
    this.sink.gain.value = 0
    this.sink.connect(this.context.destination)

    if (this.context.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
      const url = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: 'application/javascript' }))
      try { await this.context.audioWorklet.addModule(url) } finally { URL.revokeObjectURL(url) }
      const worklet = new AudioWorkletNode(this.context, 'gemini-live-capture')
      worklet.port.onmessage = event => this.push(event.data as Float32Array)
      this.node = worklet
      this.mode = 'worklet'
    } else {
      // Older Safari: deprecated but still functional.
      const processor = this.context.createScriptProcessor(2048, 1, 1)
      processor.onaudioprocess = event => this.push(event.inputBuffer.getChannelData(0).slice(0))
      this.node = processor
      this.mode = 'script-processor'
    }
    this.source.connect(this.node)
    this.node.connect(this.sink)
  }

  private push(samples: Float32Array) {
    if (!this.resampler) return
    const resampled = this.resampler.process(samples)
    for (let i = 0; i < resampled.length; i++) this.pending.push(resampled[i])
    while (this.pending.length >= this.frameSamples) {
      const chunk = Float32Array.from(this.pending.splice(0, this.frameSamples))
      const level = rms(chunk)
      this.onFrame({ pcm: floatToInt16(this.muted ? new Float32Array(chunk.length) : chunk), level: this.muted ? 0 : level })
    }
  }

  stop() {
    this.source?.disconnect()
    this.node?.disconnect()
    this.sink?.disconnect()
    this.analyser?.disconnect()
    this.analyser = null
    this.stream?.getTracks().forEach(track => track.stop())
    this.stream = this.source = this.node = this.sink = null
    this.pending = []
  }
}

// Schedules each 24 kHz chunk right after the previous one. `interrupt` drops everything queued (barge-in).
export class PcmPlayer {
  private nextTime = 0
  private sources = new Set<AudioBufferSourceNode>()
  readonly output: GainNode
  readonly analyser: AnalyserNode

  private readonly context: AudioContext

  constructor(context: AudioContext) {
    this.context = context
    this.analyser = context.createAnalyser()
    this.analyser.fftSize = 512
    this.output = context.createGain()
    this.output.connect(this.analyser)
    this.analyser.connect(context.destination)
  }

  get playing() { return this.sources.size > 0 }

  enqueue(pcm: Int16Array) {
    if (!pcm.length) return
    const buffer = this.context.createBuffer(1, pcm.length, OUTPUT_RATE)
    buffer.getChannelData(0).set(int16ToFloat(pcm))
    const source = this.context.createBufferSource()
    source.buffer = buffer
    source.connect(this.output)
    // A small lead on the first chunk absorbs network jitter without adding noticeable delay.
    const start = Math.max(this.nextTime, this.context.currentTime + 0.05)
    source.start(start)
    this.nextTime = start + buffer.duration
    this.sources.add(source)
    source.onended = () => this.sources.delete(source)
  }

  interrupt() {
    for (const source of this.sources) { try { source.stop() } catch { /* already stopped */ } }
    this.sources.clear()
    this.nextTime = 0
  }

  dispose() {
    this.interrupt()
    this.output.disconnect()
    this.analyser.disconnect()
  }
}
