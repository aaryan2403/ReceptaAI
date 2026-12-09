import { json, requestAuth } from '../lib/requestAuth'
import { handleAdminExperience } from '../lib/experienceApi'

// Admin controls for AI Experience Centre demo agents, settings and anonymised usage statistics.
export default async (request: Request) => {
  try {
    const auth = await requestAuth(request, true)
    if ('response' in auth) return auth.response
    return await handleAdminExperience(request, auth.db)
  } catch (error) {
    console.error('admin-experience', error instanceof Error ? error.message : error)
    return json(500, { error: error instanceof Error ? error.message : 'Could not manage demo agents.' })
  }
}
