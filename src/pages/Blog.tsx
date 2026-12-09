import { ArrowUpRight } from 'lucide-react'
import MarketingLayout, { MarketingCTA } from '../components/MarketingLayout'
import { articles } from '../content/blog'

export default function Blog() {
  return <MarketingLayout showBreadcrumbs>
    <section className="marketingContainer marketingProductHero seoHero">
      <div className="marketingEyebrow"><span className="marketingPulse" /> RESOURCES</div>
      <h1>Guides for busy<br /><span>service businesses.</span></h1>
      <p>Practical, plain-English articles on AI receptionists, phone answering and capturing more customer calls — written for Canadian trades, home services and small businesses.</p>
    </section>
    <section className="marketingContainer marketingSection">
      <div className="seoLinkGrid">{articles.map(({ meta }) => <a key={meta.slug} href={`/blog/${meta.slug}`} className="seoLinkCard">
        <span className="marketingEyebrow">{meta.category} · {meta.readingMinutes} min read</span>
        <h2>{meta.title}</h2>
        <p>{meta.excerpt}</p>
        <span>Read the guide <ArrowUpRight size={14} /></span>
      </a>)}</div>
    </section>
    <MarketingCTA />
  </MarketingLayout>
}
