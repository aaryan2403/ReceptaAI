// Gemini Live WebSocket protocol and PCM helpers. Pure functions only (no DOM), so they are unit-tested in Node.
// Input: 16-bit little-endian mono PCM at 16 kHz. Output: 16-bit little-endian mono PCM at 24 kHz.

export const INPUT_RATE = 16000
export const OUTPUT_RATE = 24000

export type FunctionCall = { id: string; name: string; args: Record<string, unknown> }

export type LiveEvent =
  | { type: 'setupComplete' }
  | { type: 'audio'; pcm: Int16Array }
  | { type: 'inputTranscript'; text: string }
  | { type: 'outputTranscript'; text: string }
  | { type: 'interrupted' }
  | { type: 'toolCall'; calls: FunctionCall[] }
  | { type: 'turnComplete' }
  | { type: 'goAway'; timeLeft: string }
  | { type: 'usage'; totalTokens: number }
  | { type: 'error'; message: string }

export const bytesToBase64 = (bytes: Uint8Array) => {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

export const base64ToBytes = (data: string) => {
  const binary = atob(data)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

// Little-endian regardless of platform endianness.
export const int16ToBytes = (pcm: Int16Array) => {
  const bytes = new Uint8Array(pcm.length * 2)
  const view = new DataView(bytes.buffer)
  for (let i = 0; i < pcm.length; i++) view.setInt16(i * 2, pcm[i], true)
  return bytes
}

export const bytesToInt16 = (bytes: Uint8Array) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const pcm = new Int16Array(Math.floor(bytes.byteLength / 2))
  for (let i = 0; i < pcm.length; i++) pcm[i] = view.getInt16(i * 2, true)
  return pcm
}

export const floatToInt16 = (samples: Float32Array) => {
  const pcm = new Int16Array(samples.length)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff
  }
  return pcm
}

export const int16ToFloat = (pcm: Int16Array) => {
  const out = new Float32Array(pcm.length)
  for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] / 0x8000
  return out
}

// Streaming linear resampler. Browsers (notably iOS Safari) ignore a requested AudioContext sample rate, so the
// microphone usually arrives at 44.1 or 48 kHz and must be converted to 16 kHz here. State carries across chunks.
export class Resampler {
  private position = 0
  private last = 0
  private readonly step: number
  readonly fromRate: number
  readonly toRate: number
  constructor(fromRate: number, toRate: number) {
    this.fromRate = fromRate
    this.toRate = toRate
    this.step = fromRate / toRate
  }

  process(input: Float32Array) {
    if (this.fromRate === this.toRate) return input.slice()
    const out: number[] = []
    // position is measured in input samples, relative to the start of `input`; index -1 is the previous chunk's last.
    while (this.position < input.length - 1) {
      const i = Math.floor(this.position)
      const frac = this.position - i
      const a = i < 0 ? this.last : input[i]
      const b = input[i + 1]
      out.push(a + (b - a) * frac)
      this.position += this.step
    }
    this.position -= input.length
    this.last = input[input.length - 1] ?? this.last
    return Float32Array.from(out)
  }
}

export const rms = (samples: Float32Array) => {
  let sum = 0
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i]
  return samples.length ? Math.sqrt(sum / samples.length) : 0
}

export const audioMessage = (pcm: Int16Array) => JSON.stringify({
  realtimeInput: { audio: { data: bytesToBase64(int16ToBytes(pcm)), mimeType: `audio/pcm;rate=${INPUT_RATE}` } },
})

export const textMessage = (text: string) => JSON.stringify({ realtimeInput: { text } })

export const toolResponseMessage = (responses: { id: string; name: string; response: Record<string, unknown> }[]) =>
  JSON.stringify({ toolResponse: { functionResponses: responses } })

type ServerMessage = {
  setupComplete?: unknown
  serverContent?: {
    modelTurn?: { parts?: { inlineData?: { data?: string; mimeType?: string }; text?: string }[] }
    inputTranscription?: { text?: string }
    outputTranscription?: { text?: string }
    interrupted?: boolean
    turnComplete?: boolean
  }
  toolCall?: { functionCalls?: { id?: string; name?: string; args?: Record<string, unknown> }[] }
  goAway?: { timeLeft?: string }
  usageMetadata?: { totalTokenCount?: number }
  error?: { message?: string }
}

// One server message can carry several events (e.g. audio plus a transcript plus turnComplete).
export const parseServerMessage = (raw: string): LiveEvent[] => {
  let message: ServerMessage
  try { message = JSON.parse(raw) } catch { return [{ type: 'error', message: 'Unreadable message from Gemini.' }] }
  const events: LiveEvent[] = []
  if (message.setupComplete !== undefined) events.push({ type: 'setupComplete' })
  const content = message.serverContent
  if (content) {
    if (content.interrupted) events.push({ type: 'interrupted' })
    if (content.inputTranscription?.text) events.push({ type: 'inputTranscript', text: content.inputTranscription.text })
    for (const part of content.modelTurn?.parts ?? []) {
      const data = part.inlineData?.data
      if (data && part.inlineData?.mimeType?.startsWith('audio/pcm')) events.push({ type: 'audio', pcm: bytesToInt16(base64ToBytes(data)) })
    }
    if (content.outputTranscription?.text) events.push({ type: 'outputTranscript', text: content.outputTranscription.text })
    if (content.turnComplete) events.push({ type: 'turnComplete' })
  }
  const calls = (message.toolCall?.functionCalls ?? []).filter(call => call.name)
    .map(call => ({ id: call.id ?? '', name: call.name!, args: call.args && typeof call.args === 'object' ? call.args : {} }))
  if (calls.length) events.push({ type: 'toolCall', calls })
  if (message.goAway) events.push({ type: 'goAway', timeLeft: message.goAway.timeLeft ?? '' })
  if (message.usageMetadata?.totalTokenCount) events.push({ type: 'usage', totalTokens: message.usageMetadata.totalTokenCount })
  if (message.error) events.push({ type: 'error', message: message.error.message ?? 'Gemini reported an error.' })
  return events
}

// Close codes Gemini uses carry the reason in `reason`; map the common ones to plain language.
export const classifyClose = (code: number, reason: string): { kind: 'ended' | 'quota' | 'token' | 'network' | 'other'; message: string } => {
  if (/quota|exhausted|rate.?limit|429/i.test(reason)) return { kind: 'quota', message: 'The free Gemini quota is used up for now. Try again later.' }
  if (code === 1000) return { kind: 'ended', message: 'Session ended.' }
  if (/token|auth|permission|expired/i.test(reason)) return { kind: 'token', message: 'The session token was rejected or expired. Start again.' }
  if (code === 1006) return { kind: 'network', message: 'The connection to Gemini dropped (network or firewall).' }
  return { kind: 'other', message: reason ? `Gemini closed the session: ${reason}` : `Gemini closed the session (code ${code}).` }
}

export const describeClose = (code: number, reason: string) => classifyClose(code, reason).message
