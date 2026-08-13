-- supabase/migrations/20260813_reserve_other_quotas.sql

-- Atomic reservation functions for various usage metrics: api_calls, agent_runs, voice_minutes, transcription_minutes, documents_count, storage_mb, workflow_executions
-- These functions use platform_plans.limits JSON to determine allowed quotas for the organization based on active subscription.

create or replace function public._get_plan_limits(_org uuid)
returns jsonb language sql security definer as $$
  select p.limits from public.subscriptions s
  join public.platform_plans p on s.plan = p.key
  where s.org_id = _org and s.status = 'active'
  order by s.created_at desc limit 1;
$$;

-- Generic reserve function used by specific metrics
create or replace function public.reserve_quota(_org uuid, _metric text, _amount numeric)
returns boolean language plpgsql security definer as $$
declare
  limits jsonb;
  allowed numeric;
  used numeric;
  day date := current_date;
begin
  limits := public._get_plan_limits(_org);
  if limits is null then
    allowed := 0;
  else
    begin
      allowed := coalesce((limits->>_metric)::numeric, -1);
    exception when others then
      allowed := -1;
    end;
  end if;

  if allowed < 0 then
    -- unlimited
    perform 1;
    return true;
  end if;

  -- ensure analytics_daily row exists
  insert into public.analytics_daily (org_id, day)
    values (_org, day)
    on conflict (org_id, day) do nothing;

  execute format('select %I from public.analytics_daily where org_id = $1 and day = $2 for update', _metric) into used using _org, day;
  if used is null then used := 0; end if;

  if used + _amount > allowed then
    return false;
  end if;

  execute format('update public.analytics_daily set %I = COALESCE(%I,0) + $1 where org_id = $2 and day = $3', _metric, _metric) using _amount, _org, day;
  return true;
end;
$$;

grant execute on function public.reserve_quota(uuid, text, numeric) to authenticated, service_role;

-- Convenience wrappers
create or replace function public.reserve_api_calls(_org uuid, _calls int)
returns boolean language sql security definer as $$ select public.reserve_quota(_org, 'api_calls', _calls::numeric) $$;

create or replace function public.reserve_agent_runs(_org uuid, _runs int)
returns boolean language sql security definer as $$ select public.reserve_quota(_org, 'agent_runs', _runs::numeric) $$;

create or replace function public.reserve_voice_minutes(_org uuid, _mins numeric)
returns boolean language sql security definer as $$ select public.reserve_quota(_org, 'voice_minutes', _mins) $$;

create or replace function public.reserve_transcription_minutes(_org uuid, _mins numeric)
returns boolean language sql security definer as $$ select public.reserve_quota(_org, 'transcription_minutes', _mins) $$;

create or replace function public.reserve_documents(_org uuid, _count int)
returns boolean language sql security definer as $$ select public.reserve_quota(_org, 'documents_count', _count::numeric) $$;

create or replace function public.reserve_storage_mb(_org uuid, _mb numeric)
returns boolean language sql security definer as $$ select public.reserve_quota(_org, 'storage_mb', _mb) $$;

create or replace function public.reserve_workflow_exec(_org uuid, _count int)
returns boolean language sql security definer as $$ select public.reserve_quota(_org, 'workflow_executions', _count::numeric) $$;

grant execute on function public.reserve_api_calls(uuid, int) to authenticated, service_role;
grant execute on function public.reserve_agent_runs(uuid, int) to authenticated, service_role;
grant execute on function public.reserve_voice_minutes(uuid, numeric) to authenticated, service_role;
grant execute on function public.reserve_transcription_minutes(uuid, numeric) to authenticated, service_role;
grant execute on function public.reserve_documents(uuid, int) to authenticated, service_role;
grant execute on function public.reserve_storage_mb(uuid, numeric) to authenticated, service_role;
grant execute on function public.reserve_workflow_exec(uuid, int) to authenticated, service_role;
