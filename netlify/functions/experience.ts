import { json, requestAuth } from '../lib/requestAuth'
import { handleCustomerExperience } from '../lib/experienceApi'

// Customer AI Experience Centre: lists enabled demo agents and records anonymised session lifecycle.
// Voice runs directly between the customer's browser and Gemini Live with a single-use token minted here; this
// endpoint never sees audio or transcripts, and GEMINI_API_KEY never leaves the server.
export default async (request: Request) => {
  try {
    const auth = await requestAuth(request)
    if ('response' in auth) return auth.response
    const secret = process.env.EXPERIENCE_HASH_SECRET || process.env.SUPABASE_SECRET_KEY || ''
    return await handleCustomerExperience(request, auth.db, auth.user.id, secret, { apiKey: process.env.GEMINI_API_KEY?.trim() })
  } catch (error) {
    console.error('experience', error instanceof Error ? error.message : error)
    return json(500, { error: error instanceof Error ? error.message : 'Could not load the AI Experience Centre.' })
  }
}
