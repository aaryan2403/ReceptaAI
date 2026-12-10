import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'

// Gemini Live Experience Centre: every agent's config becomes a locked prompt plus functions, and the browser answers
// those functions as simulations from the same config. No network.
const load = async entry => {
  const result = await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', write: false })
  return import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'))
}
const server = await load('netlify/lib/experienceLive.ts')
const client = await load('src/lib/experience/actions.ts')
const agents = JSON.parse(await readFile('supabase/seed/experience-agents.json', 'utf8'))
const bySlug = Object.fromEntries(agents.map(a => [a.slug, a]))
const settings = { live_model: 'gemini-3.8-live', live_voice: 'Puck' }

test('all 18 agents get the prototype setup plus their own prompt and one function per action', () => {
  assert.equal(agents.length, 18)
  for (const agent of agents) {
    const setup = server.buildAgentSetup(agent, settings)
    assert.equal(setup.model, 'models/gemini-3.8-live')
    assert.deepEqual(setup.generationConfig.responseModalities, ['AUDIO'])
    assert.equal(setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Puck')
    assert.deepEqual(setup.inputAudioTranscription, {})
    assert.deepEqual(setup.outputAudioTranscription, {})
    const prompt = setup.systemInstruction.parts[0].text
    for (const piece of [agent.name, agent.personality, agent.knowledge.hours, agent.knowledge.location]) assert.ok(prompt.includes(piece), `${agent.slug}: ${piece}`)
    for (const service of agent.knowledge.services) assert.ok(prompt.includes(service.name), `${agent.slug}: ${service.name}`)
    for (const slot of agent.knowledge.availability) assert.ok(prompt.includes(slot))
    if (agent.guardrails.emergencyTopics.length) assert.ok(prompt.includes(agent.guardrails.emergencyResponse))
    if (agent.guardrails.restrictedTopics.length) assert.ok(prompt.includes(agent.guardrails.restrictedResponse))
    for (const rule of agent.guardrails.rules) assert.ok(prompt.includes(rule))
    const fns = setup.tools[0].functionDeclarations
    assert.deepEqual(fns.map(f => f.name), agent.actions.map(a => client.toolName(a.id)))
    for (const [i, fn] of fns.entries()) {
      assert.match(fn.name, /^[a-zA-Z_][a-zA-Z0-9_]*$/)
      assert.deepEqual(fn.parameters.required, agent.actions[i].slots.filter(s => s.required).map(s => s.key))
    }
    assert.ok(prompt.length < 12_000, `${agent.slug} prompt is ${prompt.length} chars`)
  }
})

test('server and browser agree on function names', () => {
  for (const id of ['book_visit', 'quote', 'order-status', '9lives', 'a b']) assert.equal(server.toolName(id), client.toolName(id))
})

test('booking: only open times, no double booking, reference returned', () => {
  const agent = bySlug.plumbing
  const run = client.createActionRunner(agent)
  const open = agent.knowledge.availability[0]
  const missing = run('book_visit', { service: 'drain cleaning' })
  assert.equal(missing.response.status, 'missing_details')
  assert.equal(missing.completed, null)
  const closed = run('book_visit', { service: 'drain cleaning', time: 'Sunday 3:00 AM', name: 'Sam' })
  assert.equal(closed.response.status, 'time_not_available')
  assert.ok(closed.response.open_times.includes(open))
  const done = run('book_visit', { service: 'clogged drain', time: open.toLowerCase(), name: 'Sam' })
  assert.equal(done.response.status, 'done')
  assert.match(done.response.reference, /^PLB-\d{4}$/)
  assert.match(done.completed.summary, new RegExp(`Drain cleaning visit for ${open} under Sam`))
  assert.equal(run('book_visit', { service: 'leak', time: open, name: 'Alex' }).response.status, 'time_not_available')
})

test('lookup: finds fictional records by spoken digits, explains a miss', () => {
  const agent = bySlug.automotive
  const run = client.createActionRunner(agent)
  const action = agent.actions.find(a => a.kind === 'lookup')
  const refKey = action.slots.find(s => s.type === 'reference').key
  const found = run(client.toolName(action.id), { [refKey]: '5 1 0 2 7' })
  assert.equal(found.response.status, 'found')
  assert.match(found.response.result, /Honda Civic/)
  assert.equal(found.completed.ref, '51027')
  const miss = run(client.toolName(action.id), { [refKey]: '99999' })
  assert.equal(miss.response.status, 'not_found')
  assert.deepEqual(miss.response.sample_numbers_for_this_demo, ['51027', '51044', '51068'])
})

test('quote uses the listed price only', () => {
  const run = client.createActionRunner(bySlug.plumbing)
  const quoted = run('quote', { service: 'water heater' })
  assert.equal(quoted.response.status, 'quoted')
  assert.match(quoted.response.result, /\$149/)
  assert.equal(run('quote', { service: 'roof repair' }).response.status, 'no_price')
})

test('every action of every agent can be completed from its own data', () => {
  for (const agent of agents) {
    const run = client.createActionRunner(agent)
    for (const action of agent.actions) {
      const args = Object.fromEntries(action.slots.map(slot => [slot.key,
        slot.type === 'time' ? agent.knowledge.availability.at(-1)
          : slot.type === 'service' ? agent.knowledge.services.find(s => s.price)?.name ?? agent.knowledge.services[0].name
            : slot.type === 'reference' ? agent.knowledge.records[0].id
              : slot.type === 'number' ? '4' : slot.type === 'name' ? 'Jordan' : 'details here']))
      const outcome = run(client.toolName(action.id), args)
      assert.ok(outcome.completed, `${agent.slug}/${action.id}: ${JSON.stringify(outcome.response)}`)
      assert.ok(!/\{\w+\}/.test(outcome.completed.summary), `${agent.slug}/${action.id} left a placeholder`)
    }
  }
})

test('unknown functions are refused', () => {
  assert.equal(client.createActionRunner(bySlug.plumbing)('delete_everything', {}).response.status, 'error')
})
