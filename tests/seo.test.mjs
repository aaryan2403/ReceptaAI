import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileForPath, fillTemplate, robotsTxt, sitemapXml, verificationTags } from '../scripts/prerender.mjs'
import { checkPage, internalLinks } from '../scripts/validate-seo.mjs'

const template = await readFile(new URL('../index.html', import.meta.url), 'utf8')

test('prerendered pages map to Netlify-friendly file names', () => {
  assert.equal(fileForPath('/'), 'index.html')
  assert.equal(fileForPath('/pricing'), 'pricing.html')
  assert.equal(fileForPath('/industries/hvac'), 'industries/hvac.html')
})

test('fillTemplate replaces the default head and marks the root as prerendered', () => {
  const html = fillTemplate(template, { head: '<title>T</title>', html: '<h1>Hello</h1>', prerendered: true, verification: '<meta name="google-site-verification" content="abc" />' })
  assert.equal((html.match(/<title>/g) ?? []).length, 1)
  assert.ok(!html.includes('AI call handling and appointment request intake'))
  assert.ok(html.includes('<div id="root" data-prerendered><h1>Hello</h1></div>'))
  assert.ok(html.includes('google-site-verification'))
  const shell = fillTemplate(template, { head: '<title>App</title>', html: '', prerendered: false })
  assert.ok(shell.includes('<div id="root"></div>'))
})

test('verification tags are only emitted when configured and are escaped', () => {
  assert.equal(verificationTags({}), '')
  const tags = verificationTags({ GOOGLE_SITE_VERIFICATION: 'g"1', BING_SITE_VERIFICATION: 'b2' })
  assert.ok(tags.includes('content="g&quot;1"'))
  assert.ok(tags.includes('name="msvalidate.01" content="b2"'))
})

test('sitemap only lists indexable pages with absolute recepta.ca URLs', () => {
  const xml = sitemapXml([
    { path: '/', sitemap: { lastmod: '2026-12-09', changefreq: 'weekly', priority: 1 } },
    { path: '/pricing', sitemap: { lastmod: '2026-12-09', changefreq: 'monthly', priority: 0.9 } },
    { path: '/404', noindex: true },
    { path: '/no-sitemap' },
  ])
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/)
  assert.ok(xml.includes('<loc>https://recepta.ca/</loc>'))
  assert.ok(xml.includes('<loc>https://recepta.ca/pricing</loc>'))
  assert.ok(!xml.includes('/404'))
  assert.ok(!xml.includes('no-sitemap'))
})

test('robots.txt allows the site, keeps private areas out and lists the sitemap', () => {
  const robots = robotsTxt()
  assert.match(robots, /^User-agent: \*$/m)
  assert.match(robots, /^Allow: \/$/m)
  for (const path of ['/dashboard', '/admin', '/reset-password', '/demo']) assert.match(robots, new RegExp(`^Disallow: ${path}$`, 'm'))
  assert.ok(!/^Disallow: \/$/m.test(robots))
  assert.match(robots, /^Sitemap: https:\/\/recepta\.ca\/sitemap\.xml$/m)
})

const page = ({ title = 'AI Receptionist Pricing in CAD | Recepta', canonical = 'https://recepta.ca/pricing', robots = 'index, follow', h1 = '<h1>Pricing</h1>', ld = '{"@context":"https://schema.org","@graph":[{"@type":"Organization"}]}' } = {}) => `<html><head><title>${title}</title>
<meta name="description" content="Recepta pricing in Canadian dollars: Standard from C$199/month, Pro from C$299/month, plus the minutes you choose." />
<meta name="robots" content="${robots}" /><link rel="canonical" href="${canonical}" />
<meta property="og:title" content="x" /><meta property="og:description" content="x" /><meta property="og:image" content="x" /><meta property="og:url" content="x" /><meta name="twitter:card" content="summary_large_image" />
<script type="application/ld+json">${ld}</script></head><body>${h1}<a href="/contact">c</a><a href="https://cal.com/x">x</a><a href="/blog#top">b</a></body></html>`

test('checkPage accepts a complete page', () => {
  assert.deepEqual(checkPage('/pricing', page()).problems, [])
})

test('checkPage catches wrong canonical, missing h1, invalid JSON-LD and noindex mistakes', () => {
  assert.match(checkPage('/pricing', page({ canonical: 'https://recepta.ca/other' })).problems.join(), /canonical/)
  assert.match(checkPage('/pricing', page({ h1: '' })).problems.join(), /<h1>/)
  assert.match(checkPage('/pricing', page({ ld: '{bad' })).problems.join(), /invalid JSON-LD/)
  assert.match(checkPage('/pricing', page({ robots: 'noindex, follow' })).problems.join(), /not index, follow/)
  assert.match(checkPage('/404', page({ robots: 'index, follow' }), { indexable: false }).problems.join(), /missing noindex/)
})

test('internalLinks finds same-site links only, without fragments', () => {
  assert.deepEqual(internalLinks(page()), ['/contact', '/blog'])
})

test('redirect rules: real 404 catch-all comes last and private routes use the app shell', async () => {
  const rules = (await readFile(new URL('../scripts/netlify-redirects.txt', import.meta.url), 'utf8')).split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('#'))
  assert.match(rules.at(-1), /^\/\*\s+\/404\.html\s+404$/)
  for (const path of ['/login', '/reset-password', '/demo', '/dashboard/*', '/admin/*']) {
    assert.ok(rules.some(rule => new RegExp(`^${path.replace('*', '\\*')}\\s+/app\\.html\\s+200$`).test(rule)), `${path} should rewrite to the app shell`)
  }
  assert.ok(!rules.some(rule => /\/index\.html\s+200/.test(rule)), 'the old SPA soft-404 catch-all must not return')
})
