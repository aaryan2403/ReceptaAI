import type { ArticleMeta } from './types'

export const meta: ArticleMeta = {
  slug: 'ai-receptionist-cost-canada',
  title: 'How much does an AI receptionist cost in Canada?',
  seoTitle: 'How Much Does an AI Receptionist Cost in Canada? | Recepta',
  description: 'What goes into AI receptionist pricing in Canada: base fees, per-minute charges, extras and hidden costs — plus how to estimate your own monthly total in CAD.',
  excerpt: 'The pieces that make up AI receptionist pricing, the hidden costs to watch for, and a simple way to estimate your own monthly total in Canadian dollars.',
  category: 'Pricing',
  published: '2026-12-09',
  updated: '2026-12-09',
  readingMinutes: 6,
  related: ['ai-receptionist-vs-traditional-receptionist', 'what-is-an-ai-receptionist', '24-7-customer-service-small-business'],
  relatedIndustries: ['small-business', 'plumbing'],
}

export default function Body() {
  return <>
    <p>AI receptionist pricing can be hard to compare. Some providers advertise a low monthly fee and charge heavily per minute; others bundle minutes but add fees for features. Many quote in U.S. dollars, which changes the real cost for a Canadian business.</p>
    <p>This guide breaks down what you’re actually paying for, so you can estimate a realistic monthly total.</p>

    <h2>The usual pricing components</h2>
    <h3>1. A base or platform fee</h3>
    <p>Most services charge a fixed monthly amount for the platform, a phone number and support. This is the number most often advertised.</p>
    <h3>2. Call minutes</h3>
    <p>The AI’s time on the phone usually costs money, because speech recognition, the AI model and voice synthesis all run for the length of each call. Providers either include a minute bundle or charge per minute. Some charge per call instead.</p>
    <h3>3. Add-ons</h3>
    <p>Extra phone numbers, privacy features, integrations and premium voices are common add-ons. Check which features in the marketing material are actually included in the plan you’re considering.</p>
    <h3>4. Setup</h3>
    <p>Some providers charge a one-time onboarding fee; others include setup. Self-serve tools may have no setup fee but expect you to do the configuration yourself.</p>

    <h2>Costs that are easy to miss</h2>
    <ul>
      <li><strong>Currency.</strong> A price in U.S. dollars will cost more in Canadian dollars and changes with the exchange rate.</li>
      <li><strong>Overage charges.</strong> Find out what happens when you exceed your minutes. Some services keep answering and bill the extra usage later.</li>
      <li><strong>Carrier charges.</strong> Forwarding calls from your existing number can involve charges from your phone provider.</li>
      <li><strong>Your time.</strong> A self-serve product is only cheap if you have the time to configure, test and maintain it.</li>
      <li><strong>Taxes.</strong> Confirm whether prices include GST/HST or applicable provincial taxes.</li>
    </ul>

    <h2>How to estimate your monthly minutes</h2>
    <p>You can estimate minutes from your own call history. Look at a typical month on your phone bill or call log:</p>
    <ol>
      <li>Count the calls you’d want the AI to answer (all calls, or just after-hours and missed calls).</li>
      <li>Estimate the average call length. Routine enquiries are often short; detailed intake takes longer.</li>
      <li>Multiply calls by average length, then add a buffer for busy seasons.</li>
    </ol>
    <div className="articleCallout"><strong>Illustrative example (not a quote):</strong> a business that wants the AI to answer 150 calls a month at an average of 3 minutes needs about 450 minutes. Adding a 20% buffer for busier weeks gives roughly 540 minutes.</div>

    <h2>Recepta’s pricing, in Canadian dollars</h2>
    <p>We publish our pricing so you can compare directly. All amounts are in CAD, before applicable taxes:</p>
    <div className="articleTableWrap"><table>
      <thead><tr><th>Item</th><th>Price</th></tr></thead>
      <tbody>
        <tr><td>Recepta Standard base fee</td><td>C$199/month</td></tr>
        <tr><td>Recepta Pro base fee (adds appointment request intake)</td><td>C$299/month</td></tr>
        <tr><td>Purchased call minutes</td><td>Your chosen monthly allowance × the selected AI model’s per-minute rate</td></tr>
        <tr><td>PII redaction (optional)</td><td>C$0.014 per purchased minute</td></tr>
        <tr><td>Safety Guardrails (optional)</td><td>C$0.007 per purchased minute</td></tr>
        <tr><td>Additional phone numbers</td><td>C$20/month each (one number included)</td></tr>
      </tbody>
    </table></div>
    <p>A few things that make Recepta’s pricing predictable:</p>
    <ul>
      <li><strong>No separate setup charge</strong> in standard subscription checkout. Setup, testing and ongoing support are included in the base fee.</li>
      <li><strong>No surprise overages.</strong> Calls stop at your approved allowance; extra usage isn’t silently billed.</li>
      <li><strong>Rollover.</strong> Eligible unused minutes roll into the next paid period, capped at one monthly allowance.</li>
      <li><strong>Monthly renewal.</strong> Subscriptions renew monthly until cancelled.</li>
    </ul>
    <p>Per-minute model rates come from our current model catalogue. Use the <a href="/pricing">pricing calculator</a> to see a full monthly total for your plan, minutes and extras.</p>

    <h2>Is it worth it?</h2>
    <p>The honest answer depends on what a missed call is worth to your business. If one new customer is worth several hundred dollars, a receptionist that captures a few extra enquiries a month can pay for itself. If you rarely miss calls, it may not. We compare the alternatives in <a href="/blog/ai-receptionist-vs-traditional-receptionist">AI receptionist vs. traditional receptionist</a>.</p>
  </>
}
