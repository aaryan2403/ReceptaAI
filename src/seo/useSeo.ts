import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { applyHead, type PageMeta } from './head'
import { metaForPath } from './routes'
import { trackPageView } from '../lib/analytics'

/** Keeps <head> in sync during client-side navigation. The prerendered HTML already carries the same tags. */
export function useSeo(meta?: PageMeta) {
  const { pathname } = useLocation()
  const resolved = meta ?? metaForPath(pathname)
  useEffect(() => {
    applyHead(resolved)
    trackPageView(pathname, resolved.title)
  }, [resolved, pathname])
  return resolved
}
