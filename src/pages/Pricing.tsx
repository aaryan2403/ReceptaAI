import { Phone, ShieldCheck } from 'lucide-react'
import MarketingLayout, { MarketingCTA } from '../components/MarketingLayout'
import PublicPricing from '../components/PublicPricing'
import { FaqList, HeroActions, LinkCards, PlanCards } from '../components/SeoBlocks'
import { pricingFaqs } from '../seo/routes'
import { EXTRA_PHONE_NUMBER_MONTHLY_CAD, PII_REDACTION_PER_MINUTE_CAD, SAFETY_GUARDRAILS_PER_MINUTE_CAD } from '../../netlify/lib/pricing'

export default function Pricing() {
  return <MarketingLayout showBreadcrumbs>
    <section className="marketingContainer marketingProductHero seoHero">
      <div className="marketingEyebrow"><span className="marketingPulse" /> PLANS & PRICING</div>
      <h1>AI receptionist pricing<br /><span>in Canadian dollars.</span></h1>
      <p>A monthly base fee, plus the call minutes you choose. Setup, support and one phone number are included, and the calculator below shows your complete monthly total before you commit.</p>
      <HeroActions location="pricing_hero" />
    </section>

    <section className="marketingContainer marketingSection" id="plans">
      <div className="marketingSectionHead"><span className="marketingEyebrow">TWO PLANS</span><h2>Start with the coverage.<br /><span>Add the depth you need.</span></h2><p>Recepta Standard answers calls and captures enquiries. Recepta Pro adds appointment request intake — your team confirms each appointment.</p></div>
      <PlanCards location="pricing_plans" />
      <div className="marketingAddons"><div><span className="marketingEyebrow">OPTIONAL EXTRAS</span><h3>The right extras.<br />Clearly priced.</h3></div>
        <article><ShieldCheck size={20} /><h4>PII Redaction</h4><p>Redact supported personal information categories from provider call data.</p><strong>C${PII_REDACTION_PER_MINUTE_CAD.toFixed(3)}<small> / purchased minute</small></strong></article>
        <article><ShieldCheck size={20} /><h4>Safety Guardrails</h4><p>Add supported input and output safeguards to your configured agent.</p><strong>C${SAFETY_GUARDRAILS_PER_MINUTE_CAD.toFixed(3)}<small> / purchased minute</small></strong></article>
        <article><Phone size={20} /><h4>Additional numbers</h4><p>Connect another Recepta number to the same active subscription (up to 20).</p><strong>C${EXTRA_PHONE_NUMBER_MONTHLY_CAD}<small> / number / month</small></strong></article>
      </div>
    </section>

    <section className="marketingContainer marketingSection" id="calculator">
      <PublicPricing showModels />
    </section>

    <FaqList faqs={pricingFaqs} heading="Pricing questions," accent="answered." />
    <LinkCards eyebrow="HELPFUL READING" heading="Compare your options" accent="before you decide." links={[
      { href: '/blog/ai-receptionist-cost-canada', title: 'How much does an AI receptionist cost in Canada?', text: 'The pieces that make up AI receptionist pricing and how to estimate your minutes.' },
      { href: '/blog/ai-receptionist-vs-traditional-receptionist', title: 'AI receptionist vs. traditional receptionist', text: 'An honest comparison of coverage, cost and judgement.' },
      { href: '/industries', title: 'Find your industry', text: 'See which plan usually fits plumbing, HVAC, electrical, roofing and more.' },
    ]} />
    <MarketingCTA label="Want a quote for your call volume?" />
  </MarketingLayout>
}
