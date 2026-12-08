import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'

const ADMIN = '11111111-1111-4111-8111-111111111111'
const CLIENT = '22222222-2222-4222-8222-222222222222'
const SECRET = 'a'.repeat(40)
const TABLES = ['lf_leads', 'lf_seen_urls', 'lf_runs', 'lf_settings', 'called_numbers', 'cn_places', 'cn_places_usage']
let db

const as = async (role, sub) => {
  await db.exec('reset role')
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [sub ?? ''])
  if (role) await db.exec(`set role ${role}`)
}

const lead = (over = {}) => ({
  business_name: 'Acme Plumbing', name_key: 'acme plumbing', industry: 'Plumbing', city: 'Austin', country: 'United States',
  lead_type: 'PAIN', confidence: 4, quote: 'we keep missing calls', source_url: 'https://reddit.com/r/x/1', url_key: 'reddit.com/r/x/1',
  source: 'reddit', posted_date: '2026-12-01', opening_message: 'Hi', email: 'info@acme.com', email_source_url: 'https://acme.com/contact',
  website_domain: 'https://www.Acme.com/contact', no_solicit: false, contact_route: 'Email', ...over,
})

test.before(async () => {
  db = new PGlite()
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to authenticated,anon,service_role;
    grant execute on function auth.uid() to authenticated,anon,service_role;
    create schema recepta_private; grant usage on schema recepta_private to authenticated,service_role;
    grant usage on schema public to anon,authenticated,service_role;`)
  await db.exec(await readFile('supabase/migrations/20261207210000_recepta_company_numbers.sql', 'utf8'))
  await db.exec(await readFile('supabase/migrations/20261208030000_called_numbers_bulk_delete.sql', 'utf8'))
  await db.query('insert into recepta_private.company_numbers_admins(user_id) values ($1)', [ADMIN])
  await db.query('insert into recepta_private.lf_ingest_keys(key_hash,label) values ($1,$2)',
    [createHash('sha256').update(SECRET).digest('hex'), 'test'])
})

test('phone normalization covers mixed North American formats', async () => {
  const cases = {
    '(647) 555-0177': '+16475550177', '647.555.0177': '+16475550177', '1-647-555-0177': '+16475550177',
    '+1 647 555 0177': '+16475550177', '6475550177': '+16475550177', '647-555-0177 ext. 22': '+16475550177',
    '(800) 568-7359': '+18005687359', '986-7007': null, '+44 20 7946 0958': null, '(147) 986-7007': null, '': null,
  }
  for (const [input, expected] of Object.entries(cases)) {
    assert.equal((await db.query('select recepta_private.cn_normalize_phone($1) p', [input])).rows[0].p, expected, input)
  }
  assert.equal((await db.query("select recepta_private.cn_normalize_domain('https://www.AnTec.ca/contact?x=1') d")).rows[0].d, 'antec.ca')
})

test('lead finder ingest needs the secret, works with the public key role, and only touches lf_ tables', async () => {
  await as('anon')
  await assert.rejects(db.query("select lf_ingest('wrong-secret-wrong-secret-wrong-secret!!','settings')"), /invalid ingest secret/)
  const settings = (await db.query("select lf_ingest($1,'settings') r", [SECRET])).rows[0].r
  assert.equal(settings.exa_enabled, true)
  assert.equal(Number(settings.exa_remaining_usd), 10)
  const ins = (await db.query("select lf_ingest($1,'insert_lead',$2) r", [SECRET, lead()])).rows[0].r
  assert.equal(ins.inserted, true)
  const again = (await db.query("select lf_ingest($1,'insert_lead',$2) r", [SECRET, lead({ url_key: 'other/1' })])).rows[0].r
  assert.equal(again.inserted, false, 'same business name is deduplicated')
  await db.query("select lf_ingest($1,'mark_seen',$2)", [SECRET, { rows: [{ url_key: 'x.com/1', verdict: 'EXCLUDE', reason: 'agency' }] }])
  const seen = (await db.query("select lf_ingest($1,'seen',$2) r", [SECRET, { keys: ['x.com/1', 'reddit.com/r/x/1', 'new.com/2'] }])).rows[0].r
  assert.deepEqual(seen.seen.sort(), ['reddit.com/r/x/1', 'x.com/1'])
  const names = (await db.query("select lf_ingest($1,'names',$2) r", [SECRET, { keys: ['acme plumbing', 'zzz'] }])).rows[0].r
  assert.deepEqual(names.existing, ['acme plumbing'])
  // Exa switches itself off when the one-time credit runs low
  const run = (await db.query("select lf_ingest($1,'log_run',$2) r", [SECRET, { started_at: '2026-12-07T10:00:00Z', finished_at: '2026-12-07T10:05:00Z', new_leads: 1, exa_cost_usd: 8.7 }])).rows[0].r
  assert.equal(run.exa_enabled, false)
  // the anon role still cannot read any table directly
  for (const t of TABLES) await assert.rejects(db.query(`select * from ${t}`), /permission denied/, t)
  await assert.rejects(db.query('select * from clients_does_not_matter'), /does not exist|permission/)
  await as(null)
  const row = (await db.query("select website_domain, status, phone_e164 from lf_leads where url_key='reddit.com/r/x/1'")).rows[0]
  assert.deepEqual(row, { website_domain: 'acme.com', status: 'New', phone_e164: null })
})

test('a client (non-admin) login sees zero rows in every new table and cannot write', async () => {
  await as(null)
  await db.query("insert into called_numbers(phone_e164,business_name) values ('(416) 555-0199','Seed Co')")
  await db.query("insert into cn_places(place_id) values ('ChIJ_seed_place_0001')")
  await db.query("insert into cn_places_usage(day,sku,requests) values (current_date,'text_search',3) on conflict do nothing")
  await as('authenticated', CLIENT)
  for (const t of TABLES) assert.equal(Number((await db.query(`select count(*) n from ${t}`)).rows[0].n), 0, t)
  assert.equal((await db.query('select cn_is_admin() a')).rows[0].a, false)
  await assert.rejects(db.query("insert into called_numbers(phone_e164) values ('+14165550100')"), /row-level security/)
  assert.equal((await db.query("update lf_leads set status='Called' returning id")).rows.length, 0)
  await assert.rejects(db.query(`select cn_import_called_numbers('[{"phone":"4165550100"}]')`), /Admin access required/)
  await assert.rejects(db.query("select cn_set_status('place','ChIJ_seed_place_0001','Called')"), /Admin access required/)
  await assert.rejects(db.query("select cn_places_consume('text_search',30)"), /permission denied/)
  await assert.rejects(db.query('select * from recepta_private.company_numbers_admins'), /permission denied/)
  await assert.rejects(db.query('select * from recepta_private.lf_ingest_keys'), /permission denied/)
})

test('admin import normalizes mixed formats, skips invalid rows, maps outcomes and keeps websites', async () => {
  await as('authenticated', ADMIN)
  assert.equal((await db.query('select cn_is_admin() a')).rows[0].a, true)
  const rows = [
    { phone: '(647) 555-0177', name: 'Antec Plumbing Limited', website: 'https://www.antecplumbingltd.ca/' },
    { phone: '647.459.5633', name: 'Momentum Plumbing', outcome: 'not interested', date: '2026-11-20' },
    { phone: '+1 905 897 9555', outcome: 'Asked us not to call again - DNC' },
    { phone: '1-416-951-2777', outcome: 'call back Tuesday' },
    { phone: '6475550177' },
    { phone: '555-1234' },
    { phone: 'n/a' },
    { phone: '416 555 0199', name: 'Seed Co again' },
  ]
  const res = (await db.query('select cn_import_called_numbers($1) r', [JSON.stringify(rows)])).rows[0].r
  assert.deepEqual(res, { added: 4, updated: 1, invalid: 2, duplicates_in_file: 1 })
  const all = (await db.query('select phone_e164,status,website_domain,do_not_call,dnc_requested_at is not null dated from called_numbers order by phone_e164')).rows
  const by = Object.fromEntries(all.map(r => [r.phone_e164, r]))
  assert.equal(by['+16475550177'].website_domain, 'antecplumbingltd.ca')
  assert.equal(by['+16474595633'].status, 'Not interested')
  assert.equal(by['+19058979555'].status, 'Do not call')
  assert.equal(by['+19058979555'].do_not_call, true)
  assert.equal(by['+19058979555'].dated, true)
  assert.equal(by['+14169512777'].status, 'Callback')
})

test('do-not-call is permanent: cannot be deleted, reverted, or have its date changed', async () => {
  await as('authenticated', ADMIN)
  const before = (await db.query("select dnc_requested_at from called_numbers where phone_e164='+19058979555'")).rows[0].dnc_requested_at
  await db.query("update called_numbers set status='Called', notes='oops' where phone_e164='+19058979555'")
  const after = (await db.query("select status,do_not_call,dnc_requested_at,notes from called_numbers where phone_e164='+19058979555'")).rows[0]
  assert.equal(after.status, 'Do not call'); assert.equal(after.do_not_call, true)
  assert.deepEqual(after.dnc_requested_at, before); assert.equal(after.notes, 'oops')
  await assert.rejects(db.query("delete from called_numbers where phone_e164='+19058979555'"), /permanent/)
  await assert.rejects(db.query(`update called_numbers set do_not_call=false where phone_e164='+19058979555'`), /permission denied/)
  await db.query("delete from called_numbers where phone_e164='+14169512777'")
  assert.equal(Number((await db.query("select count(*) n from called_numbers where phone_e164='+14169512777'")).rows[0].n), 0)
})

test('status changes on leads and places add them to the called list; New does not', async () => {
  await as('authenticated', ADMIN)
  const id = (await db.query("select id from lf_leads where url_key='reddit.com/r/x/1'")).rows[0].id
  await db.query("select cn_set_status('lead',$1,'New')", [id])
  assert.equal(Number((await db.query("select count(*) n from called_numbers where website_domain='acme.com'")).rows[0].n), 0)
  await db.query("select cn_set_status('lead',$1,'Emailed')", [id])
  const row = (await db.query("select status,source,lead_id from called_numbers where website_domain='acme.com'")).rows[0]
  assert.equal(row.status, 'Emailed'); assert.equal(row.source, 'lead'); assert.equal(row.lead_id, id)
  assert.ok((await db.query('select status_changed_at from lf_leads where id=$1', [id])).rows[0].status_changed_at)

  await db.query("select cn_set_status('place','ChIJ_new_place_00002','Do not call','(289) 555-0142','Brampton Drains','bramptondrains.ca')")
  const placed = (await db.query("select status,do_not_call,place_id,website_domain from called_numbers where phone_e164='+12895550142'")).rows[0]
  assert.deepEqual(placed, { status: 'Do not call', do_not_call: true, place_id: 'ChIJ_new_place_00002', website_domain: 'bramptondrains.ca' })
  assert.equal((await db.query("select status from cn_places where place_id='ChIJ_new_place_00002'")).rows[0].status, 'Do not call')
  await assert.rejects(db.query("select cn_set_status('place','ChIJ_new_place_00002','Emailed')"), /Unknown status/)
})

test('Google Places hard daily cap', async () => {
  await as('service_role')
  const results = []
  for (let i = 0; i < 4; i++) results.push((await db.query("select cn_places_consume('place_details',3) ok")).rows[0].ok)
  assert.deepEqual(results, [true, true, true, false])
})

test('settings: admin can switch Exa but cannot fake spend', async () => {
  await as('authenticated', ADMIN)
  await db.query('update lf_settings set exa_enabled=true')
  assert.equal((await db.query('select exa_enabled from lf_settings')).rows[0].exa_enabled, true)
  await assert.rejects(db.query('update lf_settings set exa_spent_usd=0'), /permission denied/)
  await as(null)
})

test('bulk delete and replace list never remove do-not-call numbers, and are admin only', async () => {
  await as(null)
  await db.exec('delete from public.called_numbers where not do_not_call')
  await as('authenticated', ADMIN)
  await db.query('select public.cn_import_called_numbers($1)', [JSON.stringify([
    { phone: '416-555-0301' }, { phone: '416-555-0302' }, { phone: '416-555-0303', outcome: 'Do not call' }])])
  const ids = (await db.query("select id from public.called_numbers where phone_e164 in ('+14165550301','+14165550302','+14165550303')")).rows.map(r => r.id)
  const dncBefore = Number((await db.query('select count(*) n from public.called_numbers where do_not_call')).rows[0].n)

  await as('authenticated', CLIENT)
  await assert.rejects(db.query('select public.cn_delete_called_numbers($1)', [ids]), /Admin access required/)
  await assert.rejects(db.query('select public.cn_replace_called_numbers($1)', ['[]']), /Admin access required/)
  await as('anon')
  await assert.rejects(db.query('select public.cn_delete_called_numbers($1)', [ids]), /permission denied/)

  await as('authenticated', ADMIN)
  const del = (await db.query('select public.cn_delete_called_numbers($1) r', [ids])).rows[0].r
  assert.deepEqual(del, { deleted: 2, kept_do_not_call: 1 })
  assert.deepEqual((await db.query("select phone_e164, do_not_call from public.called_numbers where id = any($1)", [ids])).rows,
    [{ phone_e164: '+14165550303', do_not_call: true }])

  await db.query('select public.cn_import_called_numbers($1)', [JSON.stringify([{ phone: '416-555-0310' }, { phone: '416-555-0311' }])])
  const rep = (await db.query('select public.cn_replace_called_numbers($1) r', [JSON.stringify([
    { phone: '(905) 555-0401', name: 'New A' }, { phone: '905.555.0402' }, { phone: 'bad' }, { phone: '416-555-0303', outcome: 'interested' }])])).rows[0].r
  assert.equal(rep.deleted, 2)
  assert.equal(rep.kept_do_not_call, dncBefore)
  assert.equal(rep.added, 2); assert.equal(rep.updated, 1); assert.equal(rep.invalid, 1)
  const left = (await db.query('select phone_e164, status, do_not_call from public.called_numbers order by phone_e164')).rows
  assert.equal(left.filter(r => !r.do_not_call).map(r => r.phone_e164).join(','), '+19055550401,+19055550402')
  assert.ok(left.some(r => r.phone_e164 === '+14165550303' && r.do_not_call && r.status === 'Do not call'), 'DNC kept and still DNC')

  // All or nothing: a failing import leaves the old list in place.
  const before = Number((await db.query('select count(*) n from public.called_numbers')).rows[0].n)
  await assert.rejects(db.query('select public.cn_replace_called_numbers($1)', [JSON.stringify(Array.from({ length: 20001 }, () => ({ phone: '4165550000' })))]), /20,000/)
  assert.equal(Number((await db.query('select count(*) n from public.called_numbers')).rows[0].n), before)
  await as(null)
})
