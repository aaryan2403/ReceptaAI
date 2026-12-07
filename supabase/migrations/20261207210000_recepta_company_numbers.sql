-- Recepta Company Numbers (admin-only prospecting tab) + lead finder storage.
-- Adds NEW objects only. No existing table, policy, grant or function is changed.
--
-- Access model
--   * Every table below has RLS. Only users listed in recepta_private.company_numbers_admins
--     (by auth user id) can read or write them. Clients never match, so they see zero rows.
--   * The daily lead-finder job does not get a Supabase key with table access. It calls one
--     function, public.lf_ingest(secret, action, payload), which checks a hashed secret and can
--     only read/write lf_* bookkeeping. It cannot read clients, calls, billing or called_numbers.
--   * The Netlify Places function uses the server key (as every admin function does) and
--     counts Google requests through public.cn_places_consume() to enforce a hard daily cap.

create schema if not exists recepta_private;

-- ---------------------------------------------------------------------------
-- Admin list for this feature (separate from clients.role so nothing else changes)
-- ---------------------------------------------------------------------------
create table recepta_private.company_numbers_admins (
  user_id uuid primary key,
  added_at timestamptz not null default now()
);
revoke all on recepta_private.company_numbers_admins from public, anon, authenticated;

create function recepta_private.is_company_numbers_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from recepta_private.company_numbers_admins a where a.user_id = (select auth.uid()));
$$;
revoke all on function recepta_private.is_company_numbers_admin() from public, anon, authenticated;
grant execute on function recepta_private.is_company_numbers_admin() to authenticated, service_role;

create function public.cn_is_admin() returns boolean
language sql stable security invoker set search_path = '' as $$
  select recepta_private.is_company_numbers_admin();
$$;
revoke all on function public.cn_is_admin() from public, anon;
grant execute on function public.cn_is_admin() to authenticated, service_role;

-- Phone normalization shared by import, status changes and the lead finder: +1XXXXXXXXXX or null.
create function recepta_private.cn_normalize_phone(p text) returns text
language sql immutable set search_path = '' as $$
  with d as (
    select regexp_replace(
             regexp_replace(coalesce(p, ''), '\s*(ext\.?|extension|x|#)\s*\d+\s*$', '', 'i'),
             '\D', '', 'g') as digits
  ), n as (
    select case when length(digits) = 11 and left(digits, 1) = '1' then substr(digits, 2)
                when length(digits) = 10 then digits end as ten
    from d
  )
  select case when ten ~ '^[2-9][0-9]{2}[2-9][0-9]{6}$' then '+1' || ten end from n;
$$;
grant execute on function recepta_private.cn_normalize_phone(text) to authenticated, service_role;

create function recepta_private.cn_normalize_domain(p text) returns text
language sql immutable set search_path = '' as $$
  select nullif(regexp_replace(regexp_replace(lower(trim(coalesce(p, ''))), '^[a-z]+://', ''), '^www\.|[/?#:].*$', '', 'g'), '');
$$;
grant execute on function recepta_private.cn_normalize_domain(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Lead finder tables
-- ---------------------------------------------------------------------------
create table public.lf_leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  business_name text not null default 'unnamed',
  name_key text not null,
  industry text,
  city text,
  country text,
  lead_type text not null check (lead_type in ('EXPLICIT', 'PAIN')),
  confidence smallint not null check (confidence between 1 and 5),
  quote text not null check (length(quote) <= 400),
  source_url text not null,
  url_key text not null unique,
  source text,
  posted_date date,
  opening_message text,
  phone_e164 text check (phone_e164 is null or phone_e164 ~ '^\+1[2-9][0-9]{9}$'),
  phone_source_url text,
  website_domain text,
  email text,
  email_source_url text,
  no_solicit boolean not null default false,
  contact_route text not null check (contact_route in ('Call', 'Email', 'Reply on platform', 'Do not email')),
  status text not null default 'New' check (status in ('New', 'Called', 'Emailed', 'Callback', 'Not interested', 'Demo booked', 'Do not call')),
  notes text,
  status_changed_at timestamptz,
  constraint lf_leads_contact_required check (
    country = 'Canada' or contact_route = 'Reply on platform' or email is not null)
);
create unique index lf_leads_name_key_uniq on public.lf_leads (name_key) where name_key <> 'unnamed';
create index lf_leads_created_idx on public.lf_leads (created_at desc);

create table public.lf_seen_urls (
  url_key text primary key,
  first_seen timestamptz not null default now(),
  verdict text not null,
  reason text
);

create table public.lf_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null,
  finished_at timestamptz,
  searches_used int not null default 0,
  candidates int not null default 0,
  classified int not null default 0,
  new_leads int not null default 0,
  exa_cost_usd numeric(10, 4) not null default 0,
  errors jsonb not null default '[]'::jsonb
);

create table public.lf_settings (
  id boolean primary key default true check (id),
  exa_enabled boolean not null default true,
  exa_credit_usd numeric(10, 2) not null default 10,
  exa_spent_usd numeric(10, 4) not null default 0,
  exa_auto_off_below_usd numeric(10, 2) not null default 1.50,
  updated_at timestamptz not null default now()
);
insert into public.lf_settings default values;

create table recepta_private.lf_ingest_keys (
  key_hash text primary key,           -- hex sha256 of the secret; the secret itself is never stored
  label text,
  created_at timestamptz not null default now()
);
revoke all on recepta_private.lf_ingest_keys from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Company numbers tables
-- ---------------------------------------------------------------------------
create table public.called_numbers (
  id bigint generated always as identity primary key,
  phone_e164 text unique check (phone_e164 is null or phone_e164 ~ '^\+1[2-9][0-9]{9}$'),
  website_domain text,
  business_name text,
  status text not null default 'Called' check (status in ('Called', 'Emailed', 'Callback', 'Not interested', 'Demo booked', 'Do not call')),
  outcome text,
  last_called_on date,
  source text not null default 'manual' check (source in ('import', 'lead', 'place', 'manual')),
  place_id text,
  lead_id uuid,
  notes text,
  do_not_call boolean not null default false,
  dnc_requested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint called_numbers_has_key check (phone_e164 is not null or website_domain is not null),
  constraint called_numbers_dnc_dated check (not do_not_call or dnc_requested_at is not null)
);
create index called_numbers_domain_idx on public.called_numbers (website_domain) where website_domain is not null;

-- Google Places: only the place_id plus our own fields (Maps Platform terms allow storing place IDs).
create table public.cn_places (
  place_id text primary key check (length(place_id) between 10 and 300),
  industry text,
  area text,
  status text not null default 'New' check (status in ('New', 'Called', 'Callback', 'Not interested', 'Demo booked', 'Do not call')),
  notes text,
  first_seen_at timestamptz not null default now(),
  status_changed_at timestamptz
);

create table public.cn_places_usage (
  day date not null,
  sku text not null check (sku in ('text_search', 'place_details')),
  requests int not null default 0,
  primary key (day, sku)
);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
create function recepta_private.cn_touch_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status then new.status_changed_at := now(); end if;
  return new;
end $$;
create trigger lf_leads_status_ts before update on public.lf_leads for each row execute function recepta_private.cn_touch_status();
create trigger cn_places_status_ts before update on public.cn_places for each row execute function recepta_private.cn_touch_status();

-- "Do not call" is permanent (CRTC Unsolicited Telecommunications Rules): it can never be undone or deleted.
create function recepta_private.cn_protect_dnc() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.do_not_call then raise exception 'Do-not-call entries are permanent and cannot be deleted.'; end if;
    return old;
  end if;
  new.phone_e164 := coalesce(recepta_private.cn_normalize_phone(new.phone_e164), case when new.phone_e164 is null then null else 'invalid' end);
  new.website_domain := recepta_private.cn_normalize_domain(new.website_domain);
  if new.status = 'Do not call' then
    new.do_not_call := true;
  end if;
  if tg_op = 'UPDATE' and old.do_not_call then
    new.do_not_call := true;
    new.status := 'Do not call';
    new.dnc_requested_at := old.dnc_requested_at;
    new.phone_e164 := old.phone_e164;
  end if;
  if new.do_not_call and new.dnc_requested_at is null then new.dnc_requested_at := now(); end if;
  new.updated_at := now();
  return new;
end $$;
create trigger called_numbers_protect before insert or update or delete on public.called_numbers
  for each row execute function recepta_private.cn_protect_dnc();

-- ---------------------------------------------------------------------------
-- Row level security: admin-only on every new table
-- ---------------------------------------------------------------------------
alter table public.lf_leads enable row level security;
alter table public.lf_seen_urls enable row level security;
alter table public.lf_runs enable row level security;
alter table public.lf_settings enable row level security;
alter table public.called_numbers enable row level security;
alter table public.cn_places enable row level security;
alter table public.cn_places_usage enable row level security;
alter table recepta_private.lf_ingest_keys enable row level security;
alter table recepta_private.company_numbers_admins enable row level security;

revoke all on public.lf_leads, public.lf_seen_urls, public.lf_runs, public.lf_settings,
  public.called_numbers, public.cn_places, public.cn_places_usage from public, anon, authenticated;

grant select on public.lf_leads, public.lf_runs, public.lf_settings, public.lf_seen_urls,
  public.called_numbers, public.cn_places, public.cn_places_usage to authenticated;
grant update (status, notes) on public.lf_leads to authenticated;
grant update (exa_enabled, exa_credit_usd) on public.lf_settings to authenticated;
grant insert (phone_e164, website_domain, business_name, status, outcome, last_called_on, source, place_id, lead_id, notes)
  on public.called_numbers to authenticated;
grant update (business_name, website_domain, status, outcome, last_called_on, notes) on public.called_numbers to authenticated;
grant delete on public.called_numbers to authenticated;
grant insert (place_id, industry, area, status, notes) on public.cn_places to authenticated;
grant update (status, notes) on public.cn_places to authenticated;
grant all on public.lf_leads, public.lf_seen_urls, public.lf_runs, public.lf_settings,
  public.called_numbers, public.cn_places, public.cn_places_usage to service_role;

do $$ declare t text; begin
  foreach t in array array['lf_leads', 'lf_seen_urls', 'lf_runs', 'lf_settings', 'called_numbers', 'cn_places', 'cn_places_usage'] loop
    execute format('create policy company_numbers_admin on public.%I for all to authenticated using (recepta_private.is_company_numbers_admin()) with check (recepta_private.is_company_numbers_admin())', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Status changes (one call updates the row and the called list atomically)
-- ---------------------------------------------------------------------------
create function public.cn_set_status(
  p_target text, p_id text, p_status text,
  p_phone text default null, p_name text default null, p_domain text default null, p_notes text default null
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_phone text := recepta_private.cn_normalize_phone(p_phone);
  v_domain text := recepta_private.cn_normalize_domain(p_domain);
  v_lead public.lf_leads%rowtype;
  v_existing public.called_numbers%rowtype;
begin
  if not recepta_private.is_company_numbers_admin() then raise exception 'Admin access required.'; end if;
  if p_status not in ('New', 'Called', 'Emailed', 'Callback', 'Not interested', 'Demo booked', 'Do not call') then
    raise exception 'Unknown status.';
  end if;

  if p_target = 'lead' then
    update public.lf_leads set status = p_status, notes = coalesce(p_notes, notes)
      where id = p_id::uuid returning * into v_lead;
    if not found then raise exception 'Lead not found.'; end if;
    v_phone := coalesce(v_phone, v_lead.phone_e164);
    v_domain := coalesce(v_domain, v_lead.website_domain, recepta_private.cn_normalize_domain(split_part(v_lead.email, '@', 2)));
    p_name := coalesce(p_name, nullif(v_lead.business_name, 'unnamed'));
  elsif p_target = 'place' then
    if p_status = 'Emailed' then raise exception 'Unknown status.'; end if;
    insert into public.cn_places (place_id, status, notes) values (p_id, p_status, p_notes)
      on conflict (place_id) do update set status = excluded.status, notes = coalesce(excluded.notes, public.cn_places.notes);
  elsif p_target = 'number' then
    if p_status = 'New' then raise exception 'Called numbers cannot be set back to New.'; end if;
    update public.called_numbers set status = p_status, notes = coalesce(p_notes, notes), last_called_on = coalesce(last_called_on, current_date)
      where id = p_id::bigint;
    if not found then raise exception 'Number not found.'; end if;
    return jsonb_build_object('ok', true);
  else
    raise exception 'Unknown target.';
  end if;

  if p_status = 'New' then return jsonb_build_object('ok', true, 'called', false); end if;
  if v_phone is null and v_domain is null then return jsonb_build_object('ok', true, 'called', false); end if;

  if v_phone is not null then
    select * into v_existing from public.called_numbers where phone_e164 = v_phone;
  else
    select * into v_existing from public.called_numbers where phone_e164 is null and website_domain = v_domain limit 1;
  end if;

  if v_existing.id is null then
    insert into public.called_numbers (phone_e164, website_domain, business_name, status, last_called_on, source, place_id, lead_id, notes)
    values (v_phone, v_domain, p_name, p_status, current_date, case p_target when 'lead' then 'lead' else 'place' end,
            case when p_target = 'place' then p_id end, case when p_target = 'lead' then p_id::uuid end, p_notes);
  else
    update public.called_numbers set status = p_status, last_called_on = current_date,
      business_name = coalesce(business_name, p_name), website_domain = coalesce(website_domain, v_domain),
      notes = coalesce(p_notes, notes)
      where id = v_existing.id;
  end if;
  return jsonb_build_object('ok', true, 'called', true);
end $$;
revoke all on function public.cn_set_status(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.cn_set_status(text, text, text, text, text, text, text) to authenticated;

-- Import of the owner's own call history. Rows: [{phone, name?, outcome?, date?, website?}]
create function public.cn_import_called_numbers(p_rows jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  r jsonb; v_phone text; v_status text; v_outcome text; v_date date;
  n_new int := 0; n_updated int := 0; n_invalid int := 0; n_dup int := 0;
  seen text[] := '{}';
begin
  if not recepta_private.is_company_numbers_admin() then raise exception 'Admin access required.'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 20000 then raise exception 'Send at most 20,000 rows.'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    v_phone := recepta_private.cn_normalize_phone(r ->> 'phone');
    if v_phone is null then n_invalid := n_invalid + 1; continue; end if;
    if v_phone = any(seen) then n_dup := n_dup + 1; continue; end if;
    seen := seen || v_phone;
    v_outcome := nullif(left(trim(coalesce(r ->> 'outcome', '')), 300), '');
    v_status := case
      when v_outcome ~* '(do\s*not\s*call|\mdnc\M|remove (me|from)|don''?t call|stop calling)' then 'Do not call'
      when v_outcome ~* 'demo' then 'Demo booked'
      when v_outcome ~* 'not\s*interested|no\s*interest|\mni\M' then 'Not interested'
      when v_outcome ~* 'call\s*back|callback|follow\s*up' then 'Callback'
      else 'Called' end;
    begin v_date := nullif(r ->> 'date', '')::date; exception when others then v_date := null; end;
    if exists (select 1 from public.called_numbers where phone_e164 = v_phone) then
      update public.called_numbers set
        business_name = coalesce(business_name, nullif(left(trim(r ->> 'name'), 200), '')),
        outcome = coalesce(outcome, v_outcome),
        last_called_on = greatest(last_called_on, v_date),
        website_domain = coalesce(website_domain, recepta_private.cn_normalize_domain(r ->> 'website')),
        status = case when v_status = 'Do not call' then 'Do not call' else status end
      where phone_e164 = v_phone;
      n_updated := n_updated + 1;
    else
      insert into public.called_numbers (phone_e164, website_domain, business_name, status, outcome, last_called_on, source)
      values (v_phone, recepta_private.cn_normalize_domain(r ->> 'website'), nullif(left(trim(r ->> 'name'), 200), ''),
              v_status, v_outcome, v_date, 'import');
      n_new := n_new + 1;
    end if;
  end loop;
  return jsonb_build_object('added', n_new, 'updated', n_updated, 'invalid', n_invalid, 'duplicates_in_file', n_dup);
end $$;
revoke all on function public.cn_import_called_numbers(jsonb) from public, anon;
grant execute on function public.cn_import_called_numbers(jsonb) to authenticated;

-- Hard daily cap for Google Places requests. Called by the Netlify function before each request.
create function public.cn_places_consume(p_sku text, p_daily_cap int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_day date := (now() at time zone 'America/Los_Angeles')::date; v_count int;
begin
  insert into public.cn_places_usage (day, sku, requests) values (v_day, p_sku, 0) on conflict do nothing;
  update public.cn_places_usage set requests = requests + 1
    where day = v_day and sku = p_sku and requests < p_daily_cap
    returning requests into v_count;
  return v_count is not null;
end $$;
revoke all on function public.cn_places_consume(text, int) from public, anon, authenticated;
grant execute on function public.cn_places_consume(text, int) to service_role;

-- ---------------------------------------------------------------------------
-- Lead finder ingest: the ONLY entry point for the GitHub Actions job.
-- ---------------------------------------------------------------------------
create function public.lf_ingest(p_secret text, p_action text, p_payload jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_keys text[]; v_row jsonb; v_inserted int; v_settings public.lf_settings%rowtype; v_cost numeric;
begin
  if p_secret is null or length(p_secret) < 32 or not exists (
       select 1 from recepta_private.lf_ingest_keys k
       where k.key_hash = encode(sha256(convert_to(p_secret, 'UTF8')), 'hex')) then
    raise exception 'invalid ingest secret' using errcode = '28000';
  end if;

  if p_action = 'settings' then
    select * into v_settings from public.lf_settings where id;
    return jsonb_build_object('exa_enabled', v_settings.exa_enabled,
      'exa_remaining_usd', v_settings.exa_credit_usd - v_settings.exa_spent_usd);

  elsif p_action = 'seen' then
    v_keys := array(select jsonb_array_elements_text(p_payload -> 'keys') limit 2000);
    return jsonb_build_object('seen', coalesce((
      select jsonb_agg(k) from unnest(v_keys) k
      where exists (select 1 from public.lf_seen_urls s where s.url_key = k)
         or exists (select 1 from public.lf_leads l where l.url_key = k)), '[]'::jsonb));

  elsif p_action = 'names' then
    v_keys := array(select jsonb_array_elements_text(p_payload -> 'keys') limit 500);
    return jsonb_build_object('existing', coalesce((
      select jsonb_agg(distinct l.name_key) from public.lf_leads l where l.name_key = any(v_keys) and l.name_key <> 'unnamed'), '[]'::jsonb));

  elsif p_action = 'insert_lead' then
    v_row := p_payload;
    insert into public.lf_leads (business_name, name_key, industry, city, country, lead_type, confidence, quote,
      source_url, url_key, source, posted_date, opening_message, phone_e164, phone_source_url, website_domain,
      email, email_source_url, no_solicit, contact_route)
    values (left(coalesce(v_row ->> 'business_name', 'unnamed'), 200), left(v_row ->> 'name_key', 200),
      left(v_row ->> 'industry', 120), left(v_row ->> 'city', 120), left(v_row ->> 'country', 80),
      v_row ->> 'lead_type', (v_row ->> 'confidence')::smallint, left(v_row ->> 'quote', 400),
      left(v_row ->> 'source_url', 2000), left(v_row ->> 'url_key', 2000), left(v_row ->> 'source', 40),
      nullif(v_row ->> 'posted_date', '')::date, left(v_row ->> 'opening_message', 400),
      recepta_private.cn_normalize_phone(v_row ->> 'phone_e164'), left(v_row ->> 'phone_source_url', 2000),
      recepta_private.cn_normalize_domain(v_row ->> 'website_domain'),
      left(lower(v_row ->> 'email'), 200), left(v_row ->> 'email_source_url', 2000),
      coalesce((v_row ->> 'no_solicit')::boolean, false), v_row ->> 'contact_route')
    on conflict do nothing;
    get diagnostics v_inserted = row_count;
    return jsonb_build_object('inserted', v_inserted = 1);

  elsif p_action = 'mark_seen' then
    insert into public.lf_seen_urls (url_key, verdict, reason)
    select left(e ->> 'url_key', 2000), left(e ->> 'verdict', 40), left(e ->> 'reason', 300)
    from jsonb_array_elements(coalesce(p_payload -> 'rows', '[]'::jsonb)) e
    where e ->> 'url_key' is not null
    limit 5000
    on conflict (url_key) do nothing;
    return jsonb_build_object('ok', true);

  elsif p_action = 'log_run' then
    v_cost := greatest(coalesce((p_payload ->> 'exa_cost_usd')::numeric, 0), 0);
    insert into public.lf_runs (started_at, finished_at, searches_used, candidates, classified, new_leads, exa_cost_usd, errors)
    values ((p_payload ->> 'started_at')::timestamptz, (p_payload ->> 'finished_at')::timestamptz,
      coalesce((p_payload ->> 'searches_used')::int, 0), coalesce((p_payload ->> 'candidates')::int, 0),
      coalesce((p_payload ->> 'classified')::int, 0), coalesce((p_payload ->> 'new_leads')::int, 0), v_cost,
      coalesce(p_payload -> 'errors', '[]'::jsonb));
    update public.lf_settings set exa_spent_usd = exa_spent_usd + v_cost,
      exa_enabled = exa_enabled and (exa_credit_usd - exa_spent_usd - v_cost) >= exa_auto_off_below_usd,
      updated_at = now()
      where id returning * into v_settings;
    return jsonb_build_object('ok', true, 'exa_enabled', v_settings.exa_enabled);
  end if;

  raise exception 'unknown action';
end $$;
revoke all on function public.lf_ingest(text, text, jsonb) from public;
revoke all on function public.lf_ingest(text, text, jsonb) from authenticated;
grant execute on function public.lf_ingest(text, text, jsonb) to anon, service_role;

-- To grant access after applying (not stored in git):
--   insert into recepta_private.company_numbers_admins(user_id) select id from auth.users where lower(email) = lower('<owner email>');
--   insert into recepta_private.lf_ingest_keys(key_hash, label) values (encode(sha256(convert_to('<secret>', 'UTF8')), 'hex'), 'github-actions');
