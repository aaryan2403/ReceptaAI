// Build gate for technical SEO. Fails the build when a public page would ship with broken or
// duplicate metadata, invalid JSON-LD, a broken internal link, or a sitemap/robots problem.
import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = resolve(import.meta.dirname, '..')
const SITE_URL = 'https://recepta.ca'

const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1]
const all = (html, re) => [...html.matchAll(re)]

/** Static checks for one prerendered page. Returns a list of problems. */
export function checkPage(path, html, { indexable = true } = {}) {
  const problems = []
  const head = html.slice(0, html.indexOf('</head>'))
  const titles = all(head, /<title>([^<]*)<\/title>/g)
  const descriptions = all(head, /<meta[^>]*name="description"[^>]*>/g)
  const canonicals = all(head, /<link[^>]*rel="canonical"[^>]*>/g)
  const robots = all(head, /<meta[^>]*name="robots"[^>]*>/g)
  const h1s = all(html, /<h1[\s>]/g)
  if (titles.length !== 1) problems.push(`expected 1 <title>, found ${titles.length}`)
  if (descriptions.length !== 1) problems.push(`expected 1 meta description, found ${descriptions.length}`)
  if (robots.length !== 1) problems.push(`expected 1 meta robots, found ${robots.length}`)
  if (h1s.length !== 1) problems.push(`expected 1 <h1>, found ${h1s.length}`)
  const title = titles[0]?.[1] ?? ''
  const description = descriptions[0] ? attr(descriptions[0][0], 'content') ?? '' : ''
  if (title.length < 15 || title.length > 75) problems.push(`title length ${title.length} outside 15–75: "${title}"`)
  if (description.length < 70 || description.length > 170) problems.push(`description length ${description.length} outside 70–170`)
  if (indexable) {
    const expected = `${SITE_URL}${path === '/' ? '/' : path}`
    if (canonicals.length !== 1) problems.push(`expected 1 canonical, found ${canonicals.length}`)
    else if (attr(canonicals[0][0], 'href') !== expected) problems.push(`canonical ${attr(canonicals[0][0], 'href')} !== ${expected}`)
    if (!/content="index, follow/.test(robots[0]?.[0] ?? '')) problems.push('indexable page is not index, follow')
    for (const property of ['og:title', 'og:description', 'og:image', 'og:url', 'twitter:card']) {
      if (!new RegExp(`(property|name)="${property}"`).test(head)) problems.push(`missing ${property}`)
    }
  } else if (!/noindex/.test(robots[0]?.[0] ?? '')) problems.push('non-indexable page is missing noindex')
  for (const [, json] of all(head, /<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const data = JSON.parse(json)
      if (data['@context'] !== 'https://schema.org' || !Array.isArray(data['@graph'])) problems.push('JSON-LD missing @context/@graph')
      for (const node of data['@graph'] ?? []) if (!node['@type']) problems.push('JSON-LD node without @type')
    } catch (error) { problems.push(`invalid JSON-LD: ${error.message}`) }
  }
  return { problems, title, description }
}

export const internalLinks = html => all(html, /<a\s[^>]*href="(\/[^"#?]*)[^"]*"/g).map(match => match[1]).filter(href => !href.startsWith('//'))

const routeExists = (dist, href) => {
  if (href === '/') return existsSync(join(dist, 'index.html'))
  const clean = href.replace(/\/$/, '')
  if (/^\/(login|reset-password|demo|dashboard|admin|ai-experience-centre|try-ai)(\/|$)/.test(clean)) return true // app shell routes
  if (clean === '/product') return true // 301 alias
  return existsSync(join(dist, `${clean.slice(1)}.html`)) || existsSync(join(dist, clean.slice(1)))
}

async function htmlFiles(dir) {
  const out = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory() && entry.name !== 'assets') out.push(...await htmlFiles(full))
    else if (entry.name.endsWith('.html')) out.push(full)
  }
  return out
}

async function main() {
  const dist = join(root, 'dist')
  const problems = []
  const seenTitles = new Map()
  const seenDescriptions = new Map()
  const sitemap = await readFile(join(dist, 'sitemap.xml'), 'utf8')
  const sitemapUrls = all(sitemap, /<loc>([^<]+)<\/loc>/g).map(match => match[1])
  if (!sitemap.startsWith('<?xml') || !sitemap.includes('http://www.sitemaps.org/schemas/sitemap/0.9')) problems.push('sitemap.xml: invalid header/namespace')
  if (new Set(sitemapUrls).size !== sitemapUrls.length) problems.push('sitemap.xml: duplicate URLs')

  const robots = await readFile(join(dist, 'robots.txt'), 'utf8')
  if (!robots.includes(`Sitemap: ${SITE_URL}/sitemap.xml`)) problems.push('robots.txt: missing Sitemap line')
  if (/^Disallow:\s*\/\s*$/m.test(robots)) problems.push('robots.txt: blocks the whole site')

  const files = await htmlFiles(dist)
  for (const file of files) {
    const rel = relative(dist, file).replace(/\\/g, '/')
    const path = rel === 'index.html' ? '/' : `/${rel.replace(/\.html$/, '')}`
    const html = await readFile(file, 'utf8')
    const isShell = rel === 'app.html'
    const indexable = !isShell && rel !== '404.html' && !/^google[0-9a-f]+\.html$|^BingSiteAuth/.test(rel)
    if (/^google[0-9a-f]+\.html$/.test(rel)) continue // Search Console verification file
    if (isShell) {
      if (!/name="robots" content="noindex/.test(html)) problems.push('app.html: missing noindex')
      continue
    }
    const result = checkPage(path, html, { indexable })
    result.problems.forEach(problem => problems.push(`${path}: ${problem}`))
    if (indexable) {
      if (!sitemapUrls.includes(`${SITE_URL}${path === '/' ? '/' : path}`)) problems.push(`${path}: indexable page missing from sitemap.xml`)
      if (seenTitles.has(result.title)) problems.push(`${path}: duplicate title with ${seenTitles.get(result.title)}`)
      if (seenDescriptions.has(result.description)) problems.push(`${path}: duplicate description with ${seenDescriptions.get(result.description)}`)
      seenTitles.set(result.title, path)
      seenDescriptions.set(result.description, path)
    }
    for (const href of new Set(internalLinks(html))) if (!routeExists(dist, href)) problems.push(`${path}: broken internal link ${href}`)
  }
  for (const url of sitemapUrls) {
    const path = url.slice(SITE_URL.length) || '/'
    if (!routeExists(dist, path)) problems.push(`sitemap.xml: ${url} has no page`)
  }

  if (problems.length) {
    console.error(`[validate-seo] ${problems.length} problem(s):\n  - ${problems.join('\n  - ')}`)
    process.exit(1)
  }
  console.log(`[validate-seo] OK — ${files.length} HTML files, ${sitemapUrls.length} sitemap URLs, unique titles/descriptions, valid JSON-LD, no broken internal links.`)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(error => { console.error(error); process.exit(1) })
