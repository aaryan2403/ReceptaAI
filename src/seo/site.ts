// Facts used by metadata and structured data. Keep these limited to information that
// is already published elsewhere on the site (About, Contact, Legal, pricing).
import { DISCOVERY_CALL_URL, RECEPTA_EMAIL } from '../lib/publicCompany'
import { PRO_BASE_MONTHLY_CAD, STANDARD_BASE_MONTHLY_CAD } from '../../netlify/lib/pricing'

export const SITE_URL = 'https://recepta.ca'
export const SITE_NAME = 'Recepta'
export const DEFAULT_OG_IMAGE = '/og/recepta-og.png'
export const OG_IMAGE_WIDTH = 1200
export const OG_IMAGE_HEIGHT = 630
export const LOGO_PATH = '/brand/recepta-logo-512.png'

export const absoluteUrl = (path: string) => /^https?:\/\//.test(path) ? path : `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`

export const organizationId = `${SITE_URL}/#organization`
export const websiteId = `${SITE_URL}/#website`
export const softwareId = `${SITE_URL}/#software`

export const PLANS = {
  standard: { name: 'Recepta Standard', price: STANDARD_BASE_MONTHLY_CAD },
  pro: { name: 'Recepta Pro', price: PRO_BASE_MONTHLY_CAD },
} as const

export const organizationJsonLd = {
  '@type': 'Organization',
  '@id': organizationId,
  name: SITE_NAME,
  url: SITE_URL,
  logo: { '@type': 'ImageObject', url: `${SITE_URL}${LOGO_PATH}`, width: 512, height: 512 },
  email: RECEPTA_EMAIL,
  description: 'Recepta provides a managed AI receptionist service that answers business calls, captures enquiries and appointment requests, and sends the details to the business for follow-up.',
  founder: { '@type': 'Person', name: 'Aaryan Sanjay' },
  address: { '@type': 'PostalAddress', addressLocality: 'Toronto', addressRegion: 'ON', addressCountry: 'CA' },
  areaServed: { '@type': 'Country', name: 'Canada' },
  contactPoint: [{ '@type': 'ContactPoint', contactType: 'sales', email: RECEPTA_EMAIL, url: DISCOVERY_CALL_URL, areaServed: 'CA', availableLanguage: ['en'] }],
}

export const websiteJsonLd = {
  '@type': 'WebSite',
  '@id': websiteId,
  url: SITE_URL,
  name: SITE_NAME,
  inLanguage: 'en-CA',
  publisher: { '@id': organizationId },
}

const planOffer = (plan: { name: string; price: number }) => ({
  '@type': 'Offer',
  name: plan.name,
  url: `${SITE_URL}/pricing`,
  priceCurrency: 'CAD',
  price: plan.price.toFixed(2),
  priceSpecification: {
    '@type': 'UnitPriceSpecification',
    price: plan.price.toFixed(2),
    priceCurrency: 'CAD',
    unitCode: 'MON',
    referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'MON' },
    description: 'Monthly base service fee. Purchased call minutes and selected extras are additional.',
  },
  eligibleRegion: { '@type': 'Country', name: 'Canada' },
})

export const softwareJsonLd = {
  '@type': 'SoftwareApplication',
  '@id': softwareId,
  name: 'Recepta AI Receptionist',
  applicationCategory: 'BusinessApplication',
  applicationSubCategory: 'AI receptionist and phone answering',
  operatingSystem: 'Web browser',
  url: SITE_URL,
  description: 'A cloud-based AI receptionist that answers configured business calls, captures enquiries and appointment requests, and keeps call details in a dashboard for follow-up.',
  provider: { '@id': organizationId },
  offers: [planOffer(PLANS.standard), planOffer(PLANS.pro)],
  featureList: [
    'AI call answering using your configured business information',
    'Appointment request intake (Recepta Pro)',
    'Callback queue for calls the AI cannot accept',
    'Call history and summaries in a web dashboard',
    'Owner email notifications',
    'Separate business hours and AI answering hours',
    'Additional phone numbers',
    'Optional PII redaction and Safety Guardrails',
  ],
}
