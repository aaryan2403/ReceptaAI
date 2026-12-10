import { supabase } from '../supabase'
import type { ExperienceAgent, ExperienceSettings } from './types'
import { StartError, type SessionApi, type StartResult } from './session'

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
  if (!response.ok) throw new StartError(body?.error || 'Request failed. Please try again.', typeof body?.code === 'string' ? body.code : `http_${response.status}`)
  return body as T
}

export type ExperienceCatalog = { agents: ExperienceAgent[]; settings: ExperienceSettings; remaining: number }

export const loadCatalog = (publicMode = false) => call<ExperienceCatalog>(publicMode ? PUBLIC_ENDPOINT : CUSTOMER_ENDPOINT)

const post = <T>(path: string, body: unknown) => call<T>(path, { method: 'POST', body: JSON.stringify(body) })

type StartResponse = StartResult & { remaining: number }

export const customerSessionApi = (agentId: string, deviceClass: string, browser: string, onRemaining: (n: number) => void, publicMode = false): SessionApi => {
  const endpoint = publicMode ? PUBLIC_ENDPOINT : CUSTOMER_ENDPOINT
  return {
    async start() {
      const result = await post<StartResponse>(endpoint, { op: 'start', agentId, deviceClass, browser })
      onRemaining(result.remaining)
      return result
    },
    async ready(sessionId, details) {
      if (sessionId) await post(endpoint, { op: 'ready', sessionId, ...details })
    },
    end(sessionId, details) {
      if (!sessionId) return
      // keepalive lets the "end" report finish even when the visitor is closing the tab.
      void call(endpoint, { method: 'POST', body: JSON.stringify({ op: 'end', sessionId, ...details }), keepalive: true }).catch(() => undefined)
    },
  }
}

// Admin "Test" sessions use the same live engine; they count against the shared caps but not in usage statistics.
// With a draft, admins hear unsaved changes.
export const adminTestSessionApi = (agentId: string | null, draft?: unknown): SessionApi => ({
  async start() { return post<StartResponse>(ADMIN_ENDPOINT, { op: 'test', agentId, agent: draft }) },
  async ready() { /* not recorded */ },
  end(sessionId) {
    if (sessionId) void post(ADMIN_ENDPOINT, { op: 'test-end', sessionId }).catch(() => undefined)
  },
})
const ADMIN_ENDPOINT = '/.netlify/functions/admin-experience'

export type ExperienceStats = {
  totalSessions: number; readySessions: number; failedSessions: number; averageLoadMs: number; averageDurationSeconds: number
  averageTurns: number; actionsCompleted: number; medianReplyLatencyMs: number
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
