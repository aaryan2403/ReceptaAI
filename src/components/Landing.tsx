import type { ComponentType } from 'react'
import { useEffect, useState } from 'react'
import { LazyMotion, useReducedMotion } from 'motion/react'
import ContactModal from './ContactModal'
import Hero from './Hero'
import Navbar from './Navbar'
import PublicPricing from './PublicPricing'
import {
  ArrowRightIcon,
  CalendarIcon,
  CheckIcon,
  ExternalLinkIcon,
  FileTextIcon,
  GlobeIcon,
  HomeIcon,
  LayersIcon,
  MessageIcon,
  PhoneIcon,
  RefreshIcon,
  ScaleIcon,
  ShieldIcon,
  ShuffleIcon,
  SparklesIcon,
  SprayIcon,
  StethoscopeIcon,
  ThermometerIcon,
  TrendingUpIcon,
  WrenchIcon,
  ZapIcon,
} from './icons'
import CallStory from './motion/CallStory'
import { AnimatedBackground } from './motion/AnimatedBackground'
import { TransitionPanel } from './motion/TransitionPanel'
import './motion/Motion.css'

// Motion's animation features load after first paint; components render static until then.
const loadMotionFeatures = () => import('./motion/motionFeatures').then((mod) => mod.default)
import { industries as industryPages } from '../content/industries'
import { articles } from '../content/blog'
import { track } from '../lib/analytics'

type IconComponent = ComponentType<{ size?: number; className?: string }>

function FeatureCard({
  title,
  description,
  icon: Icon,
}: {
  title: string
  description: string
  icon: IconComponent
}) {
  return (
    <div className="featureRow">
      <span className="featureRowIcon" aria-hidden="true">
        <Icon size={18} />
      </span>
      <div>
        <h3 className="featureRowTitle">{title}</h3>
        <p className="featureRowDesc">{description}</p>
      </div>
    </div>
  )
}

function WorkCard({
  name,
  category,
  blurb,
  tags,
  domain,
  accent,
}: {
  name: string
  category: string
  blurb: string
  tags: string[]
  domain: string
  accent: string
}) {
  return (
    <article className="workCard">
      <div className="workThumb" style={{ background: accent }}>
        <div className="workChrome" aria-hidden="true">
          <span className="workDot" />
          <span className="workDot" />
          <span className="workDot" />
          <span className="workUrl">
            <GlobeIcon size={12} />
            {domain}
          </span>
        </div>
        <div className="workMark" aria-hidden="true">
          {name.charAt(0)}
        </div>
      </div>

      <div className="workBody">
        <div className="workCategory">
          <LayersIcon size={13} />
          {category}
        </div>
        <h3 className="workName">{name}</h3>
        <p className="workBlurb">{blurb}</p>
        <div className="workTags">
          {tags.map((tag) => (
            <span key={tag} className="workTag">
              {tag}
            </span>
          ))}
        </div>
        <a className="workLink" href={`https://${domain}`} target="_blank" rel="noreferrer">
          Visit site
          <ExternalLinkIcon size={14} />
        </a>
      </div>
    </article>
  )
}

export default function Landing() {
  const pricingPlans = [
    {
      name: 'Recepta Pro',
      monthly: 'C$299/month base fee',
      summary: [
        'Appointment request intake + full call handling',
        'Employee availability schedules',
        '24/7 availability',
        '+C$20/month per additional number',
      ],
      details: [
        'Appointment request intake + full call information handling',
        'Employee availability schedules',
        'Ongoing maintenance and support included',
        '24/7 availability',
        'Callback requests for calls the AI cannot accept',
        'Additional phone number integration: C$20/month per number',
        'Perfect for: Service-oriented businesses managing calls and schedules',
      ],
    },
    {
      name: 'Recepta Standard',
      monthly: 'C$199/month base fee',
      summary: [
        'Call handling and information calls',
        'Employee availability schedules',
        '24/7 availability',
        '+C$20/month per additional number',
      ],
      details: [
        'Handles information and general calls',
        'Employee availability schedules',
        'Ongoing maintenance and support included',
        '24/7 availability',
        'Callback requests for calls the AI cannot accept',
        'Additional phone number integration: C$20/month per number',
        'Perfect for: Businesses that want around-the-clock call coverage without booking',
      ],
    },
  ]

  const industries = [
    {
      name: 'Plumbing',
      icon: WrenchIcon as IconComponent,
      bestFor: 'Emergency + residential calls',
      typicalLift: 'Capture service enquiries',
    },
    {
      name: 'Dental',
      icon: StethoscopeIcon as IconComponent,
      bestFor: 'High-volume appointment desks',
      typicalLift: 'Collect appointment preferences',
    },
    {
      name: 'Real estate',
      icon: HomeIcon as IconComponent,
      bestFor: 'Inbound buyer + seller inquiries',
      typicalLift: 'Answer property questions',
    },
    {
      name: 'Legal',
      icon: ScaleIcon as IconComponent,
      bestFor: 'Intake-heavy practice teams',
      typicalLift: 'Capture consultation requests',
    },
    {
      name: 'Cleaning',
      icon: SprayIcon as IconComponent,
      bestFor: 'Recurring service bookings',
      typicalLift: 'Collect cleaning enquiries',
    },
    {
      name: 'HVAC',
      icon: ThermometerIcon as IconComponent,
      bestFor: 'Urgent service coordination',
      typicalLift: 'Capture urgent service details',
    },
  ]

  const work = [
    {
      name: 'Shivora',
      category: 'Brand + commerce',
      blurb:
        'An example of our website work: a jewellery storefront with product browsing and checkout.',
      tags: ['Web design', 'E-commerce'],
      domain: 'myshivora.com',
      accent: 'linear-gradient(135deg, rgba(0, 200, 83, 0.28), rgba(0, 120, 60, 0.10))',
    },
  ]
  const [activeIndustry, setActiveIndustry] = useState(0)
  const [openPlan, setOpenPlan] = useState<number | null>(null)
  const [showContact, setShowContactState] = useState(false)
  const setShowContact = (open: boolean) => { if (open) track('demo_request_open', { location: 'homepage' }); setShowContactState(open) }

  // Rotates through industries until the visitor interacts with the panel (or asks for less motion).
  const [industryPaused, setIndustryPaused] = useState(false)
  const reduceMotion = useReducedMotion()
  useEffect(() => {
    if (industryPaused || reduceMotion) return
    const interval = window.setInterval(() => {
      setActiveIndustry((current) => (current + 1) % industries.length)
    }, 5000)

    return () => window.clearInterval(interval)
  }, [industries.length, industryPaused, reduceMotion])

  return (
    <LazyMotion features={loadMotionFeatures} strict>
      <Navbar onBook={() => setShowContact(true)} />
      <main>
        <Hero onBook={() => setShowContact(true)} />

        <section className="section" id="product">
          <div className="container">
            <div className="sectionHeader">
              <div className="eyebrow">
                <SparklesIcon size={14} />
                Product
              </div>
              <h2 className="sectionTitle">Everything you need to turn missed calls into captured opportunities.</h2>
              <p className="sectionSubtitle">
                Designed for precision, reliability, and real business impact, so every caller feels heard, and every
                interaction drives value.
              </p>
            </div>

            <div className="featureList">
              <FeatureCard
                icon={PhoneIcon}
                title="Intelligent call handling"
                description="Clear, structured conversations that answer questions, qualify leads, and guide callers smoothly without confusion."
              />
              <FeatureCard
                icon={CalendarIcon}
                title="Appointment requests, ready for follow-up"
                description="Capture the caller’s details and preferred date and time. Your business follows up to confirm availability and the appointment."
              />
              <FeatureCard
                icon={SparklesIcon}
                title="On-brand communication, every time"
                description="Your tone. Your messaging. Your process. Delivered consistently across every call."
              />
              <FeatureCard
                icon={ShuffleIcon}
                title="A clear callback queue"
                description="Calls the AI cannot accept create callback requests when caller details are available. Your team can track each follow-up through to resolution."
              />
              <FeatureCard
                icon={MessageIcon}
                title="Details for owner follow-up"
                description="Review captured enquiries and appointment requests so your team can follow up with callers and confirm the next step."
              />
              <FeatureCard
                icon={FileTextIcon}
                title="Actionable call summaries"
                description="Clean, structured notes with intent, key details, and next steps, ready for your CRM or internal team."
              />
              <FeatureCard
                icon={ShieldIcon}
                title="Scalable phone coverage"
                description="Multiple numbers, 24/7 availability, and configurable business-hour logic to match your operations."
              />
              <FeatureCard
                icon={RefreshIcon}
                title="Continuous refinement"
                description="Ongoing revision rounds to adapt scripts, flows, and automation as your business evolves."
              />
            </div>

            <div className="sectionOutro">
              <p className="sectionOutroLine">
                <ZapIcon size={15} className="outroIcon" />
                Built to remove friction.
              </p>
              <p className="sectionOutroLine">
                <TrendingUpIcon size={15} className="outroIcon" />
                Built to increase conversions.
              </p>
              <p className="sectionOutroLine">
                <ShieldIcon size={15} className="outroIcon" />
                Built to capture enquiries for follow-up.
              </p>
            </div>

            <div className="sectionCtaRow">
              <button className="btn btnPrimary btnLg" type="button" onClick={() => setShowContact(true)}>
                <CalendarIcon size={18} />
                Book a Demo
              </button>
              <a className="btn btnOutline btnLg" href="#industries">
                Explore industries
                <ArrowRightIcon size={18} />
              </a>
            </div>
          </div>
        </section>

        <CallStory />

        <section className="section" id="industries">
          <div className="container">
            <div className="split">
              <div>
                <div className="eyebrow">
                  <LayersIcon size={14} />
                  Industries
                </div>
                <h2 className="sectionTitle">Fits your industry, without feeling generic.</h2>
                <p className="sectionSubtitle">
                  From home services to clinics, Recepta keeps calls structured, calm, and conversion-first.
                </p>

                <ul className="checkList">
                  <li>
                    <CheckIcon size={16} className="checkListIcon" />
                    Scripts tuned to how your callers actually ask for things
                  </li>
                  <li>
                    <CheckIcon size={16} className="checkListIcon" />
                    Escalation rules for emergencies and high-value leads
                  </li>
                  <li>
                    <CheckIcon size={16} className="checkListIcon" />
                    Appointment preferences captured for your team to confirm
                  </li>
                </ul>

                <nav className="industryLinkList" aria-label="Industry pages">
                  {industryPages.map((industry) => (
                    <a key={industry.slug} href={`/industries/${industry.slug}`}>
                      {industry.name}
                      <ArrowRightIcon size={13} />
                    </a>
                  ))}
                </nav>
              </div>

              <div className="panel industryPanel" onPointerEnter={() => setIndustryPaused(true)} onFocus={() => setIndustryPaused(true)}>
                <TransitionPanel activeIndex={activeIndustry} className="industryPanelBody">
                  {industries.map((industry) => (
                    <div key={industry.name}>
                      <div className="panelHead">
                        <span className="panelHeadIcon">
                          <industry.icon size={18} />
                        </span>
                        <span className="panelHeadName">{industry.name}</span>
                      </div>

                      <div className="panelRow">
                        <div className="panelItem">
                          <div className="panelLabel">
                            <ShieldIcon size={12} />
                            Best for
                          </div>
                          <div className="panelValue">{industry.bestFor}</div>
                        </div>
                        <div className="panelItem">
                          <div className="panelLabel">
                            <TrendingUpIcon size={12} />
                            Example use
                          </div>
                          <div className="panelValue">{industry.typicalLift}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </TransitionPanel>

                <div className="chipGrid" role="group" aria-label="Choose an industry">
                  <AnimatedBackground
                    value={industries[activeIndustry].name}
                    onValueChange={(name) => { setIndustryPaused(true); setActiveIndustry(industries.findIndex((item) => item.name === name)) }}
                  >
                    {industries.map((industry, index) => (
                      <button
                        key={industry.name}
                        data-id={industry.name}
                        type="button"
                        className={`chip ${index === activeIndustry ? 'chipActive' : ''}`}
                        aria-pressed={index === activeIndustry}
                      >
                        <industry.icon size={13} />
                        {industry.name}
                      </button>
                    ))}
                  </AnimatedBackground>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ===== WORK / PORTFOLIO ===== */}
        <section className="section" id="work">
          <div className="container">
            <div className="sectionHeader">
              <div className="eyebrow">
                <GlobeIcon size={14} />
                Selected work
              </div>
              <h2 className="sectionTitle">An example of our website work.</h2>
              <p className="sectionSubtitle">
                Website projects are scoped and quoted separately from the receptionist subscription.
              </p>
            </div>

            <div className="workGrid">
              {work.map((project) => (
                <WorkCard key={project.name} {...project} />
              ))}
            </div>

            <div className="sectionCtaRow">
              <button className="btn btnPrimary btnLg" type="button" onClick={() => setShowContact(true)}>
                <CalendarIcon size={18} />
                Book a Demo
              </button>
              <a className="btn btnOutline btnLg" href="/pricing">
                See pricing
                <ArrowRightIcon size={18} />
              </a>
            </div>
          </div>
        </section>

        <section className="section" id="pricing">
          <div className="container">
            <div className="sectionHeader">
              <div className="eyebrow">
                <ZapIcon size={14} />
                Pricing
              </div>
              <h2 className="sectionTitle">Base service fee + your chosen call minutes.</h2>
              <p className="sectionSubtitle">All prices in Canadian dollars. See the complete monthly cost, including optional extras, below.</p>
            </div>

            <div className="pricingGrid">
              {pricingPlans.map((plan, index) => (
                <div key={plan.name} className="pricingCard">
                  <div className="pricingHead">
                    <span className="pricingIcon">
                      {index === 0 ? <CalendarIcon size={18} /> : <PhoneIcon size={18} />}
                    </span>
                    <div className="pricingName">{plan.name}</div>
                  </div>
                  <div className="pricingPrice">{plan.monthly}</div>
                  <p className="pricingCostNote">Call minutes and selected extras are additional.</p>
                  <div className="pricingDesc">{plan.summary[0]}</div>
                  <ul className="pricingBullets">
                    {plan.summary.slice(0, 3).map((point) => (
                      <li key={point}>
                        <CheckIcon size={15} className="pricingBulletIcon" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                  <button className="btn btnOutline btnLg" type="button" onClick={() => setOpenPlan(index)}>
                    <FileTextIcon size={17} />
                    View details
                  </button>
                  <button className="btn btnPrimary btnLg" type="button" onClick={() => setShowContact(true)}>
                    <CalendarIcon size={17} />
                    Book a Demo
                  </button>
                </div>
              ))}
            </div>
            <p className="sectionSubtitle" style={{ marginTop: '24px', textAlign: 'center' }}>
              One phone number included. Add up to 20 additional numbers for C$20/month each, subject to availability.
            </p>
            <PublicPricing />
          </div>
        </section>

        <section className="section" id="canada">
          <div className="container">
            <div className="sectionHeader">
              <div className="eyebrow">
                <GlobeIcon size={14} />
                Built in Toronto. Serving Canada.
              </div>
              <h2 className="sectionTitle">A Canadian AI receptionist, priced in Canadian dollars.</h2>
              <p className="sectionSubtitle">
                Business hours in your time zone, plans in CAD and a setup done with you — from the GTA to the rest of Canada.
              </p>
            </div>
            <div className="featureGrid">
              <a className="featureCard featureLinkCard" href="/ai-receptionist-canada">
                <div className="featureIcon"><GlobeIcon size={20} /></div>
                <div className="featureTitle">AI receptionist in Canada</div>
                <div className="featureDesc">How Recepta works for Canadian businesses, including pricing and privacy.</div>
              </a>
              <a className="featureCard featureLinkCard" href="/ai-receptionist-toronto">
                <div className="featureIcon"><HomeIcon size={20} /></div>
                <div className="featureTitle">Toronto &amp; the GTA</div>
                <div className="featureDesc">Service areas, local support and how GTA businesses use Recepta.</div>
              </a>
              {articles.slice(0, 4).map((article) => (
                <a key={article.meta.slug} className="featureCard featureLinkCard" href={`/blog/${article.meta.slug}`}>
                  <div className="featureIcon"><FileTextIcon size={20} /></div>
                  <div className="featureTitle">{article.meta.title}</div>
                  <div className="featureDesc">{article.meta.excerpt}</div>
                </a>
              ))}
            </div>
            <div className="sectionCtaRow">
              <a className="btn btnOutline btnLg" href="/blog">
                Browse all resources
                <ArrowRightIcon size={18} />
              </a>
            </div>
          </div>
        </section>

        {/* ===== BOOK APPOINTMENT ===== */}
        <section className="section" id="book">
          <div className="container">
            <div className="bookCard">
              <div className="bookIcon">
                <CalendarIcon size={26} />
              </div>
              <h2 className="sectionTitle">Book a demo with us.</h2>
              <p className="sectionSubtitle">
                Thirty minutes. We map your call flow, show you the agent handling a real scenario from your industry,
                and tell you exactly what setup would look like.
              </p>

              <div className="bookPoints">
                <div className="bookPoint">
                  <CheckIcon size={16} className="proofIcon" />
                  <span>30 minutes, no prep needed</span>
                </div>
                <div className="bookPoint">
                  <CheckIcon size={16} className="proofIcon" />
                  <span>Live agent walkthrough</span>
                </div>
                <div className="bookPoint">
                  <CheckIcon size={16} className="proofIcon" />
                  <span>Written setup plan afterwards</span>
                </div>
              </div>

              <div className="sectionCtaRow">
                <button className="btn btnPrimary btnLg" type="button" onClick={() => setShowContact(true)}>
                  <CalendarIcon size={18} />
                  Book a Demo
                </button>
              </div>
            </div>
          </div>
        </section>

        {showContact && <ContactModal onClose={() => setShowContact(false)} />}

        {openPlan !== null && (
          <div className="modalOverlay" role="dialog" aria-modal="true" aria-label={`${pricingPlans[openPlan].name} details`}>
            <div className="modalCard">
              <div className="modalHeader">
                <div>
                  <div className="pricingName">{pricingPlans[openPlan].name}</div>
                  <div className="pricingPrice">{pricingPlans[openPlan].monthly}</div>
                  <p className="pricingCostNote">Plus purchased minutes and selected extras. Use the cost calculator for the full total.</p>
                </div>
                <button className="modalClose" type="button" onClick={() => setOpenPlan(null)} aria-label="Close">
                  ×
                </button>
              </div>
              <ul className="modalList">
                {pricingPlans[openPlan].details.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <div className="modalActions">
                <button className="btn btnOutline btnLg" type="button" onClick={() => setOpenPlan(null)}>
                  Close
                </button>
                <button
                  className="btn btnPrimary btnLg"
                  type="button"
                  onClick={() => {
                    setOpenPlan(null)
                    setShowContact(true)
                  }}
                >
                  <CalendarIcon size={17} />
                  Book a Demo
                </button>
              </div>
            </div>
          </div>
        )}

        <footer className="footer" id="company">
          <div className="container footerInner">
            <img className="footerLogo" src="/brand/recepta-logo.webp" alt="Recepta" width="140" height="33" loading="lazy" decoding="async" />

            <nav className="footerLinks" aria-label="Footer">
              <a className="footerLink" href="/our-product">
                <SparklesIcon size={14} />
                Product
              </a>
              <a className="footerLink" href="/industries">
                <LayersIcon size={14} />
                Industries
              </a>
              <a className="footerLink" href="/ai-receptionist-canada">
                <GlobeIcon size={14} />
                Canada
              </a>
              <a className="footerLink" href="/blog">
                <FileTextIcon size={14} />
                Resources
              </a>
              <a className="footerLink" href="#work">
                <GlobeIcon size={14} />
                Our work
              </a>
              <a className="footerLink" href="/pricing">
                <ZapIcon size={14} />
                Pricing
              </a>
              <button className="footerLink" type="button" onClick={() => setShowContact(true)}>
                <CalendarIcon size={14} />
                Book a Demo
              </button>
              <a className="footerLink" href="/privacy">Privacy</a>
              <a className="footerLink" href="/terms">Terms</a>
              <a className="footerLink" href="/about">About Us</a>
              <a className="footerLink" href="/contact">Contact Us</a>
            </nav>

            <div className="footerText" suppressHydrationWarning>© {new Date().getFullYear()} Recepta. Less hassle, more hustle.</div>
          </div>
        </footer>
      </main>
    </LazyMotion>
  )
}
