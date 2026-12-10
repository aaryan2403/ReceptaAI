// Demo actions for Gemini Live agents. Gemini calls one function per agent action (declared on the server from the
// same config); the browser answers it here as a simulation using only the agent's fictional data.
import type { ExperienceAction, ExperienceAgent } from './types'

export type CompletedAction = { label: string; ref: string; summary: string }
export type ActionOutcome = { response: Record<string, unknown>; completed: CompletedAction | null }

// Must match netlify/lib/experienceLive.ts toolName().
export const toolName = (actionId: string) => actionId.replace(/[^a-zA-Z0-9_]/g, '_').replace(/^([^a-zA-Z_])/, '_$1').slice(0, 60)

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '').replace(/\s+/g, ' ').trim()
const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const digits = (value: string) => value.replace(/\D/g, '')

const findService = (agent: ExperienceAgent, value: string) => {
  const wanted = norm(value)
  if (!wanted) return undefined
  return agent.knowledge.services.find(s => norm(s.name) === wanted)
    ?? agent.knowledge.services.find(s => norm(s.name).includes(wanted) || wanted.includes(norm(s.name)))
    ?? agent.knowledge.services.find(s => s.keywords?.some(k => wanted.includes(norm(k))))
}

// Times must be one of the agent's open slots ("Tuesday 9:00 AM"); accepts small wording differences.
const findTime = (agent: ExperienceAgent, value: string) => {
  const wanted = norm(value).replace(/\b(at|on|the)\b/g, ' ').replace(/\s+/g, ' ').replace(/(^|[a-z] )(\d{1,2}) (am|pm)\b/, '$1$2 00 $3')
  return agent.knowledge.availability.find(slot => {
    const open = norm(slot).replace(/\s+/g, ' ')
    return open === wanted || (wanted.length > 4 && (open.includes(wanted) || wanted.includes(open)))
  })
}

const makeRef = (prefix: string) => `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`

export const createActionRunner = (agent: ExperienceAgent) => {
  const byTool = new Map<string, ExperienceAction>(agent.actions.map(action => [toolName(action.id), action]))
  const bookedTimes = new Set<string>()

  return (name: string, rawArgs: Record<string, unknown>): ActionOutcome => {
    const action = byTool.get(name)
    if (!action) return { response: { status: 'error', message: 'That action is not available in this demo.' }, completed: null }
    const args = Object.fromEntries(Object.entries(rawArgs).map(([key, value]) => [key, String(value ?? '').trim().slice(0, 200)]))
    const missing = action.slots.filter(slot => slot.required && !args[slot.key])
    if (missing.length) return { response: { status: 'missing_details', ask_for: missing.map(slot => slot.ask) }, completed: null }

    if (action.kind === 'lookup') {
      const refSlot = action.slots.find(slot => slot.type === 'reference')
      const wanted = digits(args[refSlot?.key ?? ''] ?? '') || args[refSlot?.key ?? '']
      const record = agent.knowledge.records?.find(item => item.id === wanted || digits(item.id) === wanted)
      if (!record) {
        return { response: { status: 'not_found', message: `No record matches ${wanted}. Ask the caller to check the number.`, sample_numbers_for_this_demo: agent.knowledge.records?.map(r => r.id) ?? [] }, completed: null }
      }
      const summary = fill(action.confirm, { ...args, record: record.summary })
      return { response: { status: 'found', result: summary, simulated: true }, completed: { label: action.label, ref: record.id, summary } }
    }

    if (action.kind === 'quote') {
      const serviceSlot = action.slots.find(slot => slot.type === 'service')
      const service = findService(agent, args[serviceSlot?.key ?? ''] ?? '')
      if (!service?.price) return { response: { status: 'no_price', message: 'There is no listed price for that. Say the team will confirm the price.' }, completed: null }
      const summary = fill(action.confirm, { ...args, service: service.name, price: service.price })
      return { response: { status: 'quoted', result: summary }, completed: { label: action.label, ref: '', summary } }
    }

    const values: Record<string, string> = { ...args }
    for (const slot of action.slots) {
      if (slot.type === 'service' && values[slot.key]) values[slot.key] = findService(agent, values[slot.key])?.name ?? values[slot.key]
      if (slot.type === 'number' && !values[slot.key]) values[slot.key] = '2'
      if (slot.type === 'time' && values[slot.key]) {
        const time = findTime(agent, values[slot.key])
        if (!time || bookedTimes.has(time)) {
          const open = agent.knowledge.availability.filter(slotTime => !bookedTimes.has(slotTime))
          return { response: { status: 'time_not_available', message: `${values[slot.key]} is not an open time.`, open_times: open }, completed: null }
        }
        values[slot.key] = time
      }
    }
    const timeSlot = action.slots.find(slot => slot.type === 'time')
    if (timeSlot && values[timeSlot.key]) bookedTimes.add(values[timeSlot.key])
    const ref = makeRef(action.refPrefix)
    const summary = fill(action.confirm, { ...values, ref })
    return {
      response: { status: 'done', confirmation: summary, reference: ref, simulated: true, note: 'Read the reference to the caller.' },
      completed: { label: action.label, ref, summary },
    }
  }
}
