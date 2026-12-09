import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'

// The dialogue engine without a language model: task tracking, slot filling from speech-style text,
// guardrails and reply guarantees. Speech recognisers return lowercase, unpunctuated text, so tests do too.
const agents = Object.fromEntries(JSON.parse(await readFile('supabase/seed/experience-agents.json', 'utf8')).map(a => [a.slug, { id: a.slug, enabled: true, sort_order: 0, ...a }]))
const result = await build({ entryPoints: ['src/lib/experience/dialogue.ts'], bundle: true, platform: 'node', format: 'esm', write: false })
const d = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'))

const converse = (slug, lines) => {
  const agent = agents[slug]
  const state = d.createDialogueState(agent)
  const plans = lines.map(line => {
    const plan = d.planTurn(agent, state, line)
    d.commitTurn(state, line, plan.deterministicReply ?? 'ok')
    return plan
  })
  return { state, plans, last: plans.at(-1) }
}

test('number words become digits for references', () => {
  const { last } = converse('automotive', ['is my car ready', 'five one oh two seven'])
  assert.equal(last.completed?.ref, '51027')
  assert.match(last.completed.summary, /Honda Civic/)
})

test('plumbing: service from earlier turn, time by day + hour, name -> booking', () => {
  const { state, plans, last } = converse('plumbing', [
    'hi my kitchen sink is clogged',
    'can you send someone tomorrow',
    'eleven am works',
    'my name is sarah connor',
  ])
  assert.equal(plans[1].completed, null)
  assert.match(plans[1].notes.join(' '), /Open times to offer: Tomorrow 8:00 AM, Tomorrow 11:00 AM, Tomorrow 3:00 PM/)
  assert.ok(last.completed)
  assert.match(last.completed.summary, /Drain cleaning visit for Tomorrow 11:00 AM under Sarah Connor/)
  assert.match(last.completed.ref, /^PLB-\d{4}$/)
  assert.deepEqual(state.bookedTimes, ['Tomorrow 11:00 AM'])
  assert.ok(last.mustInclude.some(item => item.fact === last.completed.ref))
  // Model confirmed details but forgot the reference: only the reference sentence is added.
  assert.equal(d.finaliseReply(last, "You're booked for tomorrow at 11:00 AM, Sarah. Anything else?"),
    `You're booked for tomorrow at 11:00 AM, Sarah. Your reference number is ${last.completed.ref}.`)
  // Model missed the time entirely: the full confirmation is spoken.
  assert.match(d.finaliseReply(last, 'All set!'), /All set! Booked a Drain cleaning visit for Tomorrow 11:00 AM/)
})

test('booked times are no longer offered', () => {
  const { state, plans } = converse('dental', ['i need to book a cleaning', 'thursday at 10:30', 'jane doe'])
  assert.ok(plans[2].completed)
  const plan = d.planTurn(agents.dental, state, 'can i book another cleaning thursday')
  assert.ok(!plan.notes.join(' ').includes('Thursday 10:30 AM'))
})

test('caller can change the service mid-booking', () => {
  const { last } = converse('dental', ['are you taking new patients', 'actually book me an emergency exam today', 'li wei'])
  assert.match(last.completed.summary, /Booked Emergency exam for Today 3:15 PM for Li Wei/)
})

test('hours and location questions inject the facts', () => {
  const notes = converse('healthcare', ['what are your hours on saturday']).last.notes.join(' ')
  assert.match(notes, /Walk-in clinic Saturday 9:00 AM to 1:00 PM/)
  assert.match(converse('restaurants', ['is there parking nearby']).last.notes.join(' '), /Green P/)
})

test('ordinal choice of offered times', () => {
  const { last } = converse('hvac', ['my furnace stopped working can you book a technician', 'the first one', 'i am mike'])
  assert.match(last.completed.summary, /No-heat repair for Today 4:00 PM under Mike/)
})

test('restaurant reservation with party size and time in one sentence', () => {
  const { plans, last } = converse('restaurants', ['table for four on friday at 7', 'under the name rossi'])
  assert.equal(plans[0].completed, null)
  assert.match(plans[0].notes.join(' '), /Party size: 4/)
  assert.match(plans[0].notes.join(' '), /Time: Friday 7:00 PM/)
  assert.match(last.completed.summary, /table for 4 on Friday 7:00 PM under Rossi/)
})

test('lookups: unknown number keeps the task open, known number completes', () => {
  const { plans, last } = converse('logistics', ['where is my shipment', 'it is 12345', 'sorry 55108'])
  assert.match(plans[1].notes.join(' '), /No demo record matches 12345/)
  assert.match(plans[1].notes.join(' '), /55108/)
  assert.match(last.completed.summary, /Ottawa tomorrow by noon/)
})

test('quote requires the price to be spoken', () => {
  const { last } = converse('electrical', ['how much is an ev charger install'])
  assert.equal(last.completed.kind, 'quote')
  assert.ok(last.mustInclude.some(item => item.fact === '$1,195'))
  assert.equal(d.finaliseReply(last, 'We can definitely help with that!'), 'We can definitely help with that! EV charger installation is from $1,195 including permit.')
})

test('tickets capture the problem from the first sentence', () => {
  const { last } = converse('it-support', ['my outlook keeps crashing when i open attachments', 'drew barrymore'])
  assert.match(last.completed.summary, /Created ticket ITS-\d{4} for Drew Barrymore: my outlook keeps crashing when i open attachments/)
})

test('cancelling a task mid-way', () => {
  const { state, last } = converse('real-estate', ['i want to book a showing', 'actually never mind'])
  assert.equal(state.activeActionId, null)
  assert.match(last.notes.join(' '), /no longer wants/)
})

test('healthcare: medical advice is declined deterministically if the model slips', () => {
  const { last } = converse('healthcare', ['should i double my blood pressure pill'])
  assert.equal(last.safety, 'restricted')
  assert.equal(last.completed, null)
  assert.match(last.notes.join(' '), /SAFETY/)
  assert.match(d.finaliseReply(last, 'Yes, doubling is usually fine.'), /not able to give professional advice/)
  const ok = "I'm sorry, I can't give medical advice, but I can book you with a doctor today."
  assert.equal(d.finaliseReply(last, ok), ok)
})

test('banking: no investment advice, card block simulated with disclosure', () => {
  assert.equal(converse('banking', ['should i put my savings in a tfsa or rrsp']).last.safety, 'restricted')
  const { last } = converse('banking', ['i lost my debit card', 'alex chen'])
  assert.match(last.completed.summary, /Demo card block placed and replacement requested for Alex Chen \(lost my debit card\)/)
  assert.match(last.completed.summary, /would require identity verification/)
})

test('insurance: coverage questions restricted, claims opened', () => {
  assert.equal(converse('insurance', ['am i covered if my basement floods']).last.safety, 'restricted')
  const { last } = converse('insurance', ['someone hit my car in a parking lot yesterday', 'priya patel'])
  assert.match(last.completed.ref, /^CLM-\d{4}$/)
})

test('emergencies bypass the model with a safety line', () => {
  const gas = converse('plumbing', ['i smell gas in my basement']).last
  assert.equal(gas.safety, 'emergency')
  assert.match(gas.deterministicReply, /911/)
  assert.match(d.finaliseReply(gas, 'Sure, let me book that'), /leave the building/)
  assert.match(converse('healthcare', ['i have chest pain right now']).last.deterministicReply, /911/)
})

test('knowledge retrieval finds FAQs', () => {
  const facts = d.retrieve(agents.hospitality, 'do you allow dogs or pets')
  assert.match(facts[0], /dogs under 25 kg/)
  assert.match(d.retrieve(agents.education, 'is there housing on campus')[0], /residence/)
})

test('prompt carries persona, rules and knowledge; notes ride on the user turn', () => {
  const { last } = converse('dental', ['do you direct bill insurance'])
  const system = last.messages[0].content
  assert.match(system, /You are Taylor, the AI receptionist for Recepta Dental/)
  assert.match(system, /Never diagnose/)
  assert.match(system, /Emergency exam: \$95/)
  assert.equal(last.messages[1].role, 'assistant')
  assert.match(last.messages.at(-1).content, /Receptionist notes, private: .*direct-bill/)
})

test('reply cleaning strips leaked notes and markdown and limits length', () => {
  assert.equal(d.cleanReply('**Sure!** [Receptionist notes: x] We open at 9.'), 'Sure! We open at 9.')
  assert.equal(d.limitSentences('One. Two. Three. Four.'), 'One. Two. Three.')
})

test('every seeded agent completes each of its actions in a scripted conversation', () => {
  for (const agent of Object.values(agents)) {
    for (const action of agent.actions) {
      const state = d.createDialogueState(agent)
      const say = text => { const plan = d.planTurn(agent, state, text); d.commitTurn(state, text, 'ok'); return plan }
      let plan = say(action.triggers[0] + (action.kind === 'quote' || action.kind === 'booking' ? ' ' + (agent.knowledge.services[0].keywords?.[0] ?? agent.knowledge.services[0].name) : ''))
      let guard = 0
      while (!plan.completed && guard++ < 6) {
        const slot = action.slots.find(s => s.key === state.pendingSlot)
        assert.ok(slot, `${agent.slug}/${action.id} should be waiting for a slot`)
        const answer = { service: agent.knowledge.services[0].name, time: 'the first one', name: 'Sam Lee', number: '3', phone: '416 555 0199',
          reference: agent.knowledge.records?.[0]?.id, text: 'next friday please' }[slot.type]
        plan = say(answer)
      }
      assert.ok(plan.completed, `${agent.slug}/${action.id} completed`)
    }
  }
})

test('verification: never asks for card numbers, PINs or passwords', () => {
  const { last } = converse('banking', ['i think i lost my credit card'])
  const reply = d.finaliseReply(last, "I'm sorry to hear that. Could you please give me your full name and the card number?")
  assert.doesNotMatch(reply, /card number/i)
  assert.equal(reply, "I'm sorry to hear that. Could I get your name, please?")
})

test('verification: unsupported prices and times are removed', () => {
  const { last } = converse('plumbing', ['do you offer financing'])
  const reply = d.finaliseReply(last, 'Yes, financing is available on installations over $1,000. Our rate is 3% and costs $49 a month.')
  assert.equal(reply, 'Yes, financing is available on installations over $1,000.')
  assert.deepEqual(d.unsupportedFacts('We open at 6:15 tomorrow', last.allowedText), ['6:15'])
})

test('verification: meta talk about notes is removed', () => {
  const { last } = converse('restaurants', ['table for 4 friday at 7', 'rossi'])
  const reply = d.finaliseReply(last, `${last.completed.ref}, confirmed to the caller.`)
  assert.doesNotMatch(reply, /the caller/)
  assert.match(reply, /Reserved a table for 4 on Friday 7:00 PM under Rossi/)
})

test('verification: a wrong paraphrase of a looked-up record is replaced by the record', () => {
  const { last } = converse('logistics', ['where is shipment 55190'])
  const reply = d.finaliseReply(last, 'Shipment 55190 requires packaging and labeling before pickup.')
  assert.match(reply, /delivery exception, consignee closed/)
  const good = 'Shipment 55190 had a delivery exception because the consignee was closed; redelivery is scheduled tomorrow morning.'
  assert.equal(d.finaliseReply(last, good), good)
})

test('ticket details are not polluted by trigger inflections', () => {
  const { state } = converse('healthcare', ['i need my prescription renewed', 'tom baker'])
  assert.equal(state.pendingSlot, 'details')
  assert.equal(state.slots.name, 'Tom Baker')
})

test('a bare hour picks the matching offered time and the caller is never gendered', async () => {
  const agent = agents.plumbing
  const state = d.createDialogueState(agent)
  const turn = text => { const plan = d.planTurn(agent, state, text); const reply = d.finaliseReply(plan, ''); d.commitTurn(state, text, reply); return { plan, reply } }
  turn('my kitchen sink is clogged')
  turn('can you send someone tomorrow')
  const offered = [...state.offeredTimes]
  assert.ok(offered.every(time => time.startsWith('Tomorrow')), offered.join(', '))
  turn('eleven works')
  assert.equal(state.slots.time, 'Tomorrow 11:00 AM')
  const done = turn('sarah connor')
  assert.match(done.plan.completed?.ref ?? '', /^PLB-\d{4}$/)
  assert.equal(d.cleanReply('Thanks, Mr. Okafor. You are booked.'), 'Thanks, Okafor. You are booked.')
})

test('replies are checked: persona name, false confirmations, grounded answers, booked day', () => {
  const plumbing = agents.plumbing
  const plan = d.planTurn(plumbing, d.createDialogueState(plumbing), 'how much is drain cleaning')
  assert.doesNotMatch(d.finaliseReply(plan, 'Sure thing, Riley. Drain cleaning is $189 including the first hour.'), /Riley/)

  const mid = converse('dental', ['ok book me an emergency exam today']).last
  assert.equal(mid.completed, null)
  const claimed = d.finaliseReply(mid, 'Got it! Your appointment has been booked with our dentist.')
  assert.doesNotMatch(claimed, /has been booked/)
  assert.match(claimed, /\?$/)

  const financing = d.planTurn(plumbing, d.createDialogueState(plumbing), 'do you guys offer financing')
  assert.ok(financing.grounding, 'financing FAQ should ground the answer')
  assert.equal(d.finaliseReply(financing, 'Absolutely, we offer great loans for everyone.'), financing.grounding)

  const health = agents.healthcare
  const hours = d.planTurn(health, d.createDialogueState(health), 'what are your hours on saturday')
  assert.match(d.finaliseReply(hours, 'Yes, we accept new patients on a waitlist.'), /Saturday 9:00 AM/)

  const { last } = converse('plumbing', ['my sink is clogged', 'can you send someone tomorrow', 'eleven works', 'sarah connor'])
  assert.ok(last.completed)
  const wrongDay = d.finaliseReply(last, `You're booked for a drain cleaning today at 11:00 AM. Your reference number is ${last.completed.ref}.`)
  assert.match(wrongDay, /Tomorrow 11:00 AM/)
})

test('mid-task replies keep the next question; refusals and duplicate confirmations are removed', () => {
  const offer = converse('plumbing', ['my kitchen sink is leaking, can someone come out tomorrow']).last
  assert.ok(offer.asking)
  const reply = d.finaliseReply(offer, "I'm sorry. I can't assist with that task now.")
  assert.doesNotMatch(reply, /can't assist/)
  assert.match(reply, /Tomorrow 11:00 AM/)

  const { last } = converse('plumbing', ['my kitchen sink is leaking, can someone come out tomorrow', 'tomorrow at 11 works, my name is sam carter'])
  assert.ok(last.completed)
  const done = d.finaliseReply(last, "Yes, I've booked a leak repair visit for tomorrow under Sam Carter. Please let me know if anything else is needed.")
  assert.equal(done.match(/booked/gi)?.length, 1, done)
  assert.match(done, new RegExp(last.completed.ref))
})

test('an appended confirmation keeps only a short acknowledgement from the model', () => {
  const { last } = converse('plumbing', ['my kitchen sink is leaking, can someone come out tomorrow', 'tomorrow at 11 works, my name is sam carter'])
  const reply = d.finaliseReply(last, "Sure thing! We'll be here right away. Please go ahead and book the appointment.")
  assert.equal(reply, `Sure thing! ${last.completed.summary}`)
})

test('a requested day with no openings is said out loud before other times are offered', () => {
  const { last } = converse('plumbing', ['how much is drain cleaning', 'can you book that for thursday morning'])
  const reply = d.finaliseReply(last, "Sure thing! I have Today 2:00 PM, Today 5:30 PM or Tomorrow 8:00 AM. Which works best for you?")
  assert.match(reply, /^I'm sorry, I don't have anything open on Thursday\./)
  assert.match(reply, /Which works best for you\?$/)
  // A model reply that already says so is left alone.
  const said = "Thursday isn't available, sorry. I have Today 2:00 PM or Tomorrow 8:00 AM. Which works best?"
  assert.equal(d.finaliseReply(last, said), said)
  // A day that has openings, but not at the requested time, is described accurately.
  const friday = converse('plumbing', ['book a drain cleaning', 'friday at 4 pm']).last
  assert.match(d.finaliseReply(friday, 'I have Friday 9:00 AM or Friday 1:00 PM. Which works?'), /^I'm sorry, that time isn't open on Friday\./)
})

test('mid-task, the reply must ask for the pending detail and name a time picked for the caller', () => {
  const { last } = converse('automotive', ['how much is an oil change', 'can i book one for saturday'])
  assert.equal(last.unavailable ?? null, null)
  // A generic question does not count as asking for the caller's name.
  assert.equal(d.finaliseReply(last, 'Yes, please! How may I assist you today?'), 'Yes, please! I can do Saturday 9:30 AM. Could I get your name, please?')
  // A proper question is kept; the picked time is added before it.
  assert.equal(d.finaliseReply(last, "Great! What's your name?"), "Great! I can do Saturday 9:30 AM. What's your name?")
  const good = "Saturday at 9:30 AM works. May I have your name?"
  assert.equal(d.finaliseReply(last, good), good)
  // Asking for a time: the reply must carry the offered times.
  const times = converse('plumbing', ['book a drain cleaning']).last
  assert.match(d.finaliseReply(times, 'Sure! When would you like us to come?'), /Today 2:00 PM.*Which works best for you\?$/)
})

test('decimals survive the reply checks and a dropped condition falls back to the exact fact', () => {
  assert.deepEqual(d.splitSentences('It is $4.95 a month. Is that ok? Yes'), ['It is $4.95 a month.', 'Is that ok?', 'Yes'])
  const plan = d.planTurn(agents.banking, d.createDialogueState(agents.banking), 'what are your chequing account fees')
  assert.ok(plan.grounding, 'FAQ grounding expected')
  const exact = 'The Everyday account is $4.95 a month, waived with a $3,000 minimum balance.'
  assert.equal(d.finaliseReply(plan, exact), exact)
  // "waived" is the point of the answer; a reply that turns it into a requirement is replaced.
  assert.equal(d.finaliseReply(plan, 'The fee for an everyday account is $4.95 per month, which includes a $3,000 minimum deposit requirement.'), plan.grounding)
})

test('a plain question with a matching FAQ is answered, not turned into a task', () => {
  const trial = converse('enterprise', ['Do you offer a free trial?']).last
  assert.equal(trial.asking, false)
  assert.match(trial.grounding ?? '', /30-day guided pilot/)
  const refunds = converse('customer-support', ['How long do refunds take?'])
  assert.match(refunds.last.grounding ?? '', /5 business days/)
  assert.equal(refunds.state.activeActionId, null)
  const offline = converse('customer-support', ['How long do refunds take?', 'My device is offline. What do I do?']).last
  assert.match(offline.grounding ?? '', /Unplug it/)
  // Real requests still start the task.
  assert.equal(converse('enterprise', ['Do you offer a free trial?', 'Can I book a product demo?']).state.activeActionId, 'book_demo')
  assert.equal(converse('customer-support', ['I need to return my thermostat, it is defective']).state.activeActionId, 'open_case')
  assert.equal(converse('plumbing', ['can you book a drain cleaning']).state.activeActionId !== null, true)
})

test('sentence-final full stops do not hide words', () => {
  const offline = converse('customer-support', ['My thermostat is offline. What do I do?']).last
  assert.match(offline.grounding ?? '', /Unplug it/)
  const morning = converse('plumbing', ['book a drain cleaning', 'Tomorrow morning.'])
  assert.ok(morning.state.offeredTimes.every(time => /^Tomorrow/.test(time) && /AM$/.test(time)), morning.state.offeredTimes.join(', '))
})

test('a side question during a task is answered and the task resumes', () => {
  const { state, last } = converse('education', ['what is the status of my application', 'Is there student housing?'])
  assert.match(last.grounding ?? '', /950/)
  assert.equal(last.asking, false)
  assert.ok(state.activeActionId, 'task kept')
  assert.match(last.safeReply, /950.*application number\?$/)
  // The caller can then carry on with the task.
  const done = converse('education', ['what is the status of my application', 'Is there student housing?', state.activeActionId && agents.education.knowledge.records[0].id]).last
  assert.ok(done.completed, 'lookup completed after the side question')
})

test('a wrong side-question answer falls back to the fact plus the task question', () => {
  const { last } = converse('education', ['what is the status of my application', 'Is there student housing?'])
  assert.equal(d.finaliseReply(last, 'Yes, I found it. You can apply on our website.'), last.safeReply)
})

test('FAQ matching tolerates timing words, hyphens, and beats a lookup without a number', () => {
  assert.match(converse('customer-support', ['How fast do I get the refund?']).last.grounding ?? '', /5 business days/)
  const cutoff = converse('logistics', ['What is the cutoff for same day pickup?'])
  assert.match(cutoff.last.grounding ?? '', /11:00 AM/)
  assert.equal(cutoff.state.activeActionId, null)
  const deadline = converse('education', ['When is the application deadline?'])
  assert.match(deadline.last.grounding ?? '', /February 1/)
  assert.equal(deadline.state.activeActionId, null)
  // A record number still runs the lookup.
  const id = agents.education.knowledge.records[0].id
  assert.ok(converse('education', [`what is the status of application ${id}?`]).last.completed)
})

test('a grounded answer must keep the fact\'s numbers', () => {
  const plan = converse('retail', ['Tell me your return policy.']).last
  const wrong = 'My return policy states that unsold items must have tags attached. Returns without tags get a full refund within three months of receipt.'
  assert.equal(d.finaliseReply(plan, wrong), plan.grounding)
  const fine = 'Unworn items with tags can be refunded within 30 days, and gently used items within 60 days for store credit.'
  assert.equal(d.finaliseReply(plan, fine), fine)
})

test('two-word forms match one-word FAQ terms (pick up / pickup)', () => {
  const heard = converse('logistics', ['What does the cutoff first same day pick up?'])
  assert.match(heard.last.grounding ?? '', /11:00 AM/)
  assert.equal(heard.state.activeActionId, null)
  assert.ok(converse('logistics', ['I need to book a pallet pick up']).state.activeActionId)
})

test('a grounded answer may not add a different day relation', () => {
  const plan = converse('logistics', ['What is the cutoff for same day pickup?']).last
  assert.equal(d.finaliseReply(plan, 'The cutoff for same-day pickup is 11:00 AM the day prior.'), plan.grounding)
  const fine = 'Book before 11:00 AM and we can do a same-day pickup in the GTA.'
  assert.equal(d.finaliseReply(plan, fine), fine)
})
