// Main-thread side of the on-device models. Every heavy library is loaded with dynamic import() so customers who
// never open the AI Experience Centre download none of it, and models are kept alive between demos: switching
// agents re-uses the same loaded model (only the prompt changes), so there is no second download or reload.
import type { InitProgressReport, WebWorkerMLCEngine } from '@mlc-ai/web-llm'
import type { ChatMessage } from './types'
import { CPU_MODEL, KOKORO_MODEL, WHISPER_MODEL } from './capabilities'

export type Progress = { label: string; fraction: number }
export type ProgressFn = (progress: Progress) => void

// ------------------------------------------------------------------ worker RPC

type WorkerReply = { id: number; type: 'progress' | 'token' | 'done' | 'error'; [key: string]: unknown }
class WorkerClient {
  private nextId = 1
  private handlers = new Map<number, (reply: WorkerReply) => void>()
  readonly worker: Worker
  constructor(worker: Worker) {
    this.worker = worker
    worker.onmessage = (event: MessageEvent<WorkerReply>) => this.handlers.get(event.data.id)?.(event.data)
    worker.onerror = event => { for (const handler of this.handlers.values()) handler({ id: 0, type: 'error', message: event.message || 'Worker crashed.' }) }
  }
  call(message: Record<string, unknown>, onEvent?: (reply: WorkerReply) => void, transfer: Transferable[] = []) {
    const id = this.nextId++
    return new Promise<WorkerReply>((resolve, reject) => {
      this.handlers.set(id, reply => {
        if (reply.type === 'done') { this.handlers.delete(id); resolve(reply) } else if (reply.type === 'error') { this.handlers.delete(id); reject(new Error(String(reply.message))) } else onEvent?.(reply)
      })
      this.worker.postMessage({ ...message, id }, transfer)
    })
  }
  post(message: Record<string, unknown>) { this.worker.postMessage({ ...message, id: 0 }) }
}

// Aggregates per-file download progress reported by Transformers.js.
const fileProgress = (label: string, onProgress: ProgressFn) => {
  const files = new Map<string, { loaded: number; total: number }>()
  return (reply: WorkerReply) => {
    if (reply.type !== 'progress') return
    files.set(String(reply.file), { loaded: Number(reply.loaded), total: Number(reply.total) })
    const totals = [...files.values()].reduce((acc, file) => ({ loaded: acc.loaded + file.loaded, total: acc.total + file.total }), { loaded: 0, total: 0 })
    onProgress({ label, fraction: totals.total ? Math.min(1, totals.loaded / totals.total) : 0 })
  }
}

let onnxClient: WorkerClient | null = null
const onnx = () => (onnxClient ??= new WorkerClient(new Worker(new URL('./workers/onnx.worker.ts', import.meta.url), { type: 'module' })))

// ------------------------------------------------------------------ language models

export interface LocalLanguageModel {
  readonly id: string
  generate(messages: ChatMessage[], onToken: (text: string) => void, signal: AbortSignal): Promise<string>
}

let webllm: { modelId: string; engine: Promise<WebWorkerMLCEngine> } | null = null

// Resolve as soon as the signal aborts, even if the engine is stuck mid-computation and never yields again.
// The engine is asked to stop; whatever it produced so far is used.
const untilAborted = (work: Promise<void>, signal: AbortSignal, stop: () => void) => {
  if (signal.aborted) { stop(); return Promise.resolve() }
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => { stop(); resolve() }
    signal.addEventListener('abort', onAbort, { once: true })
    work.then(resolve, error => (signal.aborted ? resolve() : reject(error))).finally(() => signal.removeEventListener('abort', onAbort))
  })
}

// Is a WebLLM model fully downloaded? Reads WebLLM's own Cache Storage directly, so checking does not pull the
// multi-megabyte WebLLM library into the page. Mirrors hasModelInCache: the tensor index plus every shard it lists.
export const isModelCached = async (modelId: string) => {
  try {
    if (!('caches' in self) || !(await caches.has('webllm/model'))) return false
    const cache = await caches.open('webllm/model')
    const base = `https://huggingface.co/mlc-ai/${modelId}/resolve/main/`
    const index = await cache.match(`${base}tensor-cache.json`)
    if (!index) return false
    const { records } = await index.json() as { records?: { dataPath: string }[] }
    if (!records?.length) return false
    const present = await Promise.all(records.map(record => cache.match(new URL(record.dataPath, base).href).then(Boolean)))
    return present.every(Boolean)
  } catch { return false }
}

const loadWebLLM = async (modelId: string, onProgress: ProgressFn): Promise<LocalLanguageModel> => {
  if (!webllm || webllm.modelId !== modelId) {
    const previous = webllm
    webllm = {
      modelId,
      engine: (async () => {
        const { CreateWebWorkerMLCEngine } = await import('@mlc-ai/web-llm')
        if (previous) { try { await (await previous.engine).unload() } catch { /* replaced */ } }
        const worker = new Worker(new URL('./workers/webllm.worker.ts', import.meta.url), { type: 'module' })
        return CreateWebWorkerMLCEngine(worker, modelId, {
          initProgressCallback: (report: InitProgressReport) => {
            const cached = /Loading model from cache|Finish loading/i.test(report.text)
            onProgress({ label: cached ? 'Loading AI model from this device' : 'Downloading AI model (first time only)', fraction: report.progress })
          },
        }, { context_window_size: 4096 })
      })(),
    }
  }
  const pending = webllm
  let engine: WebWorkerMLCEngine
  try {
    engine = await pending.engine
  } catch (error) {
    if (webllm === pending) webllm = null // allow a clean retry after a failed download or GPU error
    throw error
  }
  engine.setInitProgressCallback(report => onProgress({ label: 'Loading AI model', fraction: report.progress }))
  onProgress({ label: 'AI model ready', fraction: 1 })
  return {
    id: modelId,
    async generate(messages, onToken, signal) {
      let text = ''
      const work = (async () => {
        const stream = await engine.chat.completions.create({ messages, stream: true, max_tokens: 90, temperature: 0.4, top_p: 0.9, frequency_penalty: 0.2 })
        for await (const chunk of stream) {
          const delta = chunk.choices[0]?.delta?.content ?? ''
          if (delta && !signal.aborted) { text += delta; onToken(delta) }
          if (signal.aborted) break
        }
      })()
      return untilAborted(work, signal, () => engine.interruptGenerate()).then(() => text)
    },
  }
}

let cpuReady: Promise<void> | null = null
const loadCpuModel = async (onProgress: ProgressFn): Promise<LocalLanguageModel> => {
  cpuReady ??= onnx().call({ type: 'load-llm', model: CPU_MODEL.id, dtype: CPU_MODEL.dtype }, fileProgress('Downloading AI model (first time only)', onProgress)).then(() => undefined)
  try { await cpuReady } catch (error) { cpuReady = null; throw error }
  onProgress({ label: 'AI model ready', fraction: 1 })
  return {
    id: CPU_MODEL.id,
    async generate(messages, onToken, signal) {
      let text = ''
      const work = onnx().call({ type: 'generate', messages, maxTokens: 70 }, event => {
        if (event.type === 'token' && !signal.aborted) { text += String(event.text); onToken(String(event.text)) }
      }).then(reply => { if (!signal.aborted) text = String(reply.text ?? text) })
      return untilAborted(work, signal, () => onnx().post({ type: 'interrupt' })).then(() => text)
    },
  }
}

export const loadLanguageModel = (mode: 'webgpu' | 'cpu', modelId: string, onProgress: ProgressFn) =>
  mode === 'webgpu' ? loadWebLLM(modelId, onProgress) : loadCpuModel(onProgress)

// ------------------------------------------------------------------ Whisper (on-device speech recognition)

let whisperReady: Promise<void> | null = null
export const loadWhisper = async (onProgress: ProgressFn) => {
  whisperReady ??= onnx().call({ type: 'load-whisper', model: WHISPER_MODEL.id }, fileProgress('Downloading speech recognition (first time only)', onProgress)).then(() => undefined)
  try { await whisperReady } catch (error) { whisperReady = null; throw error }
}
export const transcribe = async (audio: Float32Array) => {
  const reply = await onnx().call({ type: 'transcribe', audio }, undefined, [audio.buffer])
  return String(reply.text ?? '').trim()
}

// ------------------------------------------------------------------ Kokoro (optional natural voice)

let kokoroClient: WorkerClient | null = null
let kokoroReady: Promise<void> | null = null
export const loadKokoro = async (onProgress: ProgressFn) => {
  kokoroClient ??= new WorkerClient(new Worker(new URL('./workers/kokoro.worker.ts', import.meta.url), { type: 'module' }))
  kokoroReady ??= kokoroClient.call({ type: 'load', model: KOKORO_MODEL.id, dtype: KOKORO_MODEL.dtype, device: 'wasm' }, fileProgress('Downloading natural voice (first time only)', onProgress)).then(() => undefined)
  try { await kokoroReady } catch (error) { kokoroReady = null; throw error }
}
export const synthesiseKokoro = async (text: string, voice = 'af_heart') => {
  if (!kokoroClient) throw new Error('Natural voice is not loaded.')
  const reply = await kokoroClient.call({ type: 'speak', text, voice })
  return { samples: reply.samples as Float32Array, sampleRate: Number(reply.sampleRate) }
}
