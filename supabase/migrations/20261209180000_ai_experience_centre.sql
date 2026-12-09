-- AI Experience Centre: on-device voice demo agents. Fully separate from the production receptionist
-- (agents, calls, minutes, billing). Inference runs in the customer's browser; the database only stores
-- agent configuration, settings and anonymised session statistics. No transcripts or audio are stored.

create table public.experience_agents (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 60),
  name text not null check (char_length(name) between 1 and 80),
  industry text not null check (char_length(industry) between 1 and 60),
  icon text not null default 'bot' check (char_length(icon) between 1 and 40),
  description text not null check (char_length(description) between 1 and 400),
  capabilities jsonb not null default '[]' check (jsonb_typeof(capabilities) = 'array'),
  scenarios jsonb not null default '[]' check (jsonb_typeof(scenarios) = 'array'),
  greeting text not null check (char_length(greeting) between 1 and 300),
  personality text not null check (char_length(personality) between 1 and 300),
  instructions text not null default '' check (char_length(instructions) <= 1200),
  knowledge jsonb not null check (jsonb_typeof(knowledge) = 'object'),
  actions jsonb not null default '[]' check (jsonb_typeof(actions) = 'array'),
  guardrails jsonb not null default '{}' check (jsonb_typeof(guardrails) = 'object'),
  enabled boolean not null default true,
  sort_order integer not null default 100 check (sort_order between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index experience_agents_enabled_order on public.experience_agents (enabled, sort_order, name);

-- Single-row settings table.
create table public.experience_settings (
  id boolean primary key default true check (id),
  session_seconds integer not null default 60 check (session_seconds between 15 and 600),
  daily_sessions_per_user integer not null default 20 check (daily_sessions_per_user between 1 and 500),
  desktop_model text not null default 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
  mobile_model text not null default 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
  allow_cpu_mode boolean not null default true,
  allow_neural_voice boolean not null default true,
  stt_preference text not null default 'auto' check (stt_preference in ('auto', 'browser', 'whisper')),
  fallback_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.experience_settings (id) values (true) on conflict (id) do nothing;

-- Anonymised usage: user_hash is an HMAC of the user id (server secret), used only for the daily limit.
create table public.experience_sessions (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid references public.experience_agents(id) on delete set null,
  agent_slug text not null,
  user_hash text not null check (user_hash ~ '^[a-f0-9]{32}$'),
  status text not null default 'loading' check (status in ('loading', 'active', 'ended', 'failed')),
  mode text check (mode in ('webgpu', 'cpu', 'scripted')),
  model_id text check (char_length(model_id) <= 80),
  stt_engine text check (stt_engine in ('browser', 'whisper', 'text')),
  tts_engine text check (tts_engine in ('browser', 'kokoro', 'none')),
  device_class text not null default 'unknown' check (device_class in ('desktop', 'mobile', 'tablet', 'unknown')),
  browser text check (char_length(browser) <= 30),
  load_ms integer check (load_ms between 0 and 3600000),
  turns integer not null default 0 check (turns between 0 and 1000),
  actions_completed integer not null default 0 check (actions_completed between 0 and 1000),
  end_reason text check (end_reason in ('timeout', 'user', 'error', 'navigation', 'abandoned')),
  error_code text check (char_length(error_code) <= 60),
  session_seconds integer not null check (session_seconds between 15 and 600),
  started_at timestamptz not null default now(),
  ready_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer check (duration_seconds between 0 and 700)
);
create index experience_sessions_user_day on public.experience_sessions (user_hash, started_at desc);
create index experience_sessions_started on public.experience_sessions (started_at desc);

-- Server-only, like every other operational table: Netlify functions use the service role.
alter table public.experience_agents enable row level security;
alter table public.experience_settings enable row level security;
alter table public.experience_sessions enable row level security;
revoke all on public.experience_agents, public.experience_settings, public.experience_sessions from public, anon, authenticated;
grant select, insert, update, delete on public.experience_agents, public.experience_settings, public.experience_sessions to service_role;
create policy service_only on public.experience_agents to service_role using (true) with check (true);
create policy service_only on public.experience_settings to service_role using (true) with check (true);
create policy service_only on public.experience_sessions to service_role using (true) with check (true);

create function public.touch_experience_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
revoke all on function public.touch_experience_updated_at() from public, anon, authenticated;
create trigger experience_agents_touch before update on public.experience_agents
  for each row execute function public.touch_experience_updated_at();
create trigger experience_settings_touch before update on public.experience_settings
  for each row execute function public.touch_experience_updated_at();

-- Atomic start: enforces the agent is enabled and the per-user daily limit in one statement, so parallel
-- starts cannot exceed the limit.
create function public.start_experience_session(p_agent_id uuid, p_user_hash text, p_device_class text, p_browser text)
returns table (id uuid, session_seconds integer, remaining integer)
language plpgsql security invoker set search_path = '' as $$
declare
  v_settings public.experience_settings;
  v_agent public.experience_agents;
  v_used integer;
  v_id uuid;
begin
  select * into v_settings from public.experience_settings where experience_settings.id;
  select * into v_agent from public.experience_agents a where a.id = p_agent_id and a.enabled;
  if v_agent.id is null then raise exception 'agent_unavailable' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('experience:' || p_user_hash));
  select count(*) into v_used from public.experience_sessions s
    where s.user_hash = p_user_hash and s.started_at > now() - interval '24 hours';
  if v_used >= v_settings.daily_sessions_per_user then raise exception 'daily_limit' using errcode = 'P0001'; end if;
  insert into public.experience_sessions (agent_id, agent_slug, user_hash, device_class, browser, session_seconds)
    values (v_agent.id, v_agent.slug, p_user_hash,
      case when p_device_class in ('desktop', 'mobile', 'tablet') then p_device_class else 'unknown' end,
      left(coalesce(p_browser, ''), 30), v_settings.session_seconds)
    returning experience_sessions.id into v_id;
  return query select v_id, v_settings.session_seconds, v_settings.daily_sessions_per_user - v_used - 1;
end $$;
revoke all on function public.start_experience_session(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.start_experience_session(uuid, text, text, text) to service_role;
