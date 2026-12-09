// Build step: render every public marketing page to static HTML so crawlers (and visitors) get
// real content and page-specific metadata in the first response. Runs after `vite build` (client)
// and `vite build --ssr src/entry-server.tsx --outDir dist-ssr`.
//
// Outputs into dist/:
//   index.html, <path>.html ......... prerendered public pages (hydrated by the client bundle)
//   404.html ......................... prerendered not-found page (served with HTTP 404 by _redirects)
//   app.html ......................... noindex shell for login, dashboard, admin and demo routes
//   sitemap.xml, robots.txt .......... generated from the route registry in src/seo/routes.ts
//   seo-manifest.json ................ content hashes per URL, used by IndexNow to submit only changes
//   _redirects ........................ routing with real 404s (from scripts/netlify-redirects.txt)
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = resolve(import.meta.dirname, '..')
const dist = join(root, 'dist')
const SITE_URL = 'https://recepta.ca'

const escapeAttr = value => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

/** Optional search-engine verification meta tags, supplied as Netlify environment variables. */
export function verificationTags(env = process.env) {
  const tags = []
  const google = env.GOOGLE_SITE_VERIFICATION?.trim()
  const bing = env.BING_SITE_VERIFICATION?.trim()
  if (google) tags.push(`<meta name="google-site-verification" content="${escapeAttr(google)}" />`)
  if (bing) tags.push(`<meta name="msvalidate.01" content="${escapeAttr(bing)}" />`)
  return tags.join('\n    ')
}

export const fileForPath = path => (path === '/' ? 'index.html' : `${path.replace(/^\//, '')}.html`)

export function fillTemplate(template, { head, html, prerendered, verification = '' }) {
  const start = template.indexOf('<!--seo:start-->')
  const end = template.indexOf('<!--seo:end-->')
  if (start < 0 || end < 0) throw new Error('index.html is missing the <!--seo:start--> / <!--seo:end--> markers.')
  let out = `${template.slice(0, start)}${head}${template.slice(end + '<!--seo:end-->'.length)}`
  out = out.replace(/<!--verification:start-->[\s\S]*?<!--verification:end-->/, verification)
  if (!out.includes('<!--app-html-->')) throw new Error('index.html is missing the <!--app-html--> marker.')
  out = out.replace('<div id="root"><!--app-html--></div>', prerendered ? `<div id="root" data-prerendered>${html}</div>` : '<div id="root"></div>')
  return out
}

export function sitemapXml(pages) {
  const urls = pages.filter(page => page.sitemap && !page.noindex).map(page => [
    '  <url>',
    `    <loc>${SITE_URL}${page.path === '/' ? '/' : page.path}</loc>`,
    `    <lastmod>${page.sitemap.lastmod}</lastmod>`,
    `    <changefreq>${page.sitemap.changefreq}</changefreq>`,
    `    <priority>${page.sitemap.priority.toFixed(1)}</priority>`,
    '  </url>',
  ].join('\n'))
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`
}

export const robotsTxt = () => `# Recepta — https://recepta.ca
# Private areas are protected by authentication and marked noindex; these rules only save crawl budget.
User-agent: *
Allow: /
Allow: /.netlify/functions/public-pricing
Disallow: /dashboard
Disallow: /admin
Disallow: /reset-password
Disallow: /demo
Disallow: /app.html
Disallow: /.netlify/

Sitemap: ${SITE_URL}/sitemap.xml
`

const hash = value => createHash('sha256').update(value).digest('hex').slice(0, 32)

async function main() {
  const template = await readFile(join(dist, 'index.html'), 'utf8')
  const server = await import(pathToFileURL(join(root, 'dist-ssr', 'entry-server.js')).href)
  const verification = verificationTags()
  const pages = server.publicPages()
  const manifest = {}

  for (const page of pages) {
    const { html, head } = server.render(page.path)
    if (!html.includes('<h1')) throw new Error(`Prerender of ${page.path} produced no <h1>.`)
    const file = join(dist, fileForPath(page.path))
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, fillTemplate(template, { head, html, prerendered: true, verification }))
    if (!page.noindex) manifest[`${SITE_URL}${page.path}`] = hash(head + html)
  }

  const notFound = server.render('/404')
  await writeFile(join(dist, '404.html'), fillTemplate(template, { head: notFound.head, html: notFound.html, prerendered: true }))
  await writeFile(join(dist, 'app.html'), fillTemplate(template, { head: server.renderShellHead(), html: '', prerendered: false }))
  await writeFile(join(dist, 'sitemap.xml'), sitemapXml(pages))
  await writeFile(join(dist, 'robots.txt'), robotsTxt())
  // Real 404s and the noindex app shell only make sense once 404.html and app.html exist, so the
  // routing rules are installed here rather than shipped from public/ (which keeps a safe SPA fallback).
  await copyFile(join(root, 'scripts', 'netlify-redirects.txt'), join(dist, '_redirects'))
  await writeFile(join(dist, 'seo-manifest.json'), `${JSON.stringify({ site: SITE_URL, urls: manifest }, null, 2)}\n`)
  console.log(`[prerender] ${pages.length} public pages, 404.html, app.html, sitemap.xml (${Object.keys(manifest).length} URLs), robots.txt${verification ? ', verification tags' : ''}`)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error('[prerender] failed:', error); process.exit(1) })
}
