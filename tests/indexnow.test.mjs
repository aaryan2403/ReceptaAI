import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, mkdtemp, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { buildPayloads, diffManifests, ENDPOINT, fetchLiveManifest, INDEXNOW_KEY, keyLocation, MAX_URLS_PER_REQUEST, submitUrls, validateUrls, verifyKeyFile } from '../scripts/lib/indexnow.mjs'

const manifest = urls => ({ site: 'https://recepta.ca', urls })
const quiet = () => {}

test('key is valid IndexNow format and its key file is published', async () => {
  assert.match(INDEXNOW_KEY, /^[a-zA-Z0-9-]{8,128}$/)
  assert.equal((await readFile(new URL(`../public/${INDEXNOW_KEY}.txt`, import.meta.url), 'utf8')).trim(), INDEXNOW_KEY)
  assert.equal(keyLocation(), `https://recepta.ca/${INDEXNOW_KEY}.txt`)
})

test('diffManifests reports only added, changed and removed URLs', () => {
  const diff = diffManifests(
    manifest({ 'https://recepta.ca/': 'a', 'https://recepta.ca/pricing': 'b', 'https://recepta.ca/old': 'c' }),
    manifest({ 'https://recepta.ca/': 'a', 'https://recepta.ca/pricing': 'B', 'https://recepta.ca/blog': 'd' }),
  )
  assert.deepEqual(diff.added, ['https://recepta.ca/blog'])
  assert.deepEqual(diff.changed, ['https://recepta.ca/pricing'])
  assert.deepEqual(diff.removed, ['https://recepta.ca/old'])
  assert.equal(diff.all.length, 3)
})

test('unchanged deploys submit nothing; first deploy submits everything', () => {
  const same = manifest({ 'https://recepta.ca/': 'a' })
  assert.deepEqual(diffManifests(same, same).all, [])
  assert.deepEqual(diffManifests(null, same).added, ['https://recepta.ca/'])
})

test('validateUrls rejects other hosts, http and garbage, and de-duplicates', () => {
  const { valid, rejected } = validateUrls(['https://recepta.ca/a', 'https://recepta.ca/a', 'http://recepta.ca/b', 'https://evil.example/c', 'not a url'])
  assert.deepEqual(valid, ['https://recepta.ca/a'])
  assert.equal(rejected.length, 3)
})

test('payloads follow the IndexNow schema and are chunked at 10,000 URLs', () => {
  const urls = Array.from({ length: MAX_URLS_PER_REQUEST + 5 }, (_, index) => `https://recepta.ca/p${index}`)
  const payloads = buildPayloads(urls)
  assert.equal(payloads.length, 2)
  assert.deepEqual(Object.keys(payloads[0]).sort(), ['host', 'key', 'keyLocation', 'urlList'])
  assert.equal(payloads[0].host, 'recepta.ca')
  assert.equal(payloads[1].urlList.length, 5)
})

test('submitUrls posts JSON to the IndexNow endpoint and treats 200/202 as success', async () => {
  const calls = []
  const fetchImpl = async (url, options) => { calls.push({ url, options }); return { status: calls.length === 1 ? 202 : 200 } }
  const results = await submitUrls(['https://recepta.ca/pricing'], { fetchImpl, log: quiet })
  assert.equal(calls[0].url, ENDPOINT)
  assert.equal(calls[0].options.method, 'POST')
  assert.match(calls[0].options.headers['Content-Type'], /application\/json/)
  assert.deepEqual(JSON.parse(calls[0].options.body).urlList, ['https://recepta.ca/pricing'])
  assert.equal(results[0].ok, true)
})

test('submitUrls reports errors without throwing', async () => {
  const logs = []
  const forbidden = await submitUrls(['https://recepta.ca/'], { fetchImpl: async () => ({ status: 403 }), log: message => logs.push(message) })
  assert.equal(forbidden[0].ok, false)
  assert.match(logs.join('\n'), /key not valid/)
  const network = await submitUrls(['https://recepta.ca/'], { fetchImpl: async () => { throw new Error('offline') }, log: quiet })
  assert.equal(network[0].ok, false)
  assert.equal(network[0].error, 'offline')
})

test('dry run never calls the network', async () => {
  const results = await submitUrls(['https://recepta.ca/'], { fetchImpl: async () => { throw new Error('should not fetch') }, dryRun: true, log: quiet })
  assert.equal(results[0].dryRun, true)
})

test('verifyKeyFile requires the exact key in the response body', async () => {
  assert.equal((await verifyKeyFile({ fetchImpl: async () => ({ ok: true, status: 200, text: async () => `${INDEXNOW_KEY}\n` }) })).ok, true)
  assert.equal((await verifyKeyFile({ fetchImpl: async () => ({ ok: true, status: 200, text: async () => '<html>' }) })).ok, false)
})

test('fetchLiveManifest treats the old SPA fallback (HTML) and 404 as "no previous manifest"', async () => {
  assert.equal((await fetchLiveManifest({ fetchImpl: async () => ({ ok: true, status: 200, text: async () => '<!doctype html><html></html>' }) })).status, 'missing')
  assert.equal((await fetchLiveManifest({ fetchImpl: async () => ({ ok: false, status: 404 }) })).status, 'missing')
  assert.equal((await fetchLiveManifest({ fetchImpl: async () => ({ ok: false, status: 500 }) })).status, 'error')
  const ok = await fetchLiveManifest({ fetchImpl: async () => ({ ok: true, status: 200, text: async () => JSON.stringify(manifest({ 'https://recepta.ca/': 'x' })) }) })
  assert.equal(ok.status, 'ok')
})

test('Netlify plugin submits only changed URLs in production and skips other contexts', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'indexnow-'))
  await writeFile(join(dir, 'seo-manifest.json'), JSON.stringify(manifest({ 'https://recepta.ca/': 'same', 'https://recepta.ca/pricing': 'new' })))
  const originalFetch = globalThis.fetch
  const originalLog = console.log
  const posted = []
  globalThis.fetch = async (url, options) => {
    if (url.endsWith('/seo-manifest.json')) return { ok: true, status: 200, text: async () => JSON.stringify(manifest({ 'https://recepta.ca/': 'same', 'https://recepta.ca/pricing': 'old' })) }
    if (url.endsWith(`${INDEXNOW_KEY}.txt`)) return { ok: true, status: 200, text: async () => INDEXNOW_KEY }
    if (url === ENDPOINT) { posted.push(JSON.parse(options.body)); return { status: 200 } }
    throw new Error(`unexpected fetch ${url}`)
  }
  console.log = quiet
  try {
    const plugin = await import(`../netlify/plugins/indexnow/index.js?${Date.now()}`)
    process.env.CONTEXT = 'deploy-preview'
    await plugin.onPreBuild()
    await plugin.onSuccess({ constants: { PUBLISH_DIR: dir } })
    assert.equal(posted.length, 0)
    process.env.CONTEXT = 'production'
    await plugin.onPreBuild()
    await plugin.onSuccess({ constants: { PUBLISH_DIR: dir } })
    assert.equal(posted.length, 1)
    assert.deepEqual(posted[0].urlList, ['https://recepta.ca/pricing'])
  } finally {
    globalThis.fetch = originalFetch
    console.log = originalLog
    delete process.env.CONTEXT
  }
})
