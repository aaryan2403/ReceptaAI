// Single source of truth for public, indexable pages: metadata, structured data and sitemap entries.
// Prerendering, sitemap.xml and IndexNow all read from publicPages().
import { articles } from '../content/blog'
import { industries } from '../content/industries'
import { locations } from '../content/locations'
import { faqJsonLd, type PageMeta } from './head'
import { absoluteUrl, organizationId, softwareJsonLd, softwareId, websiteId } from './site'

// Bump when a page's content meaningfully changes; drives <lastmod>.
const LAUNCH = '2026-12-09'
const home = { name: 'Home', path: '/' }

const webPage = (meta: Pick<PageMeta, 'path' | 'title' | 'description'>, type = 'WebPage', extra: Record<string, unknown> = {}) => ({
  '@type': type,
  '@id': `${absoluteUrl(meta.path)}#webpage`,
  url: absoluteUrl(meta.path),
  name: meta.title,
  description: meta.description,
  inLanguage: 'en-CA',
  isPartOf: { '@id': websiteId },
  ...extra,
})

const service = (name: string, serviceType: string, path: string, areaServed: Record<string, unknown> = { '@type': 'Country', name: 'Canada' }) => ({
  '@type': 'Service',
  '@id': `${absoluteUrl(path)}#service`,
  name,
  serviceType,
  url: absoluteUrl(path),
  provider: { '@id': organizationId },
  areaServed,
  offers: { '@type': 'AggregateOffer', priceCurrency: 'CAD', lowPrice: '199.00', highPrice: '299.00', offerCount: 2, url: absoluteUrl('/pricing') },
})

export const productFaqs = [
  { q: 'Do I need to build the agent myself?', a: 'No. Recepta is a managed service. We configure your receptionist around your business information, walk through the call experience with you, and support it after launch.' },
  { q: 'Can I keep my current business number?', a: 'We can review forwarding from your existing carrier or a supported telephony connection. Your carrier’s capabilities and charges apply. We verify the setup with real calls before you rely on it.' },
  { q: 'Can Recepta confirm an appointment automatically?', a: 'The current Pro workflow captures requests and preferred times. Your team checks the schedule and confirms with the customer. Automatic calendar reservations are not included in this workflow.' },
  { q: 'What happens when I run out of minutes?', a: 'New AI calls pause when your paid allowance is used. Callback capture is available when caller details are provided. Eligible unused minutes roll into the next paid period, capped at one monthly allowance.' },
  { q: 'Can I hear it before making a decision?', a: 'Yes. Book a discovery call and ask for a tailored voice demo. Shared browser demos last up to three minutes; regular customer calls do not have that demo-only cap.' },
]

export const pricingFaqs = [
  { q: 'What is included in the base fee?', a: 'Setup, ongoing support, one phone number and your customer dashboard. Standard is C$199/month; Pro is C$299/month and adds appointment request intake.' },
  { q: 'How are call minutes charged?', a: 'You choose a monthly minute allowance. It is charged at the selected AI model’s per-minute rate, shown in the calculator. Charges are based on the allowance you purchase, not only the minutes you use.' },
  { q: 'What happens to unused minutes?', a: 'Eligible unused minutes roll into the next paid period, capped at one monthly allowance. Rollover does not accumulate indefinitely.' },
  { q: 'Will I be charged for overages?', a: 'No. Calls stop at your approved allowance; extra usage is not silently billed. You can increase your allowance from Billing.' },
  { q: 'Is there a setup fee or contract?', a: 'There is no separate setup charge in standard subscription checkout. Subscriptions renew monthly through Stripe until cancelled. Custom website work or extra integrations are quoted separately.' },
  { q: 'Are prices in Canadian dollars?', a: 'Yes. All prices are in Canadian dollars, before any applicable tax. Final charges are shown before payment.' },
]

const staticPages: PageMeta[] = [
  {
    path: '/',
    title: 'Recepta | AI Receptionist & Phone Answering for Canadian Businesses',
    description: 'Recepta is a Toronto-built AI receptionist that answers your business calls 24/7, captures enquiries and appointment requests, and sends details to your team.',
    jsonLd: [webPage({ path: '/', title: 'Recepta', description: 'AI receptionist for Canadian businesses' }, 'WebPage', { about: { '@id': softwareId } }), softwareJsonLd],
    sitemap: { priority: 1, changefreq: 'weekly', lastmod: LAUNCH },
  },
  {
    path: '/our-product',
    title: 'AI Receptionist Features & How It Works | Recepta',
    description: 'See how Recepta answers calls, captures enquiries and appointment requests, connects your phone lines and keeps every call in one dashboard.',
    breadcrumbs: [home, { name: 'Our Product', path: '/our-product' }],
    jsonLd: [softwareJsonLd, faqJsonLd(productFaqs)],
    sitemap: { priority: 0.9, changefreq: 'monthly', lastmod: LAUNCH },
  },
  {
    path: '/pricing',
    title: 'AI Receptionist Pricing in CAD | Recepta Plans',
    description: 'Recepta pricing in Canadian dollars: Standard from C$199/month, Pro from C$299/month, plus the call minutes you choose. See your full monthly cost.',
    breadcrumbs: [home, { name: 'Pricing', path: '/pricing' }],
    jsonLd: [softwareJsonLd, faqJsonLd(pricingFaqs)],
    sitemap: { priority: 0.9, changefreq: 'monthly', lastmod: LAUNCH },
  },
  {
    path: '/industries',
    title: 'AI Receptionist by Industry: Trades & Home Services | Recepta',
    description: 'How Recepta’s AI receptionist works for plumbers, HVAC companies, electricians, roofers, contractors, home services and appointment-based businesses.',
    breadcrumbs: [home, { name: 'Industries', path: '/industries' }],
    jsonLd: [webPage({ path: '/industries', title: 'Industries', description: 'Recepta by industry' }, 'CollectionPage')],
    sitemap: { priority: 0.8, changefreq: 'monthly', lastmod: LAUNCH },
  },
  {
    path: '/blog',
    title: 'AI Receptionist Guides & Resources | Recepta Blog',
    description: 'Practical guides on AI receptionists, phone answering, pricing in Canada and handling calls for trades and small businesses, from the Recepta team.',
    breadcrumbs: [home, { name: 'Resources', path: '/blog' }],
    jsonLd: [webPage({ path: '/blog', title: 'Recepta Resources', description: 'Guides from Recepta' }, 'CollectionPage')],
    sitemap: { priority: 0.7, changefreq: 'weekly', lastmod: LAUNCH },
  },
  {
    path: '/about',
    title: 'About Recepta | Toronto-Built AI Receptionist',
    description: 'Meet Recepta and founder Aaryan Sanjay. Built in Toronto to help home service businesses give callers a helpful first response while teams focus on the job.',
    breadcrumbs: [home, { name: 'About Us', path: '/about' }],
    jsonLd: [webPage({ path: '/about', title: 'About Recepta', description: 'About Recepta' }, 'AboutPage', { about: { '@id': organizationId } })],
    sitemap: { priority: 0.5, changefreq: 'yearly', lastmod: LAUNCH },
  },
  {
    path: '/contact',
    title: 'Contact Recepta | Book an AI Receptionist Demo',
    description: 'Talk to Recepta about an AI receptionist for your business. Book a 30-minute discovery call or email us about call answering, setup and pricing.',
    breadcrumbs: [home, { name: 'Contact Us', path: '/contact' }],
    jsonLd: [webPage({ path: '/contact', title: 'Contact Recepta', description: 'Contact Recepta' }, 'ContactPage', { about: { '@id': organizationId } })],
    sitemap: { priority: 0.7, changefreq: 'yearly', lastmod: LAUNCH },
  },
  {
    path: '/privacy',
    title: 'Privacy Notice | Recepta',
    description: 'How Recepta handles website, demo, customer and caller information, which providers we use, retention periods and how to make a privacy request.',
    breadcrumbs: [home, { name: 'Privacy Notice', path: '/privacy' }],
    sitemap: { priority: 0.2, changefreq: 'yearly', lastmod: LAUNCH },
  },
  {
    path: '/terms',
    title: 'Terms of Service | Recepta',
    description: 'Terms for using Recepta’s website, voice demos and AI receptionist service, including pricing, minutes, renewal, cancellation and acceptable use.',
    breadcrumbs: [home, { name: 'Terms of Service', path: '/terms' }],
    sitemap: { priority: 0.2, changefreq: 'yearly', lastmod: LAUNCH },
  },
]

const industryPages: PageMeta[] = industries.map(industry => {
  const path = `/industries/${industry.slug}`
  return {
    path,
    title: industry.title,
    description: industry.description,
    breadcrumbs: [home, { name: 'Industries', path: '/industries' }, { name: industry.shortName, path }],
    jsonLd: [service(`Recepta AI receptionist for ${industry.name.toLowerCase()}`, industry.serviceType, path), faqJsonLd(industry.faqs)],
    sitemap: { priority: 0.8, changefreq: 'monthly', lastmod: LAUNCH },
  }
})

const locationPages: PageMeta[] = locations.map(location => ({
  path: location.path,
  title: location.title,
  description: location.description,
  breadcrumbs: [home, { name: `AI receptionist · ${location.name}`, path: location.path }],
  jsonLd: [service(`Recepta AI receptionist — ${location.name}`, 'AI receptionist and phone answering service', location.path, location.areaServed), faqJsonLd(location.faqs)],
  sitemap: { priority: 0.8, changefreq: 'monthly', lastmod: LAUNCH },
}))

const articlePages: PageMeta[] = articles.map(({ meta }) => {
  const path = `/blog/${meta.slug}`
  return {
    path,
    title: meta.seoTitle,
    description: meta.description,
    ogTitle: meta.title,
    ogType: 'article',
    article: { publishedTime: meta.published, modifiedTime: meta.updated, section: meta.category },
    breadcrumbs: [home, { name: 'Resources', path: '/blog' }, { name: meta.title, path }],
    jsonLd: [{
      '@type': 'BlogPosting',
      '@id': `${absoluteUrl(path)}#article`,
      headline: meta.title,
      description: meta.description,
      url: absoluteUrl(path),
      mainEntityOfPage: absoluteUrl(path),
      datePublished: meta.published,
      dateModified: meta.updated,
      articleSection: meta.category,
      inLanguage: 'en-CA',
      image: absoluteUrl('/og/recepta-og.png'),
      author: { '@id': organizationId },
      publisher: { '@id': organizationId },
    }],
    sitemap: { priority: 0.6, changefreq: 'monthly', lastmod: meta.updated },
  }
})

export const notFoundMeta: PageMeta = {
  path: '/404',
  title: 'Page not found | Recepta',
  description: 'The page you were looking for could not be found. Explore Recepta’s AI receptionist, pricing and resources instead.',
  noindex: true,
}

/** Shell for client-only routes (login, dashboards, admin, demo links). Never indexed. */
export const appShellMeta: PageMeta = {
  path: '/app',
  title: 'Recepta',
  description: 'Recepta customer workspace.',
  noindex: true,
}

export const publicPages = (): PageMeta[] => [...staticPages, ...industryPages, ...locationPages, ...articlePages]

const byPath = new Map(publicPages().map(page => [page.path, page]))

export const metaForPath = (path: string): PageMeta => {
  const clean = path.length > 1 ? path.replace(/\/+$/, '') : path
  return byPath.get(clean) ?? notFoundMeta
}
