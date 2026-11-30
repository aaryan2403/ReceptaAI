// Build-time only: renders public routes to static HTML (see scripts/prerender.mjs).
/* eslint-disable react-refresh/only-export-components -- build-time server entry, never hot-reloaded */
import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import { Route, Routes, StaticRouter } from 'react-router'
import { publicRoutes } from './routes/publicRoutes.tsx'
import NotFound from './pages/NotFound.tsx'

export { PUBLIC_PAGES, NOT_FOUND_META, PRIVATE_PREFIXES, SITE_URL, absoluteUrl, metaForPath, renderHeadTags } from './seo/site'

export function render(url: string) {
  return renderToString(
    <StrictMode>
      <StaticRouter location={url}>
        <Routes>
          {publicRoutes.map(route => <Route key={route.path} path={route.path} element={route.element} />)}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </StaticRouter>
    </StrictMode>,
  )
}
