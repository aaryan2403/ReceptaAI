import { ArrowDown, ArrowUpRight, Check, Code2, Megaphone, MonitorSmartphone, Calculator } from 'lucide-react'
import MarketingLayout from '../components/MarketingLayout'
import { BookDemoLink, Breadcrumb, FaqSection, PricingSection, RelatedLinks } from '../components/LandingBlocks'
import { RECEPTA_EMAIL } from '../lib/publicCompany'

const partnerEmail = `mailto:${RECEPTA_EMAIL}?subject=${encodeURIComponent('Recepta referral partnership')}`

const partnerTypes = [
  { icon: Megaphone, title: 'Marketing and SEO agencies', text: 'Your campaigns make the phone ring. Recepta helps make sure those calls get a helpful answer when your client is busy.' },
  { icon: Code2, title: 'Web designers and developers', text: 'You build the site that sends customers to a phone number. Recepta gives that number a configured, consistent first response.' },
  { icon: MonitorSmartphone, title: 'IT and phone system providers', text: 'Your clients ask how to stop missing calls. Recepta is a managed option that works alongside a dedicated number or supported forwarding.' },
  { icon: Calculator, title: 'Bookkeepers and business advisors', text: 'You see where small businesses lose time. Recepta takes some of the phone load off owners who are out on the job.' },
]

const faqs: [string, string][] = [
  ['What do partners earn for a referral?', 'Referral arrangements are agreed individually and in writing before you refer anyone. We don’t publish a standard commission. Tell us about your clients and how you’d like to work together, and we’ll discuss terms.'],
  ['Do my clients pay more if they come through a partner?', 'Clients see the same published Recepta pricing: a monthly base fee, purchased call minutes at their selected AI model rate, and any extras they choose.'],
  ['Who sets up and supports the receptionist?', 'Recepta does. We run the discovery call, configure the receptionist with your client, test it with real calls and provide ongoing support.'],
  ['Can I resell Recepta under my own brand?', 'We don’t currently advertise a white-label programme. If that’s what you have in mind, contact us to talk it through.'],
  ['What kinds of businesses are the best fit?', 'Recepta focuses on home service businesses such as plumbers, HVAC companies, electricians, contractors and cleaners, and also works for other enquiry- and appointment-driven small businesses.'],
]

export default function Partners() {
  return <MarketingLayout>
    <section className="marketingContainer marketingProductHero landingHero">
      <Breadcrumb label="Agency referral partners" />
      <div className="marketingEyebrow"><span className="marketingPulse" /> Recepta agency referral partnerships</div>
      <h1>Your clients miss calls.<br /><span>We help them answer.</span></h1>
      <p>Recepta partners with agencies, consultants and service providers who work with home service and small businesses. You introduce a client who needs better call coverage. We handle discovery, setup and ongoing support for their AI receptionist.</p>
      <div className="marketingHeroActions"><a className="marketingButton" href={partnerEmail}>Become a partner <ArrowUpRight size={18} /></a><a href="#how-partnerships-work" className="marketingTextLink">How it works <ArrowDown size={16} /></a></div>
      <div className="marketingHeroNotes"><span><Check size={14} /> Terms agreed in writing</span><span><Check size={14} /> Same published client pricing</span><span><Check size={14} /> Recepta handles setup and support</span></div>
    </section>

    <section className="marketingFeatureBand"><div className="marketingContainer marketingSection">
      <div className="marketingSectionHead"><span className="marketingEyebrow">Who we partner with</span><h2>A natural fit for the people<br /><span>small businesses already trust.</span></h2><p>If your clients rely on phone calls for new work, a referral partnership can give them another way to handle the calls they can’t pick up.</p></div>
      <div className="landingUseCases">{partnerTypes.map(item => <article key={item.title}><item.icon size={24} strokeWidth={1.5} aria-hidden="true" /><h3>{item.title}</h3><p>{item.text}</p></article>)}</div>
    </div></section>

    <section className="marketingContainer marketingSection" id="how-partnerships-work">
      <div className="marketingSectionHead"><span className="marketingEyebrow">How partnerships work</span><h2>Simple to start.<br /><span>Clear from day one.</span></h2><p>We keep the process straightforward so you can recommend Recepta with confidence.</p></div>
      <div className="marketingThreeColumns">{[
        ['01', 'Talk to us first', 'Tell us about your agency and the clients you serve. We agree the referral arrangement in writing before any introductions.'],
        ['02', 'Introduce your client', 'With your client’s permission, connect us. We run a discovery call, walk through a live demo and explain the published pricing.'],
        ['03', 'We set up and support', 'Recepta configures the receptionist, connects the line, tests it with real calls and supports your client after launch.'],
      ].map(([number, title, text]) => <article key={number}><span>{number}</span><h3>{title}</h3><p>{text}</p></article>)}</div>
    </section>

    <section className="marketingContainer marketingPromise">
      <div><span className="marketingEyebrow">What we ask of partners</span><h2>Recommend it<br /><span>the way it really is.</span></h2></div>
      <div><p>Trust is what makes a referral worth something. We ask every partner to describe Recepta accurately.</p><ul className="marketingCheckList">
        <li><Check /> Share our published pricing and point clients to the cost calculator for the full monthly amount.</li>
        <li><Check /> Don’t promise a set number of answered calls, appointments, sales or revenue. Our Terms don’t guarantee these.</li>
        <li><Check /> Explain that Pro captures appointment requests for the business to confirm, and doesn’t reserve calendar slots automatically.</li>
        <li><Check /> Get your client’s permission before sharing their contact details with us.</li>
      </ul><a className="marketingTextLink" href="/terms">Read Recepta’s Terms →</a></div>
    </section>

    <PricingSection intro="Your clients pay Recepta’s published prices: a monthly base fee plus purchased minutes and any extras they choose." />
    <FaqSection faqs={faqs} heading={['Partner', 'questions.']} />
    <RelatedLinks paths={['/ai-receptionist-for-plumbers', '/ai-receptionist-for-hvac', '/ai-receptionist-for-contractors']} />
    <section className="marketingContainer marketingClosing"><div><span className="marketingEyebrow">LET’S WORK TOGETHER</span><h2>Start a partnership conversation.</h2><p>Email <a href={partnerEmail}>{RECEPTA_EMAIL}</a> with a little about your agency, or book a call and see the receptionist live.</p></div><BookDemoLink>Book a call</BookDemoLink></section>
  </MarketingLayout>
}
