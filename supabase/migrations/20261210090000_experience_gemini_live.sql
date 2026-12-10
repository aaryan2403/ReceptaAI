-- AI Experience Centre on Gemini Live (free tier). Additive only: existing rows, columns and the original
-- start_experience_session function are unchanged, so the currently deployed site keeps working.
--
-- Google's free-tier limits for Live models are only shown per project in AI Studio (ai.dev/rate-limit), so the
-- caps below are conservative defaults that admins can change in /admin/experience. Exceeding Google's own limits
-- is refused by Google (HTTP 429 / closed socket), never billed, because the API key's project has no billing.

alter table public.experience_sessions drop constraint experience_sessions_mode_check;
alter table public.experience_sessions add constraint experience_sessions_mode_check
  check (mode in ('webgpu', 'cpu', 'scripted', 'live'));
alter table public.experience_sessions drop constraint experience_sessions_stt_engine_check;
alter table public.experience_sessions add constraint experience_sessions_stt_engine_check
  check (stt_engine in ('browser', 'whisper', 'text', 'gemini'));
alter table public.experience_sessions drop constraint experience_sessions_tts_engine_check;
alter table public.experience_sessions add constraint experience_sessions_tts_engine_check
  check (tts_engine in ('browser', 'kokoro', 'none', 'gemini'));

-- Connection startup (tap to agent ready) is stored in the existing load_ms; reply latency is new.
alter table public.experience_sessions
  add column reply_latency_ms integer check (reply_latency_ms between 0 and 600000),
  add column admin_test boolean not null default false;

alter table public.experience_settings
  add column live_model text not null default 'gemini-3.8-live'
    check (live_model in ('gemini-3.8-live', 'gemini-2.5-flash-native-audio-latest', 'gemini-3.1-flash-live-preview')),
  add column live_voice text not null default 'Puck'
    check (live_voice in ('Puck', 'Kore', 'Charon', 'Aoede', 'Fenrir', 'Leda', 'Orus', 'Zephyr')),
  -- Demos running at the same moment, across all visitors.
  add column live_max_concurrent integer not null default 3 check (live_max_concurrent between 1 and 50),
  -- Demos started in any rolling 24 hours, across all visitors.
  add column live_daily_cap integer not null default 300 check (live_daily_cap between 1 and 100000),
  -- Demos one visitor may start in any 10 minutes (on top of daily_sessions_per_user).
  add column live_visitor_burst integer not null default 3 check (live_visitor_burst between 1 and 50);

-- Atomic start for Gemini Live demos. One global lock serialises starts, so the concurrency and daily caps hold
-- even when many visitors press Start at once. A session counts as running until it ends or two minutes pass
-- (its Gemini token stops working after 75 seconds, so nothing can still be connected by then).
create function public.start_experience_live_session(
  p_agent_id uuid, p_user_hash text, p_device_class text, p_browser text, p_admin_test boolean default false)
returns table (id uuid, session_seconds integer, remaining integer)
language plpgsql security invoker set search_path = '' as $$
declare
  v_settings public.experience_settings;
  v_agent public.experience_agents;
  v_used integer;
  v_recent integer;
  v_running integer;
  v_visitor_running integer;
  v_today integer;
  v_id uuid;
begin
  select * into v_settings from public.experience_settings where experience_settings.id;
  -- Admins may test an unsaved draft (no agent id); everyone else needs an enabled agent.
  if p_agent_id is not null or not p_admin_test then
    select * into v_agent from public.experience_agents a
      where a.id = p_agent_id and (a.enabled or p_admin_test);
    if v_agent.id is null then raise exception 'agent_unavailable' using errcode = 'P0001'; end if;
  end if;

  perform pg_advisory_xact_lock(hashtext('experience:live:global'));

  select count(*) into v_running from public.experience_sessions s
    where s.mode = 'live' and s.status in ('loading', 'active') and s.started_at > now() - interval '2 minutes';
  if v_running >= v_settings.live_max_concurrent then raise exception 'live_busy' using errcode = 'P0001'; end if;

  select count(*) into v_today from public.experience_sessions s
    where s.mode = 'live' and s.started_at > now() - interval '24 hours';
  if v_today >= v_settings.live_daily_cap then raise exception 'live_daily_cap' using errcode = 'P0001'; end if;

  if not p_admin_test then
    select count(*) filter (where s.started_at > now() - interval '24 hours'),
           count(*) filter (where s.started_at > now() - interval '10 minutes'),
           count(*) filter (where s.status in ('loading', 'active') and s.started_at > now() - interval '2 minutes')
      into v_used, v_recent, v_visitor_running
      from public.experience_sessions s where s.user_hash = p_user_hash;
    if v_visitor_running > 0 then raise exception 'visitor_busy' using errcode = 'P0001'; end if;
    if v_used >= v_settings.daily_sessions_per_user then raise exception 'daily_limit' using errcode = 'P0001'; end if;
    if v_recent >= v_settings.live_visitor_burst then raise exception 'visitor_burst' using errcode = 'P0001'; end if;
  end if;

  insert into public.experience_sessions (agent_id, agent_slug, user_hash, device_class, browser, session_seconds,
      mode, model_id, stt_engine, tts_engine, admin_test)
    values (v_agent.id, coalesce(v_agent.slug, 'admin-draft'), p_user_hash,
      case when p_device_class in ('desktop', 'mobile', 'tablet') then p_device_class else 'unknown' end,
      left(coalesce(p_browser, ''), 30), 60, 'live', v_settings.live_model, 'gemini', 'gemini', p_admin_test)
    returning experience_sessions.id into v_id;
  return query select v_id, 60,
    case when p_admin_test then v_settings.daily_sessions_per_user
         else greatest(0, v_settings.daily_sessions_per_user - coalesce(v_used, 0) - 1) end;
end $$;
revoke all on function public.start_experience_live_session(uuid, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.start_experience_live_session(uuid, text, text, text, boolean) to service_role;

create index experience_sessions_live_running on public.experience_sessions (started_at desc) where mode = 'live';
