import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { absoluteUrl, metaForPath, OG_IMAGE, serializeJsonLd, structuredDataFor, type PageMeta } from './site'

function upsert(selector: string, create: () => HTMLElement, attribute: string, value: string | null) {
  let element = document.head.querySelector<HTMLElement>(selector)
  if (value === null) { element?.remove(); return }
  if (!element) { element = create(); document.head.appendChild(element) }
  element.setAttribute(attribute, value)
}

const metaTag = (key: 'name' | 'property', name: string, value: string | null) =>
  upsert(`meta[${key}="${name}"]`, () => { const meta = document.createElement('meta'); meta.setAttribute(key, name); return meta }, 'content', value)

/** Client-side counterpart of renderHeadTags(), used after in-app navigation. */
export function applyHead(meta: PageMeta) {
  const indexable = !meta.noindex
  const url = absoluteUrl(meta.path)
  document.title = meta.title
  metaTag('name', 'description', meta.description)
  metaTag('name', 'robots', indexable ? 'index, follow, max-image-preview:large' : 'noindex, nofollow')
  upsert('link[rel="canonical"]', () => { const link = document.createElement('link'); link.rel = 'canonical'; return link }, 'href', indexable ? url : null)
  for (const [key, name, value] of [
    ['property', 'og:title', meta.title], ['property', 'og:description', meta.description], ['property', 'og:url', url],
    ['property', 'og:image', absoluteUrl(OG_IMAGE.path)], ['name', 'twitter:title', meta.title], ['name', 'twitter:description', meta.description],
  ] as const) metaTag(key, name, indexable ? value : null)

  const data = structuredDataFor(meta)
  let script = document.getElementById('structured-data')
  if (!data) { script?.remove(); return }
  if (!script) {
    script = document.createElement('script')
    script.id = 'structured-data'
    script.setAttribute('type', 'application/ld+json')
    document.head.appendChild(script)
  }
  script.textContent = serializeJsonLd(data)
}

/** Keeps title, description, canonical, robots and Open Graph tags in sync with the current route. */
export function RouteHead() {
  const { pathname } = useLocation()
  useEffect(() => { applyHead(metaForPath(pathname)) }, [pathname])
  return null
}
