import { createClient } from '@supabase/supabase-js'
import { json } from '../lib/requestAuth'
import { handleCustomerExperience, visitorKey } from '../lib/experienceApi'

// Public AI Experience Centre (no account needed): the same demo agents, settings and 60-second sessions as the
// customer dashboard. Visitors are counted by a hashed IP address for the daily limit; the raw address is never
// stored. Voice and language processing run in the visitor's browser; this endpoint never sees audio or transcripts.
export default async (request: Request, context: { ip?: string } = {}) => {
  // Off unless explicitly enabled: the public demo is paused until the replacement voice engine is approved.
  if (process.env.EXPERIENCE_PUBLIC_ENABLED !== 'true') return json(503, { error: 'The AI Experience Centre is temporarily unavailable.' })
  try {
    const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env
    if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) throw new Error('Server configuration is missing.')
    const visitor = visitorKey(request, context)
    if (!visitor) return json(400, { error: 'Could not identify this browser. Please try again.' })
    const db = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
    const secret = process.env.EXPERIENCE_HASH_SECRET || SUPABASE_SECRET_KEY
    return await handleCustomerExperience(request, db, visitor, secret)
  } catch (error) {
    console.error('experience-public', error instanceof Error ? error.message : error)
    return json(500, { error: 'Could not load the AI Experience Centre. Please try again.' })
  }
}
