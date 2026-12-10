import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AudioLines, Mic, Play, Sparkles, TriangleAlert, Zap } from 'lucide-react'
import { loadCatalog, customerSessionApi, type ExperienceCatalog } from '../lib/experience/api'
import { ExperienceSession } from '../lib/experience/session'
import type { ExperienceAgent } from '../lib/experience/types'
import AgentDemoConsole from '../components/experience/AgentDemoConsole'
import { AgentIcon } from '../components/experience/agentIcons'
import { useDemoHost } from '../components/experience/useExperienceEngine'
import MarketingLayout from '../components/MarketingLayout'
import type { PageMeta } from '../seo/head'
import { PUBLIC_EXPERIENCE_PATH } from '../lib/experience/paths'
import './ExperienceCentre.css'

const PUBLIC_META: PageMeta = {
  path: PUBLIC_EXPERIENCE_PATH,
  title: 'AI Experience Centre: talk to Recepta AI for free',
  description: 'Have a free 60-second live voice conversation with a Recepta AI receptionist for 18 industries. No account or download needed.',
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
  const { active, open, start, close } = useDemoHost()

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

  const startDisabledReason = remaining !== null && remaining <= 0
    ? `You have used today's ${settings?.daily_sessions_per_user ?? ''} demo sessions. Please come back tomorrow.`
    : null

  // Must run inside the click handler: browsers only allow microphone and audio to start from a user gesture.
  const launch = useCallback((agent: ExperienceAgent) => {
    const device = describeDevice()
    start(agent, () => new ExperienceSession({
      agent, api: customerSessionApi(agent.id, device.deviceClass, device.browser, setRemaining, publicMode),
    }))
  }, [start, publicMode])

  // Starts on the first tap: nothing to download, no loading screen.
  const onCardStart = (agent: ExperienceAgent) => {
    if (startDisabledReason) open(agent)
    else launch(agent)
  }

  return (
    <ExperienceShell publicMode={publicMode}>
    <>
      <section className={publicMode ? 'dashboardMain xpPublicMain' : 'dashboardMain'}>
        <div className="dashboardHeader">
          <div>
            <p className="dashboardEyebrow">AI EXPERIENCE CENTRE{publicMode ? ' · FREE, NO SIGN-UP' : ''}</p>
            <h1>{publicMode ? 'Try our AI receptionists for free' : 'Talk to a Recepta AI agent'}</h1>
            <p>Pick an industry and have a live 60-second voice conversation, just like calling the business. Nothing to download, and every booking or lookup is a safe simulation with fictional business data.{publicMode ? ' No account or payment needed.' : ''}</p>
          </div>
          {remaining !== null && (
            <div className="xpRemaining"><Sparkles size={15} aria-hidden="true" />{remaining} demo{remaining === 1 ? '' : 's'} left today</div>
          )}
        </div>

        {loadError && <div className="dashboardEmptyState xpPageError" role="alert"><TriangleAlert size={18} aria-hidden="true" />{loadError}</div>}

        {catalog && (
          <section className="xpDevicePanel" aria-label="How the demo works">
            <div className="xpDeviceItem">
              <AudioLines size={18} aria-hidden="true" />
              <div>
                <span>AI engine</span>
                <strong>Live AI voice (Google Gemini)</strong>
                <small>Natural speech in real time. Nothing to download.</small>
              </div>
            </div>
            <div className="xpDeviceItem">
              <Mic size={18} aria-hidden="true" />
              <div>
                <span>Listening</span>
                <strong>Your microphone</strong>
                <small>Speak naturally and interrupt any time. You can also type.</small>
              </div>
            </div>
            <div className="xpDeviceItem">
              <Zap size={18} aria-hidden="true" />
              <div>
                <span>Works on</span>
                <strong>Desktop, Android and iPhone</strong>
                <small>Use headphones for the clearest sound.</small>
              </div>
            </div>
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
              <button type="button" className="btn btnPrimary xpCardStart" onClick={() => onCardStart(agent)}>
                <Play size={15} aria-hidden="true" />Start demo
              </button>
            </article>
          ))}
        </div>

        <p className="xpFootnote">
          Demo agents use fictional businesses and never touch your real receptionist, calls, customers or billing. Your voice goes directly to Google Gemini to power the conversation; Recepta does not record it, and only anonymous usage counts are kept. Please do not share personal information in a demo.
          Healthcare, banking and insurance agents handle admin tasks only and do not give medical or financial advice.
        </p>
      </section>

      {active && (
        <div className="xpOverlay">
          <AgentDemoConsole
            agent={active.agent}
            session={active.session}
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

const describeDevice = () => {
  const ua = navigator.userAgent
  const tablet = /iPad|Tablet/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const deviceClass = tablet ? 'tablet' : /Mobi|Android|iPhone/.test(ua) ? 'mobile' : 'desktop'
  const browser = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox'
    : /CriOS|Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Other'
  return { deviceClass, browser }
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
