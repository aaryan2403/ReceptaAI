import { supabase } from '../supabase'
import type { ExperienceAgent, ExperienceSettings } from './types'
import type { SessionApi } from './session'

const authHeaders = async () => {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) throw new Error('Your session has expired. Please sign in again.')
  return { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' }
}

// The public page (no account) uses its own endpoint and sends no sign-in token.
const PUBLIC_ENDPOINT = '/.netlify/functions/experience-public'
const CUSTOMER_ENDPOINT = '/.netlify/functions/experience'

const call = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  const headers = path === PUBLIC_ENDPOINT ? { 'Content-Type': 'application/json' } : await authHeaders()
  const response = await fetch(path, { ...init, headers: { ...headers, ...(init.headers ?? {}) } })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body?.error || 'Request failed. Please try again.')
  return body as T
}

export type ExperienceCatalog = { agents: ExperienceAgent[]; settings: ExperienceSettings; remaining: number }

export const loadCatalog = (publicMode = false) => call<ExperienceCatalog>(publicMode ? PUBLIC_ENDPOINT : CUSTOMER_ENDPOINT)

const post = <T>(path: string, body: unknown) => call<T>(path, { method: 'POST', body: JSON.stringify(body) })

export const customerSessionApi = (agentId: string, deviceClass: string, browser: string, onRemaining: (n: number) => void, publicMode = false): SessionApi => {
  const endpoint = publicMode ? PUBLIC_ENDPOINT : CUSTOMER_ENDPOINT
  return {
  async start() {
    const result = await post<{ sessionId: string; sessionSeconds: number; remaining: number }>(endpoint, { op: 'start', agentId, deviceClass, browser })
    onRemaining(result.remaining)
    return { sessionId: result.sessionId, sessionSeconds: result.sessionSeconds }
  },
  async ready(sessionId, details) {
    if (sessionId) await post(endpoint, { op: 'ready', sessionId, ...details })
  },
  end(sessionId, details) {
    if (!sessionId) return
    void post(endpoint, { op: 'end', sessionId, ...details }).catch(() => undefined)
  },
  }
}

// Admin "Test agent" sessions run the same engine but are not counted in customer usage statistics.
export const adminTestSessionApi = (sessionSeconds: number): SessionApi => ({
  async start() { return { sessionId: null, sessionSeconds } },
  async ready() { /* not recorded */ },
  end() { /* not recorded */ },
})

export type ExperienceStats = {
  totalSessions: number; readySessions: number; failedSessions: number; averageLoadMs: number; averageDurationSeconds: number
  averageTurns: number; actionsCompleted: number
  byMode: Record<string, number>; byDevice: Record<string, number>; byEndReason: Record<string, number>; bySpeech: Record<string, number>
  byVoice: Record<string, number>; byBrowser: Record<string, number>; byError: Record<string, number>
  byAgent: { slug: string; sessions: number; completed: number; turns: number; actions: number; seconds: number }[]
  byDay: { day: string; sessions: number }[]
}
export type AdminOverview = { agents: (ExperienceAgent & { updated_at?: string })[]; settings: ExperienceSettings; stats: ExperienceStats }

export const loadAdminOverview = () => call<AdminOverview>('/.netlify/functions/admin-experience')
export const adminCreateAgent = (agent: unknown) => post<{ agent: ExperienceAgent }>('/.netlify/functions/admin-experience', { op: 'create', agent })
export const adminUpdateAgent = (id: string, agent: unknown) => post<{ agent: ExperienceAgent }>('/.netlify/functions/admin-experience', { op: 'update', id, agent })
export const adminToggleAgent = (id: string, enabled: boolean) => post<{ agent: { id: string; enabled: boolean } }>('/.netlify/functions/admin-experience', { op: 'toggle', id, enabled })
export const adminSaveSettings = (settings: ExperienceSettings) => post<{ settings: ExperienceSettings }>('/.netlify/functions/admin-experience', { op: 'settings', settings })
