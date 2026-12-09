import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { build } from 'esbuild'

// AI Experience Centre schema, seed and validator. Runs the real migrations against PGlite.
let db, validateAgentInput, validateSettingsInput
const seed = JSON.parse(await readFile('supabase/seed/experience-agents.json', 'utf8'))
const HASH = 'a'.repeat(32)

test.before(async () => {
  db = new PGlite()
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
    grant usage on schema public to anon,authenticated,service_role;`)
  await db.exec(await readFile('supabase/migrations/20261209180000_ai_experience_centre.sql', 'utf8'))
  await db.exec(await readFile('supabase/migrations/20261209180100_seed_experience_agents.sql', 'utf8'))
  const result = await build({ entryPoints: ['netlify/lib/experienceConfig.ts'], bundle: true, platform: 'node', format: 'esm', write: false })
  const mod = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'))
  validateAgentInput = mod.validateAgentInput
  validateSettingsInput = mod.validateSettingsInput
})

test('seeds the 18 required demo agents with valid configs', async () => {
  const required = ['Plumbing', 'Electrical', 'HVAC', 'Dental', 'Healthcare', 'Automotive', 'Real Estate', 'Hospitality', 'Retail',
    'Banking', 'Insurance', 'IT Support', 'Human Resources', 'Customer Support', 'Enterprise', 'Logistics', 'Education', 'Restaurants']
  const rows = (await db.query('select * from experience_agents order by sort_order')).rows
  assert.equal(rows.length, 18)
  assert.deepEqual(rows.map(row => row.industry).sort(), [...required].sort())
  for (const row of rows) {
    const agent = validateAgentInput(row)
    assert.ok(agent.actions.length >= 1, `${row.slug} has actions`)
    assert.ok(agent.knowledge.faqs.length >= 4, `${row.slug} has FAQs`)
    assert.ok(agent.knowledge.availability.length >= 4, `${row.slug} has availability`)
    assert.ok(agent.scenarios.length >= 3, `${row.slug} has scenarios`)
    assert.ok(row.enabled)
  }
})

test('regulated agents carry advice guardrails', () => {
  for (const slug of ['healthcare', 'banking', 'insurance', 'dental']) {
    const agent = validateAgentInput(seed.find(item => item.slug === slug))
    assert.ok(agent.guardrails.restrictedTopics.length >= 5, slug)
    assert.ok(agent.guardrails.restrictedResponse.includes("can't"), slug)
  }
})

test('seed migration never overwrites admin edits', async () => {
  await db.query(`update experience_agents set greeting = 'Edited by admin' where slug = 'plumbing'`)
  await db.exec(await readFile('supabase/migrations/20261209180100_seed_experience_agents.sql', 'utf8'))
  const row = (await db.query(`select greeting from experience_agents where slug = 'plumbing'`)).rows[0]
  assert.equal(row.greeting, 'Edited by admin')
  assert.equal((await db.query('select count(*)::int as n from experience_agents')).rows[0].n, 18)
})

test('browser roles cannot read or write experience tables', async () => {
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`)
    await assert.rejects(db.query('select * from experience_agents'), /permission denied/)
    await assert.rejects(db.query('select * from experience_sessions'), /permission denied/)
    await assert.rejects(db.query(`select * from start_experience_session(gen_random_uuid(), '${HASH}', 'desktop', 'x')`), /permission denied/)
    await db.exec('reset role')
  }
})

test('start_experience_session enforces enabled agents and the daily limit', async () => {
  const agent = (await db.query(`select id from experience_agents where slug = 'dental'`)).rows[0]
  await db.query('update experience_settings set daily_sessions_per_user = 2, session_seconds = 60')
  const first = (await db.query('select * from start_experience_session($1, $2, $3, $4)', [agent.id, HASH, 'mobile', 'Safari'])).rows[0]
  assert.equal(first.session_seconds, 60)
  assert.equal(first.remaining, 1)
  const second = (await db.query('select * from start_experience_session($1, $2, $3, $4)', [agent.id, HASH, 'weird', 'Chrome'])).rows[0]
  assert.equal(second.remaining, 0)
  await assert.rejects(db.query('select * from start_experience_session($1, $2, $3, $4)', [agent.id, HASH, 'desktop', 'Chrome']), /daily_limit/)
  const other = (await db.query('select * from start_experience_session($1, $2, $3, $4)', [agent.id, 'b'.repeat(32), 'desktop', 'Chrome'])).rows[0]
  assert.equal(other.remaining, 1)
  const devices = (await db.query(`select device_class from experience_sessions where user_hash = $1 order by started_at`, [HASH])).rows
  assert.deepEqual(devices.map(row => row.device_class).sort(), ['mobile', 'unknown'])
  await db.query(`update experience_agents set enabled = false where slug = 'dental'`)
  await assert.rejects(db.query('select * from start_experience_session($1, $2, $3, $4)', [agent.id, 'c'.repeat(32), 'desktop', 'Chrome']), /agent_unavailable/)
  await db.query(`update experience_agents set enabled = true where slug = 'dental'`)
})

test('validator rejects unsafe or broken configs', () => {
  const base = seed.find(item => item.slug === 'retail')
  assert.throws(() => validateAgentInput({ ...base, slug: 'Bad Slug!' }), /Slug/)
  assert.throws(() => validateAgentInput({ ...base, actions: [{ ...base.actions[0], slots: [] }] }), /reference slot/)
  assert.throws(() => validateAgentInput({ ...base, knowledge: { ...base.knowledge, records: [{ id: 'AB-1', summary: 'x' }] } }), /digits/)
  assert.throws(() => validateAgentInput({ ...base, greeting: 'x'.repeat(301) }), /Greeting/)
  assert.equal(validateAgentInput({ ...base, icon: '<script>' }).icon, 'bot')
  assert.throws(() => validateSettingsInput({ session_seconds: 5, daily_sessions_per_user: 3, desktop_model: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC', mobile_model: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC', stt_preference: 'auto' }), /Session length/)
  assert.throws(() => validateSettingsInput({ session_seconds: 60, daily_sessions_per_user: 3, desktop_model: 'gpt-4o', mobile_model: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC', stt_preference: 'auto' }), /Desktop model/)
  const ok = validateSettingsInput({ session_seconds: 60, daily_sessions_per_user: 3, desktop_model: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC', mobile_model: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC', stt_preference: 'whisper', allow_cpu_mode: true })
  assert.equal(ok.stt_preference, 'whisper')
  assert.equal(ok.allow_neural_voice, false)
})
