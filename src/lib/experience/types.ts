// Shared shapes for the AI Experience Centre. One engine reads these configs; agents are data, not code.
// The server validator (netlify/lib/experienceConfig.ts) enforces the same shape before anything is stored.

export type ExperienceService = {
  name: string
  price?: string
  duration?: string
  description?: string
  keywords?: string[]
}

export type ExperienceFaq = { q: string; a: string }

// Fictional, demo-only records an agent can "look up" (orders, shipments, claims...). Never real customer data.
export type ExperienceRecord = { id: string; summary: string }

export type ExperienceKnowledge = {
  business: string
  facts: string[]
  hours: string
  location: string
  services: ExperienceService[]
  faqs: ExperienceFaq[]
  policies: string[]
  availability: string[] // e.g. "Tuesday 9:00 AM" — weekday + time so demo data never goes stale
  records?: ExperienceRecord[]
}

export type ActionKind = 'booking' | 'lookup' | 'ticket' | 'message' | 'quote'
export type SlotType = 'service' | 'time' | 'name' | 'phone' | 'reference' | 'text' | 'number'

export type ExperienceSlot = {
  key: string
  type: SlotType
  label: string
  required: boolean
  ask: string // what the receptionist should ask to collect it
}

export type ExperienceAction = {
  id: string
  kind: ActionKind
  label: string
  triggers: string[]
  slots: ExperienceSlot[]
  confirm: string // template, e.g. "Booked {service} for {time}. Reference {ref}."
  refPrefix: string
}

export type ExperienceGuardrails = {
  // Phrases that mean the caller wants professional (medical / financial / legal) advice.
  restrictedTopics: string[]
  restrictedResponse: string
  // Phrases that mean an emergency: the agent must direct the caller to emergency services.
  emergencyTopics: string[]
  emergencyResponse: string
  rules: string[]
}

export type ExperienceScenario = { title: string; caller: string; agent: string }

export type ExperienceAgent = {
  id: string
  slug: string
  name: string
  industry: string
  icon: string
  description: string
  capabilities: string[]
  scenarios: ExperienceScenario[]
  greeting: string
  personality: string
  instructions: string
  knowledge: ExperienceKnowledge
  actions: ExperienceAction[]
  guardrails: ExperienceGuardrails
  enabled: boolean
  sort_order: number
}

export type ExperienceSettings = {
  session_seconds: number
  daily_sessions_per_user: number
  desktop_model: string
  mobile_model: string
  allow_cpu_mode: boolean
  allow_neural_voice: boolean
  stt_preference: 'auto' | 'browser' | 'whisper'
  fallback_enabled: boolean
}

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string }
