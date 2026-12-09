import { useEffect, useState } from 'react'
import { analyticsConfigured, getConsent, initAnalytics, setConsent } from '../lib/analytics'

/** Shown only when an analytics ID is configured and the visitor hasn't chosen yet. */
export default function ConsentBanner() {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (!analyticsConfigured()) return
    const consent = getConsent()
    if (consent === 'granted') initAnalytics()
    // Deferred so the banner never competes with the page's first paint.
    const timer = window.setTimeout(() => setVisible(consent === null), 0)
    return () => window.clearTimeout(timer)
  }, [])
  if (!visible) return null
  const choose = (value: 'granted' | 'denied') => { setConsent(value); setVisible(false) }
  return <div className="consentBanner" role="region" aria-label="Analytics preferences">
    <p>We’d like to use privacy-friendly analytics (Google Analytics, Microsoft Clarity) to understand which pages help visitors. No advertising, and nothing loads unless you agree. <a href="/privacy">Privacy notice</a></p>
    <div><button type="button" className="consentDecline" onClick={() => choose('denied')}>Decline</button><button type="button" className="consentAccept" onClick={() => choose('granted')}>Accept</button></div>
  </div>
}
