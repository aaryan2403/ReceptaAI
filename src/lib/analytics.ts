// Privacy-first analytics. Nothing loads unless:
//   1. a measurement ID is configured (VITE_GA4_MEASUREMENT_ID / VITE_CLARITY_PROJECT_ID), and
//   2. the visitor has accepted analytics in the consent banner.
// Only path names are sent — never query strings or URL fragments (demo links and password
// reset links carry tokens there) — and event parameters are limited to an allow-list.
// Microsoft Clarity (session replay) never loads on private routes.

type Params = Record<string, string | number | boolean | undefined>
type GtagWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void; clarity?: ((...args: unknown[]) => void) & { q?: unknown[] } }

const CONSENT_KEY = 'recepta-analytics-consent'
const GA_ID = (import.meta.env.VITE_GA4_MEASUREMENT_ID as string | undefined)?.trim() ?? ''
const CLARITY_ID = (import.meta.env.VITE_CLARITY_PROJECT_ID as string | undefined)?.trim() ?? ''
const ALLOWED_PARAMS = new Set(['location', 'plan', 'page_path', 'page_title', 'article', 'industry'])
const PRIVATE_PREFIXES = ['/dashboard', '/admin', '/login', '/reset-password', '/demo', '/app']

export type ConsentState = 'granted' | 'denied' | null
const UTM_PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']
let gaLoaded = false
let clarityLoaded = false
let lastPageView = ''
let currentLocation = ''

export const analyticsConfigured = () => Boolean(GA_ID || CLARITY_ID)
export const isPrivatePath = (path: string) => PRIVATE_PREFIXES.some(prefix => path === prefix || path.startsWith(`${prefix}/`))

export function getConsent(): ConsentState {
  if (typeof window === 'undefined') return null
  try {
    const value = window.localStorage.getItem(CONSENT_KEY)
    return value === 'granted' || value === 'denied' ? value : null
  } catch { return null }
}

export function setConsent(value: 'granted' | 'denied') {
  try { window.localStorage.setItem(CONSENT_KEY, value) } catch { /* storage blocked: treat as session-only choice */ }
  window.dispatchEvent(new CustomEvent('recepta-consent', { detail: value }))
  if (value === 'granted') initAnalytics()
}

const sanitize = (params: Params = {}) => Object.fromEntries(Object.entries(params).filter(([key, value]) => ALLOWED_PARAMS.has(key) && value !== undefined).map(([key, value]) => [key, typeof value === 'string' ? value.slice(0, 100) : value]))

/** Path-only URL for GA. Private routes collapse to their section (/dashboard, /admin, ...). */
const safePath = (path: string) => (isPrivatePath(path) ? `/${path.split('/')[1]}` : path)
const safeLocation = (path: string, search = '') => `${window.location.origin}${safePath(path)}${search}`

/** Campaign tags (utm_*) from the landing URL, kept on public pages only so traffic sources stay attributable. */
function campaignQuery() {
  if (isPrivatePath(window.location.pathname)) return ''
  const source = new URLSearchParams(window.location.search)
  const kept = new URLSearchParams()
  for (const key of UTM_PARAMS) { const value = source.get(key); if (value) kept.set(key, value.slice(0, 100)) }
  const query = kept.toString()
  return query ? `?${query}` : ''
}

/** Same-site referrers are reduced to a safe path (they can carry demo or reset tokens); external referrers are kept as the origin. */
function safeReferrer() {
  try {
    if (!document.referrer) return ''
    const ref = new URL(document.referrer)
    return ref.origin === window.location.origin ? safeLocation(ref.pathname) : `${ref.origin}/`
  } catch { return '' }
}

function loadScript(src: string) {
  const script = document.createElement('script')
  script.async = true
  script.src = src
  document.head.appendChild(script)
}

export function initAnalytics() {
  if (typeof window === 'undefined' || getConsent() !== 'granted') return
  const w = window as GtagWindow
  if (GA_ID && !gaLoaded) {
    gaLoaded = true
    w.dataLayer = w.dataLayer ?? []
    w.gtag = function gtag() { w.dataLayer!.push(arguments) } // eslint-disable-line prefer-rest-params
    w.gtag('js', new Date())
    // Override gtag's defaults (the full URL and referrer) so query strings such as Stripe session IDs,
    // demo tokens or reset links can never reach Google Analytics, on our events or automatic ones.
    currentLocation = safeLocation(window.location.pathname, campaignQuery())
    w.gtag('set', { page_location: currentLocation, page_referrer: safeReferrer() })
    w.gtag('config', GA_ID, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, page_location: currentLocation })
    loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`)
    trackPageView(window.location.pathname, document.title)
  }
  if (CLARITY_ID && !clarityLoaded && !isPrivatePath(window.location.pathname)) {
    clarityLoaded = true
    w.clarity = w.clarity ?? Object.assign((...args: unknown[]) => { (w.clarity!.q = w.clarity!.q ?? []).push(args) }, {})
    loadScript(`https://www.clarity.ms/tag/${encodeURIComponent(CLARITY_ID)}`)
  }
}

export function trackPageView(path: string, title: string) {
  if (!gaLoaded || typeof window === 'undefined') return
  const w = window as GtagWindow
  // Private pages are reported with a generic path and title so no customer context leaves the browser.
  const privatePage = isPrivatePath(path)
  const pagePath = safePath(path)
  // One page_view per page: initAnalytics and the route hook can both report the landing page.
  if (pagePath === lastPageView) return
  const firstView = lastPageView === ''
  lastPageView = pagePath
  currentLocation = firstView ? currentLocation || safeLocation(path) : safeLocation(path)
  w.gtag?.('set', { page_location: currentLocation })
  w.gtag?.('event', 'page_view', { page_location: currentLocation, page_path: pagePath, page_title: privatePage ? 'Recepta app' : title })
  if (path === '/pricing') track('pricing_view', { location: 'pricing_page' })
}

export function track(event: string, params?: Params) {
  if (!gaLoaded || typeof window === 'undefined') return
  ;(window as GtagWindow).gtag?.('event', event, { ...sanitize(params), page_location: currentLocation || safeLocation(window.location.pathname) })
}
