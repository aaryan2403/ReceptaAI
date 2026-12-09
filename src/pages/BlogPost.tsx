import { useParams } from 'react-router'
import { ArrowUpRight, CalendarDays } from 'lucide-react'
import MarketingLayout, { MarketingCTA } from '../components/MarketingLayout'
import { LinkCards } from '../components/SeoBlocks'
import { articleBySlug, formatDate } from '../content/blog'
import { industryBySlug } from '../content/industries'
import NotFound from './NotFound'

export default function BlogPost() {
  const { slug = '' } = useParams()
  const article = articleBySlug(slug)
  if (!article) return <NotFound />
  const { meta, Body } = article
  const links = [
    ...meta.related.map(relatedSlug => articleBySlug(relatedSlug)).filter(item => item !== undefined).map(item => ({ href: `/blog/${item.meta.slug}`, title: item.meta.title, text: item.meta.excerpt })),
    ...meta.relatedIndustries.map(industrySlug => industryBySlug(industrySlug)).filter(item => item !== undefined).map(item => ({ href: `/industries/${item.slug}`, title: `Recepta for ${item.name.toLowerCase()}`, text: item.description })),
  ]
  return <MarketingLayout showBreadcrumbs>
    <article className="marketingContainer articleLayout">
      <header className="articleHeader">
        <span className="marketingEyebrow">{meta.category} · {meta.readingMinutes} min read</span>
        <h1>{meta.title}</h1>
        <p className="articleLead">{meta.excerpt}</p>
        <p className="articleMeta"><CalendarDays size={14} /> <span>By the Recepta team · Published <time dateTime={meta.published}>{formatDate(meta.published)}</time>{meta.updated !== meta.published && <> · Updated <time dateTime={meta.updated}>{formatDate(meta.updated)}</time></>}</span></p>
      </header>
      <div className="articleBody"><Body /></div>
      <aside className="articleAside">
        <h2>See how Recepta handles your calls</h2>
        <p>Book a 30-minute discovery call. We’ll map your call flow and show you a tailored voice demo.</p>
        <a className="marketingButton" href="/contact">Book a demo <ArrowUpRight size={16} /></a>
      </aside>
    </article>
    <LinkCards eyebrow="KEEP READING" heading="Related guides" accent="and industries." links={links} />
    <MarketingCTA />
  </MarketingLayout>
}
