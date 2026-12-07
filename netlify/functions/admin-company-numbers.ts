import type { SupabaseClient } from '@supabase/supabase-js'
import { json, requestAuth } from '../lib/requestAuth'
import { buildCalledIndex, hiddenReason, normalizePhone, placesTextQuery, type CalledNumber } from '../../src/lib/companyNumbers'

// Google Places API (New). Text Search and Place Details with these fields bill as the "Enterprise"
// SKUs, each with 1,000 free requests per month. A hard daily cap (default 30 each, i.e. <= 930 per
// month) is enforced in the database before every request, so usage cannot exceed the free tier.
// Only place IDs are stored (Maps Platform terms); names, phones and ratings are fetched fresh.
const TEXT_SEARCH_FIELDS = [
  'places.id', 'places.displayName', 'places.formattedAddress', 'places.nationalPhoneNumber',
  'places.websiteUri', 'places.rating', 'places.userRatingCount', 'places.googleMapsUri', 'places.businessStatus',
  'nextPageToken',
].join(',')
const DETAILS_FIELDS = 'id,displayName,formattedAddress,nationalPhoneNumber,websiteUri,rating,userRatingCount,googleMapsUri,businessStatus'
const FREE_MONTHLY = 1000

type GooglePlace = {
  id?: string; displayName?: { text?: string }; formattedAddress?: string; nationalPhoneNumber?: string
  websiteUri?: string; rating?: number; userRatingCount?: number; googleMapsUri?: string; businessStatus?: string
}
export type PlaceResult = {
  placeId: string; name: string; address: string; phone: string | null; website: string | null
  rating: number | null; reviews: number | null; mapsUri: string | null; status: string
}

const caps = () => ({
  text_search: Math.max(0, Math.min(Number(process.env.GOOGLE_PLACES_DAILY_SEARCH_CAP ?? 30), 32)),
  place_details: Math.max(0, Math.min(Number(process.env.GOOGLE_PLACES_DAILY_DETAILS_CAP ?? 30), 32)),
})

const toResult = (p: GooglePlace, status = 'New'): PlaceResult | null => p.id ? {
  placeId: p.id,
  name: p.displayName?.text ?? 'Unnamed business',
  address: p.formattedAddress ?? '',
  phone: normalizePhone(p.nationalPhoneNumber),
  website: p.websiteUri && /^https?:\/\//i.test(p.websiteUri) ? p.websiteUri : null,
  rating: typeof p.rating === 'number' ? p.rating : null,
  reviews: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
  mapsUri: p.googleMapsUri && /^https:\/\//i.test(p.googleMapsUri) ? p.googleMapsUri : null,
  status,
} : null

async function consume(db: SupabaseClient, sku: 'text_search' | 'place_details') {
  const cap = caps()[sku]
  const { data, error } = await db.rpc('cn_places_consume', { p_sku: sku, p_daily_cap: cap })
  if (error) throw new Error('Could not check the daily Google limit.')
  return data === true
}

async function usage(db: SupabaseClient) {
  const now = new Date()
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10)
  const { data, error } = await db.from('cn_places_usage').select('day, sku, requests').gte('day', monthStart)
  if (error) throw new Error('Could not load Google usage.')
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })
  const sum = (sku: string, onlyToday = false) => (data ?? []).filter(r => r.sku === sku && (!onlyToday || r.day === today)).reduce((n, r) => n + r.requests, 0)
  const c = caps()
  return {
    configured: Boolean(process.env.GOOGLE_PLACES_API_KEY),
    freeMonthly: FREE_MONTHLY,
    textSearch: { month: sum('text_search'), today: sum('text_search', true), dailyCap: c.text_search },
    placeDetails: { month: sum('place_details'), today: sum('place_details', true), dailyCap: c.place_details },
  }
}

async function google(path: string, init: RequestInit, fieldMask: string) {
  const key = process.env.GOOGLE_PLACES_API_KEY
  if (!key) throw new Error('Google Places is not configured. Add GOOGLE_PLACES_API_KEY in Netlify.')
  const response = await fetch(`https://places.googleapis.com/v1/${path}`, {
    ...init, headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': fieldMask },
  })
  if (!response.ok) {
    const status = response.status
    throw new Error(status === 403 ? 'Google rejected the API key. Check that Places API (New) is enabled for it.'
      : status === 429 ? 'Google quota reached for now. Try again later.' : `Google Places request failed (${status}).`)
  }
  return response.json()
}

async function calledIndex(db: SupabaseClient) {
  const rows: CalledNumber[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('called_numbers').select('phone_e164, website_domain, do_not_call').range(from, from + 999)
    if (error) throw new Error('Could not load called numbers.')
    rows.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  return buildCalledIndex(rows)
}

export default async (request: Request) => {
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' })
  try {
    const auth = await requestAuth(request, true)
    if ('response' in auth) return auth.response
    const db = auth.db
    let body: Record<string, unknown>
    try { body = await request.json() } catch { return json(400, { error: 'Invalid JSON.' }) }

    if (body.action === 'usage') return json(200, { usage: await usage(db) })

    if (body.action === 'search') {
      const industry = typeof body.industry === 'string' ? body.industry.trim() : ''
      const area = typeof body.area === 'string' ? body.area.trim() : ''
      const want = Math.max(1, Math.min(Number(body.count) || 20, 60))
      let pageToken = typeof body.pageToken === 'string' && body.pageToken.length < 2000 ? body.pageToken : undefined
      if (!industry || industry.length > 60 || !area || area.length > 80) return json(400, { error: 'Choose an industry and a Canadian city or area.' })

      const index = await calledIndex(db)
      const { data: known, error: knownError } = await db.from('cn_places').select('place_id, status')
      if (knownError) throw new Error('Could not load saved places.')
      const knownStatus = new Map((known ?? []).map(k => [k.place_id as string, k.status as string]))

      const places: PlaceResult[] = []
      const hidden = { called: 0, doNotCall: 0, closed: 0 }
      let capReached = false, requests = 0
      do {
        if (!(await consume(db, 'text_search'))) { capReached = true; break }
        requests++
        const data = await google('places:searchText', {
          method: 'POST',
          body: JSON.stringify({ textQuery: placesTextQuery(industry, area), pageSize: 20, regionCode: 'CA', languageCode: 'en', ...(pageToken ? { pageToken } : {}) }),
        }, TEXT_SEARCH_FIELDS) as { places?: GooglePlace[]; nextPageToken?: string }
        for (const raw of data.places ?? []) {
          const status = raw.id ? knownStatus.get(raw.id) : undefined
          const place = toResult(raw, status ?? 'New')
          if (!place) continue
          if (raw.businessStatus && raw.businessStatus !== 'OPERATIONAL') { hidden.closed++; continue }
          const reason = status === 'Do not call' ? 'do_not_call' : hiddenReason(place, index)
          if (reason === 'do_not_call') { hidden.doNotCall++; continue }
          if (reason === 'called' || (status && status !== 'New')) { hidden.called++; continue }
          if (!places.some(p => p.placeId === place.placeId)) places.push(place)
        }
        pageToken = data.nextPageToken
      } while (places.length < want && pageToken && requests < 3)

      // Keep only the place ID (allowed indefinitely) so status and notes can be attached later.
      const fresh = places.filter(p => !knownStatus.has(p.placeId)).map(p => ({ place_id: p.placeId, industry, area }))
      if (fresh.length) {
        const { error } = await db.from('cn_places').upsert(fresh, { onConflict: 'place_id', ignoreDuplicates: true })
        if (error) throw new Error('Could not save place IDs.')
      }
      return json(200, { places: places.slice(0, want), hidden, nextPageToken: pageToken ?? null, capReached, usage: await usage(db) })
    }

    if (body.action === 'details') {
      const ids = Array.isArray(body.placeIds) ? body.placeIds.filter((id): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]{10,300}$/.test(id)).slice(0, 10) : []
      if (!ids.length) return json(400, { error: 'Choose saved places to load.' })
      const { data: saved, error } = await db.from('cn_places').select('place_id, status').in('place_id', ids)
      if (error) throw new Error('Could not load saved places.')
      const statusById = new Map((saved ?? []).map(s => [s.place_id as string, s.status as string]))
      const index = await calledIndex(db)
      const places: PlaceResult[] = []
      let capReached = false
      for (const id of ids) {
        if (!statusById.has(id)) continue
        if (!(await consume(db, 'place_details'))) { capReached = true; break }
        const raw = await google(`places/${encodeURIComponent(id)}`, { method: 'GET' }, DETAILS_FIELDS) as GooglePlace
        const place = toResult(raw, statusById.get(id))
        if (place && statusById.get(id) !== 'Do not call' && hiddenReason(place, index) !== 'do_not_call') places.push(place)
      }
      return json(200, { places, capReached, usage: await usage(db) })
    }

    return json(400, { error: 'Unknown action.' })
  } catch (error) {
    return json(400, { error: error instanceof Error ? error.message : 'Could not complete the request.' })
  }
}
