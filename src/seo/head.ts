import { absoluteUrl, DEFAULT_OG_IMAGE, OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH, organizationJsonLd, SITE_NAME, websiteJsonLd } from './site'

export type Breadcrumb = { name: string; path: string }
export type SitemapEntry = { priority: number; changefreq: 'daily' | 'weekly' | 'monthly' | 'yearly'; lastmod: string }

export type PageMeta = {
  path: string
  /** Full <title>; keep under ~60 characters where practical. */
  title: string
  /** Meta description; aim for 120–160 characters. */
  description: string
  ogTitle?: string
  ogImage?: string
  ogImageAlt?: string
  ogType?: 'website' | 'article'
  noindex?: boolean
  breadcrumbs?: Breadcrumb[]
  /** Page-specific JSON-LD nodes. Organization and WebSite are added to every indexable page. */
  jsonLd?: Record<string, unknown>[]
  article?: { publishedTime: string; modifiedTime: string; section?: string }
  /** Omit to keep the page out of sitemap.xml. */
  sitemap?: SitemapEntry
}

const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// JSON inside <script> must not be able to close the tag.
const safeJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')

export function breadcrumbJsonLd(crumbs: Breadcrumb[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, index) => ({ '@type': 'ListItem', position: index + 1, name: crumb.name, item: absoluteUrl(crumb.path) })),
  }
}

export function faqJsonLd(faqs: { q: string; a: string }[]) {
  return { '@type': 'FAQPage', mainEntity: faqs.map(faq => ({ '@type': 'Question', name: faq.q, acceptedAnswer: { '@type': 'Answer', text: faq.a } })) }
}

export function pageJsonLd(meta: PageMeta) {
  if (meta.noindex) return null
  const graph: Record<string, unknown>[] = [organizationJsonLd, websiteJsonLd]
  if (meta.breadcrumbs?.length) graph.push(breadcrumbJsonLd(meta.breadcrumbs))
  graph.push(...(meta.jsonLd ?? []))
  return { '@context': 'https://schema.org', '@graph': graph }
}

type Tag = { tag: 'meta' | 'link'; attrs: Record<string, string> }

export function headTags(meta: PageMeta): { title: string; tags: Tag[]; jsonLd: ReturnType<typeof pageJsonLd> } {
  const url = absoluteUrl(meta.path)
  const image = absoluteUrl(meta.ogImage ?? DEFAULT_OG_IMAGE)
  const ogTitle = meta.ogTitle ?? meta.title
  const tags: Tag[] = [
    { tag: 'meta', attrs: { name: 'description', content: meta.description } },
    { tag: 'meta', attrs: { name: 'robots', content: meta.noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1' } },
    { tag: 'meta', attrs: { property: 'og:site_name', content: SITE_NAME } },
    { tag: 'meta', attrs: { property: 'og:locale', content: 'en_CA' } },
    { tag: 'meta', attrs: { property: 'og:type', content: meta.ogType ?? 'website' } },
    { tag: 'meta', attrs: { property: 'og:title', content: ogTitle } },
    { tag: 'meta', attrs: { property: 'og:description', content: meta.description } },
    { tag: 'meta', attrs: { property: 'og:image', content: image } },
    { tag: 'meta', attrs: { property: 'og:image:width', content: String(OG_IMAGE_WIDTH) } },
    { tag: 'meta', attrs: { property: 'og:image:height', content: String(OG_IMAGE_HEIGHT) } },
    { tag: 'meta', attrs: { property: 'og:image:alt', content: meta.ogImageAlt ?? 'Recepta — AI receptionist for Canadian businesses' } },
    { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' } },
    { tag: 'meta', attrs: { name: 'twitter:title', content: ogTitle } },
    { tag: 'meta', attrs: { name: 'twitter:description', content: meta.description } },
    { tag: 'meta', attrs: { name: 'twitter:image', content: image } },
  ]
  if (!meta.noindex) {
    tags.push({ tag: 'link', attrs: { rel: 'canonical', href: url } })
    tags.push({ tag: 'meta', attrs: { property: 'og:url', content: url } })
  }
  if (meta.article) {
    tags.push({ tag: 'meta', attrs: { property: 'article:published_time', content: meta.article.publishedTime } })
    tags.push({ tag: 'meta', attrs: { property: 'article:modified_time', content: meta.article.modifiedTime } })
    if (meta.article.section) tags.push({ tag: 'meta', attrs: { property: 'article:section', content: meta.article.section } })
  }
  return { title: meta.title, tags, jsonLd: pageJsonLd(meta) }
}

/** Serialised head used by the build-time prerenderer. */
export function renderHeadHtml(meta: PageMeta) {
  const { title, tags, jsonLd } = headTags(meta)
  const lines = [`<title>${escapeHtml(title)}</title>`]
  for (const { tag, attrs } of tags) {
    lines.push(`<${tag} data-seo ${Object.entries(attrs).map(([key, value]) => `${key}="${escapeHtml(value)}"`).join(' ')} />`)
  }
  if (jsonLd) lines.push(`<script type="application/ld+json" data-seo>${safeJson(jsonLd)}</script>`)
  return lines.join('\n    ')
}

/** Client-side update for in-app navigation. Mirrors renderHeadHtml. */
export function applyHead(meta: PageMeta) {
  if (typeof document === 'undefined') return
  const { title, tags, jsonLd } = headTags(meta)
  document.title = title
  document.head.querySelectorAll('[data-seo]').forEach(node => node.remove())
  // The static shell ships a plain description tag; replace it so there is only one.
  document.head.querySelectorAll('meta[name="description"],meta[name="robots"],link[rel="canonical"]').forEach(node => node.remove())
  for (const { tag, attrs } of tags) {
    const element = document.createElement(tag)
    element.setAttribute('data-seo', '')
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value)
    document.head.appendChild(element)
  }
  if (jsonLd) {
    const script = document.createElement('script')
    script.type = 'application/ld+json'
    script.setAttribute('data-seo', '')
    script.textContent = JSON.stringify(jsonLd)
    document.head.appendChild(script)
  }
}
