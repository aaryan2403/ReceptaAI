// AI Experience Centre server logic. Kept separate from the function entry points so it can be tested with a
// fake database. Nothing here touches the production receptionist (agents, calls, minutes) or billing tables.
import { createHmac } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ConfigError, PUBLIC_AGENT_COLUMNS, validateAgentInput, validateSettingsInput } from './experienceConfig'
import { json } from './requestAuth'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SETTINGS_COLUMNS = 'session_seconds, daily_sessions_per_user, desktop_model, mobile_model, allow_cpu_mode, allow_neural_voice, stt_preference, fallback_enabled'
const MODES = ['webgpu', 'cpu', 'scripted']
const STT = ['browser', 'whisper', 'text']
const TTS = ['browser', 'kokoro', 'none']
const END_REASONS = ['timeout', 'user', 'error', 'navigation', 'abandoned']

// Anonymous but stable per user, so daily limits work without storing who ran which demo.
export const experienceUserHash = (userId: string, secret: string) =>
  createHmac('sha256', `recepta-experience:${secret}`).update(userId).digest('hex').slice(0, 32)

// Visitors without an account: identified only by their IP address, which is hashed before it is stored, so the
// daily demo limit still applies. Netlify passes the address as context.ip and the x-nf-client-connection-ip header.
export const visitorKey = (request: Request, context: { ip?: string }) => {
  const ip = (context.ip || request.headers.get('x-nf-client-connection-ip') || '').trim()
  return ip && ip.length <= 64 ? `visitor:${ip}` : null
}

const readBody = async (request: Request) => {
  try { return await request.json() } catch { return null }
}
const clampInt = (value: unknown, min: number, max: number) => {
  const number = Math.round(Number(value))
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : min
}
const pick = (value: unknown, allowed: string[]) => (typeof value === 'string' && allowed.includes(value) ? value : null)
const shortText = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/[^\w .:/()-]/g, '').slice(0, max) : null)

const loadSettings = async (db: SupabaseClient) => {
  const result = await db.from('experience_settings').select(SETTINGS_COLUMNS).maybeSingle()
  if (result.error || !result.data) throw new Error('Could not load demo settings.')
  return result.data
}

export const handleCustomerExperience = async (request: Request, db: SupabaseClient, userId: string, secret: string) => {
  const userHash = experienceUserHash(userId, secret)
  if (request.method === 'GET') {
    const [agents, settings, used] = await Promise.all([
      db.from('experience_agents').select(PUBLIC_AGENT_COLUMNS).eq('enabled', true).order('sort_order').order('name'),
      loadSettings(db),
      db.from('experience_sessions').select('id', { count: 'exact', head: true }).eq('user_hash', userHash)
        .gte('started_at', new Date(Date.now() - 86_400_000).toISOString()),
    ])
    if (agents.error) throw new Error('Could not load demo agents.')
    if (used.error) throw new Error('Could not load demo usage.')
    return json(200, { agents: agents.data ?? [], settings, remaining: Math.max(0, settings.daily_sessions_per_user - (used.count ?? 0)) })
  }
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' })
  const body = await readBody(request)
  if (!body || typeof body !== 'object') return json(400, { error: 'Invalid JSON.' })

  if (body.op === 'start') {
    if (typeof body.agentId !== 'string' || !UUID.test(body.agentId)) return json(400, { error: 'Choose a demo agent.' })
    const result = await db.rpc('start_experience_session', {
      p_agent_id: body.agentId, p_user_hash: userHash,
      p_device_class: pick(body.deviceClass, ['desktop', 'mobile', 'tablet']) ?? 'unknown',
      p_browser: shortText(body.browser, 30) ?? '',
    })
    if (result.error) {
      if (/daily_limit/.test(result.error.message)) return json(429, { error: 'You have reached today\'s demo limit. Please try again tomorrow.' })
      if (/agent_unavailable/.test(result.error.message)) return json(404, { error: 'This demo agent is not available right now.' })
      throw new Error('Could not start the demo.')
    }
    const row = Array.isArray(result.data) ? result.data[0] : result.data
    if (!row) throw new Error('Could not start the demo.')
    return json(201, { sessionId: row.id, sessionSeconds: row.session_seconds, remaining: row.remaining })
  }

  if (typeof body.sessionId !== 'string' || !UUID.test(body.sessionId)) return json(400, { error: 'Invalid demo session.' })
  const current = await db.from('experience_sessions').select('id, status, ready_at, started_at, session_seconds')
    .eq('id', body.sessionId).eq('user_hash', userHash).maybeSingle()
  if (current.error) throw new Error('Could not load the demo session.')
  if (!current.data) return json(404, { error: 'Demo session not found.' })
  const session = current.data

  if (body.op === 'ready') {
    if (session.status !== 'loading') return json(409, { error: 'Demo session already started.' })
    const update = await db.from('experience_sessions').update({
      status: 'active', ready_at: new Date().toISOString(),
      mode: pick(body.mode, MODES), model_id: shortText(body.modelId, 80), stt_engine: pick(body.stt, STT),
      tts_engine: pick(body.tts, TTS), load_ms: clampInt(body.loadMs, 0, 3_600_000),
    }).eq('id', session.id).eq('user_hash', userHash)
    if (update.error) throw new Error('Could not update the demo session.')
    return json(200, { ok: true })
  }

  if (body.op === 'end') {
    if (session.status === 'ended' || session.status === 'failed') return json(200, { ok: true })
    const now = Date.now()
    // Duration is measured by the server from the ready time, capped at the configured length plus grace.
    const duration = session.ready_at
      ? Math.min(session.session_seconds + 10, Math.max(0, Math.round((now - Date.parse(session.ready_at)) / 1000)))
      : 0
    const reason = pick(body.reason, END_REASONS) ?? 'user'
    const update = await db.from('experience_sessions').update({
      status: session.ready_at ? 'ended' : 'failed', ended_at: new Date(now).toISOString(), duration_seconds: duration,
      end_reason: reason, error_code: shortText(body.errorCode, 60),
      turns: clampInt(body.turns, 0, 1000), actions_completed: clampInt(body.actions, 0, 1000),
    }).eq('id', session.id).eq('user_hash', userHash)
    if (update.error) throw new Error('Could not end the demo session.')
    return json(200, { ok: true, durationSeconds: duration })
  }
  return json(400, { error: 'Unknown operation.' })
}

type SessionRow = {
  agent_slug: string; status: string; mode: string | null; device_class: string; stt_engine: string | null
  tts_engine: string | null; load_ms: number | null; turns: number; actions_completed: number; end_reason: string | null
  error_code: string | null; started_at: string; duration_seconds: number | null; browser: string | null
}

export const summariseExperienceSessions = (rows: SessionRow[]) => {
  const count = (key: keyof SessionRow) => rows.reduce<Record<string, number>>((acc, row) => {
    const value = String(row[key] ?? 'unknown')
    acc[value] = (acc[value] ?? 0) + 1
    return acc
  }, {})
  const ready = rows.filter(row => row.status === 'ended' || row.status === 'active')
  const avg = (values: number[]) => (values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : 0)
  const byAgent = new Map<string, { slug: string; sessions: number; completed: number; turns: number; actions: number; seconds: number }>()
  for (const row of rows) {
    const entry = byAgent.get(row.agent_slug) ?? { slug: row.agent_slug, sessions: 0, completed: 0, turns: 0, actions: 0, seconds: 0 }
    entry.sessions += 1
    if (row.status === 'ended') entry.completed += 1
    entry.turns += row.turns
    entry.actions += row.actions_completed
    entry.seconds += row.duration_seconds ?? 0
    byAgent.set(row.agent_slug, entry)
  }
  const byDay = rows.reduce<Record<string, number>>((acc, row) => {
    const day = new Date(row.started_at).toISOString().slice(0, 10)
    acc[day] = (acc[day] ?? 0) + 1
    return acc
  }, {})
  return {
    totalSessions: rows.length,
    readySessions: ready.length,
    failedSessions: rows.filter(row => row.status === 'failed').length,
    averageLoadMs: avg(ready.map(row => row.load_ms ?? 0).filter(Boolean)),
    averageDurationSeconds: avg(ready.map(row => row.duration_seconds ?? 0)),
    averageTurns: avg(ready.map(row => row.turns)),
    actionsCompleted: rows.reduce((sum, row) => sum + row.actions_completed, 0),
    byMode: count('mode'), byDevice: count('device_class'), byEndReason: count('end_reason'),
    bySpeech: count('stt_engine'), byVoice: count('tts_engine'), byBrowser: count('browser'), byError: count('error_code'),
    byAgent: [...byAgent.values()].sort((a, b) => b.sessions - a.sessions),
    byDay: Object.entries(byDay).sort(([a], [b]) => a.localeCompare(b)).map(([day, sessions]) => ({ day, sessions })),
  }
}

export const handleAdminExperience = async (request: Request, db: SupabaseClient) => {
  if (request.method === 'GET') {
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString()
    const [agents, settings, sessions] = await Promise.all([
      db.from('experience_agents').select(`${PUBLIC_AGENT_COLUMNS}, created_at, updated_at`).order('sort_order').order('name'),
      loadSettings(db),
      db.from('experience_sessions').select('agent_slug, status, mode, device_class, stt_engine, tts_engine, load_ms, turns, actions_completed, end_reason, error_code, started_at, duration_seconds, browser')
        .gte('started_at', since).order('started_at', { ascending: false }).limit(5000),
    ])
    if (agents.error) throw new Error('Could not load demo agents.')
    if (sessions.error) throw new Error('Could not load demo usage.')
    return json(200, { agents: agents.data ?? [], settings, stats: summariseExperienceSessions((sessions.data ?? []) as SessionRow[]) })
  }
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' })
  const body = await readBody(request)
  if (!body || typeof body !== 'object') return json(400, { error: 'Invalid JSON.' })
  try {
    if (body.op === 'create') {
      const agent = validateAgentInput(body.agent)
      const result = await db.from('experience_agents').insert(agent).select(PUBLIC_AGENT_COLUMNS).single()
      if (result.error) {
        if (result.error.code === '23505') return json(409, { error: 'An agent with that slug already exists.' })
        throw new Error('Could not create the agent.')
      }
      return json(201, { agent: result.data })
    }
    if (body.op === 'update') {
      if (typeof body.id !== 'string' || !UUID.test(body.id)) return json(400, { error: 'Invalid agent.' })
      const agent = validateAgentInput(body.agent)
      const result = await db.from('experience_agents').update(agent).eq('id', body.id).select(PUBLIC_AGENT_COLUMNS).maybeSingle()
      if (result.error) {
        if (result.error.code === '23505') return json(409, { error: 'An agent with that slug already exists.' })
        throw new Error('Could not save the agent.')
      }
      if (!result.data) return json(404, { error: 'Agent not found.' })
      return json(200, { agent: result.data })
    }
    if (body.op === 'toggle') {
      if (typeof body.id !== 'string' || !UUID.test(body.id) || typeof body.enabled !== 'boolean') return json(400, { error: 'Invalid agent.' })
      const result = await db.from('experience_agents').update({ enabled: body.enabled }).eq('id', body.id).select('id, enabled').maybeSingle()
      if (result.error) throw new Error('Could not update the agent.')
      if (!result.data) return json(404, { error: 'Agent not found.' })
      return json(200, { agent: result.data })
    }
    if (body.op === 'settings') {
      const settings = validateSettingsInput(body.settings)
      const result = await db.from('experience_settings').update(settings).eq('id', true).select(SETTINGS_COLUMNS).single()
      if (result.error) throw new Error('Could not save settings.')
      return json(200, { settings: result.data })
    }
  } catch (error) {
    if (error instanceof ConfigError) return json(400, { error: error.message })
    throw error
  }
  return json(400, { error: 'Unknown operation.' })
}
