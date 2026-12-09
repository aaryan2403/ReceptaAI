// The reusable conversational brain shared by every demo agent. It never hard-codes an industry: everything comes
// from the agent's configuration (knowledge, actions, guardrails). Each caller turn it:
//   1. checks safety guardrails (emergencies, professional-advice requests),
//   2. tracks the simulated task in progress (booking, lookup, ticket...) and fills its details from speech,
//   3. retrieves the most relevant knowledge,
//   4. builds the prompt the on-device language model answers from, and
//   5. verifies the model's reply (critical facts and safety lines are guaranteed, not left to chance).
// The language model writes every reply in its own words; the engine only supplies facts and task state.
// All "actions" are sandboxed demo simulations held in memory for one session — nothing leaves the browser.
import type { ChatMessage, ExperienceAction, ExperienceAgent, ExperienceSlot } from './types'
import { containsPhrase, digitRuns, normalize, STOPWORDS, titleCase, tokens, wordsToDigits } from './text'

export type CompletedAction = { actionId: string; label: string; kind: ExperienceAction['kind']; ref: string; summary: string; values: Record<string, string> }

export type DialogueState = {
  activeActionId: string | null
  slots: Record<string, string>
  pendingSlot: string | null
  offeredTimes: string[]
  lastService: string | null
  bookedTimes: string[]
  completed: CompletedAction[]
  history: ChatMessage[]
}

export type TurnPlan = {
  messages: ChatMessage[]
  notes: string[]
  safety: 'emergency' | 'restricted' | null
  completed: CompletedAction | null
  mustInclude: { fact: string; sentence: string }[] // facts the spoken reply must contain, with the sentence to add if missing
  unavailable?: string | null // the requested day or time is not open; the caller must be told before other times
  fallbackReply: string // full confirmation, used if the model's reply misses the key details entirely
  deterministicReply: string | null // emergencies skip the model entirely
  safeReply: string // used only if the model's reply fails verification
  allowedText: string // everything the reply may draw facts from (prices, times, numbers)
  grounding: string | null // a confidently retrieved answer the reply must agree with, else this text is spoken
  persona: string | null // the agent's own name, which must never be used to address the caller
  asking: boolean // a task is in progress: the reply must ask for the next detail
  askPattern?: string | null // the question the reply must ask (regex source), e.g. for the caller's name
  picked?: string | null // a time the engine chose for the caller this turn; the caller must hear it
}

export const createDialogueState = (agent: ExperienceAgent): DialogueState => ({
  activeActionId: null, slots: {}, pendingSlot: null, offeredTimes: [], lastService: null, bookedTimes: [], completed: [],
  history: [{ role: 'assistant', content: agent.greeting }],
})

// ---------------------------------------------------------------- knowledge retrieval (BM25-lite, no downloads)

type Chunk = { text: string; terms: string[] }
const chunkCache = new WeakMap<ExperienceAgent, Chunk[]>()
const chunksFor = (agent: ExperienceAgent) => {
  const cached = chunkCache.get(agent)
  if (cached) return cached
  const k = agent.knowledge
  const texts = [
    ...k.faqs.map(faq => `Q: ${faq.q} A: ${faq.a}`),
    ...k.policies.map(policy => `Policy: ${policy}`),
    ...k.services.filter(s => s.description).map(s => `${s.name}: ${s.description}`),
  ]
  const chunks = texts.map(text => ({ text, terms: tokens(text) }))
  chunkCache.set(agent, chunks)
  return chunks
}

export const retrieve = (agent: ExperienceAgent, query: string, limit = 3) => {
  const chunks = chunksFor(agent)
  const queryTerms = new Set(tokens(query))
  if (!queryTerms.size) return []
  const df = new Map<string, number>()
  for (const chunk of chunks) for (const term of new Set(chunk.terms)) df.set(term, (df.get(term) ?? 0) + 1)
  const avg = chunks.reduce((sum, chunk) => sum + chunk.terms.length, 0) / Math.max(1, chunks.length)
  const scored = chunks.map(chunk => {
    let score = 0
    for (const term of queryTerms) {
      const tf = chunk.terms.filter(t => t === term).length
      if (!tf) continue
      const idf = Math.log(1 + (chunks.length - (df.get(term) ?? 0) + 0.5) / ((df.get(term) ?? 0) + 0.5))
      score += idf * (tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * chunk.terms.length / avg))
    }
    return { text: chunk.text, score }
  })
  return scored.filter(item => item.score > 0.3).sort((a, b) => b.score - a.score).slice(0, limit).map(item => item.text)
}

// ---------------------------------------------------------------- slot extraction

const GENERIC = new Set(['service', 'repair', 'appointment', 'visit', 'install', 'installation', 'meeting', 'room', 'reservation', 'free', 'new', 'check'])

export const matchService = (agent: ExperienceAgent, text: string) => {
  const hay = normalize(text)
  let best: { name: string; score: number } | null = null
  for (const service of agent.knowledge.services) {
    let score = 0
    for (const keyword of service.keywords ?? []) if (containsPhrase(hay, keyword)) score += 2 + keyword.split(' ').length
    if (containsPhrase(hay, service.name)) score += 6
    for (const word of tokens(service.name)) if (!GENERIC.has(word) && word.length > 2 && tokens(text).includes(word)) score += 1
    if (score > 0 && (!best || score > best.score)) best = { name: service.name, score }
  }
  return best?.name ?? null
}

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
const dayWords = (text: string) => {
  const hay = normalize(text)
  const found = new Set<string>()
  for (const day of ['today', 'tonight', 'tomorrow', ...DAYS]) if (hay.includes(` ${day}`)) found.add(day)
  if (found.has('tonight')) found.add('today')
  if (hay.includes(' weekend ')) { found.add('saturday'); found.add('sunday') }
  return found
}
const slotDay = (slot: string) => {
  const lower = slot.toLowerCase()
  const days = new Set<string>()
  for (const day of ['today', 'tonight', 'tomorrow', ...DAYS]) if (lower.includes(day)) days.add(day)
  if (days.has('tonight')) days.add('today')
  return days
}
const parseClock = (value: string) => {
  const match = value.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i)
  if (!match) return null
  let hour = Number(match[1]) % 12
  if (match[3].toLowerCase() === 'pm') hour += 12
  return hour * 60 + Number(match[2] ?? 0)
}
// Times a caller asked for: "10", "10:30", "ten thirty am", "2 pm", "noon", "morning".
const requestedTimes = (text: string) => {
  const hay = ` ${wordsToDigits(text.toLowerCase().replace(/\./g, '').replace(/o'clock/g, ''))} `
  const results: { minutes: number; meridiem: boolean }[] = []
  const re = /(?:^|\s)(?:at\s+|around\s+|for\s+)?(\d{1,2})(?:(?::|\s)(\d{2}))?\s*(am|pm|a m|p m)?(?=\s)/g
  let match: RegExpExecArray | null
  while ((match = re.exec(hay))) {
    const hour = Number(match[1])
    const minute = Number(match[2] ?? 0)
    const meridiem = match[3]?.replace(' ', '')
    const explicit = !!meridiem || /\b(at|around)\s+$/.test(hay.slice(Math.max(0, match.index - 8), match.index + 1)) || /^\s*(at|around)\s/.test(match[0]) || !!match[2]
    if (!explicit || hour < 1 || hour > 12 || minute > 59) continue
    let h = hour % 12
    if (meridiem === 'pm') h += 12
    results.push({ minutes: h * 60 + minute, meridiem: !!meridiem })
  }
  if (/\bnoon\b/.test(hay)) results.push({ minutes: 12 * 60, meridiem: true })
  return results
}
const periodOf = (text: string) => {
  const hay = normalize(text)
  if (hay.includes(' morning ')) return [0, 12 * 60] as const
  if (hay.includes(' afternoon ')) return [12 * 60, 17 * 60] as const
  if (hay.includes(' evening ') || hay.includes(' tonight ')) return [17 * 60, 24 * 60] as const
  return null
}

export const openTimes = (agent: ExperienceAgent, state: DialogueState) =>
  agent.knowledge.availability.filter(slot => !state.bookedTimes.includes(slot))

const ORDINALS: [RegExp, number][] = [[/\b(first|earliest|soonest|1st)\b/, 0], [/\b(second|2nd)\b/, 1], [/\b(third|3rd)\b/, 2], [/\b(last|latest)\b/, -1]]
const AFFIRM = /^\s*(yes|yeah|yep|sure|ok|okay|perfect|great|sounds good|that works|that's fine|that one|works for me|book it|let's do it|please)\b/

export const matchTime = (agent: ExperienceAgent, state: DialogueState, text: string): { time: string | null; candidates: string[]; missed?: boolean } => {
  const open = openTimes(agent, state)
  const hay = normalize(text)
  for (const [pattern, index] of ORDINALS) {
    if (pattern.test(hay) && (state.offeredTimes.length || /\b(available|one|slot|time|appointment|opening)\b/.test(hay))) {
      const list = state.offeredTimes.length ? state.offeredTimes.filter(t => open.includes(t)) : open
      const pickTime = index === -1 ? list[list.length - 1] : list[index]
      if (pickTime) return { time: pickTime, candidates: [] }
    }
  }
  const days = dayWords(text)
  const times = requestedTimes(text)
  const period = periodOf(text)
  let candidates = open
  if (days.size) candidates = candidates.filter(slot => [...slotDay(slot)].some(day => days.has(day)))
  if (times.length) {
    const exact = candidates.filter(slot => {
      const clock = parseClock(slot)
      return clock !== null && times.some(t => t.meridiem ? t.minutes === clock : t.minutes % 720 === clock % 720)
    })
    if (exact.length === 1) return { time: exact[0], candidates: [] }
    if (exact.length > 1) return { time: null, candidates: exact }
    return { time: null, candidates: days.size ? candidates : [], missed: true } // the requested clock time is not open
  }
  if (period) {
    candidates = candidates.filter(slot => {
      const clock = parseClock(slot)
      return clock === null || (clock >= period[0] && clock < period[1])
    })
  }
  if ((days.size || period) && candidates.length === 1) return { time: candidates[0], candidates: [] }
  if (days.size || period) return { time: null, candidates }
  // Slots like "Friday night" have no clock time; match the whole phrase.
  const literal = open.find(slot => containsPhrase(hay, slot))
  if (literal) return { time: literal, candidates: [] }
  if (state.pendingSlot === 'time' && state.offeredTimes.length === 1 && AFFIRM.test(hay)) return { time: state.offeredTimes[0], candidates: [] }
  // Right after times were offered, a bare hour ("eleven works") picks the matching offered time.
  if (state.pendingSlot === 'time' && state.offeredTimes.length) {
    const offered = state.offeredTimes.filter(slot => open.includes(slot))
    const spoken = [...wordsToDigits(text.toLowerCase()).matchAll(/(?:^|[^\d:])(\d{1,2})(?::(\d{2}))?(?![\d:])/g)]
      .map(match => ({ hour: Number(match[1]), minute: Number(match[2] ?? 0) }))
      .filter(value => value.hour >= 1 && value.hour <= 12 && value.minute < 60)
    const hits = offered.filter(slot => {
      const clock = parseClock(slot)
      return clock !== null && spoken.some(value => (value.hour % 12) * 60 + value.minute === clock % 720)
    })
    if (hits.length === 1) return { time: hits[0], candidates: [] }
  }
  return { time: null, candidates: [] }
}

const NAME_STOP = new Set(['looking', 'calling', 'trying', 'not', 'interested', 'here', 'good', 'fine', 'great', 'just', 'wondering', 'having', 'going',
  'the', 'a', 'sorry', 'still', 'new', 'locked', 'available', 'free', 'ok', 'okay', 'sure', 'yes', 'yeah', 'no', 'hoping', 'in', 'on', 'at', 'with', 'an',
  'booking', 'confused', 'phoning', 'ready', 'done', 'glad', 'happy', 'thinking', 'asking'])
const cleanName = (raw: string) => {
  const words = raw.replace(/[^A-Za-z' -]/g, ' ').trim().split(/\s+/).filter(Boolean)
  const kept: string[] = []
  for (const word of words) {
    const lower = word.toLowerCase()
    if (['and', 'my', 'number', 'phone', 'please', 'thanks', 'thank', 'from', 'calling', 'speaking', 'here', 'i', 'i\'m', 'it\'s', 'is', 'name', 'name\'s', 'this', 'for', 'reservation', 'under', 'the', 'booking'].includes(lower)) {
      if (kept.length) break
      continue
    }
    kept.push(word)
    if (kept.length === 3) break
  }
  if (!kept.length || NAME_STOP.has(kept[0].toLowerCase())) return null
  return titleCase(kept.join(' '))
}
export const extractName = (text: string, pending: boolean) => {
  // "under X" names a reservation, but "leaking under the sink" does not; "this is X" only opens a call.
  const patterns = [/\bmy name is ([a-z' -]+)/i, /\bname'?s ([a-z' -]+)/i, /^\W*(?:hi|hello|hey)?\W*this is ([a-z' -]+)/i,
    /\bunder (?:the name (?:of )?)?(?!(?:the|a|an|my|your|our|this|that|it|there|here|warranty|cover|budget)\b)([a-z' -]+)/i, /\bcall me ([a-z' -]+)/i]
  if (pending) patterns.push(/\bthis is ([a-z' -]+)/i, /\b(?:i'm|i am|it's|it is) ([a-z' -]+)/i)
  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (match) {
      const name = cleanName(match[1])
      if (name) return name
    }
  }
  if (pending) {
    const words = text.replace(/[^A-Za-z' -]/g, ' ').trim().split(/\s+/).filter(Boolean)
    const meaningful = words.filter(word => !STOPWORDS.has(word.toLowerCase()))
    if (words.length <= 4 && meaningful.length >= 1 && meaningful.length <= 3 && !/\d/.test(text)) return cleanName(meaningful.join(' '))
  }
  return null
}

const extractNumber = (text: string, pending: boolean) => {
  const hay = ` ${wordsToDigits(text.toLowerCase())} `
  const patterns = [/(?:party of|table for|group of|reservation for)\s+(\d{1,2})\b/, /\b(\d{1,2})\s+(?:people|persons|guests|adults|of us|ppl)\b/, /\bfor\s+(\d{1,2})\b(?!\s*(?::|am|pm|o'clock|\d))(?!\s+(?:on|at|tonight|tomorrow))?/]
  for (const pattern of patterns) {
    const match = hay.match(pattern)
    if (match && Number(match[1]) >= 1 && Number(match[1]) <= 30) {
      // "for 7 tonight" is ambiguous; only accept "for N" when N is not also the requested time.
      if (pattern === patterns[2] && requestedTimes(text).some(t => t.minutes % 720 === (Number(match[1]) % 12) * 60) && !/(people|guests|of us)/.test(hay)) continue
      return match[1]
    }
  }
  if (pending) {
    const lone = hay.match(/\b(\d{1,2})\b/)
    if (lone && Number(lone[1]) >= 1 && Number(lone[1]) <= 30) return lone[1]
  }
  return null
}

const FILLER = /^(hi|hello|hey|um|uh|yeah|yes|so|well|okay|ok)[, ]+|^(i'd like to|i would like to|i want to|i need to|i'm calling to|i am calling to|can you|could you|please|i)\s+/i
const cleanDetails = (text: string) => {
  let value = text.trim().replace(/[.?!]+$/, '')
  for (let i = 0; i < 3; i++) value = value.replace(FILLER, '')
  return value.length > 140 ? `${value.slice(0, 137)}...` : value
}
// Words left once the matched trigger phrases are removed: "i want to open a ticket" leaves nothing useful,
// "i lost my debit card" leaves "card", "my outlook keeps crashing" leaves "outlook keep".
const contentWords = (text: string, action: ExperienceAction) => {
  let rest = normalize(text)
  for (const trigger of action.triggers) {
    const phrase = normalize(trigger).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    if (phrase) rest = rest.replace(new RegExp(`\\s${phrase}(?:s|es|ed|d|ing|ning|ping)?(?=\\s)`, 'g'), ' ')
  }
  return tokens(rest).filter(word => !['ticket', 'claim', 'request', 'open', 'make', 'start', 'file', 'report', 'create', 'help', 'issue', 'problem'].includes(word))
}

const extractSlot = (agent: ExperienceAgent, state: DialogueState, action: ExperienceAction, slot: ExperienceSlot, text: string, isTrigger: boolean) => {
  const pending = state.pendingSlot === slot.key
  switch (slot.type) {
    case 'service': return matchService(agent, text) ?? (isTrigger || !state.lastService ? null : state.lastService)
    case 'time': return matchTime(agent, state, text).time
    case 'name': return extractName(text, pending)
    case 'number': return extractNumber(text, pending)
    case 'phone': {
      const run = digitRuns(text).find(digits => digits.length >= 7 && digits.length <= 11)
      return run ?? null
    }
    case 'reference': {
      const runs = digitRuns(text).filter(digits => digits.length >= 3 && digits.length <= 10)
      const known = runs.find(digits => agent.knowledge.records?.some(record => record.id === digits))
      return known ?? (pending || runs.some(r => r.length >= 4) ? runs.find(r => r.length >= 4) ?? null : null)
    }
    case 'text': {
      if (pending) return cleanDetails(text) || null
      if (isTrigger && contentWords(text, action).length >= 1) return cleanDetails(text)
      return null
    }
  }
}

// ---------------------------------------------------------------- action detection

const CANCEL = /\b(never ?mind|forget (it|that)|cancel that|don't worry about it|no thanks|scratch that)\b/

// The FAQ a caller's question matches: at least half of the FAQ question's key words.
// Callers ask "how fast" or "how soon" where the FAQ says "how long"; hyphens vary ("cut-off", "cutoff").
const FAQ_SYNONYMS: Record<string, string> = { fast: 'long', quick: 'long', quickly: 'long', soon: 'long', cutoff: 'cut' }
const faqTerms = (value: string) => {
  const joined = value.replace(/-/g, ' ').replace(/\b(pick|drop|check|sign|log|set|back) (up|off|in|out)\b/gi, '$1$2')
  const words = tokens(joined).map(word => FAQ_SYNONYMS[word] ?? word)
  return [...new Set(words.filter(word => !STOPWORDS.has(word) && word !== 'off'))]
}
export const faqFor = (agent: ExperienceAgent, text: string) => {
  const asked = new Set(faqTerms(text))
  let best: { faq: ExperienceAgent['knowledge']['faqs'][number]; ratio: number; hits: number } | null = null
  for (const faq of agent.knowledge.faqs) {
    const terms = faqTerms(faq.q)
    if (!terms.length) continue
    const hits = terms.filter(term => asked.has(term)).length
    const ratio = hits / terms.length
    if (ratio >= 0.5 && (!best || ratio > best.ratio || (ratio === best.ratio && hits > best.hits))) best = { faq, ratio, hits }
  }
  return best?.faq ?? null
}
// A question asking for information ("Do you offer a free trial?"), as opposed to a request ("Can I book a demo?").
const REQUEST = /\b(book|schedule|reserve|set up|sign me up|cancel|reschedule|open a|start a|file a|make a|i want|i need|i'd like|i would like|please|can i get|can you (book|set|open|start|send|arrange|transfer|connect))\b/
const isPlainQuestion = (text: string) => {
  const hay = normalize(text).trim()
  return (text.includes('?') || /^(how|what|when|where|which|why|who|do you|does|is|are|will)\b/.test(hay)) && !REQUEST.test(hay)
}

export const detectAction = (agent: ExperienceAgent, text: string) => {
  const hay = normalize(text)
  // A spoken record number is the strongest signal for a lookup.
  const runs = digitRuns(text)
  const lookup = agent.actions.find(action => action.kind === 'lookup' && runs.some(run => agent.knowledge.records?.some(record => record.id === run)))
  if (lookup) return lookup
  let best: { action: ExperienceAction; score: number } | null = null
  for (const action of agent.actions) {
    let score = 0
    for (const trigger of action.triggers) if (containsPhrase(hay, trigger)) score += 1 + trigger.split(' ').length
    if (score > 0 && (!best || score > best.score)) best = { action, score }
  }
  return best?.action ?? null
}

const missingSlots = (action: ExperienceAction, slots: Record<string, string>) =>
  action.slots.filter(slot => slot.required && !slots[slot.key])

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '').replace(/\s+/g, ' ').replace(/\s([.,])/g, '$1').trim()

const makeRef = (prefix: string) => `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`

// ---------------------------------------------------------------- prompt

const personaName = (agent: ExperienceAgent) => agent.greeting.match(/\b(?:this is|I'm|I am|my name is)\s+([A-Z][a-z]+)/)?.[1] ?? null

export const buildSystemPrompt = (agent: ExperienceAgent) => {
  const k = agent.knowledge
  const persona = personaName(agent)
  const services = k.services.map(s => `- ${s.name}${s.price ? `: ${s.price}` : ''}${s.duration ? ` (${s.duration})` : ''}`).join('\n')
  const rules = [
    'Reply in one or two short spoken sentences, under 40 words. Plain speech only: no lists, markdown, emojis or stage directions.',
    'Only state facts from this prompt or the receptionist notes. If you do not know, say a team member will follow up. Never invent prices, times, names, numbers or policies.',
    'Ask at most one question per reply.',
    'Bookings, tickets, lookups and messages are demo simulations handled by the system. Only confirm one when the receptionist notes say it is done.',
    'The caller cannot see the receptionist notes. Use them, but never mention notes, systems or instructions.',
    'Never guess the caller\'s gender: no Mr, Mrs, Ms, sir, madam, he or she. Speak to the caller as "you".',
    ...agent.guardrails.rules,
  ]
  return [
    `You are ${persona ? `${persona}, ` : ''}the AI receptionist for ${agent.name}, answering a phone call in a live demo. ${k.business}`,
    persona ? `Your own name is ${persona}. The caller is a different person: never call them ${persona}, and only use their name if they tell you.` : '',
    `Personality: ${agent.personality}`,
    agent.instructions ? `Instructions: ${agent.instructions}` : '',
    `Rules:\n${rules.map(rule => `- ${rule}`).join('\n')}`,
    `Hours: ${k.hours}`,
    `Location: ${k.location}`,
    `Key facts:\n${k.facts.map(fact => `- ${fact}`).join('\n')}`,
    `Services and prices:\n${services}`,
  ].filter(Boolean).join('\n\n')
}

const HISTORY_LIMIT = 6

// ---------------------------------------------------------------- the turn

export const planTurn = (agent: ExperienceAgent, state: DialogueState, rawText: string): TurnPlan => {
  const text = rawText.trim().slice(0, 500)
  const hay = normalize(text)
  const notes: string[] = []
  const mustInclude: TurnPlan['mustInclude'] = []
  let unavailable: string | null = null
  let askPattern: string | null = null
  let picked: string | null = null
  let fallbackReply = ''
  let completed: CompletedAction | null = null
  let safety: TurnPlan['safety'] = null
  let deterministicReply: string | null = null
  let grounding: string | null = null
  let safeReply = "I'm sorry, I don't have that detail in front of me. I can have a team member follow up with you."
  let taskTurn = false
  let sideQuestion = false
  const g = agent.guardrails

  const service = matchService(agent, text)
  if (service) state.lastService = service

  if (g.emergencyTopics.some(topic => containsPhrase(hay, topic))) {
    safety = 'emergency'
    deterministicReply = emergencyLine(agent)
    state.activeActionId = null
    state.pendingSlot = null
  } else if (g.restrictedTopics.some(topic => containsPhrase(hay, topic))) {
    safety = 'restricted'
    notes.push(`SAFETY: The caller is asking for professional advice you must not give. ${g.restrictedResponse} Do not answer the advice question itself.`)
    safeReply = RESTRICTED_FALLBACK
  }

  if (!deterministicReply) {
    // Continue, switch or start a simulated task.
    let action = state.activeActionId ? agent.actions.find(a => a.id === state.activeActionId) ?? null : null
    let isTrigger = false
    if (action && CANCEL.test(hay)) {
      notes.push(`The caller no longer wants to ${action.label.toLowerCase()}. Acknowledge that and ask if there's anything else.`)
      state.activeActionId = null
      state.pendingSlot = null
      state.slots = {}
      action = null
    } else {
      // A plain question that an FAQ answers is answered, not turned into a task ("How long do refunds take?").
      // Quotes are answers themselves, and a lookup with a record number is what the caller wants, so those still run.
      const found = safety === 'restricted' ? null : detectAction(agent, text)
      const exempt = found?.kind === 'quote' || (found?.kind === 'lookup' && digitRuns(text).length > 0)
      const faq = found && !exempt && isPlainQuestion(text) ? faqFor(agent, text) : null
      // The task still wins when the caller used one of its words that the FAQ is not about ("status of my application").
      const faqWords = new Set(faq ? faqTerms(faq.q) : [])
      const taskWord = !!found && found.triggers.some(trigger => containsPhrase(hay, trigger) && faqTerms(trigger).some(word => !faqWords.has(word)))
      const detected = faq && !taskWord ? null : found
      if (detected && (!action || (detected.id !== action.id && !actionProgress(agent, state, action, text)))) {
        action = detected
        isTrigger = true
        state.activeActionId = detected.id
        state.slots = {}
        state.pendingSlot = null
        state.offeredTimes = []
        // Remember a service mentioned earlier in the call.
        const serviceSlot = detected.slots.find(slot => slot.type === 'service')
        if (serviceSlot && !service && state.lastService) state.slots[serviceSlot.key] = state.lastService
      }
    }

    // A side question mid-task ("Is there student housing?") is answered; the task waits for the next turn.
    const side = action && !isTrigger && isPlainQuestion(text) && !actionProgress(agent, state, action, text) ? faqFor(agent, text) : null
    if (action && side) {
      const pending = action.slots.find(slot => slot.key === state.pendingSlot) ?? missingSlots(action, state.slots)[0]
      sideQuestion = true
      grounding = side.a
      safeReply = `${side.a}${pending ? ` ${askFor(pending)}` : ''}`
      notes.push(`The caller asked a side question during ${action.label} (demo). Answer it: ${side.a}${pending ? ` Then ask again: ${pending.ask}` : ''}`)
      action = null
    }

    if (action) {
      taskTurn = true
      const before = { ...state.slots }
      for (const slot of action.slots) {
        // A caller can change their mind: an explicit new service, time or party size replaces the earlier one.
        const replaceable = slot.type === 'service' || slot.type === 'time' || slot.type === 'number'
          || (slot.type === 'name' && /\b(my name is|name's|call me)\b/i.test(text))
        if (state.slots[slot.key] && !replaceable) continue
        const value = slot.type === 'service' ? service : extractSlot(agent, state, action, slot, text, isTrigger)
        if (value) state.slots[slot.key] = value
      }
      const missing = missingSlots(action, state.slots)
      if (!missing.length) {
        completed = completeAction(agent, state, action)
        if (completed) {
          if (action.kind === 'lookup' && completed.ref === '') {
            notes.push(completed.summary)
            safeReply = "I couldn't find that number. Could you read it to me again?"
            completed = null
          } else {
            notes.push(`DONE: ${completed.summary} Confirm this to the caller in your own words${completed.ref ? `, and say the reference ${completed.ref}` : ''}. Then ask if there's anything else.`)
            fallbackReply = completed.summary
            safeReply = `${completed.summary} Is there anything else I can help with?`
            if (completed.kind === 'lookup') mustInclude.push({ fact: completed.ref, sentence: completed.summary })
            else if (completed.ref) mustInclude.push({ fact: completed.ref, sentence: `Your reference number is ${completed.ref}.` })
            const price = completed.kind === 'quote' ? completed.summary.match(/\$[\d,]+(?:\.\d+)?/)?.[0] : null
            if (price) mustInclude.push({ fact: price, sentence: completed.summary })
            const when = action.kind === 'booking' ? Object.values(completed.values).find(v => /\d:\d\d|night/i.test(v)) : null
            if (when) mustInclude.push({ fact: when.replace(/^(today|tonight|tomorrow|\w+day)\s+/i, ''), sentence: completed.summary })
          }
        }
      } else {
        const next = missing[0]
        state.pendingSlot = next.key
        safeReply = askFor(next)
        askPattern = next.type === 'reference'
          ? `${ASK_PATTERNS.reference}|${next.label.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`
          : ASK_PATTERNS[next.type] ?? null
        // A time chosen for the caller this turn (the only opening that day) is said before the next question.
        const timeSlot = action.slots.find(slot => slot.type === 'time')
        const chosen = timeSlot && next.type !== 'time' ? state.slots[timeSlot.key] : null
        if (chosen && chosen !== before[timeSlot!.key]) {
          picked = `I can do ${chosen}.`
          safeReply = `${picked} ${safeReply}`
        }
        const collected = Object.entries(state.slots).map(([key, value]) => `${action.slots.find(s => s.key === key)?.label ?? key}: ${value}`).join('; ')
        notes.push(`TASK IN PROGRESS: ${action.label} (demo).${collected ? ` Collected so far: ${collected}.` : ''} Next step: ${next.ask}`)
        if (next.type === 'time') {
          const { candidates, missed } = matchTime(agent, state, text)
          // Keep offering the same times (for example, tomorrow's) until the caller picks one or asks for another day.
          const stillOffered = state.offeredTimes.filter(slot => openTimes(agent, state).includes(slot))
          const options = (candidates.length ? candidates : stillOffered.length ? stillOffered : openTimes(agent, state)).slice(0, 3)
          state.offeredTimes = options
          const asked = requestedTimes(text).length || dayWords(text).size
          if (asked && (!candidates.length || missed)) {
            // Say plainly that the requested day or time is not open, rather than silently offering other times.
            const wanted = [...dayWords(text)].find(day => day !== 'tonight')
            const when = !wanted ? '' : wanted === 'today' || wanted === 'tomorrow' ? ` ${wanted}` : ` on ${wanted[0].toUpperCase()}${wanted.slice(1)}`
            const dayHasTimes = wanted && openTimes(agent, state).some(slot => slotDay(slot).has(wanted))
            unavailable = !wanted || dayHasTimes ? `I'm sorry, that time isn't open${when}.` : `I'm sorry, I don't have anything open${when}.`
          }
          safeReply = `${unavailable ? `${unavailable} ` : ''}I have ${joinList(options)}. Which works best for you?`
          askPattern = options.map(option => (option.match(/\d{1,2}:\d\d/) ?? [option])[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') || null
          notes.push(`${unavailable ? 'That exact time is not open. ' : ''}Open times to offer: ${options.join(', ')}. Only offer these.`)
        }
        if (next.type === 'reference' && agent.knowledge.records?.length) {
          const tried = digitRuns(text).find(run => run.length >= 3)
          if (tried) notes.push(`No demo record matches ${tried}. Ask them to check the number.`)
          notes.push(`(Demo sample numbers the caller can use: ${agent.knowledge.records.map(record => record.id).join(', ')}.)`)
        }
        if (next.type === 'service') notes.push(`Services offered: ${agent.knowledge.services.map(s => s.name).join(', ')}.`)
      }
    }

    const asksHours = /\b(hours?|open|close[sd]?|closing|opening|weekend|saturday|sunday|holiday)\b/.test(hay) && !action
    if (asksHours) notes.push(`Hours: ${agent.knowledge.hours}`)
    if (/\b(where|address|located|location|parking|directions|area|serve|service area)\b/.test(hay)) notes.push(`Location: ${agent.knowledge.location}`)
    const facts = completed || (taskTurn && state.pendingSlot) ? [] : retrieve(agent, text)
    if (facts.length) {
      notes.push(`Relevant info: ${facts.join(' | ')}`)
      if (!taskTurn && !safety && !sideQuestion) safeReply = facts[0].replace(/^Q: .*? A: /, '').replace(/^Policy: /, '')
    }
    // A clear FAQ or hours question has one right answer: the reply must agree with it (checked in finaliseReply).
    if (!taskTurn && !safety && !action && !sideQuestion) {
      const faq = faqFor(agent, text)
      if (faq) {
        grounding = faq.a
        if (!facts.some(fact => fact.includes(faq.a))) notes.push(`Relevant info: Q: ${faq.q} A: ${faq.a}`)
      } else if (asksHours) {
        grounding = `Our hours are ${agent.knowledge.hours.replace(/\.$/, '')}.`
      }
      if (grounding) safeReply = grounding
    }
    if (service && !action) {
      const info = agent.knowledge.services.find(s => s.name === service)
      if (info?.price) {
        notes.push(`${info.name}: ${info.price}${info.duration ? `, ${info.duration}` : ''}.`)
        if (!facts.length && !safety) safeReply = `${info.name} is ${info.price}. Would you like me to book that for you?`
        // A direct price question about a known service has one right answer.
        if (!safety && !taskTurn && !grounding && /\b(how much|price|cost|fee|fees|tuition|charge|rate)\b/.test(hay)) {
          grounding = `${info.name} is ${info.price}${info.duration ? `, ${info.duration}` : ''}.`
          safeReply = grounding
        }
      }
    }
  }

  const history = state.history.slice(-HISTORY_LIMIT)
  const userContent = notes.length ? `${text}\n\n[Receptionist notes, private: ${notes.join(' ')}]` : text
  const messages: ChatMessage[] = [{ role: 'system', content: buildSystemPrompt(agent) }, ...history, { role: 'user', content: userContent }]
  const allowedText = [messages[0].content, ...history.map(m => m.content), userContent].join(' ')
  return { messages, notes, safety, completed, mustInclude, unavailable, askPattern, picked, fallbackReply, deterministicReply, safeReply, allowedText, grounding, persona: personaName(agent),
    asking: !!state.pendingSlot && !sideQuestion && !completed && safety === null && deterministicReply === null }
}

const joinList = (items: string[]) => items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`
// What a mid-task question must mention, by the type of detail being collected.
const ASK_PATTERNS: Partial<Record<ExperienceSlot['type'], string>> = {
  name: '\\bname\\b',
  number: '\\b(how many|people|guests|party|number)\\b',
  reference: '\\b(number|reference|code|id)\\b',
}
const askFor = (slot: ExperienceSlot) => {
  if (slot.type === 'name') return 'Could I get your name, please?'
  if (slot.type === 'number') return 'How many people will that be for?'
  if (slot.type === 'reference') return `Could you read me the ${slot.label.toLowerCase()}?`
  if (slot.type === 'service') return 'What can we help you with today?'
  return `Could you tell me the ${slot.label.toLowerCase()}?`
}

// Does this utterance move the active task forward? Used to avoid jumping to another task mid-way.
const actionProgress = (agent: ExperienceAgent, state: DialogueState, action: ExperienceAction, text: string) =>
  action.slots.some(slot => !state.slots[slot.key] && !!extractSlot(agent, state, action, slot, text, false))

const completeAction = (agent: ExperienceAgent, state: DialogueState, action: ExperienceAction): CompletedAction | null => {
  const values: Record<string, string> = { ...state.slots }
  state.activeActionId = null
  state.pendingSlot = null
  state.offeredTimes = []
  state.slots = {}
  if (action.kind === 'lookup') {
    const refSlot = action.slots.find(slot => slot.type === 'reference')!
    const record = agent.knowledge.records?.find(item => item.id === values[refSlot.key])
    if (!record) {
      // Keep the lookup open so the caller can correct the number.
      state.activeActionId = action.id
      state.pendingSlot = refSlot.key
      return { actionId: action.id, label: action.label, kind: action.kind, ref: '', values,
        summary: `No demo record matches ${values[refSlot.key]}. Ask the caller to check the number. (Demo sample numbers: ${agent.knowledge.records?.map(r => r.id).join(', ')}.)` }
    }
    const done = { actionId: action.id, label: action.label, kind: action.kind, ref: record.id, values, summary: fill(action.confirm, { ...values, record: record.summary }) }
    state.completed.push(done)
    return done
  }
  if (action.kind === 'quote') {
    const serviceKey = action.slots.find(slot => slot.type === 'service')!.key
    const info = agent.knowledge.services.find(s => s.name === values[serviceKey])
    const done = { actionId: action.id, label: action.label, kind: action.kind, ref: '', values, summary: fill(action.confirm, { ...values, price: info?.price ?? 'quoted on site' }) }
    state.completed.push(done)
    return done
  }
  const ref = makeRef(action.refPrefix)
  const timeSlot = action.slots.find(slot => slot.type === 'time')
  if (timeSlot && values[timeSlot.key]) state.bookedTimes.push(values[timeSlot.key])
  for (const slot of action.slots) if (!values[slot.key]) values[slot.key] = slot.type === 'number' ? '2' : ''
  const done = { actionId: action.id, label: action.label, kind: action.kind, ref, values, summary: fill(action.confirm, { ...values, ref }) }
  state.completed.push(done)
  return done
}

const emergencyLine = (agent: ExperienceAgent) => {
  const instruction = agent.guardrails.emergencyResponse
  const base = 'This sounds like an emergency. Please call 911 right away'
  if (/gas utility/i.test(instruction)) return 'Please leave the building right now and call 911 or your gas utility from outside. Your safety comes first; call us back once you are safe.'
  if (/988/.test(instruction)) return 'Please hang up and call 911 now, or go to the nearest emergency department. If you are thinking about harming yourself, you can also call or text 988.'
  if (/circuit|panel/i.test(instruction)) return 'Please stay away from it, switch off that circuit at the panel only if it is safe, and call 911 if there is smoke, fire or an injury.'
  if (/outside|get everyone/i.test(instruction)) return 'Please get everyone outside right now and call 911 from outside. We can help once everyone is safe.'
  return `${base}. Once everyone is safe, we're here to help.`
}

// ---------------------------------------------------------------- reply verification

const RESTRICTED_FALLBACK = "I'm sorry, I'm not able to give professional advice on that, but I can book you with someone qualified who can help. Would you like that?"

export const cleanReply = (raw: string) => raw
  .replace(/<think>[\s\S]*?<\/think>/gi, ' ')
  .replace(/\[(private |receptionist )?(notes?|guidance)[^\]]*\]?/gi, ' ')
  .replace(/^(assistant|receptionist|agent|ai)\s*:\s*/i, '')
  .replace(/[*_#`>|]/g, '')
  .replace(/^\s*[-•]\s*/gm, '')
  .replace(/\((?:demo|note)[^)]*\)/gi, '')
  // The model must not guess the caller's gender from a name.
  .replace(/\b(?:Mr|Mrs|Ms|Miss|Mx)\.?\s+(?=[A-Z])/g, '')
  .replace(/\s+/g, ' ')
  .trim()

export const limitSentences = (text: string, max = 3) => {
  const sentences = text.match(/(?:\d\.\d|[^.!?])+[.!?]+["')]*|(?:\d\.\d|[^.!?])+$/g) ?? [text]
  return sentences.slice(0, max).map(sentence => sentence.trim()).join(' ')
}

// Applies the plan's guarantees to whatever the model produced.
// Sensitive data the receptionist must never request, in any industry.
const SENSITIVE_REQUEST = /\b(card number|credit card number|debit card number|\bpin\b|password|passcode|security code|cvv|cvc|social insurance|\bsin\b|account number|mfa code|verification code|one-time code|date of birth|health card number)\b/i
// Talking about its own instructions instead of to the caller.
const META = /\b(the caller|receptionist notes?|private notes?|the notes|guidance|system prompt|as an ai language model|i am an ai model)\b/i
const squashText = (value: string) => value.toLowerCase().replace(/[\s,-]/g, '')

// Every price, clock time, long number or reference code in the reply must exist in what the model was given.
export const unsupportedFacts = (sentence: string, allowedText: string) => {
  const allowed = squashText(allowedText)
  const facts = [
    ...(sentence.match(/\$\s?\d[\d,]*(?:\.\d+)?/g) ?? []),
    ...(sentence.match(/\b\d{1,2}:\d{2}\b/g) ?? []),
    ...(sentence.match(/\b[A-Z]{2,6}-\d{3,5}\b/g) ?? []),
    ...(sentence.match(/\b\d{4,}\b/g) ?? []),
    ...(sentence.match(/\b\d{1,3}%/g) ?? []),
  ]
  return facts.filter(fact => !allowed.includes(squashText(fact)))
}

export const verifyReply = (reply: string, plan: Pick<TurnPlan, 'allowedText'>) => {
  const sentences = splitSentences(reply)
  const kept = sentences.filter(sentence => !SENSITIVE_REQUEST.test(sentence) && !META.test(sentence) && !unsupportedFacts(sentence, plan.allowedText).length)
  return { text: kept.join(' '), dropped: sentences.length - kept.length }
}

const REFUSAL = /\b(can't|cannot|can not|unable to|not able to)\s+(assist|help)\b/i
const DAY_WORD = /\b(today|tonight|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi
// Claims that something was booked, reserved, logged or sent. Only true on the turn the engine completes an action.
const CONFIRM_CLAIM = /\b(has been|have been|is now|is|are|i've|i have|we've|we have|all)\s+(booked|reserved|scheduled|confirmed|logged|submitted|created|sent|set up)\b|\b(your|the) (reference|confirmation|ticket|claim) number is\b/i

// Splits text into sentences without breaking decimals such as "$4.95". No lookbehind: older iOS Safari cannot parse it.
export const splitSentences = (text: string) =>
  text.match(/(?:\d\.\d|[^.!?])+[.!?]*["')]*/g)?.map(part => part.trim()).filter(Boolean) ?? []

// Words that change what a fact means ("waived with a $3,000 balance"); a reply must not drop them.
const QUALIFIERS = ['waived', 'not', 'no', 'never', 'only', 'except', 'excluding', 'unless', 'free', 'without']
// A fact with numbers ("30 days", "$4.95") must keep at least one of them, and add no new ones.
const changesNumbers = (reply: string, fact: string) => {
  const numbers = (text: string) => (wordsToDigits(text.toLowerCase()).match(/\d+(?:[.,:]\d+)*/g) ?? []).map(n => n.replace(/,/g, ''))
  const inFact = numbers(fact)
  if (!inFact.length) return false
  const inReply = numbers(reply)
  return !inReply.some(n => inFact.includes(n)) || inReply.some(n => !inFact.includes(n))
}
// Day relations the reply may not add when the fact does not say them ("11:00 AM the day prior").
const DAY_RELATIONS = ['prior', 'previous', 'yesterday', 'tomorrow', 'next', 'weekly', 'monthly', 'weekend', 'weekends']
const dropsQualifier = (reply: string, fact: string) => {
  const words = (text: string) => new Set(text.toLowerCase().match(/[a-z]+/g) ?? [])
  const inFact = words(fact), inReply = words(reply)
  return QUALIFIERS.some(word => inFact.has(word) && !inReply.has(word))
    || DAY_RELATIONS.some(word => inReply.has(word) && !inFact.has(word))
}

const agreesWith = (reply: string, fact: string) => {
  const key = [...new Set(tokens(fact).filter(word => (word.length > 3 && !STOPWORDS.has(word)) || /\d/.test(word)))]
  if (!key.length) return true
  const said = new Set(tokens(reply))
  return key.filter(word => said.has(word)).length / key.length >= 0.3
}

export const finaliseReply = (plan: TurnPlan, modelText: string) => {
  if (plan.deterministicReply) return plan.deterministicReply
  let reply = limitSentences(cleanReply(modelText))
  // The agent's own name is never a way to address the caller ("Sure thing, Riley").
  if (plan.persona) {
    const name = plan.persona
    reply = reply.replace(new RegExp(`(^|[.!?]\\s+)${name},\\s*(\\w)`, 'g'), (_m, lead: string, next: string) => `${lead}${next.toUpperCase()}`)
      .replace(new RegExp(`,\\s*${name}(?=[.!?,])`, 'g'), '')
  }
  // Nothing is confirmed unless the engine completed it this turn.
  if (!plan.completed) {
    const sentences = splitSentences(reply)
    const kept = sentences.filter(sentence => !CONFIRM_CLAIM.test(sentence))
    if (kept.length !== sentences.length) reply = kept.length ? `${kept.join(' ')}${kept.join(' ').includes('?') ? '' : ` ${plan.safeReply}`}` : plan.safeReply
  }
  // Refusing an ordinary request is never right; real limits are handled by the guardrails.
  if (!plan.safety) {
    const sentences = splitSentences(reply)
    reply = sentences.filter(sentence => !REFUSAL.test(sentence)).join(' ')
  }
  const verified = verifyReply(reply, plan)
  // Keep the model's words when most of the reply survives; otherwise use the safe reply for this turn.
  reply = verified.dropped && (!verified.text || verified.text.split(/\s+/).length < 4) ? plan.safeReply : verified.text
  // If a dropped sentence carried the question, keep the conversation moving with this turn's safe follow-up.
  if (verified.dropped && reply !== plan.safeReply && !reply.includes('?') && plan.safeReply.endsWith('?')) reply = `${reply} ${plan.safeReply}`
  if (plan.safety === 'restricted') {
    const declined = /\b(can't|cannot|can not|not able|unable|not allowed|not qualified)\b/i.test(reply)
    if (!declined || reply.split(/\s+/).length > 45) reply = RESTRICTED_FALLBACK
  }
  if (!reply) reply = plan.fallbackReply || plan.safeReply
  // Mid-task, the caller must hear the next question (for example the open times).
  if (plan.asking && !reply.includes('?')) reply = `${reply} ${plan.safeReply}`.trim()
  if (plan.asking && plan.askPattern) {
    // "How may I help?" is not the question the task needs: keep the statements, ask the real question.
    const sentences = splitSentences(reply)
    const asks = new RegExp(plan.askPattern, 'i')
    const timeQuestion = plan.safeReply.includes('Which works best')
    const ok = timeQuestion ? asks.test(reply) : sentences.some(sentence => sentence.endsWith('?') && asks.test(sentence))
    if (!ok) reply = `${sentences.filter(sentence => !sentence.endsWith('?') && !(plan.picked && sentence === plan.picked)).join(' ')} ${plan.safeReply}`.trim()
  }
  if (plan.picked && !reply.includes(plan.picked)) {
    const clock = plan.picked.match(/\d{1,2}:\d\d/)?.[0] ?? plan.picked
    if (!reply.includes(clock)) {
      const sentences = splitSentences(reply)
      const at = sentences.findIndex(sentence => sentence.endsWith('?'))
      sentences.splice(at === -1 ? sentences.length : at, 0, plan.picked)
      reply = sentences.join(' ')
    }
  }
  if (plan.grounding && (!agreesWith(reply, plan.grounding) || dropsQualifier(reply, plan.grounding) || changesNumbers(reply, plan.grounding))) {
    // The safe reply starts with the same fact and may add the next task question.
    reply = plan.safeReply.startsWith(plan.grounding) ? plan.safeReply : plan.grounding
  }
  if (plan.completed?.kind === 'booking') {
    // A confirmation must name the booked day, not a different one ("today" for a "Tomorrow" slot).
    const booked = new Set((plan.completed.summary.match(DAY_WORD) ?? []).map(day => day.toLowerCase()))
    const said = (reply.match(DAY_WORD) ?? []).map(day => day.toLowerCase())
    if (booked.size && said.some(day => !booked.has(day) && !(day === 'tonight' && booked.has('today')))) reply = plan.completed.summary
  }
  const squash = (value: string) => value.replace(/[\s-]/g, '').toLowerCase()
  const missing = plan.mustInclude.filter(item => !squash(reply).includes(squash(item.fact)))
  if (plan.completed?.kind === 'lookup' && !missing.length) {
    // The record's distinctive words must appear, otherwise the model paraphrased it wrongly.
    const key = tokens(plan.completed.summary).filter(word => word.length > 3 && !/^\d+$/.test(word))
    const said = new Set(tokens(reply))
    if (key.length && key.filter(word => said.has(word)).length / key.length < 0.35) reply = plan.completed.summary
  }
  if (missing.length) {
    // If the reply misses the core details, give the full confirmation; otherwise add just the missing sentence.
    const additions = [...new Set(missing.map(item => item.sentence))]
    const full = additions.includes(plan.fallbackReply) ? [plan.fallbackReply] : additions
    // When the model missed the core details, the official confirmation replaces its version; only a short
    // acknowledgement ("Sure thing!") is kept, so nothing contradicts or repeats the confirmation.
    const opener = splitSentences(reply)[0] ?? ''
    const base = full.includes(plan.fallbackReply)
      ? (opener.split(/\s+/).length <= 6 && !CONFIRM_CLAIM.test(opener) && !/\b(book|booked|reserved|reference|today|tomorrow|now)\b/i.test(opener) ? opener : '')
      : reply
    reply = `${base.replace(/\s*[^.!?]*\?$/, '').trim()} ${full.join(' ')}`.trim()
  }
  if (plan.unavailable && !/\b(not|isn't|aren't|don't|unavailable|booked up|fully booked|no openings)\b/i.test(reply)) {
    reply = `${plan.unavailable} ${reply.replace(/^(sure( thing)?|of course|absolutely|great|okay|ok)[!,.]\s*/i, '')}`
  }
  return reply
}

export const commitTurn = (state: DialogueState, userText: string, reply: string) => {
  state.history.push({ role: 'user', content: userText.trim().slice(0, 500) }, { role: 'assistant', content: reply })
  if (state.history.length > 24) state.history.splice(0, state.history.length - 24)
}
