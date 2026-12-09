// Shared building blocks for the SEO landing pages, styled with the existing marketing system.
import { ArrowUpRight, Check, Plus } from 'lucide-react'
import type { Faq } from '../content/industries'
import { plans } from '../content/plans'
import { track } from '../lib/analytics'
import { DISCOVERY_CALL_URL } from '../lib/publicCompany'

export function HeroActions({ location }: { location: string }) {
  return <div className="marketingHeroActions">
    <a href={DISCOVERY_CALL_URL} target="_blank" rel="noreferrer" className="marketingButton" onClick={() => track('demo_request_click', { location })}>Book a demo <ArrowUpRight size={18} /></a>
    <a href="/pricing" className="marketingTextLink">See pricing <ArrowUpRight size={16} /></a>
  </div>
}

export function FaqList({ faqs, heading = 'Questions,', accent = 'answered.' }: { faqs: Faq[]; heading?: string; accent?: string }) {
  return <section className="marketingContainer marketingSection marketingFaq" id="faq"><div><span className="marketingEyebrow">FREQUENTLY ASKED QUESTIONS</span><h2>{heading}<br /><span>{accent}</span></h2></div><div>{faqs.map(faq => <details key={faq.q}><summary>{faq.q}<Plus size={18} /></summary><p>{faq.a}</p></details>)}</div></section>
}

export function PlanCards({ highlight, location }: { highlight?: 'Standard' | 'Pro'; location: string }) {
  return <div className="marketingPlans">{plans.map(plan => <article key={plan.name} className={(highlight ?? 'Pro') === plan.name ? 'marketingPlan marketingPlanPro' : 'marketingPlan'}>
    <span className="marketingEyebrow">{highlight === plan.name ? 'RECOMMENDED FOR YOU' : plan.label}</span>
    <h3>Recepta {plan.name}</h3>
    <div className="marketingPlanPrice">C${plan.price}<span>/ month base</span></div>
    <p>{plan.summary}</p>
    <ul>{plan.features.map(feature => <li key={feature}><Check size={17} />{feature}</li>)}</ul>
    <a className="marketingButton" href="/contact" onClick={() => track('cta_click', { location, plan: plan.name })}>Discuss {plan.name} <ArrowUpRight size={16} /></a>
  </article>)}</div>
}

export function LinkCards({ heading, accent, eyebrow, links }: { heading: string; accent: string; eyebrow: string; links: { href: string; title: string; text: string }[] }) {
  return <section className="marketingContainer marketingSection seoLinkSection"><div className="marketingSectionHead"><span className="marketingEyebrow">{eyebrow}</span><h2>{heading}<br /><span>{accent}</span></h2></div>
    <div className="seoLinkGrid">{links.map(link => <a key={link.href} href={link.href} className="seoLinkCard"><h3>{link.title}</h3><p>{link.text}</p><span>Read more <ArrowUpRight size={14} /></span></a>)}</div>
  </section>
}
