// Single source of truth for public URLs, page metadata and structured data.
// Used by the client (route-change head updates) and by scripts/prerender.mjs
// (static HTML, sitemap.xml, robots.txt and Netlify routing rules).
import { PRO_BASE_MONTHLY_CAD, STANDARD_BASE_MONTHLY_CAD } from '../../netlify/lib/pricing'
import { RECEPTA_EMAIL } from '../lib/publicCompany'

export const SITE_URL = 'https://recepta.ca'
export const SITE_NAME = 'Recepta'
export const OG_IMAGE = { path: '/og-image.png', width: 1200, height: 630, alt: 'Recepta — AI receptionist for home service businesses' }
export const LOGO_PATH = '/components/logoR.png'

export type PageMeta = {
  path: string
  title: string
  description: string
  /** Short label used for breadcrumbs and internal link lists. */
  label: string
  noindex?: boolean
  /** Adds SoftwareApplication markup for the Recepta service. */
  software?: boolean
}

/** Industry and audience landing pages, in the order they are linked across the site. */
export const LANDING_PAGES: PageMeta[] = [
  {
    path: '/ai-receptionist-for-plumbers',
    label: 'Plumbers',
    title: 'AI Receptionist for Plumbers | 24/7 Call Answering | Recepta',
    description: `Recepta answers plumbing calls 24/7, captures leak, drain and water heater enquiries, and sends the details to your team. Base plans from C$${STANDARD_BASE_MONTHLY_CAD}/month.`,
  },
  {
    path: '/ai-receptionist-for-hvac',
    label: 'HVAC companies',
    title: 'AI Receptionist for HVAC Companies | Recepta',
    description: `An AI receptionist for HVAC companies. Answer furnace, AC and maintenance calls 24/7 and capture service details for your team. From C$${STANDARD_BASE_MONTHLY_CAD}/month base.`,
  },
  {
    path: '/ai-receptionist-for-electricians',
    label: 'Electricians',
    title: 'AI Receptionist for Electricians | Recepta',
    description: `Recepta answers calls for electricians, captures panel upgrade, EV charger and repair enquiries, and hands your team the details. From C$${STANDARD_BASE_MONTHLY_CAD}/month base.`,
  },
  {
    path: '/ai-receptionist-for-contractors',
    label: 'Contractors',
    title: 'AI Receptionist for Contractors & Renovators | Recepta',
    description: 'An AI receptionist for general contractors, renovators and trades. Answer project enquiries, ask your qualifying questions and capture estimate requests.',
  },
  {
    path: '/ai-receptionist-canada',
    label: 'Canadian small businesses',
    title: 'AI Receptionist for Canadian Small Businesses | Recepta',
    description: 'Recepta is a Toronto-built AI receptionist for Canadian small businesses, priced in Canadian dollars. Answer calls 24/7 and capture enquiries for follow-up.',
  },
  {
    path: '/partners',
    label: 'Agency referral partners',
    title: 'Agency Referral Partnerships | Recepta AI Receptionist',
    description: 'Refer clients to Recepta, a managed AI receptionist. For marketing agencies, web designers and consultants who serve home service and small businesses.',
  },
]

export const PUBLIC_PAGES: PageMeta[] = [
  {
    path: '/',
    label: 'Home',
    title: 'Recepta | AI Receptionist for Home Service Businesses',
    description: `A managed AI receptionist that answers your business calls 24/7, captures enquiries and appointment requests, and sends details to your team. From C$${STANDARD_BASE_MONTHLY_CAD}/month.`,
    software: true,
  },
  {
    path: '/our-product',
    label: 'Our Product',
    title: 'AI Receptionist Features, Plans & Pricing | Recepta',
    description: 'See how Recepta’s AI receptionist answers calls, captures appointment requests and fits your workday. Compare Standard and Pro plans with full pricing in C$.',
    software: true,
  },
  ...LANDING_PAGES,
  {
    path: '/about',
    label: 'About Us',
    title: 'About Recepta | AI Receptionist Built in Toronto',
    description: 'Meet Recepta and founder Aaryan Sanjay. Built in Toronto to help home service businesses give callers a helpful first response while teams focus on the job.',
  },
  {
    path: '/contact',
    label: 'Contact Us',
    title: 'Contact Recepta | Book an AI Receptionist Demo',
    description: 'Talk to Recepta about an AI receptionist for your business. Email us or book a discovery call to discuss call answering, setup, pricing and a live demo.',
  },
  {
    path: '/privacy',
    label: 'Privacy Notice',
    title: 'Privacy Notice | Recepta',
    description: 'How Recepta handles information from website visitors, demo users, business customers and callers, and how to contact us about your information.',
  },
  {
    path: '/terms',
    label: 'Terms of Service',
    title: 'Terms of Service | Recepta',
    description: 'The terms for Recepta’s AI receptionist service, voice demos, call minutes, monthly billing and cancellation.',
  },
]

/** Routes served by the client-side app shell that must never be indexed. */
export const PRIVATE_PREFIXES = ['/dashboard', '/admin', '/login', '/reset-password', '/demo']

export const NOT_FOUND_META: PageMeta = {
  path: '/404',
  label: 'Page not found',
  title: 'Page not found | Recepta',
  description: 'The page you were looking for could not be found. Explore Recepta’s AI receptionist, plans and pricing.',
  noindex: true,
}

const PRIVATE_TITLES: Record<string, string> = {
  '/login': 'Customer Login | Recepta',
  '/reset-password': 'Reset Password | Recepta',
  '/demo': 'Recepta Voice Demo',
}

export const normalizePath = (pathname: string) => {
  const path = pathname.replace(/\/{2,}/g, '/').replace(/\/+$/, '')
  return path === '' ? '/' : path
}

export const isPrivatePath = (pathname: string) => {
  const path = normalizePath(pathname)
  return PRIVATE_PREFIXES.some(prefix => path === prefix || path.startsWith(`${prefix}/`))
}

export function metaForPath(pathname: string): PageMeta {
  const path = normalizePath(pathname)
  const page = PUBLIC_PAGES.find(item => item.path === path)
  if (page) return page
  if (isPrivatePath(path)) {
    const prefix = PRIVATE_PREFIXES.find(item => path === item || path.startsWith(`${item}/`))!
    return {
      path,
      label: 'Recepta',
      title: PRIVATE_TITLES[prefix] ?? 'Recepta Workspace',
      description: 'Sign in to your Recepta workspace.',
      noindex: true,
    }
  }
  return NOT_FOUND_META
}

export const absoluteUrl = (path: string) => (path === '/' ? `${SITE_URL}/` : `${SITE_URL}${path}`)

const ORGANIZATION_ID = `${SITE_URL}/#organization`

/** Only facts already published on recepta.ca are used here. */
export const organizationSchema = {
  '@type': 'Organization',
  '@id': ORGANIZATION_ID,
  name: SITE_NAME,
  url: `${SITE_URL}/`,
  logo: { '@type': 'ImageObject', url: absoluteUrl(LOGO_PATH), width: 640, height: 152 },
  email: RECEPTA_EMAIL,
  founder: { '@type': 'Person', name: 'Aaryan Sanjay' },
  address: { '@type': 'PostalAddress', addressLocality: 'Toronto', addressRegion: 'ON', addressCountry: 'CA' },
  contactPoint: [{ '@type': 'ContactPoint', contactType: 'customer support', email: RECEPTA_EMAIL, availableLanguage: ['English'] }],
}

const planOffer = (name: string, price: number, description: string) => ({
  '@type': 'Offer',
  name,
  description,
  price: price.toFixed(2),
  priceCurrency: 'CAD',
  url: `${SITE_URL}/our-product#plans`,
  availability: 'https://schema.org/InStock',
  priceSpecification: {
    '@type': 'UnitPriceSpecification',
    price: price.toFixed(2),
    priceCurrency: 'CAD',
    unitCode: 'MON',
    unitText: 'month',
    referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'MON' },
    valueAddedTaxIncluded: false,
  },
})

export const softwareSchema = {
  '@type': 'SoftwareApplication',
  '@id': `${SITE_URL}/#software`,
  name: 'Recepta AI Receptionist',
  applicationCategory: 'BusinessApplication',
  applicationSubCategory: 'AI receptionist and call answering',
  operatingSystem: 'Web browser',
  url: `${SITE_URL}/our-product`,
  description: 'A managed, cloud-based AI receptionist that answers configured business calls, captures enquiries and appointment requests, and gives teams call records, summaries and notifications for follow-up.',
  provider: { '@id': ORGANIZATION_ID },
  offers: [
    planOffer('Recepta Standard', STANDARD_BASE_MONTHLY_CAD, 'Monthly base service fee for AI call answering and enquiry capture. Purchased call minutes and selected extras are additional.'),
    planOffer('Recepta Pro', PRO_BASE_MONTHLY_CAD, 'Monthly base service fee adding appointment request intake. Purchased call minutes and selected extras are additional.'),
  ],
}

export function structuredDataFor(meta: PageMeta): Record<string, unknown> | null {
  if (meta.noindex) return null
  const graph: Record<string, unknown>[] = [organizationSchema]
  if (meta.path === '/') {
    graph.push({ '@type': 'WebSite', '@id': `${SITE_URL}/#website`, url: `${SITE_URL}/`, name: SITE_NAME, publisher: { '@id': ORGANIZATION_ID }, inLanguage: 'en-CA' })
  }
  if (meta.software) graph.push(softwareSchema)
  graph.push({
    '@type': 'WebPage',
    '@id': `${absoluteUrl(meta.path)}#webpage`,
    url: absoluteUrl(meta.path),
    name: meta.title,
    description: meta.description,
    inLanguage: 'en-CA',
    isPartOf: { '@type': 'WebSite', '@id': `${SITE_URL}/#website`, url: `${SITE_URL}/`, name: SITE_NAME },
    publisher: { '@id': ORGANIZATION_ID },
  })
  if (meta.path !== '/') {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: meta.label, item: absoluteUrl(meta.path) },
      ],
    })
  }
  return { '@context': 'https://schema.org', '@graph': graph }
}

const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// Prevents "</script>" or HTML comments inside JSON-LD from ending the script element.
export const serializeJsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c')

/** Head tags for static HTML. Must stay in sync with applyHead() in head.ts. */
export function renderHeadTags(meta: PageMeta): string {
  const url = absoluteUrl(meta.path)
  const image = absoluteUrl(OG_IMAGE.path)
  const tags = [
    `<title>${escapeHtml(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtml(meta.description)}" />`,
    `<meta name="robots" content="${meta.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}" />`,
  ]
  if (!meta.noindex) {
    tags.push(
      `<link rel="canonical" href="${url}" />`,
      `<meta property="og:type" content="website" />`,
      `<meta property="og:site_name" content="${SITE_NAME}" />`,
      `<meta property="og:locale" content="en_CA" />`,
      `<meta property="og:title" content="${escapeHtml(meta.title)}" />`,
      `<meta property="og:description" content="${escapeHtml(meta.description)}" />`,
      `<meta property="og:url" content="${url}" />`,
      `<meta property="og:image" content="${image}" />`,
      `<meta property="og:image:width" content="${OG_IMAGE.width}" />`,
      `<meta property="og:image:height" content="${OG_IMAGE.height}" />`,
      `<meta property="og:image:alt" content="${escapeHtml(OG_IMAGE.alt)}" />`,
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`,
      `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`,
      `<meta name="twitter:image" content="${image}" />`,
    )
    const data = structuredDataFor(meta)
    if (data) tags.push(`<script type="application/ld+json" id="structured-data">${serializeJsonLd(data)}</script>`)
  }
  return tags.join('\n    ')
}
