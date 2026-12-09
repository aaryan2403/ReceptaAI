// Runs WebLLM (WebGPU) off the main thread so the countdown, waveform and transcript stay smooth.
import { WebWorkerMLCEngineHandler } from '@mlc-ai/web-llm'

const handler = new WebWorkerMLCEngineHandler()
self.onmessage = (message: MessageEvent) => handler.onmessage(message)
