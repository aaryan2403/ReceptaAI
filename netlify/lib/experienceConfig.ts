// Validation for AI Experience Centre agent configs and settings. Everything an admin submits passes through here
// before it reaches the database, so the browser engine can trust the shape it loads.

const ACTION_KINDS = ['booking', 'lookup', 'ticket', 'message', 'quote'] as const
const SLOT_TYPES = ['service', 'time', 'name', 'phone', 'reference', 'text', 'number'] as const
export const EXPERIENCE_ICONS = [
  'wrench', 'zap', 'thermometer', 'smile', 'stethoscope', 'car', 'home', 'hotel', 'shopping-bag', 'landmark', 'shield',
  'monitor', 'users', 'headphones', 'building', 'truck', 'graduation-cap', 'utensils', 'bot', 'briefcase', 'heart',
  'scissors', 'paw-print', 'dumbbell', 'scale',
] as const
export const EXPERIENCE_MODELS = [
  'Qwen2.5-0.5B-Instruct-q4f16_1-MLC', 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC', 'Llama-3.2-1B-Instruct-q4f16_1-MLC',
  'Qwen3-0.6B-q4f16_1-MLC', 'SmolLM2-1.7B-Instruct-q4f16_1-MLC',
] as const

export class ConfigError extends Error {}

type Json = Record<string, unknown>
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)
const fail = (message: string): never => { throw new ConfigError(message) }

const text = (value: unknown, field: string, max: number, min = 1) => {
  if (typeof value !== 'string') return fail(`${field} must be text.`)
  const trimmed = value.trim()
  if (trimmed.length < min) return fail(`${field} is required.`)
  if (trimmed.length > max) return fail(`${field} must be ${max} characters or fewer.`)
  return trimmed
}
const optionalText = (value: unknown, field: string, max: number) =>
  value === undefined || value === null || value === '' ? undefined : text(value, field, max)
const list = <T>(value: unknown, field: string, max: number, map: (item: unknown, index: number) => T, min = 0): T[] => {
  if (value === undefined || value === null) value = []
  if (!Array.isArray(value)) return fail(`${field} must be a list.`)
  if (value.length < min) return fail(`${field} needs at least ${min} item${min === 1 ? '' : 's'}.`)
  if (value.length > max) return fail(`${field} can have at most ${max} items.`)
  return value.map(map)
}
const textList = (value: unknown, field: string, max: number, itemMax: number, min = 0) =>
  list(value, field, max, (item, i) => text(item, `${field} ${i + 1}`, itemMax), min)

const slotOf = (value: unknown, field: string) => {
  if (!isObject(value)) return fail(`${field} must be an object.`)
  const type = value.type
  if (!SLOT_TYPES.includes(type as typeof SLOT_TYPES[number])) return fail(`${field} type must be one of ${SLOT_TYPES.join(', ')}.`)
  const key = text(value.key, `${field} key`, 30)
  if (!/^[a-z][a-z0-9_]*$/.test(key)) fail(`${field} key must be lowercase letters, numbers or underscores.`)
  return {
    key, type: type as typeof SLOT_TYPES[number], label: text(value.label, `${field} label`, 40),
    required: value.required !== false, ask: text(value.ask, `${field} ask`, 240),
  }
}

const actionOf = (value: unknown, i: number) => {
  const field = `Action ${i + 1}`
  if (!isObject(value)) return fail(`${field} must be an object.`)
  const kind = value.kind
  if (!ACTION_KINDS.includes(kind as typeof ACTION_KINDS[number])) return fail(`${field} kind must be one of ${ACTION_KINDS.join(', ')}.`)
  const id = text(value.id, `${field} id`, 40)
  if (!/^[a-z][a-z0-9_]*$/.test(id)) fail(`${field} id must be lowercase letters, numbers or underscores.`)
  const refPrefix = text(value.refPrefix, `${field} reference prefix`, 6)
  if (!/^[A-Z]{2,6}$/.test(refPrefix)) fail(`${field} reference prefix must be 2-6 capital letters.`)
  const slots = list(value.slots, `${field} slots`, 6, (slot, s) => slotOf(slot, `${field} slot ${s + 1}`))
  if (new Set(slots.map(slot => slot.key)).size !== slots.length) fail(`${field} slot keys must be unique.`)
  if (kind === 'lookup' && !slots.some(slot => slot.type === 'reference')) fail(`${field} (lookup) needs a reference slot.`)
  if (kind === 'quote' && !slots.some(slot => slot.type === 'service')) fail(`${field} (quote) needs a service slot.`)
  if (kind === 'booking' && !slots.some(slot => slot.type === 'time')) fail(`${field} (booking) needs a time slot.`)
  return {
    id, kind: kind as typeof ACTION_KINDS[number], label: text(value.label, `${field} label`, 60), refPrefix,
    triggers: textList(value.triggers, `${field} triggers`, 40, 60, 1).map(trigger => trigger.toLowerCase()),
    slots, confirm: text(value.confirm, `${field} confirmation`, 300),
  }
}

const knowledgeOf = (value: unknown) => {
  if (!isObject(value)) return fail('Knowledge must be an object.')
  return {
    business: text(value.business, 'Business description', 600),
    hours: text(value.hours, 'Hours', 400),
    location: text(value.location, 'Location', 300),
    facts: textList(value.facts, 'Facts', 20, 300),
    services: list(value.services, 'Services', 30, (item, i) => {
      if (!isObject(item)) return fail(`Service ${i + 1} must be an object.`)
      return {
        name: text(item.name, `Service ${i + 1} name`, 80),
        price: optionalText(item.price, `Service ${i + 1} price`, 120),
        duration: optionalText(item.duration, `Service ${i + 1} duration`, 60),
        description: optionalText(item.description, `Service ${i + 1} description`, 300),
        keywords: textList(item.keywords, `Service ${i + 1} keywords`, 20, 40).map(keyword => keyword.toLowerCase()),
      }
    }),
    faqs: list(value.faqs, 'FAQs', 30, (item, i) => {
      if (!isObject(item)) return fail(`FAQ ${i + 1} must be an object.`)
      return { q: text(item.q, `FAQ ${i + 1} question`, 200), a: text(item.a, `FAQ ${i + 1} answer`, 500) }
    }),
    policies: textList(value.policies, 'Policies', 20, 300),
    availability: textList(value.availability, 'Availability', 20, 40),
    records: list(value.records, 'Demo records', 20, (item, i) => {
      if (!isObject(item)) return fail(`Record ${i + 1} must be an object.`)
      const id = text(item.id, `Record ${i + 1} id`, 12)
      if (!/^\d{3,10}$/.test(id)) fail(`Record ${i + 1} id must be digits only so callers can say it.`)
      return { id, summary: text(item.summary, `Record ${i + 1} summary`, 400) }
    }),
  }
}

const guardrailsOf = (value: unknown) => {
  const g = isObject(value) ? value : {}
  const restrictedTopics = textList(g.restrictedTopics, 'Restricted topics', 40, 80).map(topic => topic.toLowerCase())
  const emergencyTopics = textList(g.emergencyTopics, 'Emergency topics', 40, 80).map(topic => topic.toLowerCase())
  const restrictedResponse = typeof g.restrictedResponse === 'string' ? g.restrictedResponse.trim().slice(0, 400) : ''
  const emergencyResponse = typeof g.emergencyResponse === 'string' ? g.emergencyResponse.trim().slice(0, 400) : ''
  if (restrictedTopics.length && !restrictedResponse) fail('Restricted topics need a restricted response.')
  if (emergencyTopics.length && !emergencyResponse) fail('Emergency topics need an emergency response.')
  return { restrictedTopics, restrictedResponse, emergencyTopics, emergencyResponse, rules: textList(g.rules, 'Rules', 12, 240) }
}

export const validateAgentInput = (value: unknown) => {
  if (!isObject(value)) return fail('Agent must be an object.')
  const slug = text(value.slug, 'Slug', 60, 2).toLowerCase()
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) fail('Slug must be lowercase words separated by hyphens.')
  const icon = typeof value.icon === 'string' && EXPERIENCE_ICONS.includes(value.icon as typeof EXPERIENCE_ICONS[number]) ? value.icon : 'bot'
  const actions = list(value.actions, 'Actions', 6, actionOf)
  if (new Set(actions.map(action => action.id)).size !== actions.length) fail('Action ids must be unique.')
  const knowledge = knowledgeOf(value.knowledge)
  if (actions.some(action => action.kind === 'booking') && knowledge.availability.length === 0) fail('Booking actions need at least one availability slot.')
  if (actions.some(action => action.kind === 'lookup') && !knowledge.records.length) fail('Lookup actions need at least one demo record.')
  const sortOrder = Number(value.sort_order ?? 100)
  return {
    slug,
    name: text(value.name, 'Name', 80),
    industry: text(value.industry, 'Industry', 60),
    icon,
    description: text(value.description, 'Description', 400),
    capabilities: textList(value.capabilities, 'Capabilities', 8, 80, 1),
    scenarios: list(value.scenarios, 'Scenarios', 6, (item, i) => {
      if (!isObject(item)) return fail(`Scenario ${i + 1} must be an object.`)
      return { title: text(item.title, `Scenario ${i + 1} title`, 60), caller: text(item.caller, `Scenario ${i + 1} caller line`, 240), agent: text(item.agent, `Scenario ${i + 1} agent line`, 400) }
    }),
    greeting: text(value.greeting, 'Greeting', 300),
    personality: text(value.personality, 'Personality', 300),
    instructions: typeof value.instructions === 'string' ? value.instructions.trim().slice(0, 1200) : '',
    knowledge,
    actions,
    guardrails: guardrailsOf(value.guardrails),
    enabled: value.enabled !== false,
    sort_order: Number.isInteger(sortOrder) && sortOrder >= 0 && sortOrder <= 10000 ? sortOrder : 100,
  }
}

export const validateSettingsInput = (value: unknown) => {
  if (!isObject(value)) return fail('Settings must be an object.')
  const int = (input: unknown, field: string, min: number, max: number) => {
    const number = Number(input)
    if (!Number.isInteger(number) || number < min || number > max) fail(`${field} must be a whole number from ${min} to ${max}.`)
    return number
  }
  const model = (input: unknown, field: string) => {
    if (!EXPERIENCE_MODELS.includes(input as typeof EXPERIENCE_MODELS[number])) fail(`${field} must be one of the supported on-device models.`)
    return input as string
  }
  const stt = value.stt_preference
  if (!['auto', 'browser', 'whisper'].includes(stt as string)) fail('Speech recognition preference must be auto, browser or whisper.')
  return {
    session_seconds: int(value.session_seconds, 'Session length', 15, 600),
    daily_sessions_per_user: int(value.daily_sessions_per_user, 'Daily sessions per user', 1, 500),
    desktop_model: model(value.desktop_model, 'Desktop model'),
    mobile_model: model(value.mobile_model, 'Mobile model'),
    allow_cpu_mode: value.allow_cpu_mode === true,
    allow_neural_voice: value.allow_neural_voice === true,
    stt_preference: stt as 'auto' | 'browser' | 'whisper',
    fallback_enabled: value.fallback_enabled !== false,
  }
}

// Columns the customer dashboard may see. Admin-only fields (sort order, timestamps) are left out.
export const PUBLIC_AGENT_COLUMNS = 'id, slug, name, industry, icon, description, capabilities, scenarios, greeting, personality, instructions, knowledge, actions, guardrails, enabled, sort_order'
