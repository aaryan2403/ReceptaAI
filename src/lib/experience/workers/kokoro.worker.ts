// Optional natural neural voice (Kokoro-82M, Apache-2.0) synthesised on the device.
import { KokoroTTS } from 'kokoro-js'

let tts: KokoroTTS | null = null
const post = (message: Record<string, unknown>, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(message, transfer)

self.onmessage = async (event: MessageEvent<{ id: number; type: 'load'; model: string; dtype: string; device: string } | { id: number; type: 'speak'; text: string; voice: string }>) => {
  const request = event.data
  try {
    if (request.type === 'load') {
      tts ??= await KokoroTTS.from_pretrained(request.model, {
        dtype: request.dtype as 'q8', device: request.device as 'wasm',
        progress_callback: (p: { status?: string; loaded?: number; total?: number; file?: string }) => {
          if (p.status === 'progress') post({ id: request.id, type: 'progress', file: p.file, loaded: p.loaded ?? 0, total: p.total ?? 0 })
        },
      })
      post({ id: request.id, type: 'done' })
    } else {
      if (!tts) throw new Error('Voice is not loaded.')
      const audio = await tts.generate(request.text, { voice: request.voice as 'af_heart' })
      const samples = audio.audio as Float32Array
      post({ id: request.id, type: 'done', samples, sampleRate: audio.sampling_rate }, [samples.buffer])
    }
  } catch (error) {
    post({ id: request.id, type: 'error', message: error instanceof Error ? error.message : String(error) })
  }
}
