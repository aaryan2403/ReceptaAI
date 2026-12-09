// Transformers.js worker: Whisper speech recognition and the CPU (WebAssembly) language model fallback.
// Model files are fetched once from the Hugging Face CDN and cached by the browser (Cache Storage).
import { env, pipeline, TextStreamer, type AutomaticSpeechRecognitionPipeline, type TextGenerationPipeline } from '@huggingface/transformers'

env.allowLocalModels = false
env.useBrowserCache = true
// Use every core we are allowed when the page is cross-origin isolated (threads need SharedArrayBuffer);
// leave one core for the page so the UI and audio stay smooth.
if (env.backends.onnx.wasm && self.crossOriginIsolated) {
  env.backends.onnx.wasm.numThreads = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 2) - 1))
}

type Request =
  | { id: number; type: 'load-whisper'; model: string }
  | { id: number; type: 'transcribe'; audio: Float32Array }
  | { id: number; type: 'load-llm'; model: string; dtype: string }
  | { id: number; type: 'generate'; messages: { role: string; content: string }[]; maxTokens: number }
  | { id: number; type: 'interrupt' }

let whisper: AutomaticSpeechRecognitionPipeline | null = null
let llm: TextGenerationPipeline | null = null
let interrupted = false

const post = (message: Record<string, unknown>) => (self as unknown as Worker).postMessage(message)
const progress = (id: number) => (event: { status?: string; progress?: number; file?: string; loaded?: number; total?: number }) => {
  if (event.status === 'progress') post({ id, type: 'progress', file: event.file, loaded: event.loaded ?? 0, total: event.total ?? 0 })
}

self.onmessage = async (event: MessageEvent<Request>) => {
  const request = event.data
  try {
    if (request.type === 'interrupt') { interrupted = true; return }
    if (request.type === 'load-whisper') {
      whisper ??= await pipeline('automatic-speech-recognition', request.model, {
        dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, device: 'wasm', progress_callback: progress(request.id),
      }) as AutomaticSpeechRecognitionPipeline
      post({ id: request.id, type: 'done' })
    } else if (request.type === 'transcribe') {
      if (!whisper) throw new Error('Speech recognition is not loaded.')
      const output = await whisper(request.audio) as { text: string }
      post({ id: request.id, type: 'done', text: output.text })
    } else if (request.type === 'load-llm') {
      llm ??= await pipeline('text-generation', request.model, {
        dtype: request.dtype as 'q8', device: 'wasm', progress_callback: progress(request.id),
      }) as TextGenerationPipeline
      post({ id: request.id, type: 'done' })
    } else if (request.type === 'generate') {
      if (!llm) throw new Error('Language model is not loaded.')
      interrupted = false
      const streamer = new TextStreamer(llm.tokenizer, {
        skip_prompt: true, skip_special_tokens: true,
        callback_function: (text: string) => { if (!interrupted) post({ id: request.id, type: 'token', text }) },
      })
      const output = await llm(request.messages, { max_new_tokens: request.maxTokens, do_sample: false, repetition_penalty: 1.15, streamer }) as { generated_text: { content: string }[] }[]
      post({ id: request.id, type: 'done', text: output[0].generated_text.at(-1)?.content ?? '' })
    }
  } catch (error) {
    post({ id: request.id, type: 'error', message: error instanceof Error ? error.message : String(error) })
  }
}
