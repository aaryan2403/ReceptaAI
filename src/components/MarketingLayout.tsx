import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowUpRight, ArrowRight, ChevronRight } from 'lucide-react'
import Navbar from './Navbar'
import ContactModal from './ContactModal'
import { DISCOVERY_CALL_URL, RECEPTA_EMAIL } from '../lib/publicCompany'
import { useSeo } from '../seo/useSeo'
import type { Breadcrumb, PageMeta } from '../seo/head'
import { industries } from '../content/industries'
import { track } from '../lib/analytics'
import '../App.css'
import './Marketing.css'
import './SeoPages.css'

export function Breadcrumbs({ items }: { items?: Breadcrumb[] }) {
  if (!items || items.length < 2) return null
  return <nav className="marketingContainer marketingBreadcrumbs" aria-label="Breadcrumb"><ol>{items.map((item, index) => <li key={item.path}>{index === items.length - 1 ? <span aria-current="page">{item.name}</span> : <><a href={item.path}>{item.name}</a><ChevronRight size={12} aria-hidden="true" /></>}</li>)}</ol></nav>
}

export default function MarketingLayout({ children, meta, showBreadcrumbs = false }: { children: ReactNode; meta?: PageMeta; showBreadcrumbs?: boolean }) {
  const [booking, setBooking] = useState(false)
  const seo = useSeo(meta)
  useEffect(() => {
    const scrollFrame = requestAnimationFrame(() => {
      const target = window.location.hash && document.getElementById(window.location.hash.slice(1))
      if (target) target.scrollIntoView()
      else window.scrollTo(0, 0)
    })
    return () => cancelAnimationFrame(scrollFrame)
  }, [seo.path])
  const openBooking = () => { track('demo_request_open', { location: 'navbar' }); setBooking(true) }
  return <div className="marketingPage">
    <a className="marketingSkip" href="#main-content">Skip to content</a>
    <Navbar onBook={openBooking} />
    <main id="main-content">
      {showBreadcrumbs && <Breadcrumbs items={seo.breadcrumbs} />}
      {children}
    </main>
    <footer className="marketingFooter">
      <div className="marketingContainer marketingFooterTop marketingFooterWide">
        <div><a href="/" aria-label="Recepta home"><img src="/brand/recepta-logo.webp" alt="Recepta" width="105" height="25" loading="lazy" decoding="async" /></a><p>A better first hello.<br />A clearer next step.</p><span>AI receptionist for Canadian businesses. Built in Toronto.</span></div>
        <div><h2>Explore</h2><a href="/our-product">Our Product</a><a href="/pricing">Plans & pricing</a><a href="/ai-receptionist-canada">AI receptionist in Canada</a><a href="/ai-receptionist-toronto">AI receptionist in Toronto</a><a href="/blog">Resources</a><a href="/about">About Us</a></div>
        <div><h2>Industries</h2>{industries.map(industry => <a key={industry.slug} href={`/industries/${industry.slug}`}>{industry.name}</a>)}</div>
        <div><h2>Let’s talk</h2><a href="/contact">Contact Us</a><a href={DISCOVERY_CALL_URL} target="_blank" rel="noreferrer" onClick={() => track('demo_request_click', { location: 'footer' })}>Book a discovery call <ArrowUpRight size={14} /></a><a href={`mailto:${RECEPTA_EMAIL}`} onClick={() => track('contact_email_click', { location: 'footer' })}>Email Recepta <ArrowUpRight size={14} /></a></div>
      </div>
      <div className="marketingContainer marketingFooterBottom"><span suppressHydrationWarning>© {new Date().getFullYear()} Recepta · Toronto, Canada</span><div><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/login" rel="nofollow">Customer Login</a></div></div>
    </footer>
    {booking && <ContactModal onClose={() => setBooking(false)} />}
  </div>
}

export function MarketingCTA({ label = 'Let’s build your better first hello.' }: { label?: string }) {
  return <section className="marketingContainer marketingClosing"><div><span className="marketingEyebrow">YOUR NEXT CALL COULD BE YOUR NEXT CUSTOMER</span><h2>{label}</h2><p>Tell us how your business works. We’ll walk you through where Recepta fits.</p></div><a className="marketingButton" href="/contact" onClick={() => track('cta_click', { location: 'closing_cta' })}>Let’s talk <ArrowRight size={18} /></a></section>
}
