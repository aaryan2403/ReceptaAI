import type { ReactElement } from 'react'
import App from '../App.tsx'
import OurProduct from '../pages/OurProduct.tsx'
import Contact from '../pages/Contact.tsx'
import About from '../pages/About.tsx'
import Legal from '../pages/Legal.tsx'
import LandingPage from '../pages/LandingPage.tsx'
import Partners from '../pages/Partners.tsx'
import { landingPages } from '../content/landingPages'

/**
 * Public marketing routes. These are statically prerendered at build time
 * (scripts/prerender.mjs) and hydrated in the browser, so they must render
 * identically on the server and the client.
 */
export const publicRoutes: { path: string; element: ReactElement }[] = [
  { path: '/', element: <App /> },
  { path: '/our-product', element: <OurProduct /> },
  { path: '/contact', element: <Contact /> },
  { path: '/about', element: <About /> },
  { path: '/privacy', element: <Legal page="privacy" /> },
  { path: '/terms', element: <Legal page="terms" /> },
  ...landingPages.map(page => ({ path: page.path, element: <LandingPage key={page.path} path={page.path} /> })),
  { path: '/partners', element: <Partners /> },
]
