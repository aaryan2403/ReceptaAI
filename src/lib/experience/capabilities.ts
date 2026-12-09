// Device compatibility checks and engine selection. Everything is decided on the customer's device before any
// model is downloaded, so unsupported devices never start a large download they cannot use.
import type { ExperienceSettings } from './types'

export type DeviceClass = 'desktop' | 'mobile' | 'tablet'

export type DeviceReport = {
  deviceClass: DeviceClass
  browser: string
  secureContext: boolean
  webgpu: { available: boolean; shaderF16: boolean; maxBufferMB: number; reason: string | null }
  speechRecognition: boolean
  speechSynthesis: boolean
  microphone: boolean
  wasm: boolean
  cores: number
  memoryGB: number | null
  storageFreeMB: number | null
}

export type EnginePlan = {
  mode: 'webgpu' | 'cpu' | 'scripted'
  modelId: string | null
  modelLabel: string
  downloadMB: number
  stt: 'browser' | 'whisper' | 'text'
  tts: 'browser' | 'kokoro' | 'none'
  reasons: string[]
}

// Download sizes measured from the published model repositories (MB). Used for honest pre-download notices.
export const MODEL_INFO: Record<string, { label: string; downloadMB: number; f32: string }> = {
  'Qwen2.5-0.5B-Instruct-q4f16_1-MLC': { label: 'Qwen2.5 0.5B (fast)', downloadMB: 290, f32: 'Qwen2.5-0.5B-Instruct-q4f32_1-MLC' },
  'Qwen2.5-1.5B-Instruct-q4f16_1-MLC': { label: 'Qwen2.5 1.5B (best quality)', downloadMB: 880, f32: 'Qwen2.5-1.5B-Instruct-q4f32_1-MLC' },
  'Llama-3.2-1B-Instruct-q4f16_1-MLC': { label: 'Llama 3.2 1B (balanced)', downloadMB: 705, f32: 'Llama-3.2-1B-Instruct-q4f32_1-MLC' },
}
export const CPU_MODEL = { id: 'onnx-community/Qwen2.5-0.5B-Instruct', dtype: 'q4', label: 'Qwen2.5 0.5B (CPU)', downloadMB: 790 }
export const WHISPER_MODEL = { id: 'onnx-community/whisper-tiny.en', downloadMB: 41 }
export const KOKORO_MODEL = { id: 'onnx-community/Kokoro-82M-v1.0-ONNX', dtype: 'q8', downloadMB: 92 }

const detectBrowser = (ua: string) => {
  if (/Edg\//.test(ua)) return 'Edge'
  if (/OPR\//.test(ua)) return 'Opera'
  if (/SamsungBrowser/.test(ua)) return 'Samsung Internet'
  if (/Firefox\//.test(ua)) return 'Firefox'
  if (/CriOS|Chrome\//.test(ua)) return 'Chrome'
  if (/Safari\//.test(ua)) return 'Safari'
  return 'Other'
}

const detectDeviceClass = (): DeviceClass => {
  const ua = navigator.userAgent
  const uaData = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData
  if (/iPad|Tablet/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'tablet'
  if (uaData?.mobile || /Android.+Mobile|iPhone|iPod|Mobile Safari/.test(ua)) return 'mobile'
  if (/Android/.test(ua)) return 'tablet'
  return 'desktop'
}

type GpuLike = { requestAdapter: (options?: { powerPreference?: string }) => Promise<{ features: Set<string>; limits: { maxBufferSize: number; maxStorageBufferBindingSize: number } } | null> }

export const inspectDevice = async (): Promise<DeviceReport> => {
  const gpu = (navigator as Navigator & { gpu?: GpuLike }).gpu
  const webgpu: DeviceReport['webgpu'] = { available: false, shaderF16: false, maxBufferMB: 0, reason: null }
  if (!window.isSecureContext) webgpu.reason = 'Page is not served over HTTPS.'
  else if (!gpu) webgpu.reason = 'This browser does not support WebGPU.'
  else {
    try {
      const adapter = await Promise.race([gpu.requestAdapter({ powerPreference: 'high-performance' }), new Promise<null>(resolve => setTimeout(() => resolve(null), 4000))])
      if (!adapter) webgpu.reason = 'No compatible graphics adapter was found.'
      else {
        webgpu.available = true
        webgpu.shaderF16 = adapter.features.has('shader-f16')
        webgpu.maxBufferMB = Math.round(Math.min(adapter.limits.maxBufferSize, adapter.limits.maxStorageBufferBindingSize) / 1048576)
      }
    } catch (error) {
      webgpu.reason = error instanceof Error ? error.message : 'WebGPU initialisation failed.'
    }
  }
  let storageFreeMB: number | null = null
  try {
    const estimate = await navigator.storage?.estimate?.()
    if (estimate?.quota) storageFreeMB = Math.round(((estimate.quota ?? 0) - (estimate.usage ?? 0)) / 1048576)
  } catch { /* storage estimate is optional */ }
  const w = window as Window & { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }
  return {
    deviceClass: detectDeviceClass(),
    browser: detectBrowser(navigator.userAgent),
    secureContext: window.isSecureContext,
    webgpu,
    speechRecognition: !!(w.SpeechRecognition || w.webkitSpeechRecognition),
    speechSynthesis: 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined',
    microphone: !!navigator.mediaDevices?.getUserMedia,
    wasm: typeof WebAssembly === 'object',
    cores: navigator.hardwareConcurrency || 2,
    memoryGB: (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? null,
    storageFreeMB,
  }
}

export type PlanPreferences = { neuralVoice: boolean; forceText: boolean }

export const planEngine = (device: DeviceReport, settings: ExperienceSettings, prefs: PlanPreferences): EnginePlan => {
  const reasons: string[] = []
  let mode: EnginePlan['mode'] = 'scripted'
  let modelId: string | null = null
  let modelLabel = 'Scripted preview (no AI)'
  let downloadMB = 0
  const small = device.deviceClass !== 'desktop' || (device.memoryGB !== null && device.memoryGB < 8)

  if (device.webgpu.available) {
    const preferred = small ? settings.mobile_model : settings.desktop_model
    let chosen = MODEL_INFO[preferred] ? preferred : 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC'
    // Big models need large GPU buffers; fall back to the small model on constrained GPUs.
    if (MODEL_INFO[chosen].downloadMB > 500 && device.webgpu.maxBufferMB > 0 && device.webgpu.maxBufferMB < 1024) {
      chosen = 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC'
      reasons.push('Your graphics memory is limited, so the faster, smaller model is used.')
    }
    mode = 'webgpu'
    modelId = device.webgpu.shaderF16 ? chosen : MODEL_INFO[chosen].f32
    if (!device.webgpu.shaderF16) reasons.push('Your GPU lacks 16-bit shader support, so a 32-bit build of the model is used.')
    modelLabel = MODEL_INFO[chosen].label
    downloadMB = Math.round(MODEL_INFO[chosen].downloadMB * (device.webgpu.shaderF16 ? 1 : 1.25))
  } else if (settings.allow_cpu_mode && device.wasm && device.deviceClass === 'desktop' && device.cores >= 4 && (device.memoryGB === null || device.memoryGB >= 4)) {
    mode = 'cpu'
    modelId = CPU_MODEL.id
    modelLabel = CPU_MODEL.label
    downloadMB = CPU_MODEL.downloadMB
    reasons.push(`WebGPU is unavailable (${device.webgpu.reason ?? 'unknown reason'}), so the AI runs on your processor. Replies will be slower.`)
  } else {
    reasons.push(device.webgpu.reason ? `On-device AI needs WebGPU: ${device.webgpu.reason}` : 'This device cannot run the on-device AI model.')
  }

  let stt: EnginePlan['stt'] = 'text'
  if (mode !== 'scripted' && !prefs.forceText && device.microphone && device.secureContext) {
    const wantWhisper = settings.stt_preference === 'whisper' || (settings.stt_preference === 'auto' && !device.speechRecognition)
    if (!wantWhisper && device.speechRecognition) stt = 'browser'
    else if (device.wasm && device.deviceClass === 'desktop' || settings.stt_preference === 'whisper') { stt = 'whisper'; downloadMB += WHISPER_MODEL.downloadMB }
    else if (device.speechRecognition) stt = 'browser'
  }
  if (mode !== 'scripted' && stt === 'text') reasons.push('Voice input is unavailable here, so you can type to the agent instead.')

  let tts: EnginePlan['tts'] = device.speechSynthesis ? 'browser' : 'none'
  if (prefs.neuralVoice && settings.allow_neural_voice && mode === 'webgpu' && device.deviceClass === 'desktop') {
    tts = 'kokoro'
    downloadMB += KOKORO_MODEL.downloadMB
  }
  if (tts === 'none') reasons.push('Speech output is unavailable in this browser; replies are shown as text.')
  return { mode, modelId, modelLabel, downloadMB, stt, tts, reasons }
}
