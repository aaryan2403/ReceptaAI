import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Cpu, Mic, Play, Sparkles, TriangleAlert, Volume2 } from 'lucide-react'
import { loadCatalog, customerSessionApi, type ExperienceCatalog } from '../lib/experience/api'
import { ExperienceSession } from '../lib/experience/session'
import type { ExperienceAgent } from '../lib/experience/types'
import AgentDemoConsole from '../components/experience/AgentDemoConsole'
import { AgentIcon } from '../components/experience/agentIcons'
import { useDemoHost, useExperienceEngine } from '../components/experience/useExperienceEngine'
import MarketingLayout from '../components/MarketingLayout'
import type { PageMeta } from '../seo/head'
import { PUBLIC_EXPERIENCE_PATH } from '../lib/experience/paths'
import './ExperienceCentre.css'

const PUBLIC_META: PageMeta = {
  path: PUBLIC_EXPERIENCE_PATH,
  title: 'AI Experience Centre: talk to Recepta AI for free',
  description: 'Have a free 60-second voice conversation with a Recepta AI receptionist for 18 industries. No account needed; the AI runs on your own device.',
  noindex: true,
}

// variant 'public': the free page for visitors (no account), inside the marketing site's navigation.
export default function ExperienceCentre({ variant = 'dashboard' }: { variant?: 'dashboard' | 'public' }) {
  const publicMode = variant === 'public'
  const [catalog, setCatalog] = useState<ExperienceCatalog | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [remaining, setRemaining] = useState<number | null>(null)
  const [query, setQuery] = useState('')
  const settings = catalog?.settings ?? null
  const { device, deviceError, plan, prefs, setPrefs, modelCached, refreshCache } = useExperienceEngine(settings)
  const { active, open, start, close } = useDemoHost(refreshCache)

  useEffect(() => {
    let alive = true
    loadCatalog(publicMode)
      .then(result => { if (alive) { setCatalog({ ...result, agents: Array.isArray(result.agents) ? result.agents : [] }); setRemaining(typeof result.remaining === 'number' ? result.remaining : null) } })
      .catch(error => { if (alive) setLoadError(error instanceof Error ? error.message : 'Could not load the AI Experience Centre.') })
    return () => { alive = false }
  }, [publicMode])

  const agents = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const list = catalog?.agents ?? []
    return needle ? list.filter(agent => `${agent.name} ${agent.industry} ${agent.description}`.toLowerCase().includes(needle)) : list
  }, [catalog, query])

  const scriptedBlocked = plan?.mode === 'scripted' && settings?.fallback_enabled === false
  const startDisabledReason = remaining !== null && remaining <= 0
    ? `You have used today's ${settings?.daily_sessions_per_user ?? ''} demo sessions. Please come back tomorrow.`
    : scriptedBlocked ? 'This device cannot run the on-device AI, and the scripted preview is turned off.' : null

  const launch = useCallback((agent: ExperienceAgent) => {
    if (!device || !plan || !settings) return
    start(agent, () => new ExperienceSession({
      agent, settings, device, plan,
      api: customerSessionApi(agent.id, device.deviceClass, device.browser, setRemaining, publicMode),
    }))
  }, [device, plan, settings, start, publicMode])

  // Start straight away when nothing needs downloading; otherwise show the download notice first.
  const onCardStart = (agent: ExperienceAgent) => {
    if (!plan) return
    if (plan.mode === 'webgpu' && modelCached === true && !startDisabledReason) launch(agent)
    else open(agent)
  }

  return (
    <ExperienceShell publicMode={publicMode}>
    <>
      <section className={publicMode ? 'dashboardMain xpPublicMain' : 'dashboardMain'}>
        <div className="dashboardHeader">
          <div>
            <p className="dashboardEyebrow">AI EXPERIENCE CENTRE{publicMode ? ' · FREE, NO SIGN-UP' : ''}</p>
            <h1>{publicMode ? 'Try our AI receptionists for free' : 'Talk to a Recepta AI agent'}</h1>
            <p>Pick an industry and have a live {settings?.session_seconds ?? 60}-second voice conversation. The AI runs on your own device, and every booking or lookup is a safe simulation with fictional business data.{publicMode ? ' No account or payment needed.' : ''}</p>
          </div>
          {remaining !== null && (
            <div className="xpRemaining"><Sparkles size={15} aria-hidden="true" />{remaining} demo{remaining === 1 ? '' : 's'} left today</div>
          )}
        </div>

        {loadError && <div className="dashboardEmptyState xpPageError" role="alert"><TriangleAlert size={18} aria-hidden="true" />{loadError}</div>}

        {catalog && (
          <section className="xpDevicePanel" aria-label="Device compatibility">
            {!plan ? (
              <p className="xpMuted">{deviceError ? `Device check failed: ${deviceError}` : 'Checking what this device can run…'}</p>
            ) : (
              <>
                <div className="xpDeviceItem">
                  <Cpu size={18} aria-hidden="true" />
                  <div>
                    <span>AI engine</span>
                    <strong>{plan.mode === 'webgpu' ? `On-device · ${plan.modelLabel}` : plan.mode === 'cpu' ? `On-device (processor) · ${plan.modelLabel}` : 'Not supported on this device'}</strong>
                    <small>{plan.mode === 'scripted' ? 'A labelled scripted preview is available instead.' : modelCached ? 'Already downloaded to this device.' : `About ${plan.downloadMB} MB one-time download, then cached.`}</small>
                  </div>
                </div>
                <div className="xpDeviceItem">
                  <Mic size={18} aria-hidden="true" />
                  <div>
                    <span>Listening</span>
                    <strong>{plan.stt === 'browser' ? 'Browser speech recognition' : plan.stt === 'whisper' ? 'Whisper (on this device)' : 'Typing only'}</strong>
                    <small>{plan.mode === 'scripted' ? 'Not available in the preview.' : 'You can always type instead.'}</small>
                  </div>
                </div>
                <div className="xpDeviceItem">
                  <Volume2 size={18} aria-hidden="true" />
                  <div>
                    <span>Voice</span>
                    <strong>{plan.tts === 'kokoro' ? 'Natural neural voice (Kokoro)' : plan.tts === 'browser' ? 'Browser voice' : 'Text only'}</strong>
                    <small>Speech plays on this device.</small>
                  </div>
                </div>
                <div className="xpPrefs">
                  {settings?.allow_neural_voice && plan.mode === 'webgpu' && device?.deviceClass === 'desktop' && (
                    <label><input type="checkbox" checked={prefs.neuralVoice} onChange={event => setPrefs({ ...prefs, neuralVoice: event.target.checked })} disabled={!!active?.session} /> Natural voice (+92 MB)</label>
                  )}
                  {plan.mode !== 'scripted' && (
                    <label><input type="checkbox" checked={prefs.forceText} onChange={event => setPrefs({ ...prefs, forceText: event.target.checked })} disabled={!!active?.session} /> Type instead of speaking</label>
                  )}
                </div>
                {plan.reasons.length > 0 && <ul className="xpReasons">{plan.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>}
              </>
            )}
          </section>
        )}

        {catalog && catalog.agents.length > 6 && (
          <input className="xpSearch" type="search" placeholder="Search industries" value={query} onChange={event => setQuery(event.target.value)} aria-label="Search industries" />
        )}

        {catalog && agents.length === 0 && <div className="dashboardEmptyState">No demo agents match.</div>}

        <div className="xpGrid">
          {agents.map(agent => (
            <article key={agent.id} className="xpCard">
              <header className="xpCardHeader">
                <span className="xpAgentIcon"><AgentIcon icon={agent.icon} /></span>
                <div>
                  <p>{agent.industry}</p>
                  <h2>{agent.name}</h2>
                </div>
              </header>
              <p className="xpCardDescription">{agent.description}</p>
              <ul className="xpCapabilities">
                {agent.capabilities.slice(0, 5).map(capability => <li key={capability}>{capability}</li>)}
              </ul>
              {agent.scenarios.length > 0 && (
                <details className="xpScenarios">
                  <summary>Example conversations ({agent.scenarios.length})</summary>
                  {agent.scenarios.map(scenario => (
                    <div key={scenario.title} className="xpScenario">
                      <strong>{scenario.title}</strong>
                      <p><span>You:</span> “{scenario.caller}”</p>
                      <p><span>Agent:</span> “{scenario.agent}”</p>
                    </div>
                  ))}
                  <small>Examples only. In the live demo the AI answers whatever you say.</small>
                </details>
              )}
              <button type="button" className="btn btnPrimary xpCardStart" onClick={() => onCardStart(agent)} disabled={!plan}>
                <Play size={15} aria-hidden="true" />{plan?.mode === 'scripted' ? 'View scripted preview' : 'Start demo'}
              </button>
            </article>
          ))}
        </div>

        <p className="xpFootnote">
          Demo agents use fictional businesses and never touch your real receptionist, calls, customers or billing. Conversations are not recorded; only anonymous usage counts are kept.
          Healthcare, banking and insurance agents handle admin tasks only and do not give medical or financial advice.
        </p>
      </section>

      {active && plan && settings && (
        <div className="xpOverlay">
          <AgentDemoConsole
            agent={active.agent}
            plan={plan}
            sessionSeconds={settings.session_seconds}
            session={active.session}
            modelCached={modelCached}
            startDisabledReason={startDisabledReason}
            onStart={() => launch(active.agent)}
            onClose={close}
          />
        </div>
      )}
    </>
    </ExperienceShell>
  )
}

function ExperienceShell({ publicMode, children }: { publicMode: boolean; children: ReactNode }) {
  if (publicMode) return <MarketingLayout meta={PUBLIC_META}><div className="xpPublic">{children}</div></MarketingLayout>
  return (
    <main className="dashboardPage">
      <aside className="dashboardSidebar">
        <a href="/" className="dashboardBrand"><img src="/components/logoR.png" alt="Recepta" /></a>
        <nav className="dashboardNav">
          <a href="/dashboard" className="dashboardNavItem">Overview</a>
          <a href="/dashboard/calls" className="dashboardNavItem">Calls</a>
          <a href="/dashboard/agent" className="dashboardNavItem">Agent</a>
          <a href="/dashboard/requests" className="dashboardNavItem">Customer Requests</a>
          <a href="/dashboard/experience" className="dashboardNavItem dashboardNavItemActive" aria-current="page">AI Experience Centre</a>
          <a href="/dashboard/billing" className="dashboardNavItem">Billing</a>
          <a href="/dashboard/settings" className="dashboardNavItem">Settings</a>
        </nav>
      </aside>

      {children}
    </main>
  )
}
