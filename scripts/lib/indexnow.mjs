// IndexNow (https://www.indexnow.org) — free protocol used by Bing, Yandex, Seznam, Naver and others
// to learn about new, updated and deleted URLs. Google does not use IndexNow; it relies on the sitemap.
//
// The key is public by design: it must be served at https://recepta.ca/<key>.txt.
export const INDEXNOW_KEY = '77148b3d7c86cd6ef6c3032a9f4fa767'
export const SITE_URL = 'https://recepta.ca'
export const HOST = 'recepta.ca'
export const ENDPOINT = 'https://api.indexnow.org/indexnow'
export const MAX_URLS_PER_REQUEST = 10_000

export const keyLocation = (key = INDEXNOW_KEY) => `${SITE_URL}/${key}.txt`

/**
 * Compare the previous deploy's seo-manifest.json with the new one.
 * Returns URLs that were added, changed (content hash differs) or removed.
 * A missing previous manifest means "first deploy": every URL counts as added.
 */
export function diffManifests(previous, next) {
  const before = previous?.urls ?? {}
  const after = next?.urls ?? {}
  const added = Object.keys(after).filter(url => !(url in before))
  const changed = Object.keys(after).filter(url => url in before && before[url] !== after[url])
  const removed = Object.keys(before).filter(url => !(url in after))
  return { added, changed, removed, all: [...added, ...changed, ...removed] }
}

/** Only URLs on our own host can be submitted with our key; anything else gets HTTP 422. */
export function validateUrls(urls) {
  const valid = []
  const rejected = []
  for (const url of new Set(urls)) {
    try {
      const parsed = new URL(url)
      if (parsed.protocol === 'https:' && parsed.host === HOST) valid.push(parsed.toString())
      else rejected.push(url)
    } catch { rejected.push(url) }
  }
  return { valid, rejected }
}

export function buildPayloads(urls, key = INDEXNOW_KEY) {
  const payloads = []
  for (let index = 0; index < urls.length; index += MAX_URLS_PER_REQUEST) {
    payloads.push({ host: HOST, key, keyLocation: keyLocation(key), urlList: urls.slice(index, index + MAX_URLS_PER_REQUEST) })
  }
  return payloads
}

const RESPONSES = {
  200: 'OK — URLs submitted',
  202: 'Accepted — key validation pending',
  400: 'Bad request — invalid format',
  403: 'Forbidden — key not valid (is the key file live?)',
  422: 'Unprocessable — URLs do not belong to the host or key mismatch',
  429: 'Too many requests — slow down',
}
export const describeStatus = status => RESPONSES[status] ?? `Unexpected HTTP ${status}`

/** Confirms https://recepta.ca/<key>.txt is live and contains the key. */
export async function verifyKeyFile({ fetchImpl = fetch, key = INDEXNOW_KEY } = {}) {
  try {
    const response = await fetchImpl(keyLocation(key), { signal: AbortSignal.timeout(10_000) })
    const body = (await response.text()).trim()
    return { ok: response.ok && body === key, status: response.status }
  } catch (error) {
    return { ok: false, status: 0, error: error.message }
  }
}

/** Submit URLs. Never throws; returns a result per request so callers can log it. */
export async function submitUrls(urls, { fetchImpl = fetch, key = INDEXNOW_KEY, dryRun = false, log = console.log } = {}) {
  const { valid, rejected } = validateUrls(urls)
  if (rejected.length) log(`[indexnow] skipping ${rejected.length} URL(s) not on ${HOST}: ${rejected.join(', ')}`)
  if (!valid.length) { log('[indexnow] nothing to submit'); return [] }
  const results = []
  for (const payload of buildPayloads(valid, key)) {
    if (dryRun) {
      log(`[indexnow] dry run — would POST ${payload.urlList.length} URL(s) to ${ENDPOINT}:\n  ${payload.urlList.join('\n  ')}`)
      results.push({ ok: true, status: 0, count: payload.urlList.length, dryRun: true })
      continue
    }
    try {
      const response = await fetchImpl(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20_000),
      })
      const ok = response.status === 200 || response.status === 202
      log(`[indexnow] ${payload.urlList.length} URL(s): HTTP ${response.status} ${describeStatus(response.status)}`)
      results.push({ ok, status: response.status, count: payload.urlList.length })
    } catch (error) {
      log(`[indexnow] request failed: ${error.message}`)
      results.push({ ok: false, status: 0, count: payload.urlList.length, error: error.message })
    }
  }
  return results
}

export async function fetchLiveManifest({ fetchImpl = fetch, siteUrl = SITE_URL } = {}) {
  try {
    const response = await fetchImpl(`${siteUrl}/seo-manifest.json`, { signal: AbortSignal.timeout(10_000), headers: { 'Cache-Control': 'no-cache' } })
    if (response.status === 404) return { status: 'missing', manifest: null }
    if (!response.ok) return { status: 'error', manifest: null, error: `HTTP ${response.status}` }
    const text = await response.text()
    try {
      const manifest = JSON.parse(text)
      return manifest && typeof manifest.urls === 'object' ? { status: 'ok', manifest } : { status: 'missing', manifest: null }
    } catch {
      // Before the first deploy with prerendering, the old SPA fallback answers every path with index.html.
      return /<html/i.test(text) ? { status: 'missing', manifest: null } : { status: 'error', manifest: null, error: 'invalid JSON' }
    }
  } catch (error) {
    return { status: 'error', manifest: null, error: error.message }
  }
}
