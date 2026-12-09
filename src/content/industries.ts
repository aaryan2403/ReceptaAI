// Industry landing pages. Every claim here must match the product as built:
// - Standard answers calls and captures enquiries; Pro adds appointment *requests* (no automatic calendar booking).
// - Calls the AI cannot accept go to a callback queue when caller details are available.
// - Configured transfers depend on the destination answering. Recepta is not an emergency service.
// - Base fees: Standard C$199/month, Pro C$299/month; minutes and extras are additional.

export type Faq = { q: string; a: string }
export type Scenario = { title: string; caller: string; recepta: string; team: string }
export type IndustryContent = {
  slug: string
  name: string
  shortName: string
  title: string
  description: string
  eyebrow: string
  h1: string
  h1Accent: string
  intro: string
  problemsHeading: string
  problems: { title: string; text: string }[]
  solutionsHeading: string
  solutions: { title: string; text: string }[]
  scenarios: Scenario[]
  recommendedPlan: 'Standard' | 'Pro'
  planReason: string
  checklist: string[]
  faqs: Faq[]
  relatedIndustries: string[]
  relatedArticles: string[]
  serviceType: string
}

export const industries: IndustryContent[] = [
  {
    slug: 'plumbing',
    name: 'Plumbing companies',
    shortName: 'Plumbing',
    title: 'AI Receptionist for Plumbers in Canada | Recepta',
    description: 'Recepta answers plumbing calls 24/7, gathers the problem, address and urgency, and sends your team a clear record for follow-up. Plans from C$199/month.',
    eyebrow: 'AI RECEPTIONIST FOR PLUMBERS',
    h1: 'An AI receptionist for plumbers',
    h1Accent: 'that answers while you’re under the sink.',
    intro: 'Plumbing calls rarely arrive at a convenient time. Recepta answers your line, asks the questions you would ask, and turns every enquiry into a record your team can act on — whether you are on a job, driving between calls or off for the night.',
    problemsHeading: 'Why plumbing calls slip through',
    problems: [
      { title: 'Your hands are busy when the phone rings', text: 'Soldering a joint or clearing a main line is not the moment to take a call. Unanswered calls often go to voicemail, and many callers with a leak will simply try the next plumber in their search results.' },
      { title: 'Urgent and routine calls look the same on caller ID', text: 'A dripping tap and a burst pipe both show up as a missed call. Without a quick conversation, you cannot tell which one needs you first.' },
      { title: 'Evening and weekend calls pile up', text: 'Homeowners notice problems when they get home. By Monday morning, a queue of voicemails can take an hour to sort, and some callers have already booked someone else.' },
      { title: 'Office time is expensive time', text: 'Answering “Do you service my area?” and “Do you install water heaters?” dozens of times a week pulls you or your office staff away from billable work.' },
    ],
    solutionsHeading: 'How Recepta helps a plumbing business',
    solutions: [
      { title: 'Answers with your service information', text: 'We configure your services, service areas, hours and approved answers, so callers hear accurate information about what you do — and what you don’t.' },
      { title: 'Captures the details you need to quote', text: 'Name, callback number, address or area, the fixture or system involved and what the caller is seeing. Your team gets a summary instead of a vague voicemail.' },
      { title: 'Flags what sounds urgent', text: 'Instructions can tell the receptionist how to handle words like “flooding” or “no water”, including a configured transfer to an on-call number. Transfers depend on that number being answered.' },
      { title: 'Keeps a callback queue', text: 'If a call cannot be accepted — for example, when your minute allowance is used — the caller’s number is recorded so your team can follow up and mark the outcome.' },
    ],
    scenarios: [
      { title: 'After-hours leak', caller: '“There’s water coming through my kitchen ceiling. Can someone come tonight?”', recepta: 'Collects the address, what is leaking and whether the water is shut off, then follows your after-hours instructions — such as a transfer to your on-call line.', team: 'A call record with the address, the problem description and the caller’s number.' },
      { title: 'Water heater quote', caller: '“How much to replace a 50-gallon gas water heater in Mississauga?”', recepta: 'Confirms Mississauga is in your service area, shares only the pricing guidance you approve, and collects details for a quote.', team: 'A summary ready for a callback with an accurate quote.' },
      { title: 'Service-area question', caller: '“Do you come out to Ajax?”', recepta: 'Answers from your configured service areas and, if you don’t, says so politely instead of wasting everyone’s time.', team: 'Nothing to do — the question was answered.' },
    ],
    recommendedPlan: 'Pro',
    planReason: 'Most plumbing businesses want callers’ preferred visit times alongside the call details, which is what Recepta Pro’s appointment request intake adds. If you only need calls answered and enquiries captured, Standard covers that.',
    checklist: ['24/7 answering on your business line', 'Your service areas, services and approved answers', 'Emergency wording and configured transfers', 'Appointment requests with preferred times (Pro)', 'Callback queue for calls the AI cannot accept', 'Owner email notifications'],
    faqs: [
      { q: 'Can Recepta dispatch a plumber for an emergency?', a: 'Recepta does not dispatch technicians. It can follow your instructions for urgent calls — for example, collecting the address and transferring to an on-call number you configure. A transfer only connects if that number is answered. Recepta is not an emergency service.' },
      { q: 'Will it quote prices to my customers?', a: 'Only what you approve. Many plumbers share a call-out fee or a price range and leave firm quotes for a technician. The receptionist answers from the information you give it.' },
      { q: 'Can it book jobs into my calendar?', a: 'Recepta Pro captures appointment requests with the caller’s preferred time. Your team checks the schedule and confirms with the customer — a request does not reserve a calendar slot automatically.' },
      { q: 'Can I keep my existing business number?', a: 'Yes, in most cases. Recepta provides a dedicated number, and we can review forwarding from your current carrier. Carrier capabilities and charges apply, and we test the setup with real calls before you rely on it.' },
      { q: 'What does it cost for a small plumbing company?', a: 'Recepta Standard is C$199/month and Recepta Pro is C$299/month as a base fee. You add a monthly minute allowance at your chosen AI model’s rate. The pricing calculator shows the full monthly total before you commit.' },
    ],
    relatedIndustries: ['hvac', 'home-services', 'contractors'],
    relatedArticles: ['how-plumbers-can-reduce-missed-calls', 'what-is-an-ai-receptionist', 'ai-receptionist-cost-canada'],
    serviceType: 'AI receptionist and phone answering for plumbing companies',
  },
  {
    slug: 'hvac',
    name: 'HVAC companies',
    shortName: 'HVAC',
    title: 'AI Receptionist for HVAC Companies in Canada | Recepta',
    description: 'Handle no-heat calls, seasonal surges and after-hours enquiries with an AI receptionist built around your HVAC business. Plans from C$199/month in CAD.',
    eyebrow: 'AI RECEPTIONIST FOR HVAC COMPANIES',
    h1: 'An AI receptionist for HVAC companies',
    h1Accent: 'ready for the first cold snap.',
    intro: 'Heating and cooling demand moves with the weather. When the first cold night hits, your phone can ring nonstop. Recepta answers every configured call, sorts no-heat emergencies from maintenance requests, and gives your team an organised list to work through.',
    problemsHeading: 'The HVAC phone problem',
    problems: [
      { title: 'Demand arrives all at once', text: 'A cold snap or heat wave can multiply call volume overnight. A single office line cannot keep up, and callers who hear a busy signal or voicemail keep dialling other companies.' },
      { title: 'No-heat calls can’t wait for Monday', text: 'In a Canadian winter, a furnace failure is a priority. Callers need to know quickly whether you can help, and you need enough detail to decide.' },
      { title: 'Maintenance and quotes get buried', text: 'Tune-ups, filter changes and replacement quotes are valuable work, but they get pushed aside when urgent calls flood in.' },
      { title: 'Technicians end up on the phone', text: 'Every call a technician takes from a basement is time not spent on the repair in front of them.' },
    ],
    solutionsHeading: 'How Recepta supports HVAC teams',
    solutions: [
      { title: 'Separate business and answering hours', text: 'Keep your office hours as they are while the AI answers around the clock, or only outside office hours — within your paid minute allowance.' },
      { title: 'Equipment-aware intake', text: 'Configure the questions that matter: furnace, boiler, heat pump or air conditioner; age and brand if known; what the system is doing; and whether anyone vulnerable is in the home.' },
      { title: 'Priority wording you control', text: 'Your instructions can treat “no heat” differently from “annual maintenance”, including a configured transfer to an on-call technician for the calls you choose.' },
      { title: 'A tidy list when the rush ends', text: 'Call summaries and appointment requests sit in your dashboard, so the office can work through them in order rather than replaying voicemails.' },
    ],
    scenarios: [
      { title: 'No heat on a winter night', caller: '“Our furnace stopped and it’s getting cold. Can someone come?”', recepta: 'Collects the address, furnace type, what happened and who is in the home, then follows your after-hours process.', team: 'A prioritised call record and, on Pro, the caller’s preferred visit time.' },
      { title: 'Spring AC tune-up', caller: '“I’d like my air conditioner serviced before summer.”', recepta: 'Explains your maintenance service using approved information and captures a preferred date and time.', team: 'An appointment request to confirm when the schedule allows.' },
      { title: 'Heat pump question', caller: '“Do you install cold-climate heat pumps?”', recepta: 'Answers from your configured services and collects details for a consultation if you offer it.', team: 'A qualified lead with the caller’s home details.' },
    ],
    recommendedPlan: 'Pro',
    planReason: 'HVAC work is visit-based, so Recepta Pro’s appointment request intake — with the custom fields you require — is usually the better fit. Standard works if you only need enquiries captured.',
    checklist: ['24/7 answering during seasonal surges', 'Custom intake questions for equipment and symptoms', 'No-heat and no-cooling call handling you define', 'Appointment requests for maintenance and quotes (Pro)', 'Multiple numbers on one subscription', 'Dashboard call history and summaries'],
    faqs: [
      { q: 'How does Recepta handle more calls during a cold snap?', a: 'The AI receptionist answers each configured call as it comes in, rather than relying on one person on one line. Calls draw from your purchased monthly minutes, so plan your allowance for busy seasons. Eligible unused minutes roll over, capped at one monthly allowance.' },
      { q: 'Can it tell an emergency from a routine request?', a: 'It follows the instructions you set. You decide which phrases or situations count as urgent and what should happen — for example, a configured transfer or a clear note for first-thing follow-up. It is not an emergency service.' },
      { q: 'Can it answer questions about rebates or financing?', a: 'Only with information you approve. Programs change often, so many companies have the receptionist collect interest and leave program details to a team member.' },
      { q: 'Does it work with my existing scheduling software?', a: 'Recepta keeps call records and appointment requests in its own dashboard and sends owner email notifications. Integrations with other software are not included as standard and would need a separate agreed quote.' },
      { q: 'Can I add a separate number for each service area?', a: 'Yes. One number is included, and you can add up to 20 additional numbers for C$20/month each, subject to availability.' },
    ],
    relatedIndustries: ['plumbing', 'electricians', 'home-services'],
    relatedArticles: ['hvac-after-hours-calls', 'how-ai-appointment-booking-works', 'ai-receptionist-cost-canada'],
    serviceType: 'AI receptionist and phone answering for HVAC companies',
  },
  {
    slug: 'electricians',
    name: 'Electricians',
    shortName: 'Electrical',
    title: 'AI Receptionist for Electricians in Canada | Recepta',
    description: 'An AI receptionist for electrical contractors: answer calls on site, separate urgent issues from quote requests and capture job details. From C$199/month.',
    eyebrow: 'AI RECEPTIONIST FOR ELECTRICIANS',
    h1: 'An AI receptionist for electricians',
    h1Accent: 'so you can keep both hands on the panel.',
    intro: 'Electrical work demands focus, and safety means you shouldn’t be juggling a phone mid-task. Recepta answers your calls, gathers the scope of the job and gives callers a clear next step — without you stepping off the ladder.',
    problemsHeading: 'What electricians tell us about their phones',
    problems: [
      { title: 'You can’t safely answer mid-job', text: 'Working on live circuits or in a crawl space is not compatible with picking up a call. Callers still expect a response.' },
      { title: 'Quote requests need detail', text: 'Panel upgrades, EV charger installs and renovations all need specifics before you can price them. A voicemail rarely has enough.' },
      { title: 'Safety concerns need clear handling', text: 'A caller describing burning smells or sparking needs to hear the right guidance, which is usually to contact emergency services or their utility — not to wait for a callback.' },
      { title: 'Residential and commercial callers mix', text: 'Homeowners, property managers and general contractors all call the same number with very different needs.' },
    ],
    solutionsHeading: 'How Recepta fits an electrical business',
    solutions: [
      { title: 'Structured job intake', text: 'Collect the type of work, property type, panel size if known, permit questions and the address, so your estimate starts with facts.' },
      { title: 'Safety messaging you approve', text: 'Configure what the receptionist says when a caller describes a hazard — for example, directing them to call 911 or their utility — and capture the details for your follow-up.' },
      { title: 'Different callers, different paths', text: 'Your instructions can ask whether the caller is a homeowner, a property manager or a contractor and collect the details each one needs.' },
      { title: 'Summaries you can review between jobs', text: 'Read call summaries from your dashboard or owner emails, then call back the people who need a quote.' },
    ],
    scenarios: [
      { title: 'EV charger install', caller: '“I just bought an electric car and need a charger installed in my garage.”', recepta: 'Collects the address, panel details if known, garage location and preferred timing.', team: 'A quote-ready summary and, on Pro, a preferred site-visit time.' },
      { title: 'Sparking outlet', caller: '“One of my outlets sparked and now it smells like burning.”', recepta: 'Gives the safety guidance you configured — such as calling 911 if there is smoke or fire — and records the details for urgent follow-up.', team: 'A flagged call record with the caller’s number and address.' },
      { title: 'Contractor enquiry', caller: '“We’re a GC looking for an electrician on a basement renovation.”', recepta: 'Captures the project location, scope and timeline, and the GC’s contact information.', team: 'A commercial lead summarised for review.' },
    ],
    recommendedPlan: 'Pro',
    planReason: 'Pro lets you require intake fields — such as property type and job scope — with each appointment request. If most of your calls are quick questions, Standard may be enough.',
    checklist: ['Answer calls while you work safely', 'Hazard and safety wording you approve', 'Custom intake for quotes and site visits (Pro)', 'Owner email notifications', 'Callback queue for follow-up', 'Configured transfers to your mobile'],
    faqs: [
      { q: 'Will the AI give electrical advice?', a: 'No. It answers from the business information you approve and should not troubleshoot electrical problems. For hazards, you configure safety guidance, such as directing callers to emergency services or their utility.' },
      { q: 'Can callers reach me directly when needed?', a: 'Yes. Configured call transfers can route chosen calls to a number you specify. The transfer depends on that number being answered.' },
      { q: 'Can it handle commercial and residential callers?', a: 'Your instructions can ask the caller which applies and collect different details for each, so your summaries are easier to act on.' },
      { q: 'How quickly can I get started?', a: 'Recepta is a managed setup. We configure your receptionist from your business information, walk through test calls with you, and you review the experience before going live. Timing depends on your number setup and how quickly we finalise your details together.' },
    ],
    relatedIndustries: ['contractors', 'hvac', 'roofing'],
    relatedArticles: ['what-is-an-ai-receptionist', 'ai-receptionist-vs-traditional-receptionist', '24-7-customer-service-small-business'],
    serviceType: 'AI receptionist and phone answering for electricians',
  },
  {
    slug: 'roofing',
    name: 'Roofing companies',
    shortName: 'Roofing',
    title: 'AI Receptionist for Roofing Companies in Canada | Recepta',
    description: 'Capture storm-damage calls, inspection requests and quote enquiries with an AI receptionist for roofing contractors. Transparent CAD pricing from C$199/month.',
    eyebrow: 'AI RECEPTIONIST FOR ROOFERS',
    h1: 'An AI receptionist for roofing companies',
    h1Accent: 'that keeps up when the weather turns.',
    intro: 'Roofing calls come in waves — after a windstorm, during spring thaw and as the season closes. Your crews are on rooftops, not at a desk. Recepta answers, collects property and damage details, and keeps your estimate pipeline full.',
    problemsHeading: 'Where roofing leads get lost',
    problems: [
      { title: 'Crews are on the roof all day', text: 'It is not safe or practical to answer calls from a pitched roof. By evening, a day’s worth of enquiries is waiting.' },
      { title: 'Storms create sudden spikes', text: 'After high winds or hail, homeowners call several roofers at once. The companies that respond first tend to get the inspection.' },
      { title: 'Estimates need property details', text: 'Roof type, approximate age, number of storeys and visible damage all shape the estimate. Missing details mean extra calls.' },
      { title: 'Short seasons leave no room for waste', text: 'In much of Canada, the roofing season is compressed. Every missed lead is hard to replace.' },
    ],
    solutionsHeading: 'How Recepta supports roofing contractors',
    solutions: [
      { title: 'Damage and inspection intake', text: 'Collect the address, roof type, storeys, what the caller can see and whether water is coming inside.' },
      { title: 'Clear expectations for callers', text: 'Share your approved information about inspections, estimates and timelines, so callers know what happens next.' },
      { title: 'Handles call bursts', text: 'The AI receptionist answers configured calls as they arrive instead of sending them to voicemail, within your purchased minute allowance.' },
      { title: 'Inspection requests your team confirms', text: 'On Pro, callers can share preferred inspection times. Your team confirms against the real schedule.' },
    ],
    scenarios: [
      { title: 'Wind damage', caller: '“The storm took off some shingles and I can see the underlayment.”', recepta: 'Collects the address, extent of damage, whether there is a leak and the caller’s availability for an inspection.', team: 'A detailed inspection request with the property information.' },
      { title: 'Replacement quote', caller: '“My roof is about 20 years old. How much would a replacement cost?”', recepta: 'Explains how your estimates work using approved wording and captures details for a site visit.', team: 'A quote lead ready for scheduling.' },
      { title: 'Insurance question', caller: '“Will you deal with my insurance company?”', recepta: 'Answers with the information you configured about your insurance process, or records the question for a team member.', team: 'A clear note of what the caller asked.' },
    ],
    recommendedPlan: 'Pro',
    planReason: 'Inspections are scheduled visits, so Recepta Pro’s appointment request intake is the natural fit for most roofers.',
    checklist: ['Damage, leak and inspection intake', 'Approved wording about estimates and insurance', '24/7 answering during storm season', 'Inspection requests with preferred times (Pro)', 'Call summaries for your estimators', 'Additional numbers for campaigns or regions'],
    faqs: [
      { q: 'Can Recepta schedule roof inspections?', a: 'Recepta Pro captures inspection requests with the caller’s preferred times and your required intake fields. Your team confirms the appointment; requests don’t reserve calendar slots automatically.' },
      { q: 'Can I use a separate number for a seasonal campaign?', a: 'Yes. You can add numbers to the same subscription for C$20/month each, subject to availability, and see calls in the same dashboard.' },
      { q: 'What if the caller has water coming in right now?', a: 'Configure the guidance you want given and whether to transfer the call to someone on your team. Transfers depend on that number being answered.' },
      { q: 'Do I pay per lead?', a: 'No. Recepta charges a monthly base fee plus a purchased minute allowance. There is no per-lead fee.' },
    ],
    relatedIndustries: ['contractors', 'home-services', 'plumbing'],
    relatedArticles: ['24-7-customer-service-small-business', 'how-ai-appointment-booking-works', 'ai-receptionist-cost-canada'],
    serviceType: 'AI receptionist and phone answering for roofing companies',
  },
  {
    slug: 'contractors',
    name: 'General contractors',
    shortName: 'Contractors',
    title: 'AI Receptionist for Contractors & Renovators | Recepta',
    description: 'Qualify renovation and construction enquiries with an AI receptionist for general contractors in Canada. Capture scope, budget range and timeline. From C$199/month.',
    eyebrow: 'AI RECEPTIONIST FOR CONTRACTORS',
    h1: 'An AI receptionist for general contractors',
    h1Accent: 'that qualifies the project before you call back.',
    intro: 'Renovation and construction enquiries take time to qualify. Recepta answers your calls, gathers project scope, location and timeline, and filters out the calls you can’t take on — so your callbacks go to the right projects.',
    problemsHeading: 'The contractor’s phone challenge',
    problems: [
      { title: 'Site visits and meetings fill the day', text: 'Between job sites, suppliers and client meetings, there is little time to answer and qualify new enquiries.' },
      { title: 'Not every enquiry is a fit', text: 'Project size, location and timing all matter. Spending 20 minutes on a call about work you don’t do costs you twice.' },
      { title: 'Subtrades and suppliers call the same line', text: 'Mixing client leads with vendor calls makes it harder to spot the opportunities that matter.' },
      { title: 'First impressions shape big decisions', text: 'Homeowners planning a significant renovation notice how quickly and professionally a contractor responds.' },
    ],
    solutionsHeading: 'How Recepta helps contractors',
    solutions: [
      { title: 'Project qualification', text: 'Collect project type, location, approximate size, desired start date and any budget range the caller is willing to share.' },
      { title: 'Honest fit answers', text: 'If you don’t take projects below a certain size or outside your area, your receptionist can say so politely and save everyone time.' },
      { title: 'Caller routing by type', text: 'Ask whether the caller is a homeowner, subtrade or supplier and capture different information for each.' },
      { title: 'Consultation requests', text: 'On Pro, capture preferred times for an initial consultation, which your team confirms.' },
    ],
    scenarios: [
      { title: 'Basement renovation', caller: '“We want to finish our basement with a bathroom. Do you do that?”', recepta: 'Confirms the service, collects the address, rough size, timeline and preferred consultation time.', team: 'A qualified lead with scope and timing.' },
      { title: 'Out-of-scope project', caller: '“Can you build a commercial warehouse?”', recepta: 'Explains, using your approved wording, that you focus on residential renovations.', team: 'Nothing to do — the caller got a clear answer.' },
      { title: 'Supplier call', caller: '“This is a supplier calling about an order delivery.”', recepta: 'Takes a message with the order reference and contact information.', team: 'A separate, clearly labelled message.' },
    ],
    recommendedPlan: 'Pro',
    planReason: 'Consultations are where contractor projects start. Recepta Pro captures consultation requests with your required fields. Standard suits contractors who just want enquiries captured.',
    checklist: ['Project scope, location and timeline intake', 'Polite answers for out-of-scope work', 'Separate handling for subtrades and suppliers', 'Consultation requests (Pro)', 'Owner email notifications', 'Call history for every enquiry'],
    faqs: [
      { q: 'Will the AI give project estimates?', a: 'No. It shares only the information you approve, such as typical project types or minimum sizes. Estimates stay with your team after a proper consultation.' },
      { q: 'Can it ask about budgets?', a: 'Yes, if you want it to. Many contractors ask for a budget range in a friendly, optional way, and the answer appears in the call summary.' },
      { q: 'Can I review what the AI says before going live?', a: 'Yes. Setup includes test calls with you, and you review the experience before the number goes live.' },
      { q: 'Is my call data stored in Canada?', a: 'Recepta and its providers may process or store information outside Canada, including in the United States. Our privacy notice explains this. Contact us before sending data that requires a specific location.' },
    ],
    relatedIndustries: ['roofing', 'electricians', 'home-services'],
    relatedArticles: ['ai-receptionist-vs-traditional-receptionist', 'what-is-an-ai-receptionist', '24-7-customer-service-small-business'],
    serviceType: 'AI receptionist and phone answering for general contractors',
  },
  {
    slug: 'home-services',
    name: 'Home service businesses',
    shortName: 'Home services',
    title: 'AI Receptionist for Home Service Businesses | Recepta',
    description: 'Recepta is built for home service businesses — cleaners, landscapers, pest control, locksmiths and more. Answer calls 24/7 and capture every enquiry.',
    eyebrow: 'BUILT FOR HOME SERVICES',
    h1: 'The AI receptionist for home service businesses',
    h1Accent: 'built for the people who keep homes running.',
    intro: 'Recepta was founded in Toronto to help home service businesses give every caller a helpful first response. Whether you run a cleaning company, a landscaping crew or a pest control service, your receptionist answers with your information and sends useful details back to your team.',
    problemsHeading: 'Running a home service business is a juggling act',
    problems: [
      { title: 'Owner-operators wear every hat', text: 'You might be the technician, estimator, scheduler and bookkeeper. Answering every call while doing the work isn’t realistic.' },
      { title: 'Customers call when they’re home', text: 'Evenings and weekends are when homeowners deal with their to-do lists — and often when your office is closed.' },
      { title: 'Recurring work needs consistent answers', text: 'Questions about service areas, frequency and what is included come up constantly. Inconsistent answers erode trust.' },
      { title: 'Hiring a receptionist is a big step', text: 'A full-time hire adds wages, training and cover for breaks and holidays — a lot for a small team.' },
    ],
    solutionsHeading: 'What Recepta does for home service teams',
    solutions: [
      { title: 'Consistent answers, every call', text: 'Your services, service areas, hours and approved answers — delivered the same way on the first call of the day and the last.' },
      { title: 'Around-the-clock coverage', text: 'Answer 24/7 or only outside business hours. You choose the AI answering hours separately from your opening hours.' },
      { title: 'Details your team can act on', text: 'Call summaries, caller details and (on Pro) appointment requests appear in your dashboard, with owner email notifications for configured events.' },
      { title: 'Managed setup and support', text: 'We configure the receptionist with you, test it with real calls and keep refining it as your business changes.' },
    ],
    scenarios: [
      { title: 'Recurring cleaning', caller: '“Do you offer bi-weekly cleaning for a three-bedroom house?”', recepta: 'Explains your recurring service options using approved information and captures the home details and preferred start date.', team: 'A ready-to-confirm request.' },
      { title: 'Landscaping season', caller: '“I need spring clean-up and weekly mowing in Etobicoke.”', recepta: 'Confirms the service area and collects the property details and services requested.', team: 'A summarised lead for a quote.' },
      { title: 'Locked out', caller: '“I’m locked out of my house — can someone come now?”', recepta: 'Follows your urgent-call instructions, which might include a transfer to your on-call mobile.', team: 'A call record with the address and callback number.' },
    ],
    recommendedPlan: 'Pro',
    planReason: 'Most home service businesses are visit-based, so Pro’s appointment request intake helps. If you mainly need questions answered, start with Standard.',
    checklist: ['Your services, areas and approved answers', 'Separate opening and AI answering hours', 'Appointment requests (Pro)', 'Callback queue and owner notifications', 'One number included, more available', 'Managed setup, testing and support'],
    faqs: [
      { q: 'Which home service businesses use Recepta?', a: 'Recepta is designed for businesses such as plumbing, HVAC, electrical, cleaning, landscaping, pest control and other trades that work in customers’ homes. If your business takes calls and books visits, we can talk through whether it fits.' },
      { q: 'Do I need technical skills to set it up?', a: 'No. Recepta is a managed service. We configure the receptionist around your business, walk through test calls with you and support it after launch.' },
      { q: 'What happens if I run out of minutes?', a: 'New AI calls pause when your paid allowance is used. Callback requests are recorded when caller details are available. Eligible unused minutes roll into the next paid period, capped at one monthly allowance.' },
      { q: 'Can callers tell they’re talking to an AI?', a: 'Callers interact with AI, and businesses should provide any notices required for AI processing and recording. Recepta does not pretend to be a person; it is configured to represent your business helpfully.' },
    ],
    relatedIndustries: ['plumbing', 'hvac', 'electricians'],
    relatedArticles: ['what-is-an-ai-receptionist', '24-7-customer-service-small-business', 'ai-receptionist-cost-canada'],
    serviceType: 'AI receptionist and phone answering for home service businesses',
  },
  {
    slug: 'small-business',
    name: 'Small businesses',
    shortName: 'Small business',
    title: 'AI Receptionist for Small Businesses in Canada | Recepta',
    description: 'An affordable AI receptionist for Canadian small businesses. Answer calls 24/7, capture enquiries and see every call in one dashboard. From C$199/month CAD.',
    eyebrow: 'AI RECEPTIONIST FOR SMALL BUSINESSES',
    h1: 'An AI receptionist for small businesses',
    h1Accent: 'without hiring another person.',
    intro: 'Small businesses run on lean teams. Recepta gives you a managed AI receptionist that answers your phone with your business information, captures enquiries and keeps a record of every call — for a clear monthly price in Canadian dollars.',
    problemsHeading: 'Why phones are hard for small teams',
    problems: [
      { title: 'There’s no one dedicated to the phone', text: 'When everyone has a core job, the phone becomes an interruption — or it goes unanswered.' },
      { title: 'Repetitive questions eat the day', text: 'Hours, location, pricing basics and “do you offer…?” questions are important to callers but rarely need a person.' },
      { title: 'Voicemail feels like a dead end', text: 'Many callers won’t leave a message, and the ones who do often leave incomplete details.' },
      { title: 'Costs need to stay predictable', text: 'Small businesses need to know what a service will cost before committing.' },
    ],
    solutionsHeading: 'How Recepta helps small businesses',
    solutions: [
      { title: 'Answers common questions', text: 'Hours, location, services and approved policies, answered consistently from the information we configure together.' },
      { title: 'Captures what callers need', text: 'Name, number, reason for calling and any custom details you require, with summaries in your dashboard.' },
      { title: 'A clear monthly price', text: 'A base fee plus the minute allowance you choose. The calculator shows every charge before payment, and extra usage is not billed silently.' },
      { title: 'Grows with you', text: 'Add numbers, adjust your minutes or move between Standard and Pro as your needs change.' },
    ],
    scenarios: [
      { title: 'Opening hours', caller: '“Are you open on Saturday?”', recepta: 'Answers from your configured business hours.', team: 'Nothing to do.' },
      { title: 'New customer enquiry', caller: '“I’d like to find out more about your services.”', recepta: 'Explains your services using approved information and captures the caller’s details and interest.', team: 'A lead summary for follow-up.' },
      { title: 'Busy afternoon', caller: 'Three callers ring within the same five minutes.', recepta: 'Answers each configured call rather than sending them to voicemail, within your minute allowance.', team: 'Three call records to review.' },
    ],
    recommendedPlan: 'Standard',
    planReason: 'Recepta Standard covers call answering, enquiry capture, callback follow-up and notifications. Choose Pro if you also want appointment requests.',
    checklist: ['24/7 or after-hours answering', 'Consistent answers from your business information', 'Call summaries and history', 'Callback queue', 'Owner email notifications', 'Clear CAD pricing'],
    faqs: [
      { q: 'How much does an AI receptionist cost for a small business?', a: 'Recepta Standard is C$199/month and Pro is C$299/month as a base fee. You choose a monthly minute allowance at your selected AI model’s rate. Use the calculator on our pricing page to see the complete total.' },
      { q: 'Is there a long-term contract?', a: 'Subscriptions renew monthly through Stripe until cancelled. You can manage payment and cancellation from Billing in your dashboard.' },
      { q: 'Is there a setup fee?', a: 'There is no separate setup charge in standard subscription checkout. Custom website work or additional integrations are quoted separately before approval.' },
      { q: 'Can I try it before I buy?', a: 'Yes. Book a discovery call and ask for a tailored voice demo. Shared browser demos last up to three minutes.' },
    ],
    relatedIndustries: ['appointment-based-businesses', 'home-services', 'contractors'],
    relatedArticles: ['ai-receptionist-cost-canada', '24-7-customer-service-small-business', 'ai-receptionist-vs-traditional-receptionist'],
    serviceType: 'AI receptionist and phone answering for small businesses',
  },
  {
    slug: 'appointment-based-businesses',
    name: 'Appointment-based businesses',
    shortName: 'Appointments',
    title: 'AI Appointment Request Assistant for Businesses | Recepta',
    description: 'Capture appointment requests by phone, 24/7. Recepta Pro collects preferred times and your intake fields so your team can confirm. C$299/month base fee.',
    eyebrow: 'AI APPOINTMENT REQUEST INTAKE',
    h1: 'An AI appointment assistant for your phone line',
    h1Accent: 'that collects every request, day or night.',
    intro: 'If your business runs on appointments, every unanswered call is a potential empty slot. Recepta Pro answers your calls, collects the service the caller wants, their preferred date and time and your required intake fields, then hands your team a clear request to confirm.',
    problemsHeading: 'Why appointment requests go missing',
    problems: [
      { title: 'Booking calls come during appointments', text: 'When you or your team are with a client, the phone rings out — and the next client goes elsewhere.' },
      { title: 'Callers want to book after hours', text: 'People often think about appointments in the evening, when your front desk is closed.' },
      { title: 'Incomplete requests mean phone tag', text: 'A message that just says “please call me back about an appointment” leads to multiple calls before anything is booked.' },
      { title: 'Double booking is a real risk', text: 'Fully automatic booking can go wrong when schedules are complex. Many businesses prefer to confirm each appointment themselves.' },
    ],
    solutionsHeading: 'How Recepta Pro handles appointment requests',
    solutions: [
      { title: 'Preferred times, captured', text: 'Callers share the service they need and when they’d like to come in or have you visit.' },
      { title: 'Your intake fields', text: 'Require the details your team needs — such as address, service type or reference numbers — with each request.' },
      { title: 'Employee availability information', text: 'Pro can use employee availability information during intake so callers’ preferences are more realistic.' },
      { title: 'You stay in control of confirmation', text: 'Requests appear in your dashboard alongside the call that created them. Your team confirms; a request does not reserve a slot automatically.' },
    ],
    scenarios: [
      { title: 'Evening request', caller: '“Can I get an appointment next Tuesday morning?”', recepta: 'Captures the service, Tuesday-morning preference and the caller’s contact details.', team: 'An appointment request to confirm in the morning.' },
      { title: 'Rescheduling', caller: '“I need to move my appointment on Friday.”', recepta: 'Records the existing appointment details and the new preferred time.', team: 'A clear change request to action.' },
      { title: 'Service question first', caller: '“What does your first visit include?”', recepta: 'Answers from your approved information, then offers to take an appointment request.', team: 'A request with the context of the question.' },
    ],
    recommendedPlan: 'Pro',
    planReason: 'Appointment request intake is a Recepta Pro feature, so Pro is the right plan for appointment-based businesses.',
    checklist: ['Appointment requests with preferred times', 'Custom required intake fields', 'Employee availability information for intake', 'Requests linked to the call record', 'Full appointment details in owner emails', 'Your team confirms every appointment'],
    faqs: [
      { q: 'Does Recepta book directly into my calendar?', a: 'No. Recepta Pro captures appointment requests and preferred times. Your team checks availability and confirms with the customer. Automatic calendar reservations are not part of the current workflow.' },
      { q: 'Why request-based instead of automatic booking?', a: 'Confirming each request avoids double bookings and lets your team account for travel time, job length and staff availability that a phone call can’t always capture.' },
      { q: 'Which plan includes appointment requests?', a: 'Recepta Pro, at a C$299/month base fee plus your purchased minute allowance.' },
      { q: 'Can callers cancel or reschedule?', a: 'Callers can tell the receptionist they want to change an appointment, and the details are captured for your team to action. Your team remains responsible for confirming changes.' },
    ],
    relatedIndustries: ['small-business', 'home-services', 'hvac'],
    relatedArticles: ['how-ai-appointment-booking-works', 'what-is-an-ai-receptionist', '24-7-customer-service-small-business'],
    serviceType: 'AI appointment request intake by phone',
  },
]

export const industryBySlug = (slug: string) => industries.find(industry => industry.slug === slug)
