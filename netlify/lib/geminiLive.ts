// Gemini Live prototype (admin only, private): mints short-lived, single-use Live API tokens so the browser can talk
// to Gemini directly without ever seeing GEMINI_API_KEY. The key must belong to a Google AI Studio project on the
// Free Tier (no billing account), so usage cannot cost money: paid-only features fail instead of being charged.

export const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com'
export const LIVE_WS_ENDPOINT = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained'

// Live models with a "Free of charge" free tier (ai.google.dev pricing, checked 2026-12-09).
export const LIVE_MODELS = ['gemini-3.8-live', 'gemini-2.5-flash-native-audio-latest', 'gemini-3.1-flash-live-preview'] as const
export const LIVE_VOICES = ['Puck', 'Kore', 'Charon', 'Aoede', 'Fenrir', 'Leda', 'Orus', 'Zephyr'] as const
export type LiveModel = typeof LIVE_MODELS[number]
export type LiveVoice = typeof LIVE_VOICES[number]

// Hard cap per prototype session, to keep well inside the free-tier daily limits.
export const MAX_SESSION_SECONDS = 60

// A fictional business only. The prompt lives on the server and is locked into the token, so the token cannot be
// reused as a general-purpose chat with Gemini.
export const PROTOTYPE_INSTRUCTION = [
  'You are the phone receptionist for Maple Ridge Plumbing, a fictional plumbing company in Toronto, Canada.',
  'Speak naturally and briefly, like a friendly human receptionist: one or two short sentences per reply.',
  'Hours: Monday to Friday 8 am to 6 pm, Saturday 9 am to 2 pm, closed Sunday. Emergency line is open 24/7.',
  'Services: leak repair, drain cleaning, water heater repair and install, toilet repair. Service call fee is 89 dollars.',
  'You can take a booking: ask for the problem, the preferred day and time, and the caller\'s first name, then confirm.',
  'This is a demo: say bookings are simulated if asked. Never invent prices or facts beyond these.',
  'If someone describes flooding, gas smell or sparks, tell them to call 911 or the gas company first.',
].join(' ')

export type LiveTokenOptions = { model: LiveModel; voice: LiveVoice; now?: Date }

export const parseTokenOptions = (body: unknown): LiveTokenOptions | { error: string } => {
  const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const model = (input.model ?? LIVE_MODELS[0]) as LiveModel
  const voice = (input.voice ?? LIVE_VOICES[0]) as LiveVoice
  if (!LIVE_MODELS.includes(model)) return { error: 'Unsupported model.' }
  if (!LIVE_VOICES.includes(voice)) return { error: 'Unsupported voice.' }
  return { model, voice }
}

// The exact setup the browser must send. The token is locked to it, so the client cannot change model, voice or prompt.
export const buildLiveSetup = ({ model, voice }: LiveTokenOptions) => ({
  model: `models/${model}`,
  generationConfig: {
    responseModalities: ['AUDIO'],
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
  },
  systemInstruction: { parts: [{ text: PROTOTYPE_INSTRUCTION }] },
  inputAudioTranscription: {},
  outputAudioTranscription: {},
})

export const buildTokenRequest = (options: LiveTokenOptions) =>
  tokenRequestFor(buildLiveSetup(options), { newSessionSeconds: 60, expireSeconds: MAX_SESSION_SECONDS + 60, now: options.now })

// Any locked setup: the prototype page and the AI Experience Centre share this. Single use; the token cannot start a
// session after newSessionSeconds, and Google stops accepting messages on it after expireSeconds.
export const tokenRequestFor = (setup: unknown, times: { newSessionSeconds: number; expireSeconds: number; now?: Date }) => {
  const now = times.now ?? new Date()
  const at = (seconds: number) => new Date(now.getTime() + seconds * 1000).toISOString()
  return { uses: 1, newSessionExpireTime: at(times.newSessionSeconds), expireTime: at(times.expireSeconds), bidiGenerateContentSetup: setup }
}

export type MintResult =
  | { ok: true; token: string; endpoint: string; setup: unknown; expiresAt: string }
  | { ok: false; status: number; message: string; quota: boolean }

export const mintTokenFor = async (apiKey: string, request: ReturnType<typeof tokenRequestFor>, fetchImpl: typeof fetch = fetch): Promise<MintResult> => {
  const response = await fetchImpl(`${GEMINI_API_BASE}/v1beta/auth_tokens`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify(request),
  })
  const body = await response.json().catch(() => ({})) as { name?: string; error?: { message?: string; status?: string } }
  if (!response.ok || !body.name) {
    const quota = response.status === 429
    const message = quota
      ? 'The free Gemini quota is used up for now. Try again later.'
      : `Gemini did not issue a session token (${body.error?.status ?? response.status}).`
    return { ok: false, status: quota ? 429 : 502, message, quota }
  }
  return { ok: true, token: body.name, endpoint: LIVE_WS_ENDPOINT, setup: request.bidiGenerateContentSetup, expiresAt: request.newSessionExpireTime }
}

type PrototypeMint =
  | { ok: true; token: string; endpoint: string; setup: unknown; expiresAt: string; maxSessionSeconds: number }
  | { ok: false; status: number; message: string; quota: boolean }

export const mintLiveToken = async (apiKey: string, options: LiveTokenOptions, fetchImpl: typeof fetch = fetch): Promise<PrototypeMint> => {
  const result = await mintTokenFor(apiKey, buildTokenRequest(options), fetchImpl)
  if (result.ok) return { ...(result as Extract<MintResult, { ok: true }>), maxSessionSeconds: MAX_SESSION_SECONDS }
  return result as Extract<MintResult, { ok: false }>
}
