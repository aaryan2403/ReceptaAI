import { ArrowDown, Check } from 'lucide-react'
import MarketingLayout from '../components/MarketingLayout'
import { BookDemoLink, Breadcrumb, FaqSection, LandingCTA, PricingSection, RelatedLinks } from '../components/LandingBlocks'
import { landingByPath, USE_CASE_NOTE } from '../content/landingPages'
import { metaForPath } from '../seo/site'

export default function LandingPage({ path }: { path: string }) {
  const page = landingByPath(path)
  if (!page) throw new Error(`Missing landing page content for ${path}`)
  const meta = metaForPath(path)
  return <MarketingLayout>
    <section className="marketingContainer marketingProductHero landingHero">
      <Breadcrumb label={meta.label} />
      <div className="marketingEyebrow"><span className="marketingPulse" /> {page.eyebrow}</div>
      <h1>{page.headline[0]}<br /><span>{page.headline[1]}</span></h1>
      <p>{page.intro}</p>
      <div className="marketingHeroActions"><BookDemoLink /><a href="#pricing" className="marketingTextLink">See plans & pricing <ArrowDown size={16} /></a></div>
      <div className="marketingHeroNotes">{page.highlights.map(item => <span key={item}><Check size={14} /> {item}</span>)}</div>
    </section>

    <section className="marketingContainer marketingSection marketingStory">
      <div><span className="marketingEyebrow">{page.problem.eyebrow}</span><h2>{page.problem.heading[0]}<br /><span>{page.problem.heading[1]}</span></h2></div>
      <div><p className="marketingLargeCopy">{page.problem.lead}</p>{page.problem.body.map(text => <p key={text}>{text}</p>)}</div>
    </section>

    <section className="marketingFeatureBand" id="use-cases"><div className="marketingContainer marketingSection">
      <div className="marketingSectionHead"><span className="marketingEyebrow">Use cases</span><h2>{page.useCasesHeading[0]}<br /><span>{page.useCasesHeading[1]}</span></h2><p>{page.useCasesIntro}</p></div>
      <div className="landingUseCases">{page.useCases.map(item => <article key={item.title}>
        <item.icon size={24} strokeWidth={1.5} aria-hidden="true" />
        <h3>{item.title}</h3>
        {item.caller && <blockquote>{item.caller}</blockquote>}
        <p>{item.handling}</p>
      </article>)}</div>
      {page.useCases.some(item => item.caller) && <p className="marketingFinePrint landingUseCaseNote">{USE_CASE_NOTE}</p>}
    </div></section>

    <section className="marketingContainer marketingSection" id="how-it-works">
      <div className="marketingSectionHead"><span className="marketingEyebrow">How it works</span><h2>Set up for you.<br /><span>Supported after launch.</span></h2><p>Recepta is a managed service. You don’t need to build or maintain an AI agent yourself.</p></div>
      <div className="marketingThreeColumns">{page.steps.map(([number, title, text]) => <article key={number}><span>{number}</span><h3>{title}</h3><p>{text}</p></article>)}</div>
    </section>

    {page.extra && <section className="marketingContainer marketingPromise">
      <div><span className="marketingEyebrow">{page.extra.eyebrow}</span><h2>{page.extra.heading[0]}<br /><span>{page.extra.heading[1]}</span></h2></div>
      <div><p>{page.extra.body}</p><ul className="marketingCheckList">{page.extra.bullets.map(item => <li key={item}><Check />{item}</li>)}</ul>{page.extra.link && <a className="marketingTextLink" href={page.extra.link.href}>{page.extra.link.label} →</a>}</div>
    </section>}

    <PricingSection intro={page.planFit} />
    <FaqSection faqs={page.faqs} />
    <RelatedLinks paths={page.related} />
    <LandingCTA label={page.closing} />
  </MarketingLayout>
}
