import type { Article } from './types'
import WhatIs, { meta as whatIs } from './what-is-an-ai-receptionist'
import Cost, { meta as cost } from './ai-receptionist-cost-canada'
import Versus, { meta as versus } from './ai-receptionist-vs-traditional-receptionist'
import Plumbers, { meta as plumbers } from './how-plumbers-can-reduce-missed-calls'
import Hvac, { meta as hvac } from './hvac-after-hours-calls'
import Booking, { meta as booking } from './how-ai-appointment-booking-works'
import AllHours, { meta as allHours } from './24-7-customer-service-small-business'
import Dental, { meta as dental } from './dental-office-phone-calls'
import AfterHours, { meta as afterHours } from './after-hours-answering-options-canada'
import Salon, { meta as salon } from './salon-booking-calls'
import Electricians, { meta as electricians } from './electricians-missed-calls'
import Auto, { meta as auto } from './auto-repair-shop-phone-calls'

// Newest first. Add a new article file and list it here; routes, sitemap and IndexNow pick it up automatically.
export const articles: Article[] = [
  { meta: afterHours, Body: AfterHours },
  { meta: dental, Body: Dental },
  { meta: salon, Body: Salon },
  { meta: electricians, Body: Electricians },
  { meta: auto, Body: Auto },
  { meta: whatIs, Body: WhatIs },
  { meta: cost, Body: Cost },
  { meta: versus, Body: Versus },
  { meta: plumbers, Body: Plumbers },
  { meta: hvac, Body: Hvac },
  { meta: booking, Body: Booking },
  { meta: allHours, Body: AllHours },
]

export const articleBySlug = (slug: string) => articles.find(article => article.meta.slug === slug)

export const formatDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
