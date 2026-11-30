# Recepta SEO audit and implementation report

Date: 30 November 2026 · Scope: public marketing site at https://recepta.ca (Vite + React SPA on Netlify)

> The live site could not be fetched from the build environment (network policy), so the audit was done on the
> source code that produces production, then verified with a local Netlify-equivalent server and headless Chrome.
> After deploying, re-check the live site with the steps in "Post-deploy checklist".

## 1. Audit findings (before)

| # | Area | Finding | Severity |
|---|------|---------|----------|
| 1 | Rendering | Every URL served the same empty `<div id="root">`. Crawlers that don't run JavaScript saw no content, and Google had to render 1.2 MB of JS before seeing any. | Critical |
| 2 | Titles / descriptions | One static title (`Recepta — AI Receptionist`) in the HTML for every page. Home, Legal and Demo never changed it client-side. | High |
| 3 | Soft 404s | `/* /index.html 200` returned HTTP 200 for every unknown URL (e.g. `/anything`, `/sitemap.xml`, `/robots.txt`). | High |
| 4 | Indexing control | No robots.txt and no sitemap.xml. `/dashboard`, `/admin`, `/login`, `/reset-password` and `/demo` (tokenised demo links) had no `noindex`. | High |
| 5 | Canonicals | None. Trailing-slash and query-string variants could be indexed as duplicates. | Medium |
| 6 | Social / structured data | No Open Graph, Twitter Card, Organization or SoftwareApplication markup. | Medium |
| 7 | Performance | Main bundle 1,207 KB (dashboard, admin, Supabase and the animation library loaded on every marketing page). Logo was a 958 KB, 3072 px PNG shown at 36 px tall. The homepage content was only mounted after a 1.6 s preloader. | High |
| 8 | Resilience | Every route imported the Supabase client at start-up, which throws if its env vars are missing, so a config problem would blank the marketing site too. | Medium |
| 9 | Headings | Homepage `<h1>` was just "RECEPTA", with no description of the service. | Low |
| 10 | Content | No pages targeting industry searches (plumbers, HVAC, electricians, contractors, Canada) or partnerships. | High (growth) |
| 11 | Redirects | `/product` → `/our-product` happened only in client JS, so crawlers saw a 200 duplicate. | Low |
| 12 | Mobile | Footer column headings rendered at 34 px on phones because a mobile `h2` rule overrode them. | Low |

No broken internal links were found. All 57 internal links and anchors on the public pages resolve.

## 2. What changed

**Technical SEO**
- **Static prerendering** (`scripts/prerender.mjs`, `src/entry-server.tsx`): all 12 public pages are rendered to HTML at build time and hydrated in the browser. No new dependencies; it uses Vite's built-in SSR build.
- **Single metadata registry** (`src/seo/site.ts`): unique title, meta description, canonical, robots, Open Graph and Twitter tags per page. `RouteHead` keeps them correct during in-app navigation.
- **Structured data (JSON-LD):** `Organization` on every public page; `WebSite` on home; `SoftwareApplication` with Standard and Pro `Offer`s (C$199 / C$299 per month, tax excluded) on home and Our Product; `BreadcrumbList` on subpages. Only facts already published on the site are used: name, Toronto ON, public email, founder, logo, prices. No ratings, reviews or customer counts.
- **sitemap.xml and robots.txt** are generated at build time from the same registry. Deploy previews and branch deploys get `Disallow: /` automatically.
- **Private routes:** `/dashboard*`, `/admin*`, `/login`, `/reset-password` and `/demo` are served from a separate `app.html` shell with `noindex, nofollow` (meta tag and `X-Robots-Tag` header). `/dashboard` and `/admin` are also disallowed in robots.txt.
- **Real 404s:** unknown URLs now return HTTP 404 with a helpful page. `/product` is a server-side 301 to `/our-product`.
- **Netlify `_redirects`** is generated from the registry, so new pages can't be forgotten. `public/_headers` adds long-term caching for fingerprinted assets.

**Performance / Core Web Vitals**
- Private pages and auth wrappers are lazy-loaded; lottie-web loads on demand. Marketing JS dropped from 1,179 KB to 428 KB, or 728 KB on home including the preloader animation.
- Logo resized and palette-compressed: 958 KB → 16 KB, visually identical. `width`/`height` set to prevent layout shift.
- The homepage renders underneath the existing preloader, so the preloader still shows but content is in the HTML and painted immediately.
- Added a square favicon and Apple touch icon cut from the existing logo mark, plus a 1200×630 `og-image.png`.

Measured locally on a throttled mobile profile (4× CPU, 1.6 Mbps, 150 ms RTT, uncompressed):

| Page | LCP before | LCP after | CLS |
|------|-----------|-----------|-----|
| `/` | 10.16 s | 2.50 s | 0 → 0 |
| `/our-product` | 8.08 s | 2.47 s | 0 → 0 |
| `/about` | 8.02 s | 2.32 s | 0 → 0 |
| `/ai-receptionist-for-plumbers` | (soft 404) | 2.37 s | 0 |

**Content:** six new landing pages, each with unique copy, use cases, plan fit, accurate pricing pulled from `netlify/lib/pricing.ts`, FAQs, a "Book a live demo" CTA (opens the existing Cal.com discovery-call booking) and internal links:
- `/ai-receptionist-for-plumbers`
- `/ai-receptionist-for-hvac`
- `/ai-receptionist-for-electricians`
- `/ai-receptionist-for-contractors`
- `/ai-receptionist-canada`
- `/partners` (agency referral partnerships)

They're linked from a new "Industries" footer column on all marketing pages, from a "Recepta for…" row in the homepage Industries section, and from each other.

**Design:** existing marketing classes, colours and type were reused. The homepage hero looks identical; the eyebrow text and brand name now share one `<h1>`.

**Not touched:** billing, authentication logic, Retell, Supabase, appointment scheduling, Netlify functions and database migrations.

## 3. Things for you to review

1. **Partner terms:** no referral programme terms exist in the codebase, so `/partners` says arrangements are agreed individually in writing and publishes no commission. Add real terms when you have them.
2. **Support email:** the public site uses `receptahelp02@gmail.com`, but `src/pages/Agent.tsx` links to `support@recepta.ca`. Pick one. A domain email also looks more trustworthy in search results and structured data.
3. **Example calls** on the landing pages are labelled as illustrative. Check the emergency guidance (transfer, safety instructions) matches how you configure agents.
4. **Social profiles:** if Recepta has LinkedIn, Google Business Profile or similar pages, add them as `sameAs` in `organizationSchema` (`src/seo/site.ts`).
5. **Google Business Profile:** creating one for Toronto is the highest-value free local SEO step not covered by code.

## 4. Submitting the sitemap to Google Search Console

1. Go to https://search.google.com/search-console and sign in with the Google account that should own the site.
2. **Add property → Domain**, enter `recepta.ca`, and add the TXT record Google shows at your DNS provider (wherever recepta.ca's DNS is managed, e.g. Netlify DNS: *Domains → recepta.ca → DNS settings → Add new record → TXT*). Click **Verify**; DNS changes can take a few minutes to an hour. A Domain property covers `www`, `http` and `https` together.
3. After deploying this change, confirm https://recepta.ca/sitemap.xml and https://recepta.ca/robots.txt load in a browser.
4. In Search Console open **Indexing → Sitemaps**, enter `sitemap.xml` and click **Submit**. Status should change to "Success" with 12 discovered pages.
5. Use **URL Inspection** on `https://recepta.ca/` and each new landing page, click **Test live URL** to confirm Google sees the content, then **Request indexing**.
6. Check back after 3–7 days under **Indexing → Pages**. `/dashboard`, `/login` etc. should appear as "Excluded by 'noindex' tag" or "Blocked by robots.txt", which is expected.
7. Optional: do the same in Bing Webmaster Tools (https://www.bing.com/webmasters). It can import the property directly from Google Search Console.

## 5. Post-deploy checklist

- `curl -I https://recepta.ca/does-not-exist` returns `404`.
- `curl -I https://recepta.ca/product` returns `301` to `/our-product`.
- `curl -s https://recepta.ca/ai-receptionist-for-hvac | grep -o '<title>.*</title>'` shows the HVAC title.
- `curl -sI https://recepta.ca/dashboard | grep -i x-robots-tag` shows `noindex`.
- Log in, open Billing and complete a password-reset email flow to confirm private routes behave as before.
- Paste a page URL into https://search.google.com/test/rich-results and https://www.opengraph.xyz to check structured data and social previews.
- Run PageSpeed Insights (https://pagespeed.web.dev) on `/` and one landing page.

## 6. Maintaining it

- **New public page:** add it to `PUBLIC_PAGES` in `src/seo/site.ts` and `publicRoutes` in `src/routes/publicRoutes.tsx`. The sitemap, redirects, canonical and prerendering follow automatically.
- **Price changes:** keep using `netlify/lib/pricing.ts`; landing pages, structured data and descriptions read from it.
- `netlify.toml` pins the build to `npm run build` (publish `dist`), which includes prerendering. If your Netlify UI uses a different publish directory or functions directory, check them before merging.
