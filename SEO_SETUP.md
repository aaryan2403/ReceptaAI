# Recepta — SEO & Organic Search Setup

This document records the SEO work done on `recepta.ca`: what was built, how it works, the manual steps that only the site owner can do, test results, open issues and a 90-day plan.

> **No ranking guarantees.** This work gives Recepta a strong technical and content foundation. Rankings depend on Google and Bing, competition and how the site earns trust over time.

---

## 1. Audit summary (before)

| Area | Finding |
|---|---|
| Framework / hosting | React 19 + Vite 7 single-page app, React Router 8, hosted on Netlify (`receptaai` site, production domain `https://recepta.ca`). Netlify Functions in `netlify/functions`. Supabase auth/data, Stripe billing, Retell voice. |
| Rendering | **Client-side only.** Every URL returned an empty `<div id="root">`. Crawlers had to execute JavaScript to see any content. |
| Metadata | One generic `<title>` and description in `index.html`. Pages changed the title client-side only. No canonical, Open Graph, Twitter Card or structured data. |
| Status codes | `/* /index.html 200`. **Every unknown URL returned HTTP 200** — soft 404s. |
| robots.txt / sitemap | Neither existed. Both URLs returned the SPA with status 200. |
| Private routes | `/dashboard/*` and `/admin/*` are protected by Supabase auth in the client and by authenticated Netlify Functions. They had no `noindex`. |
| Performance | One 1.25 MB JS bundle (331 KB gzipped) on every page, including all dashboard/admin code and Supabase. The homepage showed a 1.6 s loading animation before any content. The logo was a 3072 px, 958 KB PNG. |
| Robustness | The whole site, including marketing pages, crashed with a black screen if the Supabase env vars were missing, because Supabase was imported eagerly. |
| Content | Homepage, Our Product, About, Contact, Privacy and Terms only. No pricing page (pricing lived in a section), no industry, location or blog pages. The homepage `<h1>` was just "RECEPTA". |
| Internal links | Footer links pointed to `#anchors` on the homepage. There were no links between topical pages. |

**Limitation:** this work was done in a sandbox whose network policy blocks `recepta.ca` and `api.indexnow.org`. The live site could not be fetched, so the audit is based on the repository, and all testing used a local production build served with Netlify-equivalent routing (`scripts/serve-dist.mjs`). Please run the post-deploy checks in §10.

---

## 2. What was implemented

### Architecture: build-time prerendering, no framework migration
- `npm run build` now runs: `tsc` → client build → SSR build of `src/entry-server.tsx` → `scripts/prerender.mjs` → `scripts/validate-seo.mjs`.
- Every public marketing page is rendered to static HTML at build time. The HTML contains the real content plus that page's title, description, canonical, robots, Open Graph, Twitter and JSON-LD tags. The browser then **hydrates** the same React components, so behaviour is unchanged.
- Private pages (login, reset password, demo links, dashboard, admin) remain client-only. They are served from a separate `app.html` shell carrying `noindex`. Authentication and Netlify Functions are untouched.
- **Real 404s:** unknown URLs now return HTTP 404 with a helpful prerendered page. `/product` is now a 301 to `/our-product`.
- **Fail-safe:** if the prerender step ever doesn't run, `public/_redirects` still contains the old SPA fallback, so the site behaves exactly as before. The prerender step installs the new rules from `scripts/netlify-redirects.txt`.

### Single source of truth for SEO
- `src/seo/routes.ts` holds the public pages registry (titles, descriptions, breadcrumbs, JSON-LD, sitemap priority/lastmod).
- **Adding a page:** add it to the registry (or add an industry, location or article to `src/content/*`), and add a route in `src/routes/publicRoutes.tsx` if it is a new page type. Prerendering, `sitemap.xml`, IndexNow and validation pick it up automatically.
- `src/seo/head.ts` renders head tags for the server, and applies the same tags on client-side navigation via `useSeo()`.

### Build gate (`scripts/validate-seo.mjs`)
The build **fails** if any public page:
- does not have exactly one `<title>`, meta description, meta robots and `<h1>`;
- has a title outside 15–75 characters or a description outside 70–170 characters;
- has a duplicate title or description;
- has a canonical that is not its own `https://recepta.ca` URL;
- is missing Open Graph or Twitter tags;
- has invalid JSON-LD;
- has a broken internal link;
- is missing from the sitemap, or the sitemap lists a page that doesn't exist.

It also checks robots.txt and that `app.html` is `noindex`.

### Structured data (JSON-LD)
Uses only facts already published on the site.

| Type | Where |
|---|---|
| `Organization` | Every page. Name, URL, logo, email, founder (Aaryan Sanjay, from About), `Toronto, ON, CA` locality (no street address), `areaServed: Canada`, sales contact (email + Cal.com). |
| `WebSite` | Every page. |
| `SoftwareApplication` | Home, Our Product, Pricing. Real CAD offers: C$199 and C$299 monthly base fees, plus feature list. |
| `Service` | Industry and location pages, with `AggregateOffer` C$199–C$299 CAD. |
| `FAQPage` | Our Product, Pricing, each industry page and each location page. The markup matches the visible FAQs. |
| `BreadcrumbList` | All pages except home, with matching visible breadcrumbs on new pages. |
| `BlogPosting` | Each article. |
| `AboutPage`, `ContactPage`, `CollectionPage` | Respective pages. |

**Not added, deliberately:** reviews, ratings, testimonials, customer counts, awards or street addresses. None exist in the codebase. Note: Google only shows FAQ rich results for some government and health sites, and `SoftwareApplication` rich results require ratings, so those markups help understanding rather than producing rich snippets.

### New content (all written from the product as built)
Every page respects the product's actual limits: Pro captures appointment **requests** that the team confirms (no automatic calendar booking), transfers depend on the destination answering, Recepta is not an emergency service, data may be processed outside Canada, and prices are in CAD. No statistics were invented. The cost article uses Recepta's real prices plus a clearly labelled illustrative example.

- **8 industry pages.** Each has its own H1, industry-specific problems, how Recepta helps, three example calls, features, a plan recommendation with reasoning, CAD pricing, 4–5 unique FAQs, related links and a call to action.
- **Industries hub.**
- **Canada page** covering CAD pricing, time zones, Ontario-based support and an upfront note on data processing outside Canada. It also says French call handling should be confirmed before signing up.
- **Toronto/GTA page** covering GTA service-area configuration, local support and seasonal call patterns. No other city pages were created: there wasn't enough unique, truthful content to justify Vancouver/Calgary/Ottawa/Edmonton pages, and thin duplicates would be doorway pages.
- **Dedicated `/pricing` page** with plans, extras, the existing live calculator and pricing FAQs.
- **Blog** (`/blog`) and 7 articles.
- **Not-found page** with links back into the site.

### On-page and internal linking changes to existing pages
- **Homepage:**
  - The keyword-bearing heading is now the `<h1>` ("AI receptionist & phone answering for Canadian businesses"). The big "RECEPTA" wordmark keeps identical styling.
  - The description mentions 24/7, Toronto and CAD.
  - Secondary CTA now goes to "See Pricing".
  - "Book Appointment" buttons were renamed "Book a Demo", because "appointment" read like booking a service.
  - Added industry links and a "Built in Toronto. Serving Canada." section linking to the location pages and articles.
  - Footer links now point to real pages.
- **Navigation:** Our Product · Industries · Pricing · Resources · About Us · Contact Us. Customer Login links are `rel="nofollow"`.
- **Marketing footer:** four columns (Explore, Industries, Let's talk + brand) linking every public page.
- **Our Product:** the industry strip is now crawlable links. FAQ data is shared with its FAQPage schema. Links to `/pricing`.
- **Privacy, Terms:** metadata, footer links, and a privacy-notice paragraph describing the optional consent-based analytics. **Please review that wording.**

### Performance (Core Web Vitals)
| Change | Effect |
|---|---|
| Code splitting | Dashboard, admin, login, demo and the Supabase client are lazy-loaded. Homepage JS went from **1,246 KB (331 KB gzip) → ~515 KB (~156 KB gzip)**. React is in a long-cached vendor chunk. |
| Prerendered HTML | Content is visible before JavaScript runs, which helps LCP. |
| Homepage loader | The 1.6 s loading animation is skipped when the page is prerendered. It still runs in `npm run dev`. `lottie-web` (308 KB) is now loaded on demand. **This is a visible behaviour change; the loader component is untouched and can be re-enabled.** |
| Logo | New `public/brand/recepta-logo.webp` (11 KB) with explicit `width`/`height` to prevent layout shift, used on marketing pages. `public/components/logoR.png` was replaced in place with a 1024 px version (958 KB → 113 KB), which also speeds up dashboard pages. |
| Caching (`public/_headers`) | `/assets/*` immutable for 1 year, and `/brand/*` and `/og/*` cached for 1 week. |
| Fonts | The site already uses system fonts, so there are no web-font requests. |
| Reduced motion | The existing `prefers-reduced-motion` rules still apply to new pages. |

### Social sharing and brand assets
- `public/og/recepta-og.png`: a 1200×630 image built from the Recepta logo and palette.
- `public/favicon.ico`, `public/brand/icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `recepta-logo-512.png` (Organization logo), and `public/site.webmanifest`.

### IndexNow
See §6.

### Analytics (consent-first, free)
See §7.

---

## 3. Files created and modified

**Created**
```
SEO_SETUP.md
netlify.toml                                  # declares the local IndexNow plugin only
netlify/plugins/indexnow/{index.js,manifest.yml,package.json}
public/77148b3d7c86cd6ef6c3032a9f4fa767.txt   # IndexNow key file
public/_headers
public/site.webmanifest
public/favicon.ico
public/brand/{recepta-logo.webp,recepta-logo-512.png,icon-192.png,icon-512.png,apple-touch-icon.png}
public/og/recepta-og.png
scripts/prerender.mjs
scripts/validate-seo.mjs
scripts/indexnow.mjs
scripts/lib/indexnow.mjs
scripts/serve-dist.mjs                        # local Netlify-like preview for testing
scripts/netlify-redirects.txt                 # production routing rules (installed by prerender)
src/entry-server.tsx
src/routes/publicRoutes.tsx
src/seo/{site.ts,head.ts,routes.ts,useSeo.ts}
src/content/{industries.ts,locations.ts,plans.ts}
src/content/blog/{index.ts,types.ts,+ 7 article .tsx files}
src/pages/{Pricing,Industries,IndustryPage,LocationPage,Blog,BlogPost,NotFound}.tsx
src/components/{SeoBlocks.tsx,SeoPages.css,ConsentBanner.tsx}
src/lib/analytics.ts
tests/seo.test.mjs
tests/indexnow.test.mjs
```

**Modified**
```
index.html                   # head markers, favicons/manifest, verification slot, en-CA
package.json                 # build pipeline; seo:validate, indexnow, test:seo scripts
vite.config.ts               # SSR build options, vendor chunking
eslint.config.js             # article modules may export metadata
public/_redirects            # now a documented fallback (unchanged behaviour)
public/components/logoR.png  # resized in place (same path, same aspect ratio)
src/main.tsx                 # lazy private routes, hydrate prerendered pages, 404 route, consent banner
src/App.tsx, src/components/{Landing,Hero,Navbar,MarketingLayout,PreloadGate}.tsx
src/pages/{About,Contact,OurProduct,Legal,Billing}.tsx
src/index.css                # consent banner + route loading styles
```

The route list in `src/main.tsx` is unchanged apart from the code-splitting wrappers and a catch-all 404. No changes were made to Netlify Functions, Supabase migrations, Stripe or Retell logic. In `Billing.tsx`, the only change is two analytics events.

---

## 4. Public URLs

| URL | Notes |
|---|---|
| `https://recepta.ca/` | Home |
| `/our-product` | Features & how it works |
| `/pricing` | **New** |
| `/industries` | **New** hub |
| `/industries/plumbing` | **New** |
| `/industries/hvac` | **New** |
| `/industries/electricians` | **New** |
| `/industries/roofing` | **New** |
| `/industries/contractors` | **New** |
| `/industries/home-services` | **New** |
| `/industries/small-business` | **New** |
| `/industries/appointment-based-businesses` | **New** |
| `/ai-receptionist-canada` | **New** |
| `/ai-receptionist-toronto` | **New** |
| `/blog` | **New** |
| `/blog/what-is-an-ai-receptionist` | **New** |
| `/blog/ai-receptionist-cost-canada` | **New** |
| `/blog/ai-receptionist-vs-traditional-receptionist` | **New** |
| `/blog/how-plumbers-can-reduce-missed-calls` | **New** |
| `/blog/hvac-after-hours-calls` | **New** |
| `/blog/how-ai-appointment-booking-works` | **New** |
| `/blog/24-7-customer-service-small-business` | **New** |
| `/about`, `/contact`, `/privacy`, `/terms` | Existing, now prerendered |
| `/sitemap.xml`, `/robots.txt` | **New** |

Not indexed (`noindex` + `X-Robots-Tag` + robots.txt where appropriate; protected by auth): `/login`, `/reset-password`, `/demo`, `/dashboard/*`, `/admin/*`, `/app.html`.

---

## 5. Google Search Console & Bing Webmaster Tools

### Google Search Console: verify ownership
Use **either** option. Verification is **not** complete until Search Console says so.

**Option A: Domain property via DNS TXT (recommended; covers `www`, apex, http and https)**
1. Open https://search.google.com/search-console → *Add property* → **Domain** → enter `recepta.ca`.
2. Google shows a TXT record like `google-site-verification=abc123…`. Copy it.
3. Add the record where your DNS is managed:
   - **If `recepta.ca` uses Netlify DNS:** Netlify → *Domains* → `recepta.ca` → *DNS settings* → *Add new record*. Type **TXT**, Name **@** (or leave blank), Value: the full `google-site-verification=…` string.
   - **If DNS is at your registrar** (where you bought the domain): open its DNS management page and add the same TXT record on the root/apex (`@`).
4. Wait a few minutes (sometimes up to a few hours), then click **Verify**.

**Option B: URL-prefix property via HTML tag (no DNS access needed)**
1. Search Console → *Add property* → **URL prefix** → `https://recepta.ca/` → choose **HTML tag**.
2. Copy only the `content` value from `<meta name="google-site-verification" content="XXXX" />`.
3. Netlify → *Site configuration* → *Environment variables* → add `GOOGLE_SITE_VERIFICATION` = `XXXX` (scope: Builds, production).
4. Trigger a deploy (*Deploys* → *Trigger deploy*). The build injects the tag into every prerendered page.
5. Click **Verify**.

*(HTML-file alternative: put the `googleXXXX.html` file Google gives you into `public/` and deploy. The SEO validator skips it.)*

### Submit the sitemap and request indexing
1. Search Console → *Sitemaps* → enter `sitemap.xml` → **Submit**. Expect "Success" and 26 discovered URLs.
2. *URL Inspection* → paste `https://recepta.ca/` → **Request indexing**. Repeat for `/pricing`, `/our-product`, `/ai-receptionist-canada`, `/ai-receptionist-toronto`, `/industries` and two or three industry pages. There is a daily quota; the sitemap covers the rest.
3. Use *URL Inspection → View crawled page → Screenshot/HTML* to confirm Googlebot sees the full content.
4. After 1–2 weeks, review *Pages* (indexing) and *Enhancements* (Breadcrumbs, structured data).

### Bing Webmaster Tools
1. Open https://www.bing.com/webmasters → sign in → **Import from Google Search Console** (fastest; imports verified sites and sitemaps), *or* add `https://recepta.ca` manually.
2. If you add it manually, verify with one of:
   - **XML file:** put the `BingSiteAuth.xml` file Bing gives you into `public/`.
   - **Meta tag:** add the Netlify env var `BING_SITE_VERIFICATION` = the `msvalidate.01` content value, then redeploy.
   - **DNS CNAME:** add the record Bing shows, the same way as the Google TXT record.
3. *Sitemaps* → submit `https://recepta.ca/sitemap.xml`.
4. *IndexNow* in Bing Webmaster Tools will show URLs submitted by the IndexNow plugin.
5. Optional: *URL Inspection* → check the homepage. *Site Scan* (free) runs an SEO audit.

robots.txt allows Googlebot, Bingbot and all other crawlers on public pages.

---

## 6. IndexNow

- **Key:** `77148b3d7c86cd6ef6c3032a9f4fa767`. It is public by design and hosted at `https://recepta.ca/77148b3d7c86cd6ef6c3032a9f4fa767.txt` (from `public/`).
- **Automatic submissions:** `netlify/plugins/indexnow` is a local Netlify build plugin declared in `netlify.toml`.
  - `onPreBuild` (production only) downloads the **live** `seo-manifest.json`, which holds a content hash per public URL.
  - `onSuccess`, which runs after the deploy has succeeded, compares it with the new manifest and submits only **added, changed or removed** URLs to `https://api.indexnow.org/indexnow`. Unchanged URLs are never resubmitted.
  - It checks the key file is live first, logs every response (200/202/400/403/422/429), and never fails or blocks a deploy.
  - Deploy previews and branch deploys are skipped. Set `INDEXNOW_DISABLED=true` in Netlify to turn it off.
  - On the first deploy, the live site has no manifest yet (the old SPA answers with HTML), so all 26 URLs are submitted once.
- **Manual CLI:**
  ```bash
  npm run indexnow -- --verify-key
  ```
  ```bash
  npm run indexnow -- --changed --dry-run
  ```
  ```bash
  npm run indexnow -- --url https://recepta.ca/pricing
  ```
  ```bash
  npm run indexnow -- --all
  ```
  `--all` and `--changed` need a local `npm run build` first.
- **Logs:** Netlify → *Deploys* → a production deploy → *Deploy log*, search for `[indexnow]`.
- Google does not use IndexNow; it relies on the sitemap and Search Console. The Google Indexing API was not used (it is restricted to job postings and livestreams).

---

## 7. Analytics (GA4, Microsoft Clarity, Search Console, Bing)

Nothing loads unless **(a)** an ID is configured **and (b)** the visitor clicks **Accept** in the consent banner. That suits PIPEDA and Québec Law 25 expectations.
- Google signals and ad personalisation are off.
- **GA runs on public marketing pages only.** It is switched off on login, dashboard, admin, demo and reset-password routes with Google's documented `window['ga-disable-<ID>']` flag. The flag is re-checked synchronously on every in-app navigation. Landing directly on a private route never loads the Google tag. Private URLs (Stripe session IDs, demo and reset tokens) and anything typed into login forms therefore never reach GA, whatever the GA property settings are.
- Page views are recorded by the Google tag itself, on load and on in-app navigation. This property's tag sends them even with `send_page_view: false` (verified 9 Dec 2026), so the site does **not** send its own `page_view`, which would double-count.
- The single exception is the billing page. `subscription_success` and `begin_checkout` are sent through `trackPrivateConversion()`, which enables GA for 10 seconds; for `subscription_success` it does this only after the page has removed `?checkout=success&session_id=…` from the address bar.
- Our own events carry a path-only `page_location`.
- **Clarity session replay never loads on login, dashboard, admin, demo or reset pages.**
- Event parameters are allow-listed: `location`, `plan`, `page_path`, `page_title`, `article`, `industry`.

**Status:** GA4 is **active in production** with Measurement ID `G-0TH4Y86JX6`. It is set as `VITE_GA4_MEASUREMENT_ID` under `[context.production.environment]` in `netlify.toml`, so deploy previews and branch deploys never send data. The ID is public by design: it appears in the page source of every GA site.

**Setup (for reference / other IDs):**
1. **GA4:** https://analytics.google.com → create a property (time zone Toronto, currency CAD) → *Web data stream* for `https://recepta.ca` → copy the Measurement ID (`G-…`). In the stream's *Enhanced measurement*, turn **off** "Form interactions" and "Site search" to avoid collecting unnecessary data. Keep *Page views → "Page changes based on browser history events"* **on**: the site relies on it to count in-app navigation. Also turn off *Admin → Data collection and modification → Data collection → **User-provided data collection*** (this property currently has automatic email/phone/address detection enabled).
2. **Clarity (optional):** https://clarity.microsoft.com → *New project* → copy the project ID. In project settings, keep masking on **Strict**.
3. Netlify → *Environment variables*: add `VITE_GA4_MEASUREMENT_ID` (already set in `netlify.toml` for production; a `netlify.toml` value takes precedence over the UI) and/or `VITE_CLARITY_PROJECT_ID` → redeploy. These are build-time variables.
4. In GA4, go to *Admin → Events* and mark these as **key events** (conversions):

| Event | Fires when |
|---|---|
| `demo_request_open` | The "Book a Demo" booking modal is opened (navbar, homepage) |
| `demo_request_click` | A Cal.com discovery-call link is clicked (footer, Contact page, CTA buttons on new pages) |
| `contact_email_click` | An email Recepta link is clicked |
| `cta_click` | A "Let's talk" / "Discuss plan" CTA is clicked |
| `pricing_view` | `/pricing` is viewed |
| `begin_checkout` | A signed-in customer starts Stripe Checkout from Billing |
| `subscription_success` | Billing loads with `?checkout=success` after Stripe |

5. Link GA4 to Search Console: GA4 → *Admin → Product links → Search Console*.

There is no on-site contact **form** today (Contact uses email + Cal.com), so there is no form-submission event. See §11.

---

## 8. Remaining manual actions (owner)

1. **Review and merge** the branch (`claude/seo-organic-search`). Check the Netlify deploy preview before merging.
2. Confirm Netlify's build command is `npm run build` and the publish directory is `dist`. The pipeline is fail-safe if not, but SEO pages only appear with `npm run build`.
3. Verify Google Search Console (§5) and submit the sitemap.
4. Add the site to Bing Webmaster Tools (§5).
5. (Optional) Add GA4 and Clarity IDs (§7) and mark key events.
6. **Review the privacy-notice paragraph** on analytics (`src/pages/Legal.tsx`, "Cookies, local storage and embedded services").
7. Netlify → *Domain management*: ensure `recepta.ca` is the **primary domain** and `www.recepta.ca` redirects to it. `receptaai.netlify.app` should redirect to the primary domain too (Netlify does this for primary custom domains); canonicals point to `https://recepta.ca` either way.
8. Create a free **Google Business Profile** as a *service-area business* (hide the address; list the areas you actually serve). Do the same with **Bing Places** (it can import from Google). Use only your real business details.
9. When content changes meaningfully, bump the `LAUNCH` date or the article's `updated` field in `src/seo/routes.ts` / the article file so `<lastmod>` stays honest.
10. (Housekeeping) The repository root contains `ReceptaAI-call-sync-fix (2).zip` (1.4 MB). It isn't published by Netlify, but probably doesn't belong in the repo.

---

## 9. Test results (sandbox, 2026-12-09)

| Check | Result |
|---|---|
| `npm run build` (tsc + client + SSR + prerender + SEO validation) | ✅ 26 public pages prerendered, 404.html, app.html. Validator: **OK**. 28 HTML files, 26 sitemap URLs, unique titles and descriptions, valid JSON-LD, no broken internal links. |
| `npm run lint` | ✅ 0 errors, 0 warnings |
| Netlify Functions type-check (CI command) | ✅ |
| Full test suite `node --test tests/*.test.mjs` | ✅ 222 tests: 219 pass, 0 fail, 3 skipped (pre-existing skips). Includes 20 new SEO/IndexNow tests. |
| HTTP status (Netlify-like local server) | ✅ Public pages 200. Unknown URLs and `/industries/nope` → **404**. `/product` → 301. `/login`, `/dashboard/*`, `/admin/*`, `/demo`, `/reset-password` → 200 app shell with `X-Robots-Tag: noindex, nofollow`. |
| sitemap.xml / robots.txt | ✅ 200, `application/xml` / `text/plain`. Valid namespace. Sitemap line present. |
| Canonical / metadata in initial HTML | ✅ Every public page has a self-canonical, unique title and description, OG and Twitter tags, and JSON-LD in the server HTML. One description tag after client navigation. |
| Hydration | ✅ No hydration warnings or JS errors on 12 tested pages (Chromium). |
| Client-side navigation | ✅ Title and canonical update on NavLink navigation. |
| Private pages | ✅ `/dashboard` redirects to the login form (with Supabase env vars set); app shell is `noindex`. |
| Mobile (390 px) and desktop (1101/1280 px) | ✅ Screenshots reviewed: new pages, mobile menu with new links, nav fits at the narrowest desktop width. |
| Analytics consent | ✅ With test IDs: 0 tracker requests before consent. After Accept, GA config has signals and ad personalisation off; page_view sends the path only. Clarity is not loaded on `/login`. A URL-fragment token is not sent. |
| IndexNow | ✅ Unit tests: diffing, payload schema, 10k chunking, 200/202/403/network errors, dry run, key verification, first-deploy detection, plugin production/preview behaviour. ✅ CLI dry run lists 26 URLs. ⚠️ **Live submission and key-file check not possible here**: the sandbox blocks `recepta.ca` and `api.indexnow.org`, and the key file is only public after deploy. |
| Structured data | ✅ JSON parses and every node has `@type` (validator). ⚠️ Not run through Google's Rich Results Test (needs a public URL). |

---

## 10. Post-deploy checklist (run on the live site)

```bash
curl -sI https://recepta.ca/sitemap.xml
```
```bash
curl -sI https://recepta.ca/this-page-does-not-exist
```
```bash
curl -s https://recepta.ca/77148b3d7c86cd6ef6c3032a9f4fa767.txt
```
```bash
npm run indexnow -- --verify-key
```

Expect HTTP 200 with an XML content type for the sitemap, HTTP 404 for the missing page, and the key file to print the key. Then:
- Rich Results Test: https://search.google.com/test/rich-results with `https://recepta.ca/industries/plumbing` and `/blog/what-is-an-ai-receptionist`.
- Schema validator: https://validator.schema.org.
- PageSpeed Insights (mobile): https://pagespeed.web.dev for `/` and `/pricing`.
- Social previews: paste a URL into LinkedIn Post Inspector (https://www.linkedin.com/post-inspector/) or the Facebook Sharing Debugger.
- Netlify deploy log: search for `[prerender]`, `[validate-seo]` and `[indexnow]`.
- Log in as a customer and as admin to confirm the dashboard, billing (Stripe) and agent pages still work, and open a demo link.

---

## 11. Known limitations and unresolved issues

- **Live site not audited directly** (network-blocked here). Current Google index state, `www` vs apex behaviour and HTTPS redirects could not be confirmed. See §8 item 7.
- **Homepage loader removed for real visitors** (performance and SEO decision). To restore it, change `contentAlreadyRendered` in `PreloadGate.tsx`, though it delays content by about 1.6 s.
- **Mobile homepage scroll container:** on narrow screens the existing CSS makes `<body>` the scroll container. This predates this work and wasn't changed, but it's worth testing on real phones.
- **No contact form:** the Contact page offers email and Cal.com booking. If you want a form, Netlify Forms is free (100 submissions/month) but must be enabled in the Netlify UI. Not added, to avoid silently losing leads if detection isn't enabled.
- **French:** no French pages. The Canada FAQ says to confirm French call handling before signing up. A French version would help Québec visibility but needs real French support first.
- **City pages beyond Toronto** were intentionally not created (doorway-page risk). Add one only when you have real local customers, case studies or local specifics.
- **No reviews or ratings markup.** Add real reviews only, with permission, once customers provide them.
- **Large lazy chunk:** the Retell web-call SDK (~600 KB) only loads on `/demo`. It's unchanged.
- **Deploy previews:** canonicals always point to `recepta.ca`, and Netlify adds `noindex` headers to deploy previews automatically.

---

## 12. 90-day organic growth plan (free)

**Days 1–14: foundation**
- Merge and deploy. Run the §10 checks. Verify Search Console and Bing, submit the sitemap, and request indexing for key pages.
- Set up GA4 (and Clarity if wanted) and mark key events.
- Create Google Business Profile and Bing Places as a service-area business. Use consistent name, email and website on each.
- List Recepta in a few **legitimate, free** directories where your customers look. Examples: your local chamber of commerce if you're a member, startup and tech directories, and Canadian SaaS lists. Avoid paid link schemes and spammy directories.

**Days 15–45: learn and refine**
- Check Search Console weekly (*Performance → Queries*). For pages with impressions but low click-through, rewrite titles and descriptions in `src/seo/routes.ts` or the content files.
- Publish 2 articles a month that answer real questions from discovery calls. Ideas: "How to forward your business line to an AI receptionist (Rogers/Bell/Telus)", "What to put in your receptionist's knowledge base", "After-hours call policies for roofers", "AI receptionist privacy checklist for Canadian businesses".
- Add an FAQ entry whenever prospects repeatedly ask the same question.
- Ask a few friendly trade businesses for honest feedback on the industry pages and update the wording to match how they talk.

**Days 46–90: authority and conversion**
- With customer permission, publish 1–2 **real case studies**: the problem, setup, what changed, and no invented numbers. These are the strongest content for trust and links.
- Earn links legitimately:
  - write guest articles for trade associations or newsletters (e.g. provincial plumbing/HVAC associations or local business groups);
  - offer a practical "missed-call checklist" PDF;
  - sponsor or speak at local trade events;
  - partner with web designers or bookkeepers who serve trades.
- Consider a second location page only when you have local customers to feature (e.g. Ottawa or Calgary).
- Review GA4 funnels: landing page → demo click. Improve the weakest industry page, for example by adding a short audio sample of a real (consented) or demo call.
- Re-run PageSpeed Insights. Keep LCP under 2.5 s and CLS under 0.1 on mobile.

Keep measuring with Search Console impressions, clicks and positions for the candidate keywords. Treat them as hypotheses: no search-volume or difficulty data was assumed in this work.
