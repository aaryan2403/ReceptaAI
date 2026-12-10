// AI Experience Centre server logic. Kept separate from the function entry points so it can be tested with a
// fake database. Nothing here touches the production receptionist (agents, calls, minutes) or billing tables.
import { createHmac } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ConfigError, PUBLIC_AGENT_COLUMNS, validateAgentInput, validateSettingsInput } from './experienceConfig'
import { agentTokenRequest, type LiveAgent, type LiveSettings } from './experienceLive'
import { mintTokenFor, type MintResult } from './geminiLive'
import { json } from './requestAuth'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SETTINGS_COLUMNS = 'session_seconds, daily_sessions_per_user, live_model, live_voice, live_max_concurrent, live_daily_cap, live_visitor_burst'
const STT = ['gemini', 'text']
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

export const sameOrigin = (request: Request) => {
  const origin = request.headers.get('origin')
  if (!origin) return false
  try {
    const host = new URL(origin).host
    return host === new URL(request.url).host || host === request.headers.get('x-forwarded-host')
  } catch { return false }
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

export type LiveOptions = { apiKey: string | undefined; fetchImpl?: typeof fetch }

// Plain-language reasons for every refusal. None of them is a fallback to another (paid) service.
const START_REFUSALS: Record<string, [number, string]> = {
  agent_unavailable: [404, 'This demo agent is not available right now.'],
  daily_limit: [429, 'You have reached today\'s demo limit. Please try again tomorrow.'],
  visitor_busy: [429, 'You already have a demo running. Close it before starting another one.'],
  visitor_burst: [429, 'You have started several demos in a row. Please wait a few minutes and try again.'],
  live_busy: [503, 'All of our free demo lines are busy right now. Please try again in a minute.'],
  live_daily_cap: [503, 'Our free demo line has reached today\'s limit. Please come back tomorrow, or book a call with our team.'],
}
export const QUOTA_MESSAGE = 'Our free demo line has reached its limit for now. Please come back later, or book a call with our team.'

type StartInput = { agentId: string | null; userHash: string; adminTest: boolean; deviceClass: string; browser: string; draft?: LiveAgent }

// Reserve a slot atomically (caps, limits), then mint a single-use Gemini token locked to this agent's setup.
const startLiveSession = async (db: SupabaseClient, live: LiveOptions, input: StartInput) => {
  const result = await db.rpc('start_experience_live_session', {
    p_agent_id: input.agentId, p_user_hash: input.userHash, p_device_class: input.deviceClass, p_browser: input.browser,
    p_admin_test: input.adminTest,
  })
  if (result.error) {
    const code = Object.keys(START_REFUSALS).find(key => result.error.message.includes(key))
    if (code) { const [status, error] = START_REFUSALS[code]; return json(status, { error, code }) }
    throw new Error('Could not start the demo.')
  }
  const row = Array.isArray(result.data) ? result.data[0] : result.data
  if (!row) throw new Error('Could not start the demo.')
  const [agent, settings] = await Promise.all([
    input.draft ? Promise.resolve({ data: input.draft, error: null })
      : db.from('experience_agents').select(PUBLIC_AGENT_COLUMNS).eq('id', input.agentId).maybeSingle(),
    loadSettings(db),
  ])
  if (agent.error || !agent.data) throw new Error('Could not load the demo agent.')
  const minted = await mintTokenFor(live.apiKey!, agentTokenRequest(agent.data as unknown as LiveAgent, settings as LiveSettings), live.fetchImpl)
  if (!minted.ok) {
    const failed = minted as Extract<MintResult, { ok: false }>
    await db.from('experience_sessions').update({ status: 'failed', ended_at: new Date().toISOString(), end_reason: 'error', error_code: failed.quota ? 'quota' : 'token_failed' }).eq('id', row.id)
    return json(failed.quota ? 503 : 502, failed.quota
      ? { error: QUOTA_MESSAGE, code: 'quota' }
      : { error: 'The live demo could not connect right now. Please try again in a minute.', code: 'token_failed' })
  }
  const issued = minted as Extract<MintResult, { ok: true }>
  return json(201, {
    sessionId: row.id, sessionSeconds: row.session_seconds, remaining: row.remaining,
    live: { token: issued.token, endpoint: issued.endpoint, setup: issued.setup },
  })
}

export const handleCustomerExperience = async (request: Request, db: SupabaseClient, userId: string, secret: string, live: LiveOptions) => {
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
    if (!live.apiKey) return json(503, { error: 'The live demo is not available right now. Please try again later.' })
    return startLiveSession(db, live, {
      agentId: body.agentId, userHash, adminTest: false,
      deviceClass: pick(body.deviceClass, ['desktop', 'mobile', 'tablet']) ?? 'unknown', browser: shortText(body.browser, 30) ?? '',
    })
  }

  if (typeof body.sessionId !== 'string' || !UUID.test(body.sessionId)) return json(400, { error: 'Invalid demo session.' })
  const current = await db.from('experience_sessions').select('id, status, ready_at, started_at, session_seconds')
    .eq('id', body.sessionId).eq('user_hash', userHash).maybeSingle()
  if (current.error) throw new Error('Could not load the demo session.')
  if (!current.data) return json(404, { error: 'Demo session not found.' })
  const session = current.data

  if (body.op === 'ready') {
    if (session.status !== 'loading') return json(409, { error: 'Demo session already started.' })
    // Mode, model and voice were recorded by the server at start; the browser only reports its startup time.
    const update = await db.from('experience_sessions').update({
      status: 'active', ready_at: new Date().toISOString(),
      stt_engine: pick(body.stt, STT) ?? 'gemini', load_ms: clampInt(body.loadMs, 0, 3_600_000),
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
      reply_latency_ms: body.replyLatencyMs === undefined || body.replyLatencyMs === null ? null : clampInt(body.replyLatencyMs, 0, 600_000),
    }).eq('id', session.id).eq('user_hash', userHash)
    if (update.error) throw new Error('Could not end the demo session.')
    return json(200, { ok: true, durationSeconds: duration })
  }
  return json(400, { error: 'Unknown operation.' })
}

type SessionRow = {
  agent_slug: string; status: string; mode: string | null; device_class: string; stt_engine: string | null
  tts_engine: string | null; load_ms: number | null; reply_latency_ms?: number | null; turns: number; actions_completed: number; end_reason: string | null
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
    // Middle value of each demo's median reply time: robust to one slow network.
    medianReplyLatencyMs: (() => {
      const values = rows.map(row => row.reply_latency_ms).filter((v): v is number => typeof v === 'number').sort((a, b) => a - b)
      return values.length ? values[Math.floor(values.length / 2)] : 0
    })(),
    averageDurationSeconds: avg(ready.map(row => row.duration_seconds ?? 0)),
    averageTurns: avg(ready.map(row => row.turns)),
    actionsCompleted: rows.reduce((sum, row) => sum + row.actions_completed, 0),
    byMode: count('mode'), byDevice: count('device_class'), byEndReason: count('end_reason'),
    bySpeech: count('stt_engine'), byVoice: count('tts_engine'), byBrowser: count('browser'), byError: count('error_code'),
    byAgent: [...byAgent.values()].sort((a, b) => b.sessions - a.sessions),
    byDay: Object.entries(byDay).sort(([a], [b]) => a.localeCompare(b)).map(([day, sessions]) => ({ day, sessions })),
  }
}

export const handleAdminExperience = async (request: Request, db: SupabaseClient, live: LiveOptions = { apiKey: undefined }, adminHash = '0'.repeat(32)) => {
  if (request.method === 'GET') {
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString()
    const [agents, settings, sessions] = await Promise.all([
      db.from('experience_agents').select(`${PUBLIC_AGENT_COLUMNS}, created_at, updated_at`).order('sort_order').order('name'),
      loadSettings(db),
      db.from('experience_sessions').select('agent_slug, status, mode, device_class, stt_engine, tts_engine, load_ms, reply_latency_ms, turns, actions_completed, end_reason, error_code, started_at, duration_seconds, browser')
        .eq('admin_test', false).gte('started_at', since).order('started_at', { ascending: false }).limit(5000),
    ])
    if (agents.error) throw new Error('Could not load demo agents.')
    if (sessions.error) throw new Error('Could not load demo usage.')
    return json(200, { agents: agents.data ?? [], settings, stats: summariseExperienceSessions((sessions.data ?? []) as SessionRow[]) })
  }
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' })
  const body = await readBody(request)
  if (!body || typeof body !== 'object') return json(400, { error: 'Invalid JSON.' })
  try {
    // Admin "Test" runs the same live engine; it counts against the global caps (Google's quota is shared) but is
    // left out of usage statistics. A draft lets admins hear unsaved changes.
    if (body.op === 'test') {
      if (!live.apiKey) return json(503, { error: 'GEMINI_API_KEY is not set on the server.' })
      const agentId = typeof body.agentId === 'string' && UUID.test(body.agentId) ? body.agentId : null
      const draft = body.agent ? validateAgentInput(body.agent) as unknown as LiveAgent : undefined
      if (!agentId && !draft) return json(400, { error: 'Choose an agent to test.' })
      return await startLiveSession(db, live, { agentId: draft ? null : agentId, userHash: adminHash, adminTest: true, deviceClass: 'unknown', browser: 'admin', draft })
    }
    if (body.op === 'test-end') {
      if (typeof body.sessionId !== 'string' || !UUID.test(body.sessionId)) return json(400, { error: 'Invalid demo session.' })
      await db.from('experience_sessions').update({ status: 'ended', ended_at: new Date().toISOString(), end_reason: 'user' })
        .eq('id', body.sessionId).eq('admin_test', true).in('status', ['loading', 'active'])
      return json(200, { ok: true })
    }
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
