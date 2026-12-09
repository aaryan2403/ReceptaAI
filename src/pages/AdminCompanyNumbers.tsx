import { useCallback, useEffect, useMemo, useState } from 'react'
import AdminRequestsNavItem from '../components/AdminRequestsNavItem'
import { supabase } from '../lib/supabase'
import {
  CALL_STATUSES, INDUSTRIES, LEAD_STATUSES, buildCalledIndex, formatPhone, hiddenReason, mapImportTable,
  normalizeDomain, parseCsv, safeHttpUrl, sortHotLeads, toCsv, type CalledNumber, type ImportPreview,
} from '../lib/companyNumbers'
import './AdminCompanyNumbers.css'

// Everything shown here comes from the database or Google as plain text and is rendered by React,
// which escapes it. Links are only rendered for http(s) URLs (safeHttpUrl).

type Lead = {
  id: string; created_at: string; business_name: string; industry: string | null; city: string | null; country: string | null
  lead_type: 'EXPLICIT' | 'PAIN'; confidence: number; quote: string; source_url: string; source: string | null; posted_date: string | null
  opening_message: string | null; phone_e164: string | null; phone_source_url: string | null; website_domain: string | null
  email: string | null; email_source_url: string | null; no_solicit: boolean; contact_route: string; status: string; notes: string | null
}
type CalledRow = CalledNumber & {
  id: number; business_name: string | null; status: string; outcome: string | null; last_called_on: string | null
  source: string; notes: string | null; dnc_requested_at: string | null; created_at: string
}
type Settings = { exa_enabled: boolean; exa_credit_usd: number; exa_spent_usd: number; exa_auto_off_below_usd: number }
type Run = { started_at: string; finished_at: string | null; new_leads: number; searches_used: number; exa_cost_usd: number; errors: unknown[] }
type Place = { placeId: string; name: string; address: string; phone: string | null; website: string | null; rating: number | null; reviews: number | null; mapsUri: string | null; status: string }
type SkuUsage = { month: number; today: number; dailyCap: number }
type Usage = { configured: boolean; freeMonthly: number; textSearch: SkuUsage; placeDetails: SkuUsage }
type Tab = 'leads' | 'generate' | 'called'

const GOOGLE_LOGO = 'https://developers.google.com/static/maps/documentation/images/google_on_non_white.png'
const shortDate = (iso: string | null | undefined) => (iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' }) : '')
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const keptNote = (n: number) => (n ? ` ${plural(n, 'Do not call number')} kept.` : '')
const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : (e as { message?: string })?.message) || fallback

async function placesRequest(body: Record<string, unknown>) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Please sign in again.')
  let response: Response
  try {
    response = await fetch('/.netlify/functions/admin-company-numbers', {
      method: 'POST', headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
  } catch { throw new Error('Could not reach Recepta. Check your connection and try again.') }
  const result = await response.json().catch(() => ({ error: 'Recepta returned an unexpected response.' }))
  if (!response.ok) throw new Error(result.error || 'Request failed.')
  return result
}

async function loadAll<T>(table: string, columns: string, order: string, ascending = false): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select(columns).order(order, { ascending }).range(from, from + 999)
    if (error) throw error
    rows.push(...(data as T[]))
    if (data.length < 1000) return rows
  }
}

function download(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url; a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function StatusSelect({ value, options, onChange, disabled }: { value: string; options: readonly string[]; onChange: (s: string) => void; disabled?: boolean }) {
  return <select className="cnStatus" data-status={value} value={value} disabled={disabled || value === 'Do not call'} aria-label="Status"
    onChange={e => {
      const next = e.target.value
      if (next === 'Do not call' && !window.confirm('Mark as Do not call? This is permanent and dated, and the number will never be shown again.')) return
      onChange(next)
    }}>
    {options.map(o => <option key={o} value={o}>{o}</option>)}
  </select>
}

export default function AdminCompanyNumbers() {
  const [tab, setTab] = useState<Tab>('leads')
  const [called, setCalled] = useState<CalledRow[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadCalled = useCallback(() => loadAll<CalledRow>('called_numbers', 'id, phone_e164, website_domain, business_name, status, outcome, last_called_on, source, notes, do_not_call, dnc_requested_at, created_at', 'created_at')
    .then(setCalled, e => setError(errorText(e, 'Could not load called numbers.'))), [])
  useEffect(() => { void loadCalled() }, [loadCalled])
  const index = useMemo(() => buildCalledIndex(called), [called])

  return <main className="adminPage">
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
          <a href="/admin/company-numbers" className="adminNavItem adminNavItem--active" aria-current="page">Recepta Company Numbers</a>
          <a href="/admin/experience" className="adminNavItem">AI Experience Centre</a>
        </nav>
      </div>
    </aside>
    <section className="adminMain">
      <header className="adminHeader">
        <div>
          <span className="adminEyebrow">RECEPTA ADMIN · PRIVATE</span>
          <h1>Recepta Company Numbers</h1>
          <p>Leads found by the daily lead finder, new Canadian contacts from Google, and every number you have already called. Nothing here contacts anyone automatically.</p>
        </div>
      </header>
      <div className="cnTabs" role="tablist">
        {([['leads', 'Hot leads'], ['generate', 'Generate contacts'], ['called', `Called numbers (${called.length})`]] as [Tab, string][]).map(([key, label]) =>
          <button key={key} type="button" role="tab" aria-selected={tab === key} className={`cnTab${tab === key ? ' cnTab--active' : ''}`} onClick={() => { setTab(key); setNotice(''); setError('') }}>{label}</button>)}
      </div>
      {error && <p className="adminFormMessage adminFormMessage--error" role="alert">{error}</p>}
      {notice && <p className="cnNotice" role="status">{notice}</p>}
      {tab === 'leads' && <HotLeads index={index} onCalledChange={loadCalled} setError={setError} />}
      {tab === 'generate' && <Generate index={index} onCalledChange={loadCalled} setError={setError} />}
      {tab === 'called' && <CalledNumbers rows={called} reload={loadCalled} setError={setError} setNotice={setNotice} />}
    </section>
  </main>
}

// ---------------------------------------------------------------------------
// A) Hot leads
// ---------------------------------------------------------------------------
function HotLeads({ index, onCalledChange, setError }: { index: ReturnType<typeof buildCalledIndex>; onCalledChange: () => Promise<void>; setError: (s: string) => void }) {
  const [leads, setLeads] = useState<Lead[] | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [run, setRun] = useState<Run | null>(null)
  const [view, setView] = useState<'call' | 'email' | 'platform' | 'all'>('call')
  const [type, setType] = useState('')
  const [minConfidence, setMinConfidence] = useState(1)
  const [status, setStatus] = useState('')
  const [industry, setIndustry] = useState('')
  const [showCalled, setShowCalled] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [l, s, r] = await Promise.all([
        loadAll<Lead>('lf_leads', '*', 'created_at'),
        supabase.from('lf_settings').select('exa_enabled, exa_credit_usd, exa_spent_usd, exa_auto_off_below_usd').maybeSingle(),
        supabase.from('lf_runs').select('started_at, finished_at, new_leads, searches_used, exa_cost_usd, errors').order('id', { ascending: false }).limit(1).maybeSingle(),
      ])
      if (s.error) throw s.error
      if (r.error) throw r.error
      setLeads(l); setSettings(s.data as Settings | null); setRun(r.data as Run | null)
    } catch (e) { setError(errorText(e, 'Could not load leads.')) }
  }, [setError])
  useEffect(() => { void load() }, [load])

  const { visible, hiddenCount } = useMemo(() => {
    let hidden = 0
    const out = (leads ?? []).filter(l => {
      if (view === 'call' && !(l.country === 'Canada' && l.contact_route !== 'Reply on platform')) return false
      if (view === 'email' && !(l.contact_route === 'Email' || l.contact_route === 'Do not email')) return false
      if (view === 'platform' && l.contact_route !== 'Reply on platform') return false
      if (type && l.lead_type !== type) return false
      if (l.confidence < minConfidence) return false
      if (status && l.status !== status) return false
      if (industry && !(l.industry ?? '').toLowerCase().includes(industry.toLowerCase())) return false
      const reason = hiddenReason({ phone: l.phone_e164, website: l.website_domain }, index)
      if ((reason === 'do_not_call' || l.status === 'Do not call') && !showCalled) { hidden++; return false }
      if (!showCalled && (reason === 'called' || l.status !== 'New') && !status) { hidden++; return false }
      return true
    })
    return { visible: sortHotLeads(out), hiddenCount: hidden }
  }, [leads, view, type, minConfidence, status, industry, showCalled, index])

  const setLeadStatus = async (lead: Lead, next: string) => {
    setBusy(true)
    const { error } = await supabase.rpc('cn_set_status', { p_target: 'lead', p_id: lead.id, p_status: next })
    if (error) setError(errorText(error, 'Could not save the status.'))
    else { setLeads(ls => ls?.map(l => l.id === lead.id ? { ...l, status: next } : l) ?? null); await onCalledChange() }
    setBusy(false)
  }
  const toggleExa = async () => {
    if (!settings) return
    const { data, error } = await supabase.from('lf_settings').update({ exa_enabled: !settings.exa_enabled }).eq('id', true).select('exa_enabled, exa_credit_usd, exa_spent_usd, exa_auto_off_below_usd').single()
    if (error) setError(errorText(error, 'Could not change the Exa setting.'))
    else setSettings(data as Settings)
  }
  const exportLeads = () => download(`recepta-hot-leads-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(visible.map(l => ({
    ...l, phone: formatPhone(l.phone_e164), email: l.no_solicit ? '' : l.email,
  })), ['business_name', 'industry', 'city', 'country', 'lead_type', 'confidence', 'phone', 'phone_source_url', 'email', 'email_source_url', 'contact_route', 'status', 'quote', 'source_url', 'posted_date', 'opening_message', 'notes']))

  const remaining = settings ? Number(settings.exa_credit_usd) - Number(settings.exa_spent_usd) : 0
  const counts = useMemo(() => ({
    call: (leads ?? []).filter(l => l.country === 'Canada' && l.contact_route !== 'Reply on platform').length,
    email: (leads ?? []).filter(l => l.contact_route === 'Email' || l.contact_route === 'Do not email').length,
    platform: (leads ?? []).filter(l => l.contact_route === 'Reply on platform').length,
  }), [leads])

  return <section className="adminPanel">
    <div className="cnPanelHead">
      <div className="adminPanelHeading">
        <span className="adminEyebrow">A · HOT LEADS</span>
        <h2>Businesses asking for an AI receptionist, or missing calls</h2>
        <p>Canadian leads with a public phone come first, then by confidence. Non-Canadian leads only appear when the business published its own email. {run ? `Last run ${shortDate(run.started_at)}: ${run.new_leads} new leads, ${run.searches_used} searches.` : 'The daily lead finder has not run yet.'}</p>
      </div>
      {settings && <div className="cnExa">
        <label className="cnSwitch"><input type="checkbox" checked={settings.exa_enabled} onChange={() => void toggleExa()} /> Exa search {settings.exa_enabled ? 'on' : 'off'}</label>
        <small>${remaining.toFixed(2)} of ${Number(settings.exa_credit_usd).toFixed(2)} one-time credit left · turns off automatically below ${Number(settings.exa_auto_off_below_usd).toFixed(2)}</small>
      </div>}
    </div>
    <div className="cnFilters">
      <div className="cnSegment" role="group" aria-label="Contact route">
        {([['call', `Call (Canada) ${counts.call}`], ['email', `Email ${counts.email}`], ['platform', `Reply on platform ${counts.platform}`], ['all', 'All']] as const).map(([key, label]) =>
          <button key={key} type="button" aria-pressed={view === key} className={view === key ? 'active' : ''} onClick={() => setView(key)}>{label}</button>)}
      </div>
      <select value={type} onChange={e => setType(e.target.value)} aria-label="Type"><option value="">All types</option><option value="EXPLICIT">Explicit</option><option value="PAIN">Pain</option></select>
      <select value={minConfidence} onChange={e => setMinConfidence(Number(e.target.value))} aria-label="Confidence">{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>Confidence {n}+</option>)}</select>
      <select value={status} onChange={e => setStatus(e.target.value)} aria-label="Status filter"><option value="">Open leads</option>{LEAD_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}</select>
      <input value={industry} onChange={e => setIndustry(e.target.value)} placeholder="Industry" aria-label="Industry" />
      <label className="cnCheck"><input type="checkbox" checked={showCalled} onChange={e => setShowCalled(e.target.checked)} /> Show called</label>
      <button type="button" className="btn btnOutline" onClick={exportLeads} disabled={!visible.length}>Export CSV</button>
    </div>
    {hiddenCount > 0 && <p className="cnHidden">{hiddenCount} hidden — already called</p>}
    {leads === null ? <p className="cnEmpty">Loading leads…</p> : !visible.length ? <p className="cnEmpty">No leads match these filters.</p> :
      <div className="cnList">{visible.map(l => {
        const source = safeHttpUrl(l.source_url)
        return <article key={l.id} className="cnLead">
          <div className="cnLeadTop">
            <div>
              <strong>{l.business_name === 'unnamed' ? 'Unnamed business' : l.business_name}</strong>
              <span className="cnMeta">{[l.industry, [l.city, l.country].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</span>
            </div>
            <div className="cnBadges">
              <span className={`cnBadge cnBadge--${l.lead_type.toLowerCase()}`}>{l.lead_type}</span>
              <span className="cnBadge" title="Confidence">{'●'.repeat(l.confidence)}{'○'.repeat(5 - l.confidence)}</span>
              <StatusSelect value={l.status} options={LEAD_STATUSES} disabled={busy} onChange={s => void setLeadStatus(l, s)} />
            </div>
          </div>
          <blockquote>“{l.quote}”</blockquote>
          <div className="cnContact">
            {l.contact_route === 'Reply on platform' ? <span>Reply on platform{source ? <> · <a href={source} target="_blank" rel="noopener noreferrer nofollow">open post</a></> : null}</span> : null}
            {l.phone_e164 && <span><a href={`tel:${l.phone_e164}`}>{formatPhone(l.phone_e164)}</a>{safeHttpUrl(l.phone_source_url) && <> · <a href={safeHttpUrl(l.phone_source_url)} target="_blank" rel="noopener noreferrer nofollow">where found</a></>}</span>}
            {l.email && (l.no_solicit ? <span className="cnWarn">Do not email (business says no solicitation)</span>
              : <span>{l.email}{safeHttpUrl(l.email_source_url) && <> · <a href={safeHttpUrl(l.email_source_url)} target="_blank" rel="noopener noreferrer nofollow">where found</a></>}</span>)}
            {!l.phone_e164 && !l.email && l.contact_route !== 'Reply on platform' && <span className="cnMuted">No public phone found yet</span>}
          </div>
          {l.opening_message && <p className="cnOpening"><span>Opening line</span>{l.opening_message}</p>}
          <p className="cnFoot">{source && <a href={source} target="_blank" rel="noopener noreferrer nofollow">{l.source || 'Source'}</a>}{l.posted_date ? ` · posted ${shortDate(l.posted_date)}` : ''} · found {shortDate(l.created_at)}</p>
        </article>
      })}</div>}
  </section>
}

// ---------------------------------------------------------------------------
// B) Generate contacts (Google Places API, New)
// ---------------------------------------------------------------------------
function GoogleAttribution() {
  // Google requires its logo (or the text "Google Maps" if the logo cannot be shown) next to Places results.
  const [logo, setLogo] = useState<'loading' | 'ok' | 'failed'>('loading')
  return <div className="cnAttribution" aria-label="Results from Google Maps">
    {logo !== 'ok' && <span translate="no" className="cnGoogleText">Google Maps</span>}
    {logo !== 'failed' && <img src={GOOGLE_LOGO} alt={logo === 'ok' ? 'Google' : ''} height={16} data-loaded={logo === 'ok'}
      onLoad={() => setLogo('ok')} onError={() => setLogo('failed')} referrerPolicy="no-referrer" />}
  </div>
}

function Generate({ index, onCalledChange, setError }: { index: ReturnType<typeof buildCalledIndex>; onCalledChange: () => Promise<void>; setError: (s: string) => void }) {
  const [industry, setIndustry] = useState('Plumber')
  const [area, setArea] = useState('')
  const [count, setCount] = useState(20)
  const [query, setQuery] = useState<{ industry: string; area: string } | null>(null)
  const [places, setPlaces] = useState<Place[]>([])
  const [hidden, setHidden] = useState({ called: 0, doNotCall: 0, closed: 0 })
  const [nextPage, setNextPage] = useState<string | null>(null)
  const [usage, setUsage] = useState<Usage | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [saved, setSaved] = useState<{ status: string; n: number }[]>([])

  const loadSaved = useCallback(async () => {
    const { data, error } = await supabase.from('cn_places').select('status')
    if (error) return
    const tally = new Map<string, number>()
    for (const row of data ?? []) tally.set(row.status, (tally.get(row.status) ?? 0) + 1)
    setSaved([...tally].map(([status, n]) => ({ status, n })))
  }, [])
  useEffect(() => {
    placesRequest({ action: 'usage' }).then(r => setUsage(r.usage)).catch(e => setError(errorText(e, 'Could not load Google usage.')))
    void loadSaved()
  }, [setError, loadSaved])

  const run = async (more: boolean) => {
    const q = more && query ? query : { industry: industry.trim(), area: area.trim() }
    if (!q.industry || !q.area) { setError('Choose an industry and a Canadian city or area.'); return }
    setBusy(true); setMessage(''); setError('')
    try {
      const r = await placesRequest({ action: 'search', ...q, count, ...(more && nextPage ? { pageToken: nextPage } : {}) })
      setQuery(q)
      setPlaces(prev => more ? [...prev, ...r.places.filter((p: Place) => !prev.some(x => x.placeId === p.placeId))] : r.places)
      setHidden(prev => more ? { called: prev.called + r.hidden.called, doNotCall: prev.doNotCall + r.hidden.doNotCall, closed: prev.closed + r.hidden.closed } : r.hidden)
      setNextPage(r.nextPageToken); setUsage(r.usage)
      if (r.capReached) setMessage('Daily Google limit reached. More results tomorrow — this keeps usage inside the free monthly allowance.')
      else if (!r.nextPageToken) setMessage('That is every result Google returns for this search (60 max). Try a nearby area.')
      void loadSaved()
    } catch (e) { setError(errorText(e, 'Search failed.')) }
    setBusy(false)
  }

  const loadStatus = async (status: string) => {
    setBusy(true); setError(''); setMessage('')
    try {
      const { data, error } = await supabase.from('cn_places').select('place_id').eq('status', status).order('status_changed_at', { ascending: false }).limit(10)
      if (error) throw error
      if (!data.length) { setMessage(`No saved places marked ${status}.`); return }
      const r = await placesRequest({ action: 'details', placeIds: data.map(d => d.place_id) })
      setPlaces(r.places); setUsage(r.usage); setQuery(null); setNextPage(null); setHidden({ called: 0, doNotCall: 0, closed: 0 })
      if (r.capReached) setMessage('Daily Google limit reached; showing what loaded.')
    } catch (e) { setError(errorText(e, 'Could not load saved places.')) }
    finally { setBusy(false) }
  }

  const setPlaceStatus = async (p: Place, next: string) => {
    const { error } = await supabase.rpc('cn_set_status', { p_target: 'place', p_id: p.placeId, p_status: next, p_phone: p.phone, p_name: p.name, p_domain: normalizeDomain(p.website) })
    if (error) { setError(errorText(error, 'Could not save the status.')); return }
    setPlaces(ps => ps.map(x => x.placeId === p.placeId ? { ...x, status: next } : x))
    await onCalledChange(); void loadSaved()
  }

  const shown = places.filter(p => p.status !== 'New' || !hiddenReason(p, index))
  const meter = (u: SkuUsage, label: string) => <div className="cnMeter">
    <span>{label}</span><strong>{u.month} / {usage?.freeMonthly ?? 1000}</strong>
    <div className="cnMeterBar"><i style={{ width: `${Math.min(100, (u.month / (usage?.freeMonthly ?? 1000)) * 100)}%` }} /></div>
    <small>today {u.today} / {u.dailyCap} cap</small>
  </div>

  return <section className="adminPanel">
    <div className="cnPanelHead">
      <div className="adminPanelHeading">
        <span className="adminEyebrow">B · GENERATE CONTACTS</span>
        <h2>Find Canadian businesses to call</h2>
        <p>Searches Google Places for real businesses. Numbers you already called or marked Do not call are hidden. Only Google’s place ID is saved; names and phones are fetched fresh each time.</p>
      </div>
      {usage && <div className="cnUsage" aria-label="Google usage this month">
        {meter(usage.textSearch, 'Searches this month')}
        {meter(usage.placeDetails, 'Detail lookups this month')}
        {!usage.configured && <small className="cnWarn">Google key not set in Netlify yet.</small>}
      </div>}
    </div>
    <form className="cnFilters" onSubmit={e => { e.preventDefault(); void run(false) }}>
      <input list="cn-industries" value={industry} onChange={e => setIndustry(e.target.value)} placeholder="Industry" aria-label="Industry" maxLength={60} required />
      <datalist id="cn-industries">{INDUSTRIES.map(i => <option key={i} value={i} />)}</datalist>
      <input value={area} onChange={e => setArea(e.target.value)} placeholder="City or area, e.g. Mississauga, ON" aria-label="Canadian city or area" maxLength={80} required />
      <select value={count} onChange={e => setCount(Number(e.target.value))} aria-label="How many"><option value={20}>20 results</option><option value={40}>40 results</option><option value={60}>60 results</option></select>
      <button type="submit" className="btn" disabled={busy}>{busy ? 'Searching…' : 'Generate'}</button>
      {saved.length > 0 && <select value="" onChange={e => e.target.value && void loadStatus(e.target.value)} aria-label="Show saved" disabled={busy}>
        <option value="">Show saved…</option>
        {saved.filter(s => s.status !== 'New' && s.status !== 'Do not call').map(s => <option key={s.status} value={s.status}>{s.status} ({s.n})</option>)}
      </select>}
    </form>
    {message && <p className="cnNotice" role="status">{message}</p>}
    {(hidden.called + hidden.doNotCall) > 0 && <p className="cnHidden">{hidden.called + hidden.doNotCall} hidden — already called{hidden.doNotCall ? ` (${hidden.doNotCall} do not call)` : ''}</p>}
    {shown.length > 0 && <>
      <div className="cnTableWrap">
        <table className="cnTable">
          <thead><tr><th>Business</th><th>Phone</th><th>Website</th><th>Rating</th><th>Status</th></tr></thead>
          <tbody>{shown.map(p => {
            const web = safeHttpUrl(p.website), maps = safeHttpUrl(p.mapsUri)
            return <tr key={p.placeId}>
              <td><strong>{p.name}</strong><small>{p.address}</small>{maps && <a href={maps} target="_blank" rel="noopener noreferrer">View on Google Maps</a>}</td>
              <td>{p.phone ? <a href={`tel:${p.phone}`}>{formatPhone(p.phone)}</a> : <span className="cnMuted">none listed</span>}</td>
              <td>{web ? <a href={web} target="_blank" rel="noopener noreferrer nofollow">{normalizeDomain(web)}</a> : <span className="cnMuted">—</span>}</td>
              <td>{p.rating !== null ? `★ ${p.rating.toFixed(1)}` : '—'}<small>{p.reviews ?? 0} reviews</small></td>
              <td><StatusSelect value={p.status} options={CALL_STATUSES} onChange={s => void setPlaceStatus(p, s)} /></td>
            </tr>
          })}</tbody>
        </table>
      </div>
      <div className="cnTableFoot">
        <GoogleAttribution />
        {query && nextPage && <button type="button" className="btn btnOutline" disabled={busy} onClick={() => void run(true)}>{busy ? 'Loading…' : 'Generate more'}</button>}
      </div>
    </>}
    {!shown.length && !busy && query && <p className="cnEmpty">No new businesses to show for this search.</p>}
  </section>
}

// ---------------------------------------------------------------------------
// C) Called numbers
// ---------------------------------------------------------------------------
function CalledNumbers({ rows, reload, setError, setNotice }: { rows: CalledRow[]; reload: () => Promise<void>; setError: (s: string) => void; setNotice: (s: string) => void }) {
  const [preview, setPreview] = useState<(ImportPreview & { file: string }) | null>(null)
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [limit, setLimit] = useState(200)
  const [mode, setMode] = useState<'add' | 'replace'>('add')
  const [selected, setSelected] = useState<Set<number>>(new Set())

  const readFile = async (file: File) => {
    setError(''); setNotice(''); setPreview(null)
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('Choose a file under 10 MB.')
      let table: unknown[][]
      if (/\.xlsx$/i.test(file.name)) {
        const { readSheet } = await import('read-excel-file/browser')
        table = await readSheet(file) as unknown[][]
      } else if (/\.(csv|tsv|txt)$/i.test(file.name)) table = parseCsv(await file.text())
      else throw new Error('Choose a .csv or .xlsx file. For an old .xls file, save it as .xlsx first.')
      const result = mapImportTable(table)
      if (result.error) throw new Error(result.error)
      setPreview({ ...result, file: file.name }); setMode('add')
    } catch (e) { setError(errorText(e, 'Could not read that file.')) }
  }

  const runImport = async () => {
    if (!preview) return
    if (mode === 'replace') { await runReplace(); return }
    setBusy(true)
    const total = { added: 0, updated: 0, invalid: 0, duplicates_in_file: 0 }
    try {
      for (let i = 0; i < preview.rows.length; i += 1000) {
        const { data, error } = await supabase.rpc('cn_import_called_numbers', { p_rows: preview.rows.slice(i, i + 1000) })
        if (error) throw error
        for (const k of Object.keys(total) as (keyof typeof total)[]) total[k] += Number(data?.[k] ?? 0)
      }
      setPreview(null)
      setNotice(`Imported: ${total.added} new numbers, ${total.updated} already on file updated, ${total.invalid} skipped (not a valid North American number), ${total.duplicates_in_file} duplicates in the file. Matching businesses are now hidden from leads and search.`)
      await reload()
    } catch (e) { setError(errorText(e, 'Import failed. Nothing after the last successful batch was saved.')) }
    setBusy(false)
  }

  const runReplace = async () => {
    if (!preview) return
    if (preview.rows.length > 20000) { setError('Replace list works with up to 20,000 rows at a time. Split the file, replace with the first part, then add the rest.'); return }
    const removable = rows.length - dncCount
    const kept = dncCount ? ` ${plural(dncCount, 'Do not call number')} will be kept.` : ''
    if (!window.confirm(`Replace the list? This removes ${plural(removable, 'current number')} and imports ${plural(preview.valid, 'number')} from ${preview.file}.${kept} This can't be undone.`)) return
    setBusy(true); setError(''); setNotice('')
    try {
      const { data, error } = await supabase.rpc('cn_replace_called_numbers', { p_rows: preview.rows })
      if (error) throw error
      setPreview(null); setSelected(new Set())
      setNotice(`List replaced: removed ${plural(Number(data?.deleted ?? 0), 'number')}, imported ${Number(data?.added ?? 0)} new${Number(data?.updated) ? ` (${data.updated} matched a kept Do not call number)` : ''}, ${Number(data?.invalid ?? 0)} skipped as invalid.${keptNote(Number(data?.kept_do_not_call ?? 0))}`)
      await reload()
    } catch (e) { setError(errorText(e, 'Replace failed. Nothing was changed.')) }
    setBusy(false)
  }

  const deleteSelected = async () => {
    const ids = [...selected]
    const keptCount = rows.filter(r => selected.has(r.id) && r.do_not_call).length
    const deletable = ids.length - keptCount
    if (!deletable) { setNotice(`Nothing to delete. ${plural(keptCount, 'Do not call number')} can't be deleted (CRTC).`); return }
    if (!window.confirm(`Delete ${plural(deletable, 'number')}? This can't be undone.${keptCount ? ` ${plural(keptCount, 'Do not call number')} will be kept.` : ''}`)) return
    setBusy(true); setError(''); setNotice('')
    try {
      const { data, error } = await supabase.rpc('cn_delete_called_numbers', { p_ids: ids })
      if (error) throw error
      setSelected(new Set())
      setNotice(`Deleted ${plural(Number(data?.deleted ?? 0), 'number')}.${keptNote(Number(data?.kept_do_not_call ?? 0))}`)
      await reload()
    } catch (e) { setError(errorText(e, 'Delete failed. Nothing was deleted.')) }
    setBusy(false)
  }

  const setRowStatus = async (row: CalledRow, next: string) => {
    const { error } = await supabase.rpc('cn_set_status', { p_target: 'number', p_id: String(row.id), p_status: next })
    if (error) setError(errorText(error, 'Could not save the status.'))
    else await reload()
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase(), digits = q.replace(/\D/g, '')
    return rows.filter(r => (!status || r.status === status) && (!q || (r.business_name ?? '').toLowerCase().includes(q)
      || (digits.length >= 3 && (r.phone_e164 ?? '').includes(digits)) || (r.website_domain ?? '').includes(q)))
  }, [rows, search, status])
  const dncCount = rows.filter(r => r.do_not_call).length
  const allSelected = filtered.length > 0 && filtered.every(r => selected.has(r.id))
  const toggle = (id: number) => setSelected(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next })
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(filtered.map(r => r.id)))

  const exportRows = () => download(`recepta-called-numbers-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(filtered.map(r => ({
    ...r, phone: formatPhone(r.phone_e164), do_not_call: r.do_not_call ? 'yes' : '', dnc_requested_at: r.dnc_requested_at?.slice(0, 10) ?? '',
  })), ['phone', 'business_name', 'website_domain', 'status', 'outcome', 'last_called_on', 'do_not_call', 'dnc_requested_at', 'source', 'notes']))

  return <section className="adminPanel">
    <div className="cnPanelHead">
      <div className="adminPanelHeading">
        <span className="adminEyebrow">C · CALLED NUMBERS</span>
        <h2>Everyone you have already called</h2>
        <p>Any number here is hidden from hot leads and Google results (matched by phone, or by website when there is no phone). Do not call is permanent and dated, as CRTC rules require you to keep honouring it.</p>
      </div>
      <div className="cnStats"><span><strong>{rows.length}</strong> numbers</span><span><strong>{dncCount}</strong> do not call</span></div>
    </div>
    <div className="cnFilters">
      <label className="cnUpload">Import called numbers
        <input type="file" accept=".csv,.tsv,.txt,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void readFile(f) }} />
      </label>
      <input value={search} onChange={e => { setSearch(e.target.value); setLimit(200); setSelected(new Set()) }} placeholder="Search name, phone or website" aria-label="Search called numbers" />
      <select value={status} onChange={e => { setStatus(e.target.value); setSelected(new Set()) }} aria-label="Status filter"><option value="">All statuses</option>{CALL_STATUSES.filter(s => s !== 'New').map(s => <option key={s} value={s}>{s}</option>)}</select>
      <button type="button" className="btn btnOutline" onClick={exportRows} disabled={!filtered.length}>Export CSV</button>
      <button type="button" className="btn btnOutline cnDanger" onClick={() => void deleteSelected()} disabled={busy || !selected.size}>
        Delete selected{selected.size ? ` (${selected.size})` : ''}
      </button>
    </div>
    {preview && <div className="cnPreview">
      <strong>{preview.file}</strong>
      <p>{preview.valid} valid phone numbers{preview.invalid ? `, ${plural(preview.invalid, "row")} without a valid number will be skipped` : ''}. Columns used: {Object.entries(preview.columns).map(([k, v]) => `${k} → “${v}”`).join(', ')}.</p>
      <table className="cnTable"><thead><tr><th>Phone</th><th>Name</th><th>Outcome</th><th>Date</th><th>Website</th></tr></thead>
        <tbody>{preview.rows.slice(0, 5).map((r, i) => <tr key={i}><td>{r.phone}</td><td>{r.name}</td><td>{r.outcome}</td><td>{r.date}</td><td>{r.website}</td></tr>)}</tbody></table>
      <div className="cnMode" role="radiogroup" aria-label="Import mode">
        <label><input type="radio" name="cn-import-mode" checked={mode === 'add'} onChange={() => setMode('add')} /> Add to list</label>
        <label><input type="radio" name="cn-import-mode" checked={mode === 'replace'} onChange={() => setMode('replace')} /> Replace list <small>(removes all {rows.length - dncCount} current numbers first; Do not call numbers are always kept)</small></label>
      </div>
      <div className="cnPreviewActions">
        <button type="button" className={`btn${mode === 'replace' ? ' cnDangerSolid' : ''}`} disabled={busy || !preview.valid} onClick={() => void runImport()}>{busy ? (mode === 'replace' ? 'Replacing…' : 'Importing…') : mode === 'replace' ? `Replace list with ${preview.valid} numbers` : `Import ${preview.valid} numbers`}</button>
        <button type="button" className="btn btnOutline" disabled={busy} onClick={() => setPreview(null)}>Cancel</button>
      </div>
      <small>Outcomes like “do not call”, “demo”, “not interested” or “call back” set the matching status. Anything else is saved as Called.</small>
    </div>}
    {!rows.length ? <p className="cnEmpty">No called numbers yet. Import your call history to hide those businesses everywhere.</p> : <>
      <div className="cnTableWrap">
        <table className="cnTable">
          <thead><tr>
            <th className="cnCheckCol"><input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label={`Select all ${filtered.length} numbers`} title={`Select all ${filtered.length}`} /></th>
            <th>Phone</th><th>Business</th><th>Status</th><th>Outcome</th><th>Last called</th><th>Source</th></tr></thead>
          <tbody>{filtered.slice(0, limit).map(r => <tr key={r.id} className={selected.has(r.id) ? 'cnSelected' : undefined}>
            <td className="cnCheckCol"><input type="checkbox" checked={selected.has(r.id)} onChange={() => toggle(r.id)} aria-label={`Select ${formatPhone(r.phone_e164) || r.website_domain || 'number'}`} /></td>
            <td>{r.phone_e164 ? formatPhone(r.phone_e164) : <span className="cnMuted">{r.website_domain}</span>}</td>
            <td>{r.business_name}<small>{r.phone_e164 ? r.website_domain : ''}</small></td>
            <td><StatusSelect value={r.status} options={CALL_STATUSES.filter(s => s !== 'New')} onChange={s => void setRowStatus(r, s)} />
              {r.do_not_call && r.dnc_requested_at && <small>since {shortDate(r.dnc_requested_at)}</small>}</td>
            <td>{r.outcome}</td>
            <td>{shortDate(r.last_called_on)}</td>
            <td>{r.source}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {selected.size > 0 && <p className="cnHidden">{plural(selected.size, 'number')} selected{allSelected && filtered.length > limit ? ' (including ones not shown below)' : ''}.</p>}
      {filtered.length > limit && <button type="button" className="btn btnOutline cnMore" onClick={() => setLimit(l => l + 200)}>Show more ({filtered.length - limit} left)</button>}
    </>}
  </section>
}
