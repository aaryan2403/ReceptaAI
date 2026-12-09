import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { FlaskConical, Pencil, Plus, Power, X } from 'lucide-react'
import AdminRequestsNavItem from '../components/AdminRequestsNavItem'
import AgentDemoConsole from '../components/experience/AgentDemoConsole'
import { AgentIcon } from '../components/experience/agentIcons'
import { useDemoHost, useExperienceEngine } from '../components/experience/useExperienceEngine'
import {
  adminCreateAgent, adminSaveSettings, adminTestSessionApi, adminToggleAgent, adminUpdateAgent, loadAdminOverview, type AdminOverview,
} from '../lib/experience/api'
import { MODEL_INFO } from '../lib/experience/capabilities'
import { ExperienceSession } from '../lib/experience/session'
import type { ExperienceAgent, ExperienceSettings } from '../lib/experience/types'
import '../pages/ExperienceCentre.css'
import './AdminExperience.css'

const ICONS = ['wrench', 'zap', 'thermometer', 'smile', 'stethoscope', 'car', 'home', 'hotel', 'shopping-bag', 'landmark', 'shield',
  'monitor', 'users', 'headphones', 'building', 'truck', 'graduation-cap', 'utensils', 'bot', 'briefcase', 'heart', 'scissors',
  'paw-print', 'dumbbell', 'scale']

type Draft = {
  id: string | null
  slug: string; name: string; industry: string; icon: string; description: string; capabilities: string
  greeting: string; personality: string; instructions: string; sort_order: string; enabled: boolean
  scenarios: string; knowledge: string; actions: string; guardrails: string
}

const pretty = (value: unknown) => JSON.stringify(value, null, 2)

const NEW_AGENT_TEMPLATE: Omit<ExperienceAgent, 'id'> = {
  slug: 'recepta-new-industry', name: 'Recepta New Industry', industry: 'New industry', icon: 'bot',
  description: 'Answers questions and books appointments for a fictional business.',
  capabilities: ['Answers FAQs', 'Books appointments', 'Takes messages'],
  scenarios: [{ title: 'Book a visit', caller: 'Can I book something for Friday?', agent: 'Sure, I have Friday 10:00 AM open. Can I take your name?' }],
  greeting: 'Thanks for calling. How can I help you today?',
  personality: 'Friendly, efficient and calm.',
  instructions: 'Keep answers short. Collect the caller\'s name before confirming a booking.',
  knowledge: {
    business: 'Example Co is a fictional business used for demos.', hours: 'Monday to Friday, 9:00 AM to 5:00 PM.',
    location: '1 Example Street (fictional).', facts: ['Family owned since 2010.'],
    services: [{ name: 'Consultation', price: '$50', duration: '30 minutes', keywords: ['consult', 'consultation'] }],
    faqs: [{ q: 'Do you offer weekend appointments?', a: 'Not at the moment; we are open weekdays only.' }],
    policies: ['24 hours notice is needed to cancel.'], availability: ['Tomorrow 10:00 AM', 'Friday 2:00 PM'], records: [],
  },
  actions: [{
    id: 'book_visit', kind: 'booking', label: 'Appointment booked', refPrefix: 'EXM', triggers: ['book', 'appointment', 'schedule'],
    slots: [
      { key: 'service', type: 'service', label: 'Service', required: true, ask: 'Which service would you like?' },
      { key: 'time', type: 'time', label: 'Time', required: true, ask: 'Which time suits you?' },
      { key: 'name', type: 'name', label: 'Name', required: true, ask: 'Can I take your name?' },
    ],
    confirm: 'You are booked for {service} on {time}, {name}. Your reference is {ref}.',
  }],
  guardrails: { restrictedTopics: [], restrictedResponse: '', emergencyTopics: [], emergencyResponse: '', rules: [] },
  enabled: false, sort_order: 100,
}

const toDraft = (agent: Omit<ExperienceAgent, 'id'> & { id?: string }): Draft => ({
  id: agent.id ?? null, slug: agent.slug, name: agent.name, industry: agent.industry, icon: agent.icon, description: agent.description,
  capabilities: agent.capabilities.join('\n'), greeting: agent.greeting, personality: agent.personality, instructions: agent.instructions,
  sort_order: String(agent.sort_order), enabled: agent.enabled, scenarios: pretty(agent.scenarios), knowledge: pretty(agent.knowledge),
  actions: pretty(agent.actions), guardrails: pretty(agent.guardrails),
})

const fromDraft = (draft: Draft) => {
  const parse = (value: string, field: string) => {
    try { return JSON.parse(value) } catch (error) { throw new Error(`${field} is not valid JSON: ${error instanceof Error ? error.message : ''}`) }
  }
  return {
    slug: draft.slug.trim(), name: draft.name, industry: draft.industry, icon: draft.icon, description: draft.description,
    capabilities: draft.capabilities.split('\n').map(line => line.trim()).filter(Boolean), greeting: draft.greeting,
    personality: draft.personality, instructions: draft.instructions, sort_order: Number(draft.sort_order), enabled: draft.enabled,
    scenarios: parse(draft.scenarios, 'Scenarios'), knowledge: parse(draft.knowledge, 'Knowledge'), actions: parse(draft.actions, 'Actions'),
    guardrails: parse(draft.guardrails, 'Guardrails'),
  }
}

const Breakdown = ({ title, values }: { title: string; values: Record<string, number> }) => {
  const entries = Object.entries(values).sort((a, b) => b[1] - a[1])
  return (
    <div className="axBreakdown">
      <h4>{title}</h4>
      {entries.length === 0 ? <p className="xpMuted">No data yet.</p> : entries.map(([key, count]) => (
        <div key={key} className="axBreakdownRow"><span>{key}</span><strong>{count}</strong></div>
      ))}
    </div>
  )
}

export default function AdminExperience() {
  const [overview, setOverview] = useState<AdminOverview | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [settingsDraft, setSettingsDraft] = useState<ExperienceSettings | null>(null)
  const [settingsMessage, setSettingsMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [draftError, setDraftError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const reload = useCallback(() => {
    loadAdminOverview()
      .then(result => { setOverview(result); setSettingsDraft(result.settings) })
      .catch(error => setLoadError(error instanceof Error ? error.message : 'Could not load the AI Experience Centre.'))
  }, [])
  useEffect(() => { reload() }, [reload])

  // Test sessions use the saved settings so admins see exactly what customers get.
  const { device, plan, modelCached, refreshCache } = useExperienceEngine(overview?.settings ?? null)
  const { active, open, start, close } = useDemoHost(refreshCache)
  const stats = overview?.stats
  const agentNames = useMemo(() => new Map((overview?.agents ?? []).map(agent => [agent.slug, agent.name])), [overview])

  const launchTest = (agent: ExperienceAgent) => {
    if (!device || !plan || !overview) return
    start(agent, () => new ExperienceSession({ agent, settings: overview.settings, device, plan, api: adminTestSessionApi(overview.settings.session_seconds) }))
  }

  const testDraft = () => {
    if (!draft) return
    try {
      const agent = { ...fromDraft(draft), id: draft.id ?? 'draft' } as ExperienceAgent
      setDraftError(null)
      open(agent)
    } catch (error) {
      setDraftError(error instanceof Error ? error.message : String(error))
    }
  }

  const saveDraft = async (event: FormEvent) => {
    event.preventDefault()
    if (!draft) return
    setSaving(true)
    setDraftError(null)
    try {
      const agent = fromDraft(draft)
      if (draft.id) await adminUpdateAgent(draft.id, agent)
      else await adminCreateAgent(agent)
      setNotice(`${agent.name} saved.`)
      setDraft(null)
      reload()
    } catch (error) {
      setDraftError(error instanceof Error ? error.message : String(error))
    } finally {
      setSaving(false)
    }
  }

  const toggle = async (agent: ExperienceAgent) => {
    try {
      await adminToggleAgent(agent.id, !agent.enabled)
      setNotice(`${agent.name} ${agent.enabled ? 'disabled' : 'enabled'}.`)
      reload()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : String(error))
    }
  }

  const saveSettings = async (event: FormEvent) => {
    event.preventDefault()
    if (!settingsDraft) return
    try {
      await adminSaveSettings(settingsDraft)
      setSettingsMessage({ ok: true, text: 'Settings saved. They apply to the next demo session.' })
      reload()
    } catch (error) {
      setSettingsMessage({ ok: false, text: error instanceof Error ? error.message : String(error) })
    }
  }

  const field = (key: keyof Draft, label: string, options: { area?: boolean; rows?: number; mono?: boolean; hint?: string } = {}) => draft && (
    <label className={`axField${options.area ? ' axField--wide' : ''}`}>
      <span>{label}</span>
      {options.area
        ? <textarea rows={options.rows ?? 3} className={options.mono ? 'axMono' : ''} value={String(draft[key])} onChange={event => setDraft({ ...draft, [key]: event.target.value })} spellCheck={!options.mono} />
        : <input value={String(draft[key])} onChange={event => setDraft({ ...draft, [key]: event.target.value })} />}
      {options.hint && <small>{options.hint}</small>}
    </label>
  )

  return (
    <main className="adminPage">
      <aside className="adminSidebar">
        <div>
          <a href="/" className="adminBrand">
            <img src="/components/logoR.png" alt="Recepta" />
            <div><strong>Recepta</strong><span>ADMIN</span></div>
          </a>
          <nav className="adminNav">
            <a href="/admin" className="adminNavItem">Clients</a>
            <AdminRequestsNavItem />
            <a href="/admin#demo-links" className="adminNavItem">Demo links</a>
            <a href="/admin/operations" className="adminNavItem">Operations</a>
            <a href="/admin/company-numbers" className="adminNavItem">Recepta Company Numbers</a>
            <a href="/admin/experience" className="adminNavItem adminNavItem--active" aria-current="page">AI Experience Centre</a>
          </nav>
        </div>
      </aside>

      <section className="adminMain">
        <header className="adminHeader">
          <div>
            <span className="adminEyebrow">RECEPTA ADMIN</span>
            <h1>AI Experience Centre</h1>
            <p>Demo agents that run entirely in the customer's browser. There are no per-minute costs, and they are separate from live receptionists.</p>
          </div>
          <button type="button" className="btn btnPrimary" onClick={() => { setDraftError(null); setDraft(toDraft(NEW_AGENT_TEMPLATE)) }}><Plus size={16} aria-hidden="true" />New agent</button>
        </header>

        {loadError && <p className="adminFormMessage adminFormMessage--error" role="alert">{loadError}</p>}
        {notice && <p className="adminFormMessage adminFormMessage--success" role="status">{notice}</p>}

        {stats && (
          <>
            <div className="adminStats axStats">
              <div className="adminStatCard"><span>SESSIONS (30 DAYS)</span><strong>{stats.totalSessions}</strong></div>
              <div className="adminStatCard"><span>REACHED CONVERSATION</span><strong>{stats.readySessions}</strong></div>
              <div className="adminStatCard"><span>AVG LOAD TIME</span><strong>{(stats.averageLoadMs / 1000).toFixed(1)}s</strong></div>
              <div className="adminStatCard"><span>AVG LENGTH</span><strong>{Math.round(stats.averageDurationSeconds)}s</strong></div>
              <div className="adminStatCard"><span>AVG TURNS</span><strong>{stats.averageTurns.toFixed(1)}</strong></div>
              <div className="adminStatCard"><span>SIMULATED ACTIONS</span><strong>{stats.actionsCompleted}</strong></div>
            </div>
            <section className="adminPanel">
              <div className="adminPanelHeading"><div><h3>Usage</h3><p>Anonymised: users are stored as one-way hashes and no conversation content is kept.</p></div></div>
              <div className="axBreakdowns">
                <Breakdown title="Engine" values={stats.byMode} />
                <Breakdown title="Device" values={stats.byDevice} />
                <Breakdown title="Browser" values={stats.byBrowser} />
                <Breakdown title="Speech input" values={stats.bySpeech} />
                <Breakdown title="Ended by" values={stats.byEndReason} />
                <Breakdown title="Errors" values={stats.byError} />
              </div>
              {stats.byAgent.length > 0 && (
                <table className="axTable">
                  <thead><tr><th>Agent</th><th>Sessions</th><th>Reached conversation</th><th>Turns</th><th>Actions</th><th>Minutes</th></tr></thead>
                  <tbody>
                    {stats.byAgent.map(row => (
                      <tr key={row.slug}><td>{agentNames.get(row.slug) ?? row.slug}</td><td>{row.sessions}</td><td>{row.completed}</td><td>{row.turns}</td><td>{row.actions}</td><td>{(row.seconds / 60).toFixed(1)}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </>
        )}

        {settingsDraft && (
          <section className="adminPanel">
            <div className="adminPanelHeading"><div><h3>Session limits and engine</h3><p>Applies to every customer demo.</p></div></div>
            <form className="axSettings" onSubmit={saveSettings}>
              <label className="axField"><span>Session length (seconds)</span><input type="number" min={15} max={600} value={settingsDraft.session_seconds} onChange={event => setSettingsDraft({ ...settingsDraft, session_seconds: Number(event.target.value) })} /></label>
              <label className="axField"><span>Demos per user per day</span><input type="number" min={1} max={500} value={settingsDraft.daily_sessions_per_user} onChange={event => setSettingsDraft({ ...settingsDraft, daily_sessions_per_user: Number(event.target.value) })} /></label>
              <label className="axField"><span>Desktop model</span>
                <select value={settingsDraft.desktop_model} onChange={event => setSettingsDraft({ ...settingsDraft, desktop_model: event.target.value })}>
                  {Object.entries(MODEL_INFO).map(([id, info]) => <option key={id} value={id}>{info.label} · {info.downloadMB} MB</option>)}
                </select>
              </label>
              <label className="axField"><span>Phone and tablet model</span>
                <select value={settingsDraft.mobile_model} onChange={event => setSettingsDraft({ ...settingsDraft, mobile_model: event.target.value })}>
                  {Object.entries(MODEL_INFO).map(([id, info]) => <option key={id} value={id}>{info.label} · {info.downloadMB} MB</option>)}
                </select>
              </label>
              <label className="axField"><span>Speech recognition</span>
                <select value={settingsDraft.stt_preference} onChange={event => setSettingsDraft({ ...settingsDraft, stt_preference: event.target.value as ExperienceSettings['stt_preference'] })}>
                  <option value="auto">Auto (browser, then on-device Whisper)</option>
                  <option value="browser">Browser speech recognition</option>
                  <option value="whisper">Whisper on device (desktop, +41 MB)</option>
                </select>
              </label>
              <div className="axChecks">
                <label><input type="checkbox" checked={settingsDraft.allow_cpu_mode} onChange={event => setSettingsDraft({ ...settingsDraft, allow_cpu_mode: event.target.checked })} /> Allow processor (CPU) mode on desktops without WebGPU</label>
                <label><input type="checkbox" checked={settingsDraft.allow_neural_voice} onChange={event => setSettingsDraft({ ...settingsDraft, allow_neural_voice: event.target.checked })} /> Offer the natural neural voice (Kokoro, +92 MB, desktop)</label>
                <label><input type="checkbox" checked={settingsDraft.fallback_enabled} onChange={event => setSettingsDraft({ ...settingsDraft, fallback_enabled: event.target.checked })} /> Offer the labelled scripted preview on unsupported devices</label>
              </div>
              <div className="axFormFooter">
                {settingsMessage && <p className={`adminFormMessage ${settingsMessage.ok ? 'adminFormMessage--success' : 'adminFormMessage--error'}`}>{settingsMessage.text}</p>}
                <button type="submit" className="btn btnPrimary">Save settings</button>
              </div>
            </form>
          </section>
        )}

        {overview && (
          <section className="adminPanel">
            <div className="adminPanelHeading"><div><h3>Demo agents ({overview.agents.length})</h3><p>Disabled agents are hidden from customers. Test sessions are not counted in usage.</p></div></div>
            <div className="axAgentList">
              {overview.agents.map(agent => (
                <div key={agent.id} className={`axAgentRow${agent.enabled ? '' : ' axAgentRow--off'}`}>
                  <span className="xpAgentIcon"><AgentIcon icon={agent.icon} size={18} /></span>
                  <div className="axAgentName"><strong>{agent.name}</strong><span>{agent.industry} · {agent.actions.length} actions · {agent.slug}</span></div>
                  <span className={`adminStatusBadge ${agent.enabled ? 'adminStatusBadge--live' : 'adminStatusBadge--paused'}`}>{agent.enabled ? 'Enabled' : 'Disabled'}</span>
                  <div className="axAgentActions">
                    <button type="button" className="btn btnOutline" onClick={() => open(agent)} disabled={!plan}><FlaskConical size={15} aria-hidden="true" />Test</button>
                    <button type="button" className="btn btnOutline" onClick={() => { setDraftError(null); setDraft(toDraft(agent)) }}><Pencil size={15} aria-hidden="true" />Edit</button>
                    <button type="button" className="btn btnOutline" onClick={() => void toggle(agent)}><Power size={15} aria-hidden="true" />{agent.enabled ? 'Disable' : 'Enable'}</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </section>

      {draft && !active && (
        <div className="xpOverlay">
          <form className="axEditor" onSubmit={saveDraft}>
            <div className="xpConsoleHeader">
              <h2>{draft.id ? `Edit ${draft.name}` : 'New demo agent'}</h2>
              <button type="button" className="xpIconButton" onClick={() => setDraft(null)} aria-label="Close editor"><X size={18} /></button>
            </div>
            <div className="axEditorBody">
              {field('name', 'Name')}
              {field('industry', 'Industry')}
              {field('slug', 'Slug', { hint: 'Lowercase words separated by hyphens. Must be unique.' })}
              <label className="axField"><span>Icon</span>
                <select value={draft.icon} onChange={event => setDraft({ ...draft, icon: event.target.value })}>
                  {ICONS.map(icon => <option key={icon} value={icon}>{icon}</option>)}
                </select>
              </label>
              {field('sort_order', 'Sort order')}
              <label className="axField axField--check"><input type="checkbox" checked={draft.enabled} onChange={event => setDraft({ ...draft, enabled: event.target.checked })} /> Visible to customers</label>
              {field('description', 'Description', { area: true, rows: 2 })}
              {field('capabilities', 'Capabilities (one per line, up to 8)', { area: true, rows: 3 })}
              {field('greeting', 'Greeting (first thing the agent says)', { area: true, rows: 2 })}
              {field('personality', 'Personality', { area: true, rows: 2 })}
              {field('instructions', 'Instructions', { area: true, rows: 4 })}
              {field('knowledge', 'Knowledge (JSON: business, hours, location, facts, services, faqs, policies, availability, records)', { area: true, rows: 14, mono: true, hint: 'Fictional data only. Record ids must be digits so callers can say them.' })}
              {field('actions', 'Simulated actions (JSON)', { area: true, rows: 12, mono: true, hint: 'Kinds: booking, lookup, ticket, message, quote. Slot types: service, time, name, phone, reference, text, number.' })}
              {field('guardrails', 'Guardrails (JSON)', { area: true, rows: 8, mono: true, hint: 'Restricted topics get the restricted response, with no advice given. Emergency topics get the emergency response immediately.' })}
              {field('scenarios', 'Example scenarios shown on the card (JSON)', { area: true, rows: 6, mono: true })}
            </div>
            {draftError && <p className="xpFormError" role="alert">{draftError}</p>}
            <div className="xpControls">
              <button type="button" className="btn btnOutline" onClick={testDraft} disabled={!plan}><FlaskConical size={15} aria-hidden="true" />Test unsaved changes</button>
              <button type="submit" className="btn btnPrimary" disabled={saving}>{saving ? 'Saving…' : 'Save agent'}</button>
            </div>
          </form>
        </div>
      )}

      {active && plan && overview && (
        <div className="xpOverlay">
          <AgentDemoConsole
            agent={active.agent}
            plan={plan}
            sessionSeconds={overview.settings.session_seconds}
            session={active.session}
            modelCached={modelCached}
            testMode
            onStart={() => launchTest(active.agent)}
            onClose={close}
          />
        </div>
      )}
    </main>
  )
}
