import { Check, MapPin } from 'lucide-react'
import MarketingLayout, { MarketingCTA } from '../components/MarketingLayout'
import { FaqList, HeroActions, LinkCards, PlanCards } from '../components/SeoBlocks'
import { locations } from '../content/locations'
import { industries } from '../content/industries'
import { articleBySlug } from '../content/blog'

export default function LocationPage({ slug }: { slug: string }) {
  const location = locations.find(item => item.slug === slug)!
  const other = locations.filter(item => item.slug !== slug)
  const links = [
    ...other.map(item => ({ href: item.path, title: `AI receptionist — ${item.name}`, text: item.description })),
    ...industries.slice(0, 4).map(item => ({ href: `/industries/${item.slug}`, title: `Recepta for ${item.name.toLowerCase()}`, text: item.description })),
    ...['ai-receptionist-cost-canada', 'what-is-an-ai-receptionist'].map(articleSlug => articleBySlug(articleSlug)!).map(article => ({ href: `/blog/${article.meta.slug}`, title: article.meta.title, text: article.meta.excerpt })),
  ]

  return <MarketingLayout showBreadcrumbs>
    <section className="marketingContainer marketingProductHero seoHero">
      <div className="marketingEyebrow"><span className="marketingPulse" /> {location.eyebrow}</div>
      <h1>{location.h1}<br /><span>{location.h1Accent}</span></h1>
      <p>{location.intro}</p>
      <HeroActions location={`location_${location.slug}`} />
      <div className="marketingHeroNotes"><span><MapPin size={14} /> Founded in Toronto, Ontario</span><span><Check size={14} /> Prices in CAD</span><span><Check size={14} /> Managed setup</span></div>
    </section>

    {location.sections.map((section, index) => <section key={section.heading} className={index % 2 ? 'marketingFeatureBand' : undefined}><div className="marketingContainer marketingSection marketingStory">
      <div><h2>{section.heading}<br /><span>{section.accent}</span></h2></div>
      <div>{section.paragraphs.map(paragraph => <p key={paragraph.slice(0, 40)}>{paragraph}</p>)}{section.points && <ul className="marketingCheckList">{section.points.map(point => <li key={point}><Check />{point}</li>)}</ul>}</div>
    </div></section>)}

    <section className="marketingContainer marketingSection" id="pricing">
      <div className="marketingSectionHead"><span className="marketingEyebrow">PRICING IN CANADIAN DOLLARS</span><h2>Clear plans.<br /><span>Every charge shown up front.</span></h2><p>Base fees include setup, support, one phone number and your dashboard. Add the call minutes you need at your chosen AI model’s rate.</p></div>
      <PlanCards location={`location_${location.slug}`} />
    </section>

    <FaqList faqs={location.faqs} />
    <LinkCards eyebrow="KEEP EXPLORING" heading="Industries, places" accent="and guides." links={links} />
    <MarketingCTA />
  </MarketingLayout>
}
