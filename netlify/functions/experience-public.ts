import { createClient } from '@supabase/supabase-js'
import { json } from '../lib/requestAuth'
import { handleCustomerExperience, sameOrigin, visitorKey } from '../lib/experienceApi'

// Public AI Experience Centre (no account needed): the same demo agents, settings and 60-second sessions as the
// customer dashboard. Visitors are counted by a hashed IP address for the daily limit; the raw address is never
// stored. Voice runs directly between the visitor's browser and Gemini Live with a single-use token minted here; this
// endpoint never sees audio or transcripts, and GEMINI_API_KEY never leaves the server.
export default async (request: Request, context: { ip?: string } = {}) => {
  // On by default with the Gemini Live engine. Set EXPERIENCE_PUBLIC_ENABLED=false in Netlify to pause it instantly.
  if (process.env.EXPERIENCE_PUBLIC_ENABLED === 'false') return json(503, { error: 'The AI Experience Centre is temporarily unavailable.' })
  // Starts must come from this site's own pages (browsers always send Origin on POST). Not a security boundary on
  // its own; the per-visitor and global caps are.
  if (request.method === 'POST' && !sameOrigin(request)) return json(403, { error: 'Please start the demo from the Recepta website.' })
  try {
    const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env
    if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) throw new Error('Server configuration is missing.')
    const visitor = visitorKey(request, context)
    if (!visitor) return json(400, { error: 'Could not identify this browser. Please try again.' })
    const db = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
    const secret = process.env.EXPERIENCE_HASH_SECRET || SUPABASE_SECRET_KEY
    return await handleCustomerExperience(request, db, visitor, secret, { apiKey: process.env.GEMINI_API_KEY?.trim() })
  } catch (error) {
    console.error('experience-public', error instanceof Error ? error.message : error)
    return json(500, { error: 'Could not load the AI Experience Centre. Please try again.' })
  }
}
