import type { ArticleMeta } from './types'

export const meta: ArticleMeta = {
  slug: 'hvac-after-hours-calls',
  title: 'How HVAC companies can handle after-hours calls',
  seoTitle: 'How HVAC Companies Can Handle After-Hours Calls | Recepta',
  description: 'A practical guide for HVAC companies to triage after-hours calls, protect on-call technicians, set clear policies and use AI answering for no-heat nights.',
  excerpt: 'Triage rules, on-call policies and answering options that help HVAC companies handle no-heat and no-cooling calls without burning out their team.',
  category: 'Trades',
  published: '2026-12-09',
  updated: '2026-12-09',
  readingMinutes: 6,
  related: ['how-plumbers-can-reduce-missed-calls', 'how-ai-appointment-booking-works', '24-7-customer-service-small-business'],
  relatedIndustries: ['hvac', 'home-services'],
}

export default function Body() {
  return <>
    <p>In Canada, heating and cooling problems don’t keep business hours. A furnace that fails at 11 p.m. in January is a priority for the homeowner, and how your company handles that call shapes whether they call you again.</p>
    <p>But treating every after-hours call as an emergency burns out your technicians. The answer is a clear process: triage, policy and the right answering coverage.</p>

    <h2>Step 1: Define what counts as urgent</h2>
    <p>Write a short, specific list. For example:</p>
    <ul>
      <li><strong>Urgent tonight:</strong> no heat in freezing weather; anyone vulnerable in the home; no cooling during an extreme heat warning.</li>
      <li><strong>Next business day:</strong> reduced heating, unusual noises with the system still running, thermostat questions.</li>
      <li><strong>Schedule normally:</strong> maintenance, quotes, replacements, duct cleaning.</li>
    </ul>
    <p>Anything involving a gas smell or carbon monoxide alarm is a safety issue: callers should be told to leave the home and contact their gas utility’s emergency line or 911. Make sure whoever answers your phone knows this.</p>

    <h2>Step 2: Set an on-call policy</h2>
    <ul>
      <li>Who is on call, and how is it rotated?</li>
      <li>What are your after-hours rates, and will callers be told before a technician is sent?</li>
      <li>What information must the on-call technician have before calling back?</li>
    </ul>
    <p>Clear rules protect both your customers and your team.</p>

    <h2>Step 3: Choose how calls are answered</h2>
    <p>Your options are the same as during the day, with different trade-offs at night:</p>
    <ul>
      <li><strong>Forward to the on-call technician.</strong> Simple, but every call — including routine ones — wakes them up.</li>
      <li><strong>Voicemail with an emergency number.</strong> Cheap, but many callers won’t wait to hear the whole message.</li>
      <li><strong>Live answering service.</strong> A person screens calls, at a per-minute or per-call cost.</li>
      <li><strong>AI receptionist.</strong> Answers every configured call, collects details, follows your triage rules and transfers or flags only what you’ve decided is urgent.</li>
    </ul>

    <h2>Step 4: Collect the right information on every call</h2>
    <p>Whatever answers the phone, make sure these details are captured so a technician can decide quickly:</p>
    <ul>
      <li>Name, callback number and address.</li>
      <li>Equipment type: furnace, boiler, heat pump, air conditioner.</li>
      <li>What’s happening, and when it started.</li>
      <li>Whether anyone vulnerable is in the home.</li>
      <li>Whether they’re an existing customer or under a maintenance plan.</li>
    </ul>

    <h2>Step 5: Plan for seasonal surges</h2>
    <p>The first cold snap of the season can bring a flood of calls. Plan ahead: make sure your answering coverage can handle volume, and if you use an AI receptionist with a minute allowance, size it for your busiest months. With Recepta, eligible unused minutes roll into the next paid period, capped at one monthly allowance.</p>

    <h2>How Recepta fits</h2>
    <p>Recepta lets you set AI answering hours separately from business hours — for example, answering only nights and weekends. We configure your triage wording, intake questions and any transfers, and Recepta Pro captures appointment requests for non-urgent work so the morning starts with an organised list. Learn more about <a href="/industries/hvac">Recepta for HVAC companies</a>.</p>
  </>
}
