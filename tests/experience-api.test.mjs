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

const req = (method, body) => new Request('https://recepta.test/x', { method, body: body ? JSON.stringify(body) : undefined, headers: { 'content-type': 'application/json' } })
const customer = async (method, body, user = 'user-1') => {
  const response = await api.handleCustomerExperience(req(method, body), fakeDb, user, 'test-secret')
  return { status: response.status, body: await response.json() }
}
const admin = async (method, body) => {
  const response = await api.handleAdminExperience(req(method, body), fakeDb)
  return { status: response.status, body: await response.json() }
}

test.before(async () => {
  pg = new PGlite()
  await pg.exec(`create role anon;create role authenticated;create role service_role bypassrls;`)
  await pg.exec(await readFile('supabase/migrations/20261209180000_ai_experience_centre.sql', 'utf8'))
  await pg.exec(await readFile('supabase/migrations/20261209180100_seed_experience_agents.sql', 'utf8'))
  const result = await build({ entryPoints: ['netlify/lib/experienceApi.ts'], bundle: true, platform: 'node', format: 'esm', write: false })
  api = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'))
})

test('customers see enabled agents, settings and their remaining sessions', async () => {
  const { status, body } = await customer('GET')
  assert.equal(status, 200)
  assert.equal(body.agents.length, 18)
  assert.equal(body.settings.session_seconds, 60)
  assert.equal(body.remaining, 20)
  assert.ok(body.agents[0].knowledge.services.length > 0)
  assert.equal(body.agents[0].created_at, undefined)
})

test('full session lifecycle is recorded anonymously with server-measured duration', async () => {
  const agents = (await customer('GET')).body.agents
  const started = await customer('POST', { op: 'start', agentId: agents[0].id, deviceClass: 'mobile', browser: 'Safari <script>' })
  assert.equal(started.status, 201)
  assert.equal(started.body.sessionSeconds, 60)
  assert.equal((await customer('POST', { op: 'ready', sessionId: started.body.sessionId, mode: 'webgpu', modelId: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC', stt: 'browser', tts: 'browser', loadMs: 4200 })).status, 200)
  assert.equal((await customer('POST', { op: 'ready', sessionId: started.body.sessionId })).status, 409)
  // Another user cannot touch this session.
  assert.equal((await customer('POST', { op: 'end', sessionId: started.body.sessionId }, 'user-2')).status, 404)
  const ended = await customer('POST', { op: 'end', sessionId: started.body.sessionId, reason: 'timeout', turns: 6, actions: 1, errorCode: null })
  assert.equal(ended.status, 200)
  const row = (await pg.query('select * from experience_sessions where id = $1', [started.body.sessionId])).rows[0]
  assert.equal(row.status, 'ended')
  assert.equal(row.mode, 'webgpu')
  assert.equal(row.turns, 6)
  assert.equal(row.browser, 'Safari script')
  assert.match(row.user_hash, /^[a-f0-9]{32}$/)
  assert.ok(!JSON.stringify(row).includes('user-1'))
  assert.ok(row.duration_seconds >= 0 && row.duration_seconds <= 70)
  // Ending twice is harmless.
  assert.equal((await customer('POST', { op: 'end', sessionId: started.body.sessionId })).status, 200)
})

test('daily limit and disabled agents are enforced', async () => {
  await admin('POST', { op: 'settings', settings: { session_seconds: 45, daily_sessions_per_user: 2, desktop_model: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC', mobile_model: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC', stt_preference: 'auto', allow_cpu_mode: true, allow_neural_voice: true, fallback_enabled: true } })
  const agents = (await customer('GET', null, 'user-3')).body.agents
  assert.equal((await customer('POST', { op: 'start', agentId: agents[1].id }, 'user-3')).body.sessionSeconds, 45)
  assert.equal((await customer('POST', { op: 'start', agentId: agents[1].id }, 'user-3')).status, 201)
  const blocked = await customer('POST', { op: 'start', agentId: agents[1].id }, 'user-3')
  assert.equal(blocked.status, 429)
  assert.equal((await customer('GET', null, 'user-3')).body.remaining, 0)
  await admin('POST', { op: 'toggle', id: agents[2].id, enabled: false })
  assert.equal((await customer('GET', null, 'user-4')).body.agents.length, 17)
  assert.equal((await customer('POST', { op: 'start', agentId: agents[2].id }, 'user-4')).status, 404)
  await admin('POST', { op: 'toggle', id: agents[2].id, enabled: true })
})

test('admin can create, edit and validate agents and read stats', async () => {
  const draft = { ...seed[0], slug: 'pet-grooming', name: 'Recepta Pet Grooming', industry: 'Pet Care', icon: 'paw-print' }
  const created = await admin('POST', { op: 'create', agent: draft })
  assert.equal(created.status, 201)
  assert.equal((await admin('POST', { op: 'create', agent: draft })).status, 409)
  assert.equal((await admin('POST', { op: 'update', id: created.body.agent.id, agent: { ...draft, greeting: '' } })).status, 400)
  const edited = await admin('POST', { op: 'update', id: created.body.agent.id, agent: { ...draft, greeting: 'Woof! Recepta Pet Grooming here.', personality: 'Playful' } })
  assert.equal(edited.status, 200)
  assert.equal(edited.body.agent.greeting, 'Woof! Recepta Pet Grooming here.')
  assert.equal((await admin('POST', { op: 'settings', settings: { session_seconds: 9999 } })).status, 400)
  const overview = await admin('GET')
  assert.equal(overview.status, 200)
  assert.equal(overview.body.agents.length, 19)
  assert.ok(overview.body.stats.totalSessions >= 3)
  assert.ok(overview.body.stats.byAgent[0].sessions >= 1)
  assert.equal(overview.body.stats.byMode.webgpu, 1)
})

test('rejects malformed requests', async () => {
  assert.equal((await customer('POST', { op: 'start', agentId: 'nope' })).status, 400)
  assert.equal((await customer('POST', { op: 'end', sessionId: '1; drop table x' })).status, 400)
  assert.equal((await customer('DELETE')).status, 405)
  assert.equal((await admin('POST', { op: 'toggle', id: 'x', enabled: true })).status, 400)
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

test('a visitor can run a full demo through the same handler, with their own daily limit', async () => {
  const visitor = 'visitor:203.0.113.77'
  const catalog = await customer('GET', null, visitor)
  assert.equal(catalog.status, 200)
  assert.ok(catalog.body.agents.length >= 18)
  const started = await customer('POST', { op: 'start', agentId: catalog.body.agents[0].id, deviceClass: 'mobile', browser: 'Safari' }, visitor)
  assert.equal(started.status, 201)
  assert.equal(started.body.sessionSeconds, catalog.body.settings.session_seconds)
  assert.equal(started.body.sessionSeconds, catalog.body.settings.session_seconds)
  assert.equal(started.body.remaining, catalog.body.remaining - 1)
  // Another visitor's counter is untouched.
  assert.equal((await customer('GET', null, 'visitor:203.0.113.78')).body.remaining, catalog.body.remaining)
})
