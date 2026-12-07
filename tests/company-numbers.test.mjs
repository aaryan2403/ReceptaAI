import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const bundle = async (file, plugins = []) => {
  const result = await build({ entryPoints: [file], bundle: true, platform: 'node', format: 'esm', write: false, plugins })
  return import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'))
}
const lib = await bundle('src/lib/companyNumbers.ts')

test('phones normalize to +1XXXXXXXXXX from any common format', () => {
  for (const raw of ['(647) 555-0177', '647-555-0177', '647.555.0177', '6475550177', '+1 647 555 0177', '1-647-555-0177', '+16475550177', '647 555 0177 ext. 22', 6475550177])
    assert.equal(lib.normalizePhone(raw), '+16475550177', String(raw))
  for (const bad of ['', null, '986-7007', '047-986-7007', '647-086-7007', '+44 20 7946 0958', 'call us'])
    assert.equal(lib.normalizePhone(bad), null, String(bad))
  assert.equal(lib.formatPhone('+16475550177'), '(647) 555-0177')
  assert.equal(lib.normalizeDomain('https://www.Lalo-Plumbing.ca/contact?x=1'), 'lalo-plumbing.ca')
})

test('a mixed-format CSV import maps columns, normalizes and counts invalid rows', () => {
  const csv = '﻿Business name,Phone,Industry,City,Province,Website,Data source\r\n' +
    '"Lalo Plumbing, Inc.",(647) 555-0177,Plumber,Toronto,ON,https://lalo.example.ca,Google\r\n' +
    'Brens Electric,416.555.0199,Electrician,Toronto,ON,,Yelp\n' +
    'Bad Row,555-0100,Plumber,Toronto,ON,,Manual\n' +
    'Dup,+1 647 555 0177,Plumber,Toronto,ON,,Manual\n\n'
  const preview = lib.mapImportTable(lib.parseCsv(csv))
  assert.equal(preview.error, undefined)
  assert.deepEqual(preview.columns, { phone: 'Phone', website: 'Website', name: 'Business name' })
  assert.equal(preview.rows.length, 4)
  assert.equal(preview.valid, 3)
  assert.equal(preview.invalid, 1)
  assert.deepEqual(preview.rows[0], { phone: '(647) 555-0177', name: 'Lalo Plumbing, Inc.', website: 'https://lalo.example.ca' })
})

test('Excel-style tables with outcome and date columns, and headerless files', () => {
  const excel = [['Company', 'Tel', 'Outcome', 'Called on'], ['A Co', 4165550111, 'Not interested', new Date('2026-11-02T00:00:00Z')], ['B Co', '905 555 0122', 'Do not call', '11/30/2026']]
  const preview = lib.mapImportTable(excel)
  assert.deepEqual(preview.rows, [
    { phone: '4165550111', name: 'A Co', outcome: 'Not interested', date: '2026-11-02' },
    { phone: '905 555 0122', name: 'B Co', outcome: 'Do not call', date: '2026-11-30' },
  ])
  const headerless = lib.mapImportTable(lib.parseCsv('Acme;416-555-0111\nBeta;(905) 555-0122\n'))
  assert.equal(headerless.columns.phone, 'column 2')
  assert.equal(headerless.valid, 2)
  assert.match(lib.mapImportTable([['Name', 'City'], ['A', 'B']]).error, /No phone column/)
})

test('numbers already called are hidden by phone, with website domain as a backup', () => {
  const index = lib.buildCalledIndex([
    { phone_e164: '+16475550177', website_domain: null, do_not_call: false },
    { phone_e164: null, website_domain: 'brens.example.ca', do_not_call: false },
    { phone_e164: '+19055550122', website_domain: null, do_not_call: true },
    { phone_e164: null, website_domain: 'facebook.com', do_not_call: false },
  ])
  assert.equal(lib.hiddenReason({ phone: '647-555-0177' }, index), 'called')
  assert.equal(lib.hiddenReason({ phone: '416-555-0000', website: 'https://www.brens.example.ca/about' }, index), 'called')
  assert.equal(lib.hiddenReason({ phone: '(905) 555-0122' }, index), 'do_not_call')
  assert.equal(lib.hiddenReason({ phone: '416-555-0001', website: 'https://facebook.com/somebiz' }, index), null)
  assert.equal(lib.hiddenReason({ phone: null, website: null }, index), null)
})

test('hot leads put Canada with a phone first, then by confidence and recency', () => {
  const leads = [
    { id: 'us', country: 'United States', phone_e164: null, confidence: 5, created_at: '2026-12-01' },
    { id: 'ca-nophone', country: 'Canada', phone_e164: null, confidence: 5, created_at: '2026-12-01' },
    { id: 'ca-3', country: 'Canada', phone_e164: '+14165550100', confidence: 3, created_at: '2026-12-05' },
    { id: 'ca-5-old', country: 'Canada', phone_e164: '+14165550101', confidence: 5, created_at: '2026-11-01' },
    { id: 'ca-5-new', country: 'Canada', phone_e164: '+14165550102', confidence: 5, created_at: '2026-12-02' },
  ]
  assert.deepEqual(lib.sortHotLeads(leads).map(l => l.id), ['ca-5-new', 'ca-5-old', 'ca-3', 'ca-nophone', 'us'])
})

test('CSV export escapes quotes and blocks spreadsheet formulas; links must be http(s)', () => {
  const csv = lib.toCsv([{ name: 'He said "hi"', phone: '=HYPERLINK("x")' }], ['name', 'phone'])
  assert.equal(csv, 'name,phone\r\n"He said ""hi""","\'=HYPERLINK(""x"")"')
  assert.equal(lib.safeHttpUrl('javascript:alert(1)'), undefined)
  assert.equal(lib.safeHttpUrl('https://ok.example'), 'https://ok.example')
  assert.equal(lib.placesTextQuery(' Plumber ', 'Mississauga, ON '), 'Plumber in Mississauga, ON, Canada')
})

// ---------------------------------------------------------------------------
// Netlify function: Places search with hard cap, hiding and place-ID-only storage
// ---------------------------------------------------------------------------
const state = {}
const fakeDb = {
  auth: { getUser: async token => token === 'admin' ? { data: { user: { email: 'admin@example.test' } }, error: null } : token === 'client' ? { data: { user: { email: 'client@example.test' } }, error: null } : { data: { user: null }, error: new Error('bad') } },
  rpc: async (name, args) => {
    assert.equal(name, 'cn_places_consume')
    const key = args.p_sku
    state.used[key] = (state.used[key] ?? 0) + 1
    if (state.used[key] > args.p_daily_cap) { state.used[key]--; return { data: false, error: null } }
    return { data: true, error: null }
  },
  from: table => {
    const q = { filters: [] }
    const result = () => {
      if (table === 'called_numbers') return { data: q.range[0] === 0 ? state.called : [], error: null }
      if (table === 'cn_places') return { data: state.places.filter(p => !q.in || q.in.includes(p.place_id)), error: null }
      if (table === 'cn_places_usage') return { data: Object.entries(state.used).map(([sku, requests]) => ({ day: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }), sku, requests })), error: null }
      return { data: [], error: null }
    }
    const chain = {
      select: () => chain,
      range: (a, b) => { q.range = [a, b]; return Promise.resolve(result()) },
      gte: () => Promise.resolve(result()),
      in: (_c, ids) => { q.in = ids; return Promise.resolve(result()) },
      upsert: rows => { state.upserts.push(...rows); return Promise.resolve({ error: null }) },
      then: (resolve, reject) => Promise.resolve(result()).then(resolve, reject),
    }
    return chain
  },
}
globalThis.__cnDb = fakeDb
const fn = (await bundle('netlify/functions/admin-company-numbers.ts', [{ name: 'mock', setup(b) {
  b.onResolve({ filter: /^@supabase\/supabase-js$/ }, a => ({ path: a.path, namespace: 'mock' }))
  b.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({ loader: 'js', contents: 'export const createClient=()=>globalThis.__cnDb' }))
} }])).default
process.env.SUPABASE_URL = 'https://synthetic.test'; process.env.SUPABASE_SECRET_KEY = 'synthetic'; process.env.ADMIN_EMAIL = 'admin@example.test'
const call = (body, token = 'admin') => fn(new Request('https://recepta.test', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }))
const place = (id, phone, extra = {}) => ({ id, displayName: { text: 'Biz ' + id }, formattedAddress: 'Toronto, ON', nationalPhoneNumber: phone, websiteUri: `https://${id.toLowerCase()}.example.ca`, rating: 4.6, userRatingCount: 12, googleMapsUri: 'https://maps.google.com/?cid=1', businessStatus: 'OPERATIONAL', ...extra })
const originalFetch = globalThis.fetch

test('non-admins are refused before any Google request', async () => {
  Object.assign(state, { used: {}, called: [], places: [], upserts: [], google: [] })
  globalThis.fetch = async () => { throw new Error('no external requests expected') }
  assert.equal((await call({ action: 'usage' }, 'client')).status, 403)
  assert.equal((await call({ action: 'usage' }, 'nobody')).status, 401)
})

test('search uses a field mask, hides called and DNC numbers, stores only place IDs and stops at the daily cap', async () => {
  Object.assign(state, { used: {}, places: [{ place_id: 'KNOWNdemo0001', status: 'Callback' }], upserts: [], google: [],
    called: [{ phone_e164: '+16475550177', website_domain: null, do_not_call: false }, { phone_e164: '+19055550122', website_domain: null, do_not_call: true }] })
  process.env.GOOGLE_PLACES_API_KEY = 'synthetic-key'
  process.env.GOOGLE_PLACES_DAILY_SEARCH_CAP = '2'
  globalThis.fetch = async (url, init) => {
    state.google.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) })
    const page = state.google.length
    return new Response(JSON.stringify({
      places: page === 1
        ? [place('AAAAAAAAAA01', '(416) 555-0100'), place('AAAAAAAAAA02', '(647) 555-0177'), place('AAAAAAAAAA03', '905-555-0122'), place('KNOWNdemo0001', '(416) 555-0199'), place('AAAAAAAAAA04', '416-555-0104', { businessStatus: 'CLOSED_PERMANENTLY' })]
        : [place('BBBBBBBBBB0' + page, '(416) 555-020' + page)],
      nextPageToken: 'next-' + page,
    }), { status: 200 })
  }
  const response = await call({ action: 'search', industry: 'Plumber', area: 'Toronto, ON', count: 60 })
  const body = await response.json()
  assert.equal(response.status, 200, JSON.stringify(body))
  assert.equal(state.google.length, 2, 'hard daily cap stops further pages')
  assert.equal(body.capReached, true)
  assert.equal(state.google[0].url, 'https://places.googleapis.com/v1/places:searchText')
  assert.equal(state.google[0].headers['X-Goog-Api-Key'], 'synthetic-key')
  assert.match(state.google[0].headers['X-Goog-FieldMask'], /^places\.id,places\.displayName,.*nextPageToken$/)
  assert.deepEqual(state.google[0].body, { textQuery: 'Plumber in Toronto, ON, Canada', pageSize: 20, regionCode: 'CA', languageCode: 'en' })
  assert.equal(state.google[1].body.pageToken, 'next-1')
  assert.deepEqual(body.places.map(p => p.placeId), ['AAAAAAAAAA01', 'BBBBBBBBBB02'])
  assert.equal(body.places[0].phone, '+14165550100')
  assert.deepEqual(body.hidden, { called: 2, doNotCall: 1, closed: 1 })
  assert.deepEqual(state.upserts, [{ place_id: 'AAAAAAAAAA01', industry: 'Plumber', area: 'Toronto, ON' }, { place_id: 'BBBBBBBBBB02', industry: 'Plumber', area: 'Toronto, ON' }])
  assert.ok(state.upserts.every(r => Object.keys(r).length === 3), 'nothing from Google except the place ID is stored')
  assert.equal(body.usage.textSearch.today, 2)
  assert.equal(body.usage.textSearch.dailyCap, 2)
  assert.equal(JSON.stringify(body).includes('synthetic-key'), false)

  const blocked = await (await call({ action: 'search', industry: 'Plumber', area: 'Toronto, ON', count: 20 })).json()
  assert.equal(blocked.capReached, true)
  assert.equal(state.google.length, 2, 'no request once the cap is used up')
  delete process.env.GOOGLE_PLACES_DAILY_SEARCH_CAP
})

test('details fetches saved places fresh and the cap can never exceed the free tier', async () => {
  Object.assign(state, { used: {}, called: [], upserts: [], google: [], places: [{ place_id: 'AAAAAAAAAA01', status: 'Called' }] })
  globalThis.fetch = async (url, init) => { state.google.push({ url: String(url), headers: init.headers }); return new Response(JSON.stringify(place('AAAAAAAAAA01', '(416) 555-0100')), { status: 200 }) }
  const body = await (await call({ action: 'details', placeIds: ['AAAAAAAAAA01', 'NOTSAVED00001', '../bad'] })).json()
  assert.equal(state.google.length, 1)
  assert.equal(state.google[0].url, 'https://places.googleapis.com/v1/places/AAAAAAAAAA01')
  assert.doesNotMatch(state.google[0].headers['X-Goog-FieldMask'], /places\./)
  assert.equal(body.places[0].status, 'Called')
  process.env.GOOGLE_PLACES_DAILY_SEARCH_CAP = '5000'
  const usage = (await (await call({ action: 'usage' })).json()).usage
  assert.ok(usage.textSearch.dailyCap * 31 < usage.freeMonthly, 'a misconfigured cap is clamped below the free monthly allowance')
  delete process.env.GOOGLE_PLACES_DAILY_SEARCH_CAP
  delete process.env.GOOGLE_PLACES_API_KEY
  assert.equal((await (await call({ action: 'usage' })).json()).usage.configured, false)
})

test.after(() => { globalThis.fetch = originalFetch })
