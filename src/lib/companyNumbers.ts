// Shared, side-effect-free helpers for the admin "Recepta Company Numbers" tab and its
// Netlify function. Phone rules mirror recepta_private.cn_normalize_phone() in the database.

export const LEAD_STATUSES = ['New', 'Called', 'Emailed', 'Callback', 'Not interested', 'Demo booked', 'Do not call'] as const
export const CALL_STATUSES = ['New', 'Called', 'Callback', 'Not interested', 'Demo booked', 'Do not call'] as const
export type LeadStatus = typeof LEAD_STATUSES[number]

export const INDUSTRIES = [
  'Plumber', 'HVAC', 'Electrician', 'Roofer', 'Dentist', 'Hair salon', 'Auto repair', 'Landscaper',
  'Cleaning service', 'Pest control', 'Locksmith', 'Garage door repair', 'Physiotherapy clinic',
  'Chiropractor', 'Veterinary clinic', 'Med spa', 'Law firm', 'Real estate agency', 'Moving company', 'Painter',
] as const

export const normalizePhone = (raw: unknown): string | null => {
  const text = String(raw ?? '').replace(/\s*(ext\.?|extension|x|#)\s*\d+\s*$/i, '')
  let digits = text.replace(/\D/g, '')
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1)
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(digits) ? `+1${digits}` : null
}

export const formatPhone = (e164: string | null | undefined) => {
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164 ?? '')
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : (e164 ?? '')
}

export const normalizeDomain = (raw: unknown): string | null => {
  const host = String(raw ?? '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[/?#:].*$/, '')
  return host && host.includes('.') ? host : null
}

// ---------------------------------------------------------------------------
// Import: CSV / Excel -> rows for cn_import_called_numbers()
// ---------------------------------------------------------------------------
export type ImportRow = { phone: string; name?: string; outcome?: string; date?: string; website?: string }
export type ImportPreview = { rows: ImportRow[]; valid: number; invalid: number; columns: Record<string, string>; error?: string }

export const parseCsv = (input: string): string[][] => {
  const text = input.replace(/^\uFEFF/, '')
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';'
    : (firstLine.match(/\t/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? '\t' : ','
  const rows: string[][] = []
  let row: string[] = [], cell = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"' && cell === '') quoted = true
    else if (c === delimiter) { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell); cell = ''
      if (row.some(v => v.trim() !== '')) rows.push(row)
      row = []
    } else cell += c
  }
  row.push(cell)
  if (row.some(v => v.trim() !== '')) rows.push(row)
  return rows
}

const HEADERS: Record<keyof ImportRow, RegExp> = {
  phone: /phone|tel|mobile|cell|number|contact\s*no/i,
  name: /business|company|name|organi[sz]ation/i,
  outcome: /outcome|result|status|disposition|response|notes?/i,
  date: /date|called\s*on|last\s*call|when/i,
  website: /website|url|domain|site|web/i,
}

const cellText = (value: unknown) => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10)
  return String(value ?? '').trim()
}

export const toIsoDate = (raw: string): string | undefined => {
  const s = raw.trim()
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(s)
  if (m) {
    const year = m[3].length === 2 ? `20${m[3]}` : m[3]
    let [month, day] = [Number(m[1]), Number(m[2])]
    if (month > 12 && day <= 12) [month, day] = [day, month]
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  }
  return undefined
}

export const mapImportTable = (table: unknown[][]): ImportPreview => {
  const rows = table.map(r => r.map(cellText)).filter(r => r.some(Boolean))
  if (!rows.length) return { rows: [], valid: 0, invalid: 0, columns: {}, error: 'The file is empty.' }
  const headerIndex = rows.slice(0, 5).findIndex(r => r.some(c => HEADERS.phone.test(c) && !normalizePhone(c)))
  const columns: Record<string, string> = {}
  const index: Partial<Record<keyof ImportRow, number>> = {}
  let body = rows
  if (headerIndex >= 0) {
    const header = rows[headerIndex]
    const taken = new Set<number>()
    for (const key of ['phone', 'website', 'date', 'outcome', 'name'] as (keyof ImportRow)[]) {
      const i = header.findIndex((h, n) => !taken.has(n) && HEADERS[key].test(h) && !(key === 'name' && /phone|web|site|url/i.test(h)))
      if (i >= 0) { index[key] = i; taken.add(i); columns[key] = header[i] }
    }
    body = rows.slice(headerIndex + 1)
  } else {
    const width = Math.max(...rows.map(r => r.length))
    const scores = Array.from({ length: width }, (_, i) => rows.filter(r => normalizePhone(r[i])).length)
    const best = scores.indexOf(Math.max(...scores))
    if (scores[best] > 0) { index.phone = best; columns.phone = `column ${best + 1}` }
  }
  if (index.phone === undefined) return { rows: [], valid: 0, invalid: 0, columns, error: 'No phone column found. Add a header such as "Phone".' }
  const out: ImportRow[] = []
  let valid = 0
  for (const r of body) {
    const pick = (k: keyof ImportRow) => (index[k] === undefined ? '' : r[index[k]!] ?? '').trim()
    const phone = pick('phone')
    if (!phone && !r.some(Boolean)) continue
    if (normalizePhone(phone)) valid++
    const row: ImportRow = { phone }
    const name = pick('name'), outcome = pick('outcome'), website = pick('website'), date = toIsoDate(pick('date'))
    if (name) row.name = name.slice(0, 200)
    if (outcome) row.outcome = outcome.slice(0, 300)
    if (website) row.website = website.slice(0, 300)
    if (date) row.date = date
    out.push(row)
  }
  return { rows: out, valid, invalid: out.length - valid, columns }
}

// ---------------------------------------------------------------------------
// Matching against numbers already called
// ---------------------------------------------------------------------------
export type CalledNumber = { phone_e164: string | null; website_domain: string | null; do_not_call: boolean }
export type CalledIndex = { phones: Set<string>; domains: Set<string>; dncPhones: Set<string>; dncDomains: Set<string> }

export const buildCalledIndex = (rows: CalledNumber[]): CalledIndex => {
  const index: CalledIndex = { phones: new Set(), domains: new Set(), dncPhones: new Set(), dncDomains: new Set() }
  for (const r of rows) {
    const phone = normalizePhone(r.phone_e164), domain = normalizeDomain(r.website_domain)
    if (phone) index.phones.add(phone)
    if (domain) index.domains.add(domain)
    if (r.do_not_call && phone) index.dncPhones.add(phone)
    if (r.do_not_call && domain) index.dncDomains.add(domain)
  }
  return index
}

// Website domains shared by many unrelated businesses never count as a match.
const SHARED_HOSTS = /(^|\.)(facebook|instagram|google|business\.site|wixsite|squarespace|godaddysites|yelp|linktr\.ee|sites\.google)\b/

export const hiddenReason = (item: { phone?: string | null; website?: string | null }, index: CalledIndex): 'do_not_call' | 'called' | null => {
  const phone = normalizePhone(item.phone)
  const domain = normalizeDomain(item.website)
  const domainUsable = domain && !SHARED_HOSTS.test(domain)
  if ((phone && index.dncPhones.has(phone)) || (domainUsable && index.dncDomains.has(domain))) return 'do_not_call'
  if ((phone && index.phones.has(phone)) || (domainUsable && index.domains.has(domain))) return 'called'
  return null
}

// ---------------------------------------------------------------------------
// Hot leads ordering: Canada with a public phone first, then other Canada, then the rest
// ---------------------------------------------------------------------------
export type HotLeadSortable = { country: string | null; phone_e164: string | null; confidence: number; created_at: string }
export const hotLeadRank = (l: HotLeadSortable) => (l.country === 'Canada' ? (l.phone_e164 ? 0 : 1) : 2)
export const sortHotLeads = <T extends HotLeadSortable>(leads: T[]) => [...leads].sort((a, b) =>
  hotLeadRank(a) - hotLeadRank(b) || b.confidence - a.confidence || b.created_at.localeCompare(a.created_at))

// ---------------------------------------------------------------------------
// CSV export (spreadsheet-safe)
// ---------------------------------------------------------------------------
export const toCsv = (rows: Record<string, unknown>[], columns: string[]) => {
  const cell = (v: unknown) => {
    let s = String(v ?? '')
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
    return `"${s.replace(/"/g, '""')}"`
  }
  return [columns.join(','), ...rows.map(r => columns.map(c => cell(r[c])).join(','))].join('\r\n')
}

export const safeHttpUrl = (url: string | null | undefined) => (/^https?:\/\//i.test(url ?? '') ? url! : undefined)

export const placesTextQuery = (industry: string, area: string) => `${industry.trim()} in ${area.trim()}, Canada`
