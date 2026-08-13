-- supabase/migrations/20260813_add_reserve_ai_tokens.sql

-- Atomically reserve AI tokens for an organization for the current day.
-- Returns boolean: true if reservation succeeded, false if not enough quota.

create or replace function public.reserve_ai_tokens(_org uuid, _tokens int)
returns boolean language plpgsql security definer as $$
declare
  plan_limits jsonb;
  allowed bigint;
  used bigint;
begin
  -- Determine active subscription and plan limits
  select p.limits into plan_limits
  from public.subscriptions s
  join public.platform_plans p on s.plan = p.key
  where s.org_id = _org and s.status = 'active'
  order by s.created_at desc
  limit 1;

  if plan_limits is null then
    -- no active subscription: treat as free with 0 ai limit
    allowed := 0;
  else
    begin
      -- extract numeric ai_tokens limit; fallback -1 = unlimited
      begin
        allowed := (coalesce((plan_limits->>'ai_tokens')::bigint, -1));
      exception when others then
        allowed := -1;
      end;
    end;
  end if;

  -- Unlimited if allowed < 0
  if allowed < 0 then
    -- ensure analytics_daily row exists
    insert into public.analytics_daily (org_id, day, ai_tokens) values (_org, current_date, 0)
      on conflict (org_id, day) do nothing;
    return true;
  end if;

  -- Ensure analytics row exists
  insert into public.analytics_daily (org_id, day, ai_tokens) values (_org, current_date, 0)
    on conflict (org_id, day) do nothing;

  select ai_tokens into used from public.analytics_daily where org_id = _org and day = current_date for update;
  if used is null then used := 0; end if;

  if used + _tokens > allowed then
    return false;
  end if;

  update public.analytics_daily set ai_tokens = ai_tokens + _tokens where org_id = _org and day = current_date;
  return true;
end;
$$;

grant execute on function public.reserve_ai_tokens(uuid, int) to authenticated, service_role;
