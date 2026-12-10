import { json, requestAuth } from '../lib/requestAuth'
import { mintLiveToken, parseTokenOptions } from '../lib/geminiLive'

// Private Gemini Live prototype: admin only. Returns a single-use token that expires in a minute if unused.
export default async (request: Request) => {
  try {
    if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' })
    const auth = await requestAuth(request, true)
    if ('response' in auth) return auth.response
    const apiKey = process.env.GEMINI_API_KEY?.trim()
    if (!apiKey) return json(503, { error: 'GEMINI_API_KEY is not set on the server.' })
    const options = parseTokenOptions(await request.json().catch(() => ({})))
    if ('error' in options) return json(400, { error: options.error })
    const result = await mintLiveToken(apiKey, options)
    if (result.ok === false) return json(result.status, { error: result.message })
    if (result.ok !== true) throw new Error('unreachable')
    return json(200, { token: result.token, endpoint: result.endpoint, setup: result.setup, maxSessionSeconds: result.maxSessionSeconds, expiresAt: result.expiresAt })
  } catch (error) {
    console.error('gemini-live-token', error instanceof Error ? error.message : error)
    return json(500, { error: 'Could not start a Gemini Live session.' })
  }
}
