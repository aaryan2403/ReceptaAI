import { PRO_BASE_MONTHLY_CAD, STANDARD_BASE_MONTHLY_CAD } from '../../netlify/lib/pricing'

/** Public plan summaries shared by the product page and the landing pages. */
export const PUBLIC_PLANS = [
  { name: 'Standard', label: 'A HELPFUL FIRST HELLO', price: STANDARD_BASE_MONTHLY_CAD, summary: 'For businesses that need customer calls answered and enquiries captured.', features: ['AI call answering with configured business information', 'Call history and available summaries', 'Business and answering-hour settings', 'Owner email notifications and callback follow-up', 'Usage visibility and eligible paid-period rollover'] },
  { name: 'Pro', label: 'A MORE COMPLETE INTAKE', price: PRO_BASE_MONTHLY_CAD, summary: 'For teams that also want appointment preferences and detailed intake.', features: ['Everything in Standard', 'Appointment requests alongside call records', 'Your required appointment intake fields', 'Employee availability information for intake', 'Full appointment details in configured owner emails'] },
] as const
