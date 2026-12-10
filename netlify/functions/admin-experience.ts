import { json, requestAuth } from '../lib/requestAuth'
import { experienceUserHash, handleAdminExperience } from '../lib/experienceApi'

// Admin controls for AI Experience Centre demo agents, settings and anonymised usage statistics.
export default async (request: Request) => {
  try {
    const auth = await requestAuth(request, true)
    if ('response' in auth) return auth.response
    const secret = process.env.EXPERIENCE_HASH_SECRET || process.env.SUPABASE_SECRET_KEY || ''
    return await handleAdminExperience(request, auth.db, { apiKey: process.env.GEMINI_API_KEY?.trim() }, experienceUserHash(auth.user.id, secret))
  } catch (error) {
    console.error('admin-experience', error instanceof Error ? error.message : error)
    return json(500, { error: error instanceof Error ? error.message : 'Could not manage demo agents.' })
  }
}
