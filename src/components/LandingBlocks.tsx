import { useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { ArrowRight, ArrowUpRight, CalendarClock, Check, Phone, Plus, ShieldCheck } from 'lucide-react'
import ContactModal from './ContactModal'
import { DISCOVERY_CALL_URL, RECEPTA_EMAIL } from '../lib/publicCompany'
import { PUBLIC_PLANS } from '../content/plans'
import { EXTRA_PHONE_NUMBER_MONTHLY_CAD, PII_REDACTION_PER_MINUTE_CAD, SAFETY_GUARDRAILS_PER_MINUTE_CAD } from '../../netlify/lib/pricing'
import { metaForPath } from '../seo/site'

/**
 * Live demo call-to-action. Opens the existing discovery-call booking modal,
 * and still works as a plain link to the booking page without JavaScript.
 */
export function BookDemoLink({ children = 'Book a live demo', className = 'marketingButton' }: { children?: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false)
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
    event.preventDefault()
    setOpen(true)
  }
  return <>
    <a className={className} href={DISCOVERY_CALL_URL} onClick={onClick}>{children} <ArrowUpRight size={18} /></a>
    {open && <ContactModal onClose={() => setOpen(false)} />}
  </>
}

export function Breadcrumb({ label }: { label: string }) {
  return <nav className="landingBreadcrumb" aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li><li aria-current="page">{label}</li></ol></nav>
}

export function PricingSection({ intro }: { intro: string }) {
  return <section className="marketingContainer marketingSection" id="pricing">
    <div className="marketingSectionHead"><span className="marketingEyebrow">Pricing in Canadian dollars</span><h2>Two plans.<br /><span>Every charge listed.</span></h2><p>{intro}</p></div>
    <div className="marketingPlans">{PUBLIC_PLANS.map(plan => <article key={plan.name} className={plan.name === 'Pro' ? 'marketingPlan marketingPlanPro' : 'marketingPlan'}><span className="marketingEyebrow">{plan.label}</span><h3>Recepta {plan.name}</h3><div className="marketingPlanPrice">C${plan.price}<span>/ month base</span></div><p>{plan.summary}</p><ul>{plan.features.map(feature => <li key={feature}><Check size={17} />{feature}</li>)}</ul><BookDemoLink>Book a live demo</BookDemoLink></article>)}</div>
    <p className="marketingPlanNote"><CalendarClock size={18} /> Pro captures appointment requests. Your team confirms availability; a request does not reserve a calendar slot.</p>
    <div className="landingPriceFacts">
      <div><Phone size={18} /><p><strong>Call minutes</strong> are purchased as a monthly allowance at the per-minute rate of the AI model you choose. Eligible unused minutes roll over, capped at one monthly allowance.</p></div>
      <div><Plus size={18} /><p><strong>Additional numbers</strong> are C${EXTRA_PHONE_NUMBER_MONTHLY_CAD}/month each. One number is included in the base fee.</p></div>
      <div><ShieldCheck size={18} /><p><strong>Optional extras:</strong> PII redaction at C${PII_REDACTION_PER_MINUTE_CAD.toFixed(3)} and Safety Guardrails at C${SAFETY_GUARDRAILS_PER_MINUTE_CAD.toFixed(3)} per purchased minute.</p></div>
    </div>
    <p className="marketingFinePrint landingPriceNote">Prices are in Canadian dollars, before any applicable tax. Standard subscription Checkout has no separate setup charge, and the full monthly amount is shown before payment. <a href="/our-product#plans">Use the cost calculator for current AI model rates <ArrowRight size={13} /></a></p>
  </section>
}

export function FaqSection({ faqs, heading = ['Common', 'questions.'] }: { faqs: readonly (readonly [string, string])[]; heading?: [string, string] }) {
  return <section className="marketingContainer marketingSection marketingFaq" id="faq"><div><span className="marketingEyebrow">A FEW GOOD QUESTIONS</span><h2>{heading[0]}<br /><span>{heading[1]}</span></h2></div><div>{faqs.map(([question, answer]) => <details key={question}><summary>{question}<Plus size={18} /></summary><p>{answer}</p></details>)}</div></section>
}

export function RelatedLinks({ paths }: { paths: string[] }) {
  const links = [...paths.map(path => { const meta = metaForPath(path); return { href: path, label: meta.label, text: meta.title.split(' | ')[0] } }),
    { href: '/our-product', label: 'Our Product', text: 'How Recepta works, plans and the full cost calculator' },
    { href: '/about', label: 'About Recepta', text: 'Who we are and how we work with businesses' }]
  return <section className="marketingContainer landingRelated" aria-labelledby="related-heading">
    <h2 id="related-heading" className="marketingEyebrow">Keep exploring</h2>
    <ul>{links.map(link => <li key={link.href}><a href={link.href}><strong>{link.label}</strong><span>{link.text}</span><ArrowRight size={16} /></a></li>)}</ul>
  </section>
}

export function LandingCTA({ label }: { label: string }) {
  return <section className="marketingContainer marketingClosing"><div><span className="marketingEyebrow">SEE IT ON A REAL CALL</span><h2>{label}</h2><p>In a 30-minute discovery call we map your call flow and walk you through the receptionist live. You can also ask for a shareable voice demo link, or email <a href={`mailto:${RECEPTA_EMAIL}`}>{RECEPTA_EMAIL}</a>.</p></div><BookDemoLink>Book a live demo</BookDemoLink></section>
}
