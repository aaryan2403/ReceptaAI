// Public marketing routes, shared by the browser entry (main.tsx) and the build-time prerenderer
// (entry-server.tsx). Keep these imports free of Supabase and other private-app code so the
// marketing pages stay small and can render on the server.
import { Navigate, Route } from 'react-router'
import App from '../App'
import OurProduct from '../pages/OurProduct'
import Contact from '../pages/Contact'
import About from '../pages/About'
import Legal from '../pages/Legal'
import Pricing from '../pages/Pricing'
import Industries from '../pages/Industries'
import IndustryPage from '../pages/IndustryPage'
import LocationPage from '../pages/LocationPage'
import Blog from '../pages/Blog'
import BlogPost from '../pages/BlogPost'
import NotFound from '../pages/NotFound'

export const publicRoutes = [
  <Route key="home" path="/" element={<App />} />,
  <Route key="product" path="/our-product" element={<OurProduct />} />,
  <Route key="product-alias" path="/product" element={<Navigate to="/our-product" replace />} />,
  <Route key="pricing" path="/pricing" element={<Pricing />} />,
  <Route key="industries" path="/industries" element={<Industries />} />,
  <Route key="industry" path="/industries/:slug" element={<IndustryPage />} />,
  <Route key="canada" path="/ai-receptionist-canada" element={<LocationPage slug="canada" />} />,
  <Route key="toronto" path="/ai-receptionist-toronto" element={<LocationPage slug="toronto" />} />,
  <Route key="blog" path="/blog" element={<Blog />} />,
  <Route key="blog-post" path="/blog/:slug" element={<BlogPost />} />,
  <Route key="contact" path="/contact" element={<Contact />} />,
  <Route key="about" path="/about" element={<About />} />,
  <Route key="privacy" path="/privacy" element={<Legal page="privacy" />} />,
  <Route key="terms" path="/terms" element={<Legal page="terms" />} />,
]

export const notFoundRoute = <Route key="not-found" path="*" element={<NotFound />} />
