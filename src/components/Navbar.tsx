import { useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import { Menu, X } from 'lucide-react'
import { CalendarIcon } from './icons'
import { PUBLIC_EXPERIENCE_ENABLED, PUBLIC_EXPERIENCE_PATH } from '../lib/experience/paths'
import './Marketing.css'

export default function Navbar({ onBook }: { onBook: () => void }) {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  return (
    <header className="nav navMinimal">
      <div className="container navMinimalInner">
        <a className="navBrand" href="/" aria-label="Recepta home">
          <img className="navLogo" src="/brand/recepta-logo.webp" alt="Recepta" width="110" height="26" fetchPriority="high" />
        </a>

        <button className="marketingMenuToggle" type="button" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="public-navigation" onClick={() => setOpen(!open)}>{open ? <X size={22} /> : <Menu size={22} />}</button>
        <div className={`marketingNavGroup ${open ? 'marketingNavGroupOpen' : ''}`} id="public-navigation">
        <nav className="marketingNavLinks" aria-label="Main navigation">
          {/* A full page load: the free demo page needs its own isolation headers for the on-device AI. */}
          {PUBLIC_EXPERIENCE_ENABLED && <a href={PUBLIC_EXPERIENCE_PATH} className={pathname === PUBLIC_EXPERIENCE_PATH ? 'active navExperienceLink' : 'navExperienceLink'} aria-current={pathname === PUBLIC_EXPERIENCE_PATH ? 'page' : undefined}>AI Experience Centre</a>}
          <NavLink to="/our-product" onClick={() => setOpen(false)}>Our Product</NavLink>
          <NavLink to="/industries" onClick={() => setOpen(false)}>Industries</NavLink>
          <NavLink to="/pricing" onClick={() => setOpen(false)}>Pricing</NavLink>
          <NavLink to="/blog" onClick={() => setOpen(false)}>Resources</NavLink>
          <NavLink to="/about" onClick={() => setOpen(false)}>About Us</NavLink>
          <NavLink to="/contact" onClick={() => setOpen(false)}>Contact Us</NavLink>
        </nav>
        <div className="navMinimalActions">
          <a className="btn btnGhost" href="/login" rel="nofollow">
            Customer Login
          </a>

          <button className="btn btnPrimary" type="button" onClick={() => { setOpen(false); onBook() }}>
            <CalendarIcon size={16} />
            Book a Demo
          </button>
        </div>
        </div>
      </div>
    </header>
  )
}
