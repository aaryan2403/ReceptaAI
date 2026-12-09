import { ArrowUpRight } from 'lucide-react'
import MarketingLayout from '../components/MarketingLayout'
import { notFoundMeta } from '../seo/routes'

export default function NotFound() {
  return <MarketingLayout meta={notFoundMeta}>
    <section className="marketingContainer marketingProductHero seoHero seoNotFound">
      <div className="marketingEyebrow">ERROR 404</div>
      <h1>This page<br /><span>couldn’t be found.</span></h1>
      <p>The link may be out of date, or the page may have moved. These pages are a good place to continue:</p>
      <ul className="seoNotFoundLinks">
        <li><a href="/">Recepta home <ArrowUpRight size={14} /></a></li>
        <li><a href="/our-product">Our Product <ArrowUpRight size={14} /></a></li>
        <li><a href="/pricing">Pricing <ArrowUpRight size={14} /></a></li>
        <li><a href="/industries">Industries <ArrowUpRight size={14} /></a></li>
        <li><a href="/blog">Resources <ArrowUpRight size={14} /></a></li>
        <li><a href="/contact">Contact Us <ArrowUpRight size={14} /></a></li>
      </ul>
    </section>
  </MarketingLayout>
}
