import type { ArticleMeta } from './types'

export const meta: ArticleMeta = {
  slug: 'how-ai-appointment-booking-works',
  title: 'How AI appointment booking works by phone',
  seoTitle: 'How AI Appointment Booking Works by Phone | Recepta',
  description: 'How AI phone assistants take appointment requests, the difference between direct booking and request intake, and how to choose the right workflow.',
  excerpt: 'Direct calendar booking versus request intake: how AI phone assistants handle appointments, and which approach suits your business.',
  category: 'Guides',
  published: '2026-12-09',
  updated: '2026-12-09',
  readingMinutes: 6,
  related: ['what-is-an-ai-receptionist', 'hvac-after-hours-calls', '24-7-customer-service-small-business'],
  relatedIndustries: ['appointment-based-businesses', 'hvac'],
}

export default function Body() {
  return <>
    <p>“AI appointment booking” can mean two quite different things. Understanding the difference will help you pick a tool that suits how your business actually schedules work.</p>

    <h2>Two approaches</h2>
    <h3>Direct booking</h3>
    <p>The AI connects to a calendar, checks open slots in real time and books the caller into one. The appointment is confirmed during the call.</p>
    <p><strong>Works well when:</strong> appointments are a fixed length, the calendar is always accurate, and anyone can take any slot — for example, a single practitioner with standard 30-minute visits.</p>
    <p><strong>Risks:</strong> double bookings if the calendar is out of date, jobs booked without enough travel time, and appointments that need a specific technician or equipment landing in the wrong slot.</p>

    <h3>Request intake</h3>
    <p>The AI collects what the caller needs and when they’d like it, plus any details your team requires. Your team reviews the request and confirms with the customer.</p>
    <p><strong>Works well when:</strong> job length varies, travel matters, specific staff are needed, or you want a person to approve each booking.</p>
    <p><strong>Trade-off:</strong> the caller doesn’t get a confirmed time during the call, so fast follow-up matters.</p>

    <h2>What happens during an appointment call</h2>
    <ol>
      <li><strong>The caller explains what they need.</strong> The AI asks clarifying questions based on your instructions.</li>
      <li><strong>Eligibility checks.</strong> Is the location in your service area? Is it a service you offer?</li>
      <li><strong>Preferences.</strong> The AI asks for preferred dates and times, and may use availability information to guide the caller.</li>
      <li><strong>Required details.</strong> Address, contact number, and any custom fields — such as equipment type or a reference number.</li>
      <li><strong>Recap.</strong> The AI confirms what was captured and explains the next step.</li>
      <li><strong>Hand-off.</strong> The booking or request is saved, and the business is notified.</li>
    </ol>

    <h2>What makes it work well</h2>
    <ul>
      <li><strong>Clear rules.</strong> Tell the AI which services can be requested, how far ahead, and what details are mandatory.</li>
      <li><strong>Honest wording.</strong> Callers should know whether their appointment is confirmed or pending. Ambiguity leads to no-shows and frustration.</li>
      <li><strong>Fast confirmation.</strong> With request intake, confirm quickly — ideally the same day or first thing the next morning.</li>
      <li><strong>Review.</strong> Check captured details before dispatching anyone; AI can mishear an address or a time.</li>
    </ul>

    <h2>How Recepta handles appointments</h2>
    <p>Recepta Pro uses <strong>request intake</strong>. The receptionist captures the caller’s preferred time, the service and your required intake fields, and can use employee availability information during intake. Each request appears in your dashboard alongside the call that created it, and owner emails can include the full appointment details.</p>
    <p>Your team checks the schedule and confirms with the customer. A request does not reserve a calendar slot automatically — a deliberate choice that keeps your team in control of the schedule. See <a href="/industries/appointment-based-businesses">Recepta for appointment-based businesses</a> or compare <a href="/pricing">plans and pricing</a>.</p>
  </>
}
