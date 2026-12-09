// Privacy-first analytics. Nothing loads unless:
//   1. a measurement ID is configured (VITE_GA4_MEASUREMENT_ID / VITE_CLARITY_PROJECT_ID), and
//   2. the visitor has accepted analytics in the consent banner.
//
// Google Analytics runs on public marketing pages only. Its Google tag sends page views itself
// (on load and on client-side navigation, using the real URL, regardless of send_page_view), so:
//   - we do not send our own page_view (that would double-count), and
//   - GA is switched off on private routes (login, dashboard, admin, demo, reset-password) with
//     Google's documented window['ga-disable-<ID>'] flag, kept in sync synchronously on every
//     navigation. Landing directly on a private route never loads the Google tag at all.
// The one exception is a conversion on the billing page (trackPrivateConversion), sent only after
// the page has removed its query string, so no Stripe session ID can be read from the URL.
// Our own events carry a path-only page_location and allow-listed parameters.
// Microsoft Clarity (session replay) never loads on private routes.

type Params = Record<string, string | number | boolean | undefined>
type GtagWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void; clarity?: ((...args: unknown[]) => void) & { q?: unknown[] } }

const CONSENT_KEY = 'recepta-analytics-consent'
const GA_ID = (import.meta.env.VITE_GA4_MEASUREMENT_ID as string | undefined)?.trim() ?? ''
const CLARITY_ID = (import.meta.env.VITE_CLARITY_PROJECT_ID as string | undefined)?.trim() ?? ''
const ALLOWED_PARAMS = new Set(['location', 'plan', 'page_path', 'page_title', 'article', 'industry'])
const PRIVATE_PREFIXES = ['/dashboard', '/admin', '/login', '/reset-password', '/demo', '/app']
const CONVERSION_WINDOW_MS = 10_000

export type ConsentState = 'granted' | 'denied' | null
let gaLoaded = false
let clarityLoaded = false
let routeGuardInstalled = false
let conversionUntil = 0
let lastPath = ''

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

/** Path-only URL for our own events. Private routes collapse to their section (/dashboard, /admin, ...). */
const safeLocation = (path: string) => `${window.location.origin}${isPrivatePath(path) ? `/${path.split('/')[1]}` : path}`

const gaAllowedHere = () => !isPrivatePath(window.location.pathname) || Date.now() < conversionUntil

/** Turns GA off (Google's opt-out flag) whenever the current route is private. */
function syncGaForRoute() {
  if (GA_ID) (window as unknown as Record<string, unknown>)[`ga-disable-${GA_ID}`] = !gaAllowedHere()
}

/**
 * Re-checks the flag synchronously on every navigation, before the Google tag reacts to it:
 * installed before the tag loads, so the tag's own history wrapper calls this one first.
 */
function installRouteGuard() {
  if (routeGuardInstalled) return
  routeGuardInstalled = true
  for (const method of ['pushState', 'replaceState'] as const) {
    const original = window.history[method]
    window.history[method] = function (this: History, ...args: Parameters<History['pushState']>) {
      const result = original.apply(this, args)
      syncGaForRoute()
      return result
    }
  }
  window.addEventListener('popstate', syncGaForRoute)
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
  if (GA_ID && !gaLoaded && gaAllowedHere()) {
    gaLoaded = true
    installRouteGuard()
    syncGaForRoute()
    w.dataLayer = w.dataLayer ?? []
    w.gtag = function gtag() { w.dataLayer!.push(arguments) } // eslint-disable-line prefer-rest-params
    w.gtag('js', new Date())
    w.gtag('config', GA_ID, { allow_google_signals: false, allow_ad_personalization_signals: false })
    loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`)
    trackPageView(window.location.pathname)
  }
  if (CLARITY_ID && !clarityLoaded && !isPrivatePath(window.location.pathname)) {
    clarityLoaded = true
    w.clarity = w.clarity ?? Object.assign((...args: unknown[]) => { (w.clarity!.q = w.clarity!.q ?? []).push(args) }, {})
    loadScript(`https://www.clarity.ms/tag/${encodeURIComponent(CLARITY_ID)}`)
  }
}

/**
 * Called on every route change. The Google tag records the page_view itself, so this only
 * adds page-specific conversion events (pricing_view), once per visit to the page.
 */
export function trackPageView(path: string) {
  if (!gaLoaded || typeof window === 'undefined' || path === lastPath) return
  lastPath = path
  if (path === '/pricing') track('pricing_view', { location: 'pricing_page' })
}

export function track(event: string, params?: Params) {
  if (!gaLoaded || typeof window === 'undefined' || !gaAllowedHere()) return
  ;(window as GtagWindow).gtag?.('event', event, { ...sanitize(params), page_location: safeLocation(window.location.pathname) })
}

/**
 * Sends one conversion from a private page (Billing). Callers must remove any query string from
 * the URL first. GA is enabled for a few seconds so the hit can be delivered, then switched off.
 */
export function trackPrivateConversion(event: 'begin_checkout' | 'subscription_success') {
  if (typeof window === 'undefined' || !GA_ID || getConsent() !== 'granted') return
  conversionUntil = Date.now() + CONVERSION_WINDOW_MS
  syncGaForRoute()
  initAnalytics()
  track(event)
  window.setTimeout(syncGaForRoute, CONVERSION_WINDOW_MS + 50)
}
