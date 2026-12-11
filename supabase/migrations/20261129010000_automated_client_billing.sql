alter table public.subscriptions
  add column onboarding_billing boolean not null default false,
  add column onboarding_phone_count integer not null default 0 check (onboarding_phone_count between 0 and 21),
  add column failed_billing_period_start timestamptz;

create table public.recepta_initial_checkout (
  client_id uuid primary key references public.clients(id) on delete cascade,
  attempt_id uuid not null default gen_random_uuid(),
  stripe_session_id text unique,
  price_id text not null,
  origin text not null,
  expires_at bigint not null default (floor(extract(epoch from clock_timestamp()))::bigint + 23*60*60),
  configuration jsonb not null
);
alter table public.recepta_initial_checkout enable row level security;
revoke all on public.recepta_initial_checkout from public, anon, authenticated;
grant select,insert,update on public.recepta_initial_checkout to service_role;

alter table public.billing_notifications drop constraint billing_notifications_kind_check;
alter table public.billing_notifications add constraint billing_notifications_kind_check
  check (kind in ('renewal_reminder','payment_success','payment_failed','usage_80','usage_100','agent_retention','initial_checkout'));

-- Persist the exact Stripe request before sending it. Concurrent first requests
-- and replacements all receive the same attempt and Stripe idempotency key.
create function public.recepta_reserve_initial_checkout(p_client uuid,p_previous uuid,p_price text,p_origin text,p_revision bigint)
returns setof public.recepta_initial_checkout
language plpgsql security invoker set search_path='' as $$
declare
  s public.subscriptions%rowtype;
  old_attempt public.recepta_initial_checkout%rowtype;
  draft jsonb;
begin
  select * into s from public.subscriptions where client_id=p_client for update;
  if not found or not s.onboarding_billing or s.stripe_subscription_id is not null
      or s.status<>'pending' or s.stripe_customer_id is null
      or not exists(select 1 from public.clients where id=p_client and not deletion_pending) then return; end if;

  select * into old_attempt from public.recepta_initial_checkout where client_id=p_client;
  if found and old_attempt.attempt_id is distinct from p_previous then
    return next old_attempt;
    return;
  end if;
  if s.configuration_revision is distinct from p_revision then return; end if;
  draft:=jsonb_build_object(
    'quote_revision',s.configuration_revision::text, 'plan_name',s.plan_name,
    'monthly_price',case when s.plan_name='Recepta Pro' then 299 else 199 end,
    'monthly_minutes',s.monthly_minutes,'ai_model_id',s.ai_model_id,
    'pii_redaction_enabled',s.pii_redaction_enabled,'safety_guardrails_enabled',s.safety_guardrails_enabled,
    'extra_phone_numbers',s.extra_phone_numbers,
    'phone_number_country',coalesce(s.pending_configuration->>'phone_number_country','CA'),
    'phone_number_area_code',s.pending_configuration->>'phone_number_area_code'
  );
  return query insert into public.recepta_initial_checkout(client_id,price_id,origin,configuration)
    values(p_client,p_price,p_origin,draft)
    on conflict(client_id) do update set attempt_id=excluded.attempt_id,stripe_session_id=null,
      price_id=excluded.price_id,origin=excluded.origin,expires_at=excluded.expires_at,configuration=excluded.configuration
    returning *;
end $$;

-- Payment and its activation job are recorded together. Stripe redelivery
-- cannot enqueue a second job or restart an already paid period.
create function public.activate_recepta_initial_checkout(p_client uuid,p_attempt uuid,p_session text,
  p_subscription text,p_customer text,p_start timestamptz,p_end timestamptz)
returns setof public.subscriptions
language plpgsql security invoker set search_path='' as $$
declare
  s public.subscriptions%rowtype;
  a public.recepta_initial_checkout%rowtype;
  paid public.subscriptions%rowtype;
begin
  select * into s from public.subscriptions where client_id=p_client for update;
  if not found or not s.onboarding_billing or s.stripe_customer_id is distinct from p_customer
      or (s.stripe_subscription_id is not null and s.stripe_subscription_id is distinct from p_subscription)
      or not exists(select 1 from public.clients where id=p_client and not deletion_pending) then return; end if;
  select * into a from public.recepta_initial_checkout where client_id=p_client;
  if not found or a.attempt_id is distinct from p_attempt
      or (a.stripe_session_id is not null and a.stripe_session_id is distinct from p_session) then return; end if;
  select * into paid from public.activate_recepta_checkout(p_client,p_subscription,p_customer,p_start,p_end,a.configuration);
  if not found then return; end if;
  update public.recepta_initial_checkout set stripe_session_id=p_session where client_id=p_client;
  insert into public.service_jobs(job_key,client_id,kind,payload)
    values('provision-pro:'||p_client::text,p_client,'provision_pro',jsonb_build_object(
      'minimum_phone_count',s.onboarding_phone_count,
      'country_code',a.configuration->>'phone_number_country','area_code',a.configuration->>'phone_number_area_code'))
    on conflict(job_key) do nothing;
  return next paid;
end $$;

revoke all on function public.recepta_reserve_initial_checkout(uuid,uuid,text,text,bigint),
  public.activate_recepta_initial_checkout(uuid,uuid,text,text,text,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.recepta_reserve_initial_checkout(uuid,uuid,text,text,bigint),
  public.activate_recepta_initial_checkout(uuid,uuid,text,text,text,timestamptz,timestamptz) to service_role;

create or replace function public.recepta_provisioning_candidate(p_client uuid, p_allow_paid boolean default false)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from public.clients c
    join public.subscriptions s on s.client_id=c.id
    left join public.agents a on a.client_id=c.id
    left join public.recepta_service_overrides o on o.client_id=c.id
    where c.id=p_client and c.role='client' and not c.deletion_pending
      and c.status in ('setup','active','live')
      and (a.status is null or a.status in ('setup','active','live'))
      and coalesce(o.mode,'automatic')='automatic'
      and (o.agent_status is null or o.agent_status='live')
      and (s.onboarding_billing or (s.plan_name='Recepta Pro' and coalesce(o.plan_override,s.plan_name)='Recepta Pro'))
      and s.monthly_minutes > 0
      and (not s.onboarding_billing and s.status='pending' and nullif(btrim(s.stripe_subscription_id),'') is null
        or p_allow_paid and s.status='active' and nullif(btrim(s.stripe_subscription_id),'') is not null
          and s.current_period_start<=statement_timestamp() and s.current_period_end>statement_timestamp()
          and (s.provider_cancel_at is null or s.provider_cancel_at>statement_timestamp()))
  );
$$;

create or replace function public.recepta_complete_provisioning(p_client uuid,p_lease uuid,p_agent text,p_phone_numbers text[])
returns boolean language plpgsql security invoker set search_path = '' as $$
declare v_phones text[];
begin
  perform 1 from public.clients where id=p_client for no key update;
  perform 1 from public.subscriptions where client_id=p_client for update;
  perform 1 from public.service_jobs where job_key='provision-pro:'||p_client::text
    and status='running' and lease_token=p_lease and lease_expires_at>clock_timestamp() for update;
  if not found or not public.recepta_provisioning_candidate(p_client,true) then return false; end if;

  if not exists(select 1 from public.agents where client_id=p_client and retell_agent_id=p_agent)
     or (select count(*) from public.agents where retell_agent_id=p_agent)<>1 then return false; end if;
  select array_agg(number order by number) into v_phones from (
    select phone_number as number from public.agent_phone_numbers where client_id=p_client
    union select phone_number from public.agents where client_id=p_client and phone_number is not null
  ) n;
  if cardinality(v_phones) is null or v_phones is distinct from p_phone_numbers then return false; end if;

  insert into public.recepta_pro_authorizations(client_id,retell_agent_id)
    select client_id,p_agent from public.subscriptions where client_id=p_client and plan_name='Recepta Pro'
    on conflict (client_id) do update set retell_agent_id=excluded.retell_agent_id;
  update public.agents set status='live' where client_id=p_client and retell_agent_id=p_agent;
  update public.clients set status='live' where id=p_client;
  update public.service_jobs set status='complete',completed_at=clock_timestamp(),last_error=null,lease_token=null,lease_expires_at=null
    where job_key='provision-pro:'||p_client::text;
  return true;
end $$;

create or replace function public.recepta_service_access(p_client uuid,p_agent text default null)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare
  a jsonb:=public.recepta_service_access_before_pro_lifecycle(p_client,p_agent);
  t jsonb;
  g public.recepta_pro_authorizations%rowtype;
  aid text:=a->>'agent_id';
  allowance bigint;
  remaining bigint;
  start_at timestamptz;
  end_at timestamptz;
  cause text;
  s public.subscriptions%rowtype;
  now_at timestamptz:=clock_timestamp();
begin
  select * into s from public.subscriptions where client_id=p_client;
  if s.onboarding_billing and s.stripe_subscription_id is null then
    return a||jsonb_build_object('status','paused','service_status','paused','reason',
      case when a->>'mode' in ('paused','suspended','cancelled','pending') then a->>'reason' else 'awaiting_payment' end,
      'can_reserve',false,'appointments',false,'grant_id',null);
  end if;

  -- Continue spending only the prior paid balance while Stripe finalizes a
  -- renewal. Keep calls in that period so they reduce the eventual rollover.
  if s.status='active' and s.current_period_end<=now_at+interval '5 minutes'
      and s.current_period_end+interval '2 hours'>now_at and not s.cancel_at_period_end
      and s.provider_cancel_at is null and s.pro_cancelled_at is null and s.pro_invoice_due_at is null
      and a->>'mode'='automatic' and a->>'reason' in ('ready','allowance_unavailable','billing_inactive')
      and a->>'agent_status'='live' and a->>'phone_number' is not null
      and (a->>'assignment_valid')::boolean then
    allowance:=greatest(s.monthly_minutes,0)::bigint*60;
    allowance:=allowance+least(greatest(s.rollover_seconds,0),allowance);
    remaining:=greatest(allowance-public.recepta_committed_usage(p_client,s.current_period_start,s.current_period_end),0);
    end_at:=s.current_period_end+interval '2 hours';
    a:=a||jsonb_build_object('status','active','source','stripe','can_reserve',true,
      'appointments',a->>'plan'='Recepta Pro','period_start',s.current_period_start,'period_end',end_at,
      'remaining_seconds',remaining,'service_allowance_seconds',allowance,
      'reason',case when remaining<60 then 'allowance_unavailable' else 'ready' end,
      'call_cap',case when (a->>'demo_mode')::boolean then 180 else 7200 end);
  end if;

  t:=public.recepta_pro_timeline(p_client);
  start_at:=(t->>'grace_start')::timestamptz;
  end_at:=(t->>'grace_end')::timestamptz;
  if t->>'operation' is not null then cause:='agent_'||(t->>'operation');
  elsif (t->>'held')::boolean then
    if coalesce(a->>'mode','automatic') not in ('suspended','pending','cancelled','paused') then cause:='admin_paused'; end if;
  elsif t->>'reason'='cancellation' then cause:='subscription_cancelled';
  elsif end_at<=now_at and not (t->>'paid')::boolean then cause:='payment_grace_expired';
  elsif s.status='past_due' and s.stripe_subscription_id is not null then cause:='payment_failed';
  elsif start_at is not null and end_at>now_at and not (t->>'paid')::boolean and
        a->>'phone_number' is not null
        and (a->>'assignment_valid')::boolean
        and a->>'provisioned_agent_status'='live' and coalesce(a->>'agent_status_override','live')='live' then
    select * into g from public.recepta_pro_authorizations where client_id=p_client and retell_agent_id=aid;
    if found then
      allowance:=greatest(coalesce((a->>'configured_minutes')::bigint,0),0)*60;
      remaining:=greatest(allowance-public.recepta_service_grant_usage(g.grant_id,start_at),0);
      a:=a||jsonb_build_object('status','active','reason',case when remaining<60 then 'allowance_unavailable' else 'ready' end,
        'source','automatic_pro','agent_status','live','can_reserve',true,'appointments',true,'grant_id',g.grant_id,
        'period_start',start_at,'period_end',end_at,'remaining_seconds',remaining,'service_allowance_seconds',allowance,
        'call_cap',case when (a->>'demo_mode')::boolean then 180 else 7200 end);
    end if;
  end if;
  if s.onboarding_billing and s.status='active' and a->>'provisioned_agent_status'<>'live' and cause is null
      and a->>'mode'='automatic' and a->>'reason' not in ('agent_paused','admin_paused') then
    a:=a||jsonb_build_object('status','pending','reason','provisioning','can_reserve',false,'appointments',false,'grant_id',null);
  end if;
  if cause is not null then
    a:=a||jsonb_build_object('status','paused','reason',cause,'agent_status','paused','can_reserve',false,'appointments',false,'grant_id',null);
  end if;
  if (a->>'plan'='Recepta Pro' or s.onboarding_billing) and a->>'status'='active' and (a->>'phone_number' is null or not (a->>'assignment_valid')::boolean) then
    a:=a||jsonb_build_object('can_reserve',false,'appointments',false);
  end if;
  return a||jsonb_build_object('service_status',
    case when a->>'status'='active' and (a->>'can_reserve')::boolean and a->>'phone_number' is not null then 'ongoing' else 'paused' end,
    'retention_reason',t->>'reason','retention_started_at',t->>'date','retention_deadline',t->>'deadline',
    'payment_grace_ends_at',end_at,'retention_operation',t->>'operation','retention_error',t->>'error',
    'lifecycle_revision',t->'revision');
end $$;

create or replace function public.renew_recepta_subscription(
  p_stripe_subscription_id text,
  p_period_start timestamptz,
  p_period_end timestamptz
)
returns setof public.subscriptions
language plpgsql security invoker set search_path = ''
as $$
declare
  v_subscription public.subscriptions%rowtype;
  v_used bigint := 0;
  v_monthly bigint := 0;
  v_rollover bigint := 0;
begin
  if p_period_end <= p_period_start then
    raise exception 'Invalid billing period';
  end if;
  select * into v_subscription from public.subscriptions
    where stripe_subscription_id = p_stripe_subscription_id for update;
  if not found or v_subscription.status='cancelled' then return; end if;
  if v_subscription.failed_billing_period_start > p_period_start then return; end if;
  if v_subscription.status='past_due' and v_subscription.current_period_start >= p_period_start then return; end if;
  if exists(select 1 from public.clients where id=v_subscription.client_id and deletion_pending) then return; end if;
  if v_subscription.current_period_start > p_period_start then return; end if;
  if v_subscription.current_period_start = p_period_start
    and v_subscription.current_period_end <> p_period_end then return; end if;

  v_monthly := greatest(coalesce(v_subscription.monthly_minutes, 0), 0)::bigint * 60;
  v_rollover := least(greatest(coalesce(v_subscription.rollover_seconds, 0), 0), v_monthly);
  if v_subscription.current_period_start < p_period_start then
    -- A gap in paid cycles forfeits the old allowance. Only a consecutive
    -- paid renewal can carry minutes into the new cycle.
    if v_subscription.current_period_end = p_period_start then
      v_used := public.recepta_committed_usage(v_subscription.client_id,
        v_subscription.current_period_start,p_period_start);
      v_rollover := greatest(v_monthly - greatest(v_used - v_rollover, 0), 0);
    else
      v_rollover := 0;
    end if;
  elsif v_subscription.current_period_start is null then
    v_rollover := 0;
  end if;

  return query update public.subscriptions set
    status = 'active', failed_billing_period_start = null, rollover_seconds = v_rollover,
    current_period_start = p_period_start, current_period_end = p_period_end,
    next_billing_date = p_period_end
    where client_id = v_subscription.client_id returning *;
end;
$$;

create function public.claim_recepta_billing_notice(p_key text)
returns setof public.billing_notifications language sql security invoker set search_path='' as $$
  update public.billing_notifications set last_attempt_at=now(),attempts=attempts+1
    where notification_key in (select notification_key from public.billing_notifications
      where notification_key=p_key and sent_at is null
        and (last_attempt_at is null or last_attempt_at<now()-interval '10 minutes')
        and (first_send_at is null or first_send_at>now()-interval '23 hours')
      for update skip locked) returning *;
$$;
revoke all on function public.claim_recepta_billing_notice(text) from public,anon,authenticated;
grant execute on function public.claim_recepta_billing_notice(text) to service_role;

create function public.recepta_initial_checkout_retries(p_limit integer)
returns setof uuid language sql security invoker set search_path='' as $$
  select s.client_id from public.subscriptions s
  join public.clients c on c.id=s.client_id
  left join public.recepta_initial_checkout a on a.client_id=s.client_id
  where s.onboarding_billing and s.status='pending' and s.stripe_subscription_id is null
    and s.stripe_customer_id is not null and not c.deletion_pending
    and c.created_at > now()-interval '23 hours'
    and not exists(select 1 from public.billing_notifications n
      where n.notification_key='checkout:'||a.attempt_id::text)
  order by c.created_at desc limit least(greatest(p_limit,1),10);
$$;
revoke all on function public.recepta_initial_checkout_retries(integer) from public,anon,authenticated;
grant execute on function public.recepta_initial_checkout_retries(integer) to service_role;
