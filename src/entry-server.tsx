// Build-time renderer used by scripts/prerender.mjs. Not shipped to browsers.
import { StrictMode, Suspense } from 'react'
import { renderToString } from 'react-dom/server'
import { Routes } from 'react-router'
import { StaticRouter } from 'react-router'
import { notFoundRoute, publicRoutes } from './routes/publicRoutes'
import { appShellMeta, metaForPath, notFoundMeta, publicPages } from './seo/routes'
import { renderHeadHtml } from './seo/head'
import ConsentBanner from './components/ConsentBanner'

export { publicPages, appShellMeta, notFoundMeta }

export function render(url: string) {
  // Must mirror the tree in main.tsx so hydration matches (Suspense emits boundary markers).
  const html = renderToString(
    <StrictMode>
      <StaticRouter location={url}>
        <Suspense fallback={<div className="routeLoading" aria-busy="true" />}>
          <Routes>{publicRoutes}{notFoundRoute}</Routes>
        </Suspense>
        <ConsentBanner />
      </StaticRouter>
    </StrictMode>,
  )
  const meta = url === '/404' ? notFoundMeta : metaForPath(url)
  return { html, head: renderHeadHtml(meta), meta }
}

export const renderShellHead = () => renderHeadHtml(appShellMeta)
