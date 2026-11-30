import { ArrowRight } from 'lucide-react'
import MarketingLayout from '../components/MarketingLayout'
import { LANDING_PAGES } from '../seo/site'

export default function NotFound() {
  return <MarketingLayout>
    <section className="marketingContainer marketingProductHero landingHero">
      <div className="marketingEyebrow">404 · PAGE NOT FOUND</div>
      <h1>This line’s<br /><span>not connected.</span></h1>
      <p>The page you were looking for doesn’t exist or has moved. Here are some good places to start.</p>
      <div className="marketingHeroActions"><a className="marketingButton" href="/">Go to the homepage <ArrowRight size={18} /></a><a className="marketingTextLink" href="/our-product">See Our Product <ArrowRight size={16} /></a></div>
    </section>
    <section className="marketingContainer landingRelated" aria-labelledby="not-found-links">
      <h2 id="not-found-links" className="marketingEyebrow">Popular pages</h2>
      <ul>{[{ path: '/our-product#plans', label: 'Plans & pricing', title: 'Compare Standard and Pro' }, ...LANDING_PAGES.slice(0, 4), { path: '/contact', label: 'Contact Us', title: 'Book a discovery call' }].map(page => <li key={page.path}><a href={page.path}><strong>{page.label}</strong><span>{page.title.split(' | ')[0]}</span><ArrowRight size={16} /></a></li>)}</ul>
    </section>
  </MarketingLayout>
}
