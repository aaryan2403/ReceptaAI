import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { build } from 'esbuild'

// Real handler logic + real migrations (PGlite) behind a small supabase-js shaped shim.
let pg, api
const seed = JSON.parse(await readFile('supabase/seed/experience-agents.json', 'utf8'))

const fakeDb = {
  from(table) {
    let action = 'select', columns = '*', values, single = false, head = false, countMode = null
    const where = [], params = [], order = []
    let limit = null
    const add = (sql, value) => { params.push(value); where.push(sql.replace('?', '$' + params.length)) }
    const run = async () => {
      try {
        const clause = where.length ? ' where ' + where.join(' and ') : ''
        let sql
        if (action === 'insert') {
          const keys = Object.keys(values)
          const base = params.length
          sql = `insert into ${table} (${keys.join(',')}) values (${keys.map((_, i) => '$' + (base + i + 1)).join(',')}) returning ${columns}`
          params.push(...keys.map(key => typeof values[key] === 'object' && values[key] !== null ? JSON.stringify(values[key]) : values[key]))
        } else if (action === 'update') {
          const keys = Object.keys(values)
          const sets = keys.map(key => { params.push(typeof values[key] === 'object' && values[key] !== null ? JSON.stringify(values[key]) : values[key]); return `${key} = $${params.length}` })
          sql = `update ${table} set ${sets.join(',')}${clause} returning ${columns}`
        } else {
          sql = `select ${columns} from ${table}${clause}${order.length ? ' order by ' + order.join(',') : ''}${limit ? ' limit ' + limit : ''}`
        }
        const rows = (await pg.query(sql, params)).rows
        if (head) return { data: null, count: rows.length, error: null }
        return { data: single ? rows[0] ?? null : rows, count: countMode ? rows.length : null, error: null }
      } catch (error) { return { data: null, error: { message: error.message, code: error.code } } }
    }
    const q = {
      select: (cols = '*', opts = {}) => { columns = cols; head = !!opts.head; countMode = opts.count; return q },
      insert: value => { action = 'insert'; values = value; return q },
      update: value => { action = 'update'; values = value; return q },
      eq: (key, value) => { add(`${key} = ?`, value); return q },
      gte: (key, value) => { add(`${key} >= ?`, value); return q },
      in: (key, list) => { params.push(list); where.push(`${key} = any($${params.length})`); return q },
      order: (key, opts = {}) => { order.push(`${key} ${opts.ascending === false ? 'desc' : 'asc'}`); return q },
      limit: n => { limit = n; return q },
      single: () => { single = true; return run() },
      maybeSingle: () => { single = true; return run() },
      then: (resolve, reject) => run().then(resolve, reject),
    }
    return q
  },
  async rpc(name, args) {
    try {
      const keys = Object.keys(args)
      const rows = (await pg.query(`select * from ${name}(${keys.map((key, i) => `${key} => $${i + 1}`).join(',')})`, keys.map(key => args[key]))).rows
      return { data: rows, error: null }
    } catch (error) { return { data: null, error: { message: error.message } } }
  },
}

// Google's token endpoint is faked: no network, and every minted setup is kept for inspection.
const minted = []
let googleStatus = 200
const fakeGoogle = async (url, init) => {
  minted.push({ url, key: init.headers['x-goog-api-key'], body: JSON.parse(init.body) })
  if (googleStatus !== 200) return new Response(JSON.stringify({ error: { status: 'RESOURCE_EXHAUSTED' } }), { status: googleStatus })
  return new Response(JSON.stringify({ name: `auth_tokens/t${minted.length}` }), { status: 200 })
}
const live = { apiKey: 'test-gemini-key', fetchImpl: fakeGoogle }
const req = (method, body) => new Request('https://recepta.test/x', { method, body: body ? JSON.stringify(body) : undefined, headers: { 'content-type': 'application/json' } })
const customer = async (method, body, user = 'user-1') => {
  const response = await api.handleCustomerExperience(req(method, body), fakeDb, user, 'test-secret', live)
  return { status: response.status, body: await response.json() }
}
const admin = async (method, body) => {
  const response = await api.handleAdminExperience(req(method, body), fakeDb, live, 'a'.repeat(32))
  return { status: response.status, body: await response.json() }
}
const settings = (overrides = {}) => ({ daily_sessions_per_user: 20, live_model: 'gemini-3.8-live', live_voice: 'Puck', live_max_concurrent: 3, live_daily_cap: 300, live_visitor_burst: 3, ...overrides })
const end = (sessionId, user) => customer('POST', { op: 'end', sessionId, reason: 'user' }, user)

test.before(async () => {
  pg = new PGlite()
  await pg.exec(`create role anon;create role authenticated;create role service_role bypassrls;`)
  for (const file of ['20261209180000_ai_experience_centre.sql', '20261209180100_seed_experience_agents.sql', '20261210090000_experience_gemini_live.sql']) {
    await pg.exec(await readFile(`supabase/migrations/${file}`, 'utf8'))
  }
  const result = await build({ entryPoints: ['netlify/lib/experienceApi.ts'], bundle: true, platform: 'node', format: 'esm', write: false })
  api = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'))
})
test.beforeEach(async () => { await pg.exec('delete from experience_sessions'); googleStatus = 200 })

test('customers see enabled agents, live settings and their remaining sessions', async () => {
  const { status, body } = await customer('GET')
  assert.equal(status, 200)
  assert.equal(body.agents.length, 18)
  assert.equal(body.settings.live_model, 'gemini-3.8-live')
  assert.equal(body.settings.live_voice, 'Puck')
  assert.equal(body.remaining, 20)
  assert.equal(body.agents[0].created_at, undefined)
})

test('start mints a single-use token locked to the agent, without exposing the API key', async () => {
  const agents = (await customer('GET')).body.agents
  const plumbing = agents.find(a => a.slug === 'plumbing')
  const started = await customer('POST', { op: 'start', agentId: plumbing.id, deviceClass: 'mobile', browser: 'Safari <script>' })
  assert.equal(started.status, 201)
  assert.equal(started.body.sessionSeconds, 60)
  assert.match(started.body.live.token, /^auth_tokens\//)
  assert.match(started.body.live.endpoint, /^wss:\/\/generativelanguage\.googleapis\.com\/.*Constrained$/)
  assert.ok(!JSON.stringify(started.body).includes('test-gemini-key'))
  const sent = minted.at(-1)
  assert.equal(sent.key, 'test-gemini-key')
  assert.equal(sent.body.uses, 1)
  const setup = sent.body.bidiGenerateContentSetup
  assert.equal(setup.model, 'models/gemini-3.8-live')
  assert.equal(setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Puck')
  assert.deepEqual(setup, started.body.live.setup)
  // Personality, knowledge and guardrails are in the locked prompt; actions are functions.
  const prompt = setup.systemInstruction.parts[0].text
  assert.match(prompt, /Recepta Plumbing/)
  assert.match(prompt, new RegExp(plumbing.personality.slice(0, 20)))
  assert.match(prompt, /Drain cleaning: \$189/)
  assert.match(prompt, /gas/i)
  assert.deepEqual(setup.tools[0].functionDeclarations.map(f => f.name), plumbing.actions.map(a => a.id))
  // Token stops working 75 s after issue and cannot be used to start after 15 s.
  const issued = Date.parse(sent.body.newSessionExpireTime) - 15_000
  assert.ok(Math.abs(Date.parse(sent.body.expireTime) - issued - 75_000) < 1000)
  const row = (await pg.query('select * from experience_sessions where id = $1', [started.body.sessionId])).rows[0]
  assert.deepEqual([row.mode, row.model_id, row.stt_engine, row.tts_engine, row.browser, row.session_seconds], ['live', 'gemini-3.8-live', 'gemini', 'gemini', 'Safari script', 60])
  assert.ok(!JSON.stringify(row).includes('user-1'))
})

test('lifecycle records startup time, reply latency and server-measured duration', async () => {
  const agents = (await customer('GET')).body.agents
  const started = await customer('POST', { op: 'start', agentId: agents[0].id })
  assert.equal((await customer('POST', { op: 'ready', sessionId: started.body.sessionId, stt: 'gemini', loadMs: 1400 })).status, 200)
  assert.equal((await customer('POST', { op: 'ready', sessionId: started.body.sessionId })).status, 409)
  assert.equal((await customer('POST', { op: 'end', sessionId: started.body.sessionId }, 'user-2')).status, 404)
  const ended = await customer('POST', { op: 'end', sessionId: started.body.sessionId, reason: 'timeout', turns: 6, actions: 1, errorCode: null, replyLatencyMs: 820 })
  assert.equal(ended.status, 200)
  const row = (await pg.query('select * from experience_sessions where id = $1', [started.body.sessionId])).rows[0]
  assert.deepEqual([row.status, row.load_ms, row.reply_latency_ms, row.turns, row.actions_completed], ['ended', 1400, 820, 6, 1])
  assert.ok(row.duration_seconds >= 0 && row.duration_seconds <= 70)
  assert.equal((await end(started.body.sessionId)).status, 200)
  const overview = await admin('GET')
  assert.equal(overview.body.stats.medianReplyLatencyMs, 820)
  assert.equal(overview.body.stats.byMode.live, 1)
})

test('a visitor runs one demo at a time, within a 10-minute burst and a daily limit', async () => {
  const agents = (await customer('GET', null, 'user-3')).body.agents
  const first = await customer('POST', { op: 'start', agentId: agents[1].id }, 'user-3')
  assert.equal(first.status, 201)
  const second = await customer('POST', { op: 'start', agentId: agents[1].id }, 'user-3')
  assert.deepEqual([second.status, second.body.code], [429, 'visitor_busy'])
  await end(first.body.sessionId, 'user-3')
  for (let i = 0; i < 2; i++) await end((await customer('POST', { op: 'start', agentId: agents[1].id }, 'user-3')).body.sessionId, 'user-3')
  const burst = await customer('POST', { op: 'start', agentId: agents[1].id }, 'user-3')
  assert.deepEqual([burst.status, burst.body.code], [429, 'visitor_burst'])
  await pg.exec(`update experience_sessions set started_at = now() - interval '1 hour'`)
  await admin('POST', { op: 'settings', settings: settings({ daily_sessions_per_user: 3 }) })
  const daily = await customer('POST', { op: 'start', agentId: agents[1].id }, 'user-3')
  assert.deepEqual([daily.status, daily.body.code], [429, 'daily_limit'])
  assert.equal((await customer('GET', null, 'user-3')).body.remaining, 0)
  await admin('POST', { op: 'settings', settings: settings() })
})

test('global concurrency cap: only N demos run at once, and a slot frees when one ends', async () => {
  await admin('POST', { op: 'settings', settings: settings({ live_max_concurrent: 2 }) })
  const agents = (await customer('GET')).body.agents
  const a = await customer('POST', { op: 'start', agentId: agents[0].id }, 'v-a')
  const b = await customer('POST', { op: 'start', agentId: agents[0].id }, 'v-b')
  const c = await customer('POST', { op: 'start', agentId: agents[0].id }, 'v-c')
  assert.deepEqual([a.status, b.status, c.status, c.body.code], [201, 201, 503, 'live_busy'])
  assert.match(c.body.error, /busy/)
  await end(a.body.sessionId, 'v-a')
  assert.equal((await customer('POST', { op: 'start', agentId: agents[0].id }, 'v-c')).status, 201)
  // A session that never reported an end stops counting after two minutes.
  await pg.exec(`update experience_sessions set started_at = now() - interval '3 minutes'`)
  assert.equal((await customer('POST', { op: 'start', agentId: agents[0].id }, 'v-d')).status, 201)
  await admin('POST', { op: 'settings', settings: settings() })
})

test('parallel starts cannot exceed the concurrency cap (atomic)', async () => {
  await admin('POST', { op: 'settings', settings: settings({ live_max_concurrent: 3 }) })
  const agents = (await customer('GET')).body.agents
  const results = await Promise.all(Array.from({ length: 8 }, (_, i) => customer('POST', { op: 'start', agentId: agents[0].id }, `par-${i}`)))
  assert.equal(results.filter(r => r.status === 201).length, 3)
  assert.equal(results.filter(r => r.body.code === 'live_busy').length, 5)
})

test('global daily cap shows a friendly message, and a Google quota refusal is never retried elsewhere', async () => {
  await admin('POST', { op: 'settings', settings: settings({ live_daily_cap: 2 }) })
  const agents = (await customer('GET')).body.agents
  await end((await customer('POST', { op: 'start', agentId: agents[0].id }, 'd-1')).body.sessionId, 'd-1')
  await end((await customer('POST', { op: 'start', agentId: agents[0].id }, 'd-2')).body.sessionId, 'd-2')
  const capped = await customer('POST', { op: 'start', agentId: agents[0].id }, 'd-3')
  assert.deepEqual([capped.status, capped.body.code], [503, 'live_daily_cap'])
  assert.match(capped.body.error, /come back tomorrow/)
  await admin('POST', { op: 'settings', settings: settings() })
  googleStatus = 429
  const before = minted.length
  const quota = await customer('POST', { op: 'start', agentId: agents[0].id }, 'd-4')
  assert.deepEqual([quota.status, quota.body.code], [503, 'quota'])
  assert.match(quota.body.error, /free demo line/)
  assert.equal(minted.length, before + 1) // one attempt, no fallback
  const row = (await pg.query(`select status, error_code from experience_sessions order by started_at desc limit 1`)).rows[0]
  assert.deepEqual([row.status, row.error_code], ['failed', 'quota'])
})

test('no API key: demos are refused instead of using anything else', async () => {
  const agents = (await customer('GET')).body.agents
  const response = await api.handleCustomerExperience(req('POST', { op: 'start', agentId: agents[0].id }), fakeDb, 'nokey', 'test-secret', { apiKey: undefined })
  assert.equal(response.status, 503)
})

test('disabled agents cannot be started by visitors; admins can test them and unsaved drafts', async () => {
  const agents = (await customer('GET')).body.agents
  await admin('POST', { op: 'toggle', id: agents[2].id, enabled: false })
  assert.equal((await customer('GET', null, 'user-4')).body.agents.length, 17)
  assert.equal((await customer('POST', { op: 'start', agentId: agents[2].id }, 'user-4')).status, 404)
  const test1 = await admin('POST', { op: 'test', agentId: agents[2].id })
  assert.equal(test1.status, 201)
  assert.equal((await admin('POST', { op: 'test-end', sessionId: test1.body.sessionId })).status, 200)
  const draft = await admin('POST', { op: 'test', agent: { ...seed[0], slug: 'draft-x', name: 'Draft Plumbing' } })
  assert.equal(draft.status, 201)
  assert.match(draft.body.live.setup.systemInstruction.parts[0].text, /Draft Plumbing/)
  await admin('POST', { op: 'test-end', sessionId: draft.body.sessionId })
  // Admin tests are excluded from usage statistics.
  assert.equal((await admin('GET')).body.stats.totalSessions, 0)
  await admin('POST', { op: 'toggle', id: agents[2].id, enabled: true })
})

test('admin can create, edit and validate agents and live settings', async () => {
  const draft = { ...seed[0], slug: 'pet-grooming', name: 'Recepta Pet Grooming', industry: 'Pet Care', icon: 'paw-print' }
  const created = await admin('POST', { op: 'create', agent: draft })
  assert.equal(created.status, 201)
  assert.equal((await admin('POST', { op: 'create', agent: draft })).status, 409)
  assert.equal((await admin('POST', { op: 'update', id: created.body.agent.id, agent: { ...draft, greeting: '' } })).status, 400)
  const edited = await admin('POST', { op: 'update', id: created.body.agent.id, agent: { ...draft, greeting: 'Woof! Recepta Pet Grooming here.', personality: 'Playful' } })
  assert.equal(edited.body.agent.greeting, 'Woof! Recepta Pet Grooming here.')
  assert.equal((await admin('POST', { op: 'settings', settings: settings({ live_model: 'gemini-3.1-pro-preview' }) })).status, 400)
  assert.equal((await admin('POST', { op: 'settings', settings: settings({ live_voice: 'Robot' }) })).status, 400)
  assert.equal((await admin('POST', { op: 'settings', settings: settings({ live_max_concurrent: 0 }) })).status, 400)
  const saved = await admin('POST', { op: 'settings', settings: settings({ live_voice: 'Kore' }) })
  assert.equal(saved.body.settings.live_voice, 'Kore')
  assert.equal(saved.body.settings.session_seconds, 60)
  await admin('POST', { op: 'settings', settings: settings() })
  assert.equal((await admin('GET')).body.agents.length, 19)
})

test('rejects malformed requests and foreign origins', async () => {
  assert.equal((await customer('POST', { op: 'start', agentId: 'nope' })).status, 400)
  assert.equal((await customer('POST', { op: 'end', sessionId: '1; drop table x' })).status, 400)
  assert.equal((await customer('DELETE')).status, 405)
  assert.equal((await admin('POST', { op: 'toggle', id: 'x', enabled: true })).status, 400)
  const at = origin => new Request('https://recepta.ca/.netlify/functions/experience-public', { method: 'POST', headers: origin ? { origin } : {} })
  assert.equal(api.sameOrigin(at('https://recepta.ca')), true)
  assert.equal(api.sameOrigin(at('https://evil.example')), false)
  assert.equal(api.sameOrigin(at(null)), false)
})

test('visitors without an account are identified by a hashed IP, never by the raw address', () => {
  const headers = new Headers({ 'x-nf-client-connection-ip': '203.0.113.9' })
  assert.equal(api.visitorKey(new Request('https://x.test', { headers }), {}), 'visitor:203.0.113.9')
  assert.equal(api.visitorKey(new Request('https://x.test'), { ip: '198.51.100.4' }), 'visitor:198.51.100.4')
  assert.equal(api.visitorKey(new Request('https://x.test'), {}), null)
  const hash = api.experienceUserHash('visitor:203.0.113.9', 'test-secret')
  assert.match(hash, /^[0-9a-f]{32}$/)
  assert.ok(!hash.includes('203'))
})
