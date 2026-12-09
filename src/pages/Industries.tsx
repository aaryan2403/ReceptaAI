import { ArrowUpRight } from 'lucide-react'
import MarketingLayout, { MarketingCTA } from '../components/MarketingLayout'
import { HeroActions } from '../components/SeoBlocks'
import { industries } from '../content/industries'

export default function Industries() {
  return <MarketingLayout showBreadcrumbs>
    <section className="marketingContainer marketingProductHero seoHero">
      <div className="marketingEyebrow"><span className="marketingPulse" /> INDUSTRIES</div>
      <h1>An AI receptionist shaped<br /><span>around your kind of work.</span></h1>
      <p>Recepta is built for businesses where the phone rings while the team is busy doing the work: trades, home services and appointment-based businesses. Choose your industry to see the calls, intake questions and plan that usually fit.</p>
      <HeroActions location="industries_hub" />
    </section>
    <section className="marketingContainer marketingSection">
      <div className="seoLinkGrid seoIndustryGrid">{industries.map(industry => <a key={industry.slug} href={`/industries/${industry.slug}`} className="seoLinkCard">
        <span className="marketingEyebrow">{industry.shortName}</span>
        <h2>AI receptionist for {industry.name.toLowerCase()}</h2>
        <p>{industry.intro}</p>
        <span>Explore {industry.shortName.toLowerCase()} <ArrowUpRight size={14} /></span>
      </a>)}</div>
    </section>
    <section className="marketingContainer marketingServiceNote"><p>Don’t see your industry? Recepta works for many businesses that take enquiries and appointment requests by phone. <a href="/contact">Tell us about your business</a></p></section>
    <MarketingCTA />
  </MarketingLayout>
}
