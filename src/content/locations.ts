import type { Faq } from './industries'

export type LocationContent = {
  slug: string
  path: string
  name: string
  title: string
  description: string
  eyebrow: string
  h1: string
  h1Accent: string
  intro: string
  sections: { heading: string; accent: string; paragraphs: string[]; points?: string[] }[]
  faqs: Faq[]
  areaServed: Record<string, unknown>
}

export const locations: LocationContent[] = [
  {
    slug: 'canada',
    path: '/ai-receptionist-canada',
    name: 'Canada',
    title: 'AI Receptionist & Answering Service in Canada | Recepta',
    description: 'Recepta is a Canadian AI receptionist and phone answering service. Answer calls 24/7, capture enquiries and see clear pricing in CAD from C$199/month.',
    eyebrow: 'AI RECEPTIONIST · CANADA',
    h1: 'A Canadian AI receptionist',
    h1Accent: 'priced in dollars you actually pay in.',
    intro: 'Recepta is an AI receptionist and phone answering service founded in Toronto for Canadian businesses. It answers your calls with your business information, captures enquiries and appointment requests, and sends the details to your team — with pricing in Canadian dollars and a setup handled with you.',
    sections: [
      {
        heading: 'Built in Canada,',
        accent: 'for Canadian businesses.',
        paragraphs: [
          'Many AI phone answering services are priced in U.S. dollars and written for U.S. customers. Recepta is founded and operated in Toronto. Plans are priced in Canadian dollars, our website uses Canadian spelling, and our team understands how Canadian service businesses work — from winter furnace calls to short roofing seasons.',
          'You choose your business time zone, so opening hours and AI answering hours make sense whether you operate in Halifax, Toronto, Winnipeg, Calgary or Vancouver.',
        ],
        points: ['Plans priced in CAD: Recepta Standard C$199/month and Recepta Pro C$299/month base fee', 'Business hours in your own time zone', 'Ontario-based founder and support', 'Terms governed by Ontario and applicable Canadian law'],
      },
      {
        heading: 'What an AI answering service',
        accent: 'does for your business.',
        paragraphs: [
          'A traditional answering service takes messages. Recepta’s AI receptionist goes further: it answers common questions from the information you approve, asks the intake questions you choose and records a structured summary for every call.',
          'Your team sees call history, summaries and (on Pro) appointment requests in a web dashboard, and owner email notifications let you know when configured events happen.',
        ],
        points: ['24/7 or after-hours answering', 'Enquiry and lead capture', 'Appointment request intake on Recepta Pro', 'Callback queue for calls the AI cannot accept', 'Configured call transfers to your team'],
      },
      {
        heading: 'Clear about privacy',
        accent: 'and where data goes.',
        paragraphs: [
          'We believe in being upfront. Recepta and its service providers — including our voice, hosting and database providers — may process or store information outside Canada, including in the United States. Our privacy notice explains which providers we use and how call content retention works.',
          'Call content is scheduled for deletion after 90 days by default, and retention can be configured between 7 and 365 days. Optional PII redaction and Safety Guardrails are available as add-ons.',
        ],
      },
    ],
    faqs: [
      { q: 'Is Recepta a Canadian company?', a: 'Yes. Recepta was founded in Toronto, Ontario, and serves Canadian businesses. Prices are in Canadian dollars.' },
      { q: 'Do you serve businesses outside Ontario?', a: 'Yes. Recepta is a cloud service and can be set up for businesses across Canada. You choose your business time zone, and setup is done online.' },
      { q: 'Are prices in Canadian dollars?', a: 'Yes. Recepta Standard is C$199/month and Recepta Pro is C$299/month as a base fee, plus a purchased minute allowance and any optional extras. Prices are shown before applicable taxes.' },
      { q: 'Is call data stored in Canada?', a: 'Not exclusively. Recepta and its providers may process or store information outside Canada, including in the United States. Contact us before sending data that requires a specific location or a regulated processing agreement.' },
      { q: 'Does Recepta answer in French?', a: 'Our current published setup is in English. If you need French-language call handling, ask us during a discovery call before signing up.' },
    ],
    areaServed: { '@type': 'Country', name: 'Canada' },
  },
  {
    slug: 'toronto',
    path: '/ai-receptionist-toronto',
    name: 'Toronto & the GTA',
    title: 'AI Receptionist in Toronto & the GTA | Recepta',
    description: 'A Toronto-founded AI receptionist for GTA service businesses. Answer calls from Etobicoke to Scarborough, capture enquiries and pay in CAD from C$199/month.',
    eyebrow: 'AI RECEPTIONIST · TORONTO & GTA',
    h1: 'An AI receptionist from Toronto',
    h1Accent: 'for businesses across the GTA.',
    intro: 'Recepta started in Toronto, with the home service businesses that keep the city’s houses, condos and storefronts running. If you serve the GTA, your AI receptionist can answer with your exact service areas, your hours and your approved answers — and send the details to your team.',
    sections: [
      {
        heading: 'Service areas that match',
        accent: 'how the GTA actually works.',
        paragraphs: [
          'GTA callers describe where they are in many ways: a neighbourhood like Leslieville or the Junction, a former city like North York or Etobicoke, or a neighbouring municipality like Mississauga, Brampton, Vaughan, Markham or Pickering. We configure your receptionist with the areas you serve, so it can confirm coverage clearly — and politely say when a location is outside your area.',
          'That matters when you charge differently for travel, only serve part of the region, or want certain areas routed to a specific team member.',
        ],
        points: ['Configure the neighbourhoods and municipalities you serve', 'Approved answers about travel or call-out fees', 'Separate numbers for different regions if you want them', 'Call summaries that include the caller’s location'],
      },
      {
        heading: 'Local support,',
        accent: 'in your time zone.',
        paragraphs: [
          'Recepta is run from Toronto. Discovery calls and setup happen online on Eastern Time, and we work through your call flow with you — what customers ask, which calls are urgent, and what your team needs to follow up.',
          'Toronto’s seasons shape call volume: furnace calls on the first cold night, flooded basements after heavy rain, air conditioning in a July heat wave. Recepta answers each configured call as it arrives, within the minute allowance you choose.',
        ],
      },
      {
        heading: 'Is it right for',
        accent: 'your GTA business?',
        paragraphs: [
          'Recepta works best for businesses that get a steady flow of calls they can’t always answer: trades, home services, and appointment-based businesses. If most of your calls need a complex conversation with a specialist, an AI receptionist can still take first details and a callback request — but your team will do the rest.',
        ],
        points: ['Plumbers, HVAC, electricians and roofers', 'Cleaning, landscaping and other home services', 'Contractors and renovators', 'Appointment-based businesses'],
      },
    ],
    faqs: [
      { q: 'Do you have an office I can visit?', a: 'Recepta is founded and run in Toronto, and we work with customers online. Book a discovery call or email us to talk through your business.' },
      { q: 'Can the receptionist tell callers which GTA areas we cover?', a: 'Yes. We configure your service areas, and the receptionist answers coverage questions from that information.' },
      { q: 'Can I get a local number?', a: 'Recepta provides a dedicated number, and we can review forwarding from your existing business number. Ask about area code availability during setup; numbers are subject to availability.' },
      { q: 'What does it cost?', a: 'Recepta Standard is C$199/month and Recepta Pro is C$299/month as a base fee, plus the monthly minute allowance you choose. See the pricing calculator for the full total.' },
    ],
    areaServed: { '@type': 'City', name: 'Toronto', containedInPlace: { '@type': 'AdministrativeArea', name: 'Ontario' } },
  },
]
