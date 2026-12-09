import { useParams } from 'react-router'
import { AlertCircle, AudioLines, Check, ClipboardList, PhoneIncoming } from 'lucide-react'
import MarketingLayout, { MarketingCTA } from '../components/MarketingLayout'
import { FaqList, HeroActions, LinkCards, PlanCards } from '../components/SeoBlocks'
import { industryBySlug } from '../content/industries'
import { articleBySlug } from '../content/blog'
import NotFound from './NotFound'

export default function IndustryPage() {
  const { slug = '' } = useParams()
  const industry = industryBySlug(slug)
  if (!industry) return <NotFound />
  const related = [
    ...industry.relatedIndustries.map(relatedSlug => industryBySlug(relatedSlug)).filter(item => item !== undefined).map(item => ({ href: `/industries/${item.slug}`, title: `Recepta for ${item.name.toLowerCase()}`, text: item.description })),
    ...industry.relatedArticles.map(articleSlug => articleBySlug(articleSlug)).filter(item => item !== undefined).map(item => ({ href: `/blog/${item.meta.slug}`, title: item.meta.title, text: item.meta.excerpt })),
  ]

  return <MarketingLayout showBreadcrumbs>
    <section className="marketingContainer marketingProductHero seoHero">
      <div className="marketingEyebrow"><span className="marketingPulse" /> {industry.eyebrow}</div>
      <h1>{industry.h1}<br /><span>{industry.h1Accent}</span></h1>
      <p>{industry.intro}</p>
      <HeroActions location={`industry_${industry.slug}`} />
      <div className="marketingHeroNotes"><span><Check size={14} /> Set up for you</span><span><Check size={14} /> Priced in CAD</span><span><Check size={14} /> Built in Toronto</span></div>
    </section>

    <section className="marketingContainer marketingSection" id="challenges">
      <div className="marketingSectionHead"><span className="marketingEyebrow">THE CHALLENGE</span><h2>{industry.problemsHeading}</h2></div>
      <div className="marketingCapabilities seoTwoCol">{industry.problems.map(problem => <article key={problem.title}><AlertCircle size={22} strokeWidth={1.5} /><h3>{problem.title}</h3><p>{problem.text}</p></article>)}</div>
    </section>

    <section className="marketingFeatureBand"><div className="marketingContainer marketingSection" id="how-recepta-helps">
      <div className="marketingSectionHead"><span className="marketingEyebrow">THE RECEPTA APPROACH</span><h2>{industry.solutionsHeading}</h2></div>
      <div className="marketingCapabilities seoTwoCol">{industry.solutions.map(solution => <article key={solution.title}><AudioLines size={22} strokeWidth={1.5} /><h3>{solution.title}</h3><p>{solution.text}</p></article>)}</div>
    </div></section>

    <section className="marketingContainer marketingSection" id="example-calls">
      <div className="marketingSectionHead"><span className="marketingEyebrow">EXAMPLE CALLS</span><h2>What a call<br /><span>could look like.</span></h2><p>Illustrative scenarios. Your receptionist follows the information and instructions we configure with you.</p></div>
      <div className="seoScenarioGrid">{industry.scenarios.map(scenario => <article key={scenario.title} className="seoScenario">
        <h3><PhoneIncoming size={18} /> {scenario.title}</h3>
        <dl><dt>Caller</dt><dd>{scenario.caller}</dd><dt>Recepta</dt><dd>{scenario.recepta}</dd><dt>Your team gets</dt><dd>{scenario.team}</dd></dl>
      </article>)}</div>
    </section>

    <section className="marketingContainer marketingSection marketingLinesSection" id="features">
      <div><span className="marketingEyebrow">FEATURES & BENEFITS</span><h2>What’s included<br /><span>for {industry.shortName.toLowerCase()} teams.</span></h2><ul className="marketingCheckList">{industry.checklist.map(item => <li key={item}><Check />{item}</li>)}</ul></div>
      <div className="seoPlanNote"><ClipboardList size={22} /><h3>Our recommendation: Recepta {industry.recommendedPlan}</h3><p>{industry.planReason}</p><a className="marketingTextLink" href="/pricing">Compare plans and calculate your monthly cost</a></div>
    </section>

    <section className="marketingContainer marketingSection" id="pricing">
      <div className="marketingSectionHead"><span className="marketingEyebrow">PRICING IN CANADIAN DOLLARS</span><h2>Two plans.<br /><span>No hidden setup fee.</span></h2><p>Base fees include setup, ongoing support, one phone number and your dashboard. Call minutes are purchased at your chosen AI model’s rate, and optional extras are clearly priced.</p></div>
      <PlanCards highlight={industry.recommendedPlan} location={`industry_${industry.slug}`} />
    </section>

    <FaqList faqs={industry.faqs} />
    <LinkCards eyebrow="KEEP EXPLORING" heading="Related industries" accent="and guides." links={related} />
    <MarketingCTA label={`Let’s set up your ${industry.shortName.toLowerCase()} receptionist.`} />
  </MarketingLayout>
}
