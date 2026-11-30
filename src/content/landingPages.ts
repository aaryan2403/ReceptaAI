// Copy for the industry and audience landing pages.
// Every product statement here must match what Recepta actually does today
// (see src/pages/OurProduct.tsx and the Terms). Do not add testimonials,
// customer counts, ratings or performance statistics.
import type { LucideIcon } from 'lucide-react'
import {
  Briefcase, Building2, ClipboardList, Droplets, Flame, Hammer, HardHat, HeartPulse, Home, MapPin,
  MessageSquareText, PlugZap, Snowflake, Store, ThermometerSun, Wind, Wrench, Zap,
} from 'lucide-react'
import { EXTRA_PHONE_NUMBER_MONTHLY_CAD, PRO_BASE_MONTHLY_CAD, STANDARD_BASE_MONTHLY_CAD } from '../../netlify/lib/pricing'

export type UseCase = { icon: LucideIcon; title: string; caller?: string; handling: string }
export type LandingContent = {
  path: string
  eyebrow: string
  headline: [string, string]
  intro: string
  highlights: [string, string, string]
  problem: { eyebrow: string; heading: [string, string]; lead: string; body: string[] }
  useCasesHeading: [string, string]
  useCasesIntro: string
  useCases: UseCase[]
  steps: [string, string, string][]
  extra?: { eyebrow: string; heading: [string, string]; body: string; bullets: string[]; link?: { href: string; label: string } }
  planFit: string
  faqs: [string, string][]
  related: string[]
  closing: string
}

const ILLUSTRATIVE = 'Example calls are illustrative. What the receptionist says is based on the information and instructions you approve.'
export const USE_CASE_NOTE = ILLUSTRATIVE

export const landingPages: LandingContent[] = [
  {
    path: '/ai-receptionist-for-plumbers',
    eyebrow: 'AI receptionist for plumbers',
    headline: ['Your hands are under a sink.', 'Your phone still gets answered.'],
    intro: 'Recepta is a managed AI receptionist for plumbing companies. It answers calls using your services, service area and hours, collects the caller’s details and the problem they describe, and gives your team a clear record to follow up on.',
    highlights: ['Answers 24/7 or on your schedule', 'Captures address, issue and urgency', 'Set up and supported by Recepta'],
    problem: {
      eyebrow: 'Why plumbers use an AI receptionist',
      heading: ['Plumbing calls rarely', 'arrive at a good time.'],
      lead: 'A burst pipe at dinner. No hot water before work. A floor drain backing up on a Sunday. Plumbing calls come in while you’re already on a job.',
      body: [
        'When nobody picks up, many callers simply try the next plumber on their list. A voicemail greeting doesn’t tell them whether you serve their street or handle their kind of problem.',
        'Recepta gives each caller a calm, consistent first response. It can confirm whether you work in their area, explain which jobs you take on, and collect what your dispatcher needs before calling back: name, number, address, the problem and how urgent it seems.',
      ],
    },
    useCasesHeading: ['The calls a plumbing', 'shop gets every week.'],
    useCasesIntro: 'Here’s how Recepta can be configured to handle common plumbing calls.',
    useCases: [
      { icon: Droplets, title: 'Leaks and after-hours calls', caller: '“Water is coming through my ceiling. Can someone come tonight?”', handling: 'The receptionist follows your after-hours instructions: collect the address and details for your on-call plumber, transfer to a configured on-call number, or tell the caller when to expect a callback. Recepta is not an emergency service, so your instructions decide what callers hear.' },
      { icon: Flame, title: 'Water heater enquiries', caller: '“My water heater is leaking at the bottom. Do you replace them?”', handling: 'Answers from your approved service list, asks the questions you choose, such as tank or tankless and approximate age, and records a quote request for your team.' },
      { icon: Wrench, title: 'Drain and fixture work', caller: '“The kitchen sink is backed up again. Could someone come Thursday morning?”', handling: 'On Recepta Pro, the receptionist captures the preferred day and time along with your required intake fields. Your team checks the schedule and confirms with the customer.' },
      { icon: MapPin, title: 'Service area questions', caller: '“Do you come out to my neighbourhood?”', handling: 'Answers from the service areas you provide, so callers outside your area get a straight answer instead of waiting for a callback.' },
    ],
    steps: [
      ['01', 'Tell us how your shop runs', 'Your services, service area, hours, after-hours policy and the questions you want every caller asked.'],
      ['02', 'We configure and test it', 'We set up your receptionist and connect your line. You review the call experience, and we test with real calls before you rely on it.'],
      ['03', 'Follow up from the dashboard', 'See call records and summaries, get configured owner emails, and work through callback requests and, on Pro, appointment requests.'],
    ],
    planFit: 'Choose Standard if you mainly want calls answered and enquiries captured. Choose Pro if you also want the receptionist to take appointment requests, with preferred times and your intake fields, for your dispatcher to confirm.',
    faqs: [
      ['Can Recepta handle emergency plumbing calls?', 'It can answer them, collect the details and follow the instructions you set, including a transfer to a configured number where that is set up. A transfer only connects if someone answers. Recepta is not an emergency service and doesn’t replace your on-call process.'],
      ['Will it quote prices to callers?', 'It only shares the information you approve. If you prefer to quote after seeing the job, we’ll configure it to say so and capture the details for a callback.'],
      ['Can I keep my existing business number?', 'We can review forwarding from your current carrier or a supported telephony connection. Your carrier’s capabilities and charges apply, and we test with real calls before you rely on it.'],
      ['Does it book jobs straight into my calendar?', 'No. Recepta Pro captures appointment requests and preferred times. Your team checks availability and confirms with the customer; a request does not reserve a calendar slot.'],
    ],
    related: ['/ai-receptionist-for-hvac', '/ai-receptionist-for-electricians', '/ai-receptionist-for-contractors'],
    closing: 'Let’s make sure the next leak call reaches you.',
  },
  {
    path: '/ai-receptionist-for-hvac',
    eyebrow: 'AI receptionist for HVAC companies',
    headline: ['The first cold snap fills your phone.', 'Recepta helps you keep up.'],
    intro: 'Recepta is a managed AI receptionist for heating, cooling and ventilation contractors. It answers in the voice you choose, handles common questions, and records each caller’s equipment, symptoms and contact details so your team can send the right technician.',
    highlights: ['Furnace, AC and maintenance enquiries', 'Separate business and answering hours', 'Appointment requests on Pro'],
    problem: {
      eyebrow: 'Why HVAC teams use an AI receptionist',
      heading: ['Seasonal rushes', 'shouldn’t mean missed calls.'],
      lead: 'HVAC demand follows the weather. The first heat wave or the first hard freeze can bring more calls than your office can answer, right when your technicians are busiest.',
      body: [
        'Recepta gives every caller the same helpful first response, in peak season and the quiet months alike. It answers from the information you give it: the systems you service, your service area, maintenance plans and your hours.',
        'It also asks the questions your dispatcher would. What’s the equipment? What is it doing? Is anyone without heat? What’s the address and best callback number? Your team gets a structured record instead of a rushed voicemail.',
      ],
    },
    useCasesHeading: ['From no-heat calls', 'to tune-up season.'],
    useCasesIntro: 'Common HVAC calls, and how Recepta can be set up to handle them.',
    useCases: [
      { icon: ThermometerSun, title: 'No heat or no cooling', caller: '“My furnace is blowing cold air and it’s freezing in here.”', handling: 'Collects the symptoms, address and callback details, then follows your instructions for urgent calls, such as a transfer to a configured on-call line or a priority callback note.' },
      { icon: Snowflake, title: 'Maintenance and tune-ups', caller: '“Can I get my AC serviced before summer?”', handling: 'Explains your maintenance offering using your approved information. On Pro, it also captures a preferred appointment window for your team to confirm.' },
      { icon: Wind, title: 'Installation and replacement quotes', caller: '“We’re thinking about a heat pump. Do you install them?”', handling: 'Confirms whether it’s work you do, asks the home and equipment questions your estimator needs, and logs a quote request.' },
      { icon: MessageSquareText, title: 'Existing customer questions', caller: '“A technician came out last week and I have a question about the invoice.”', handling: 'Takes a message with the caller’s details and reason for calling so the right person can follow up.' },
    ],
    steps: [
      ['01', 'Share your service details', 'Equipment you service, brands you work with, service area, maintenance plans, hours and your rules for urgent calls.'],
      ['02', 'Set the hours it answers', 'Answer around the clock, only after hours, or on a custom schedule. Business hours and AI answering hours are configured separately.'],
      ['03', 'Dispatch from clear records', 'Call summaries, callback requests and owner email notifications give your office what it needs to schedule the visit.'],
    ],
    planFit: 'Standard covers call answering and enquiry capture. Pro adds appointment request intake with your required fields and employee availability information, which helps when your office schedules service visits and tune-ups from requests.',
    faqs: [
      ['Can Recepta tell callers what to do about a gas smell or a CO alarm?', 'It can share safety instructions you approve, such as telling callers to leave the home and contact emergency services or their gas utility. Recepta is not an emergency service and should not be relied on in an emergency.'],
      ['Can it answer only after hours?', 'Yes. Business opening hours and AI answering hours are set separately, so Recepta can answer around the clock or only at times you choose, within your paid minute allowance.'],
      ['What happens if a busy month uses up our minutes?', 'New AI calls pause when your paid allowance is used, and callback capture is available when caller details are provided. Eligible unused minutes roll into the next paid period, capped at one monthly allowance.'],
      ['Does it connect to our CRM or dispatch software?', 'Not by default. Call details are in your Recepta dashboard and in configured owner emails. Additional integrations need a separately agreed quote.'],
    ],
    related: ['/ai-receptionist-for-plumbers', '/ai-receptionist-for-electricians', '/ai-receptionist-canada'],
    closing: 'Get ready for the next busy season.',
  },
  {
    path: '/ai-receptionist-for-electricians',
    eyebrow: 'AI receptionist for electricians',
    headline: ['You’re on a ladder.', 'Your next job is calling.'],
    intro: 'Recepta is a managed AI receptionist for electricians and electrical contractors. It answers questions about the work you do, gathers the details you need to quote or schedule, and sends a clear record to your team.',
    highlights: ['Residential and commercial enquiries', 'Captures scope details for quotes', 'Owner email notifications'],
    problem: {
      eyebrow: 'Why electricians use an AI receptionist',
      heading: ['Electrical work needs', 'the right details up front.'],
      lead: 'A useful electrical enquiry is more than a name and a number. Before you call back, you want to know what you’re walking into.',
      body: [
        'Is it a home or a business? Is it a repair, a renovation or a new install? How old is the panel, and how soon do they need someone? Without those answers, every callback starts from scratch.',
        'Recepta asks the questions you set, in the order you want, and records the answers. Your team calls back already knowing whether the job suits your schedule and your crew.',
      ],
    },
    useCasesHeading: ['Panel upgrades, chargers', 'and everything in between.'],
    useCasesIntro: 'Typical electrical calls, and how Recepta can be configured for each.',
    useCases: [
      { icon: Zap, title: 'Panel upgrades', caller: '“We’re adding a heat pump and were told we need a bigger panel.”', handling: 'Confirms whether it’s work you take on, collects the home details and timeline you ask for, and records a quote request.' },
      { icon: PlugZap, title: 'EV charger installations', caller: '“Can you install a Level 2 charger in my garage?”', handling: 'Answers from your approved information about charger installs and captures the location and electrical details your estimator wants.' },
      { icon: HardHat, title: 'Repairs and troubleshooting', caller: '“Half the outlets in my kitchen just stopped working.”', handling: 'Collects the details and follows your instructions for urgent calls. Where something may be dangerous, it can share the safety guidance you approve. Recepta is not an emergency service.' },
      { icon: Building2, title: 'Commercial enquiries', caller: '“We run a restaurant and need lighting work done after closing.”', handling: 'Records the business name, the scope and the time windows that suit them, so your office can call back with the right estimator.' },
    ],
    steps: [
      ['01', 'Define your intake questions', 'Tell us the work you do, where you work, and the questions you need answered before quoting or scheduling.'],
      ['02', 'Review before going live', 'We configure the receptionist and connect your line, then walk through the call experience with you and test with real calls.'],
      ['03', 'Call back prepared', 'Each call arrives as a record with a summary and the caller’s details, plus configured email notifications for your team.'],
    ],
    planFit: 'Standard suits electricians who want calls answered and enquiries captured for callback. Pro adds appointment requests with your required intake fields, so callers can leave a preferred time for an estimate or service visit.',
    faqs: [
      ['Can Recepta give quotes over the phone?', 'It only shares pricing information you approve. Many electricians prefer to quote after a site visit; Recepta can explain that and collect the job details.'],
      ['Can it handle residential and commercial callers differently?', 'We can configure the receptionist to ask commercial callers different questions from homeowners, based on the instructions you give us.'],
      ['Will callers know they are speaking with AI?', 'Recepta is an AI receptionist, and we can include a disclosure in your greeting. Your business is responsible for any notices and consent required for AI processing, recording and transcription.'],
      ['Do I need new phone equipment?', 'No. Recepta runs in the cloud. Your callers reach a dedicated Recepta number or a supported forwarding setup, and your team uses the dashboard from a browser.'],
    ],
    related: ['/ai-receptionist-for-plumbers', '/ai-receptionist-for-hvac', '/ai-receptionist-for-contractors'],
    closing: 'Let’s get your next enquiry answered.',
  },
  {
    path: '/ai-receptionist-for-contractors',
    eyebrow: 'AI receptionist for contractors',
    headline: ['Answer the enquiry', 'while you’re still on site.'],
    intro: 'Recepta is a managed AI receptionist for general contractors, renovation companies, roofers, landscapers and other trades. It answers project enquiries, asks your qualifying questions and gives your team a clear summary of each lead.',
    highlights: ['Qualify project enquiries', 'Capture estimate requests', 'Clear call summaries'],
    problem: {
      eyebrow: 'Why contractors use an AI receptionist',
      heading: ['Project leads', 'cool off quickly.'],
      lead: 'When you’re on a site all day, returning calls at night becomes part of the job. By then, a homeowner who called three contractors may already have an estimate booked.',
      body: [
        'Recepta answers while you work. It explains the kinds of projects you take on, asks your qualifying questions, such as project type, location, timeline and, if you want, budget range, and records the answers.',
        'You can see at a glance which enquiries fit your work and call those back first, instead of listening through a stack of voicemails.',
      ],
    },
    useCasesHeading: ['Every kind of call', 'a busy contractor gets.'],
    useCasesIntro: 'How Recepta can be configured for the calls contractors and renovators receive.',
    useCases: [
      { icon: Home, title: 'Renovation enquiries', caller: '“We want to finish our basement. Is that something you do?”', handling: 'Describes the projects you take on using your approved information and records the scope, location and timeline for your estimator.' },
      { icon: ClipboardList, title: 'Estimate requests', caller: '“Could someone come and look at the job next week?”', handling: 'On Recepta Pro, captures a preferred day and time for a site visit along with your intake fields. Your team confirms availability.' },
      { icon: Hammer, title: 'Jobs that aren’t a fit', caller: '“Do you do small handyman jobs?”', handling: 'Gives the answer you approve, so callers whose project isn’t a match hear that politely and promptly instead of waiting for a callback.' },
      { icon: Briefcase, title: 'Suppliers and trade partners', caller: '“I’m calling about a materials order for one of your jobs.”', handling: 'Takes a message with the caller’s details and reason for calling so it reaches the right person on your team.' },
    ],
    steps: [
      ['01', 'Describe your ideal project', 'The work you do and don’t take on, your service area, and the qualifying questions you want asked.'],
      ['02', 'We set it up with you', 'We configure the receptionist, connect your line and test the experience with you before it takes real calls.'],
      ['03', 'Prioritize your callbacks', 'Review summaries in your dashboard and via configured emails, and follow up on the leads that fit.'],
    ],
    planFit: 'Standard handles call answering and enquiry capture. Pro adds appointment request intake, useful when you want callers to leave a preferred time for a site visit or estimate that your team then confirms.',
    faqs: [
      ['Can Recepta ask about budget?', 'Yes, if you want it to. We configure the qualifying questions with you, and you choose which ones are asked.'],
      ['Does it integrate with my CRM or estimating software?', 'Not by default. Call details are available in your Recepta dashboard and through configured owner emails. Additional integrations need a separately agreed quote.'],
      ['Is there a setup fee?', 'Standard subscription Checkout has no separate setup charge. Custom website work or additional integrations are quoted separately before you approve them.'],
      ['Can it answer more than one phone number?', `Yes. One number is included, and additional numbers are C$${EXTRA_PHONE_NUMBER_MONTHLY_CAD}/month each on the same subscription, subject to availability.`],
    ],
    related: ['/ai-receptionist-for-plumbers', '/ai-receptionist-for-electricians', '/ai-receptionist-canada'],
    closing: 'Let’s answer your next project enquiry first.',
  },
  {
    path: '/ai-receptionist-canada',
    eyebrow: 'AI receptionist for Canadian small businesses',
    headline: ['A Canadian AI receptionist,', 'priced in Canadian dollars.'],
    intro: 'Recepta was founded in Toronto for small businesses across Canada. It answers your calls, handles common questions with information you approve, and captures enquiries and appointment requests for your team. Every price is listed in Canadian dollars.',
    highlights: ['Founded in Toronto, Ontario', 'All prices in C$, before tax', 'Managed setup and support'],
    problem: {
      eyebrow: 'Built for Canadian businesses',
      heading: ['No exchange rate.', 'No guessing at the total.'],
      lead: 'When software is billed in US dollars, your monthly cost in Canadian dollars moves with the exchange rate. Recepta lists its base fees, minute rates and extras in Canadian dollars.',
      body: [
        'Before you pay, you see the full configured monthly amount: base fee, purchased minutes at your selected AI model rate, and any extras you choose. Any applicable tax must be disclosed before payment.',
        'Recepta is also a managed service. Instead of handing you a blank AI builder, we learn how your business works, configure the receptionist with you, and support it after launch.',
      ],
    },
    useCasesHeading: ['Made for businesses', 'that live on the phone.'],
    useCasesIntro: 'Recepta focuses on home service businesses, and the same call handling works for other appointment- and enquiry-driven businesses.',
    useCases: [
      { icon: Wrench, title: 'Home services', handling: 'Plumbing, HVAC, electrical, cleaning and renovation companies use Recepta to answer while crews are on the job and capture service details for follow-up.' },
      { icon: HeartPulse, title: 'Clinics and appointment desks', handling: 'Capture appointment preferences for your front desk to confirm. Recepta answers from your approved information and does not give medical advice.' },
      { icon: Briefcase, title: 'Professional services', handling: 'Legal, real estate and other practices can capture consultation requests and answer common questions about services and hours.' },
      { icon: Store, title: 'Local businesses', handling: 'Answer the questions callers ask most, such as hours, location and services, and take messages when someone needs a callback.' },
    ],
    steps: [
      ['01', 'Book a discovery call', 'Thirty minutes to walk through your calls, your questions and where Recepta fits.'],
      ['02', 'We configure your receptionist', 'Services, hours, approved answers and intake requirements, set up with you and tested with real calls.'],
      ['03', 'Go live with support', 'One number included, a browser-based dashboard, configured notifications and ongoing support as your needs change.'],
    ],
    extra: {
      eyebrow: 'Privacy, stated plainly',
      heading: ['Know where your', 'call data goes.'],
      body: 'Our Privacy Notice explains what we handle, why, and how to make a request. Here are the key points.',
      bullets: [
        'Recepta and its providers may process or store information outside Canada, including in the United States. Contact us before sending data that requires a specific location.',
        'Call content is scheduled for deletion after 90 days by default, configurable from 7 to 365 days.',
        'Optional PII redaction and Safety Guardrails are available as per-minute extras.',
        'We do not sell personal information or use customer call content for advertising.',
      ],
      link: { href: '/privacy', label: 'Read the Privacy Notice' },
    },
    planFit: `Standard (C$${STANDARD_BASE_MONTHLY_CAD}/month base) suits businesses that want calls answered and enquiries captured. Pro (C$${PRO_BASE_MONTHLY_CAD}/month base) adds appointment request intake for teams that schedule visits or consultations.`,
    faqs: [
      ['Is my data stored in Canada?', 'Not necessarily. Recepta and its providers may process or store information outside Canada, including in the United States. If your business needs a specific data location or a regulated processing agreement, contact us before sending that data.'],
      ['Are your prices in Canadian dollars?', 'Yes. Base fees, minute rates and extras are in Canadian dollars, before any applicable tax. The full configured monthly amount is shown before payment.'],
      ['Who is behind Recepta?', 'Recepta was founded in Toronto by Aaryan Sanjay. You can read more on our About page.'],
      ['How do I try it?', 'Book a discovery call. We’ll walk through how the receptionist would handle your calls, and you can ask for a tailored voice demo link.'],
    ],
    related: ['/ai-receptionist-for-plumbers', '/ai-receptionist-for-hvac', '/ai-receptionist-for-contractors'],
    closing: 'Let’s talk about your calls.',
  },
]

export const landingByPath = (path: string) => landingPages.find(page => page.path === path)
