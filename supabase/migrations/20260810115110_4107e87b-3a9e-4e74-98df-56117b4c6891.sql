-- ============ platform roles ============
create type public.platform_role as enum ('owner','admin','support','analyst');

create table public.platform_admins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  role platform_role not null default 'admin',
  note text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.platform_admins to authenticated;
grant all on public.platform_admins to service_role;
alter table public.platform_admins enable row level security;

create or replace function public.is_platform_admin(_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.platform_admins where user_id = _user);
$$;

create or replace function public.platform_role_of(_user uuid default auth.uid())
returns platform_role language sql stable security definer set search_path = public as $$
  select role from public.platform_admins where user_id = _user;
$$;

create policy "platform admins read admins" on public.platform_admins
  for select to authenticated using (public.is_platform_admin(auth.uid()));

create trigger t_platform_admins_updated before update on public.platform_admins
  for each row execute function public.touch_updated_at();

-- ============ immutable audit log ============
create table public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users(id),
  admin_email text,
  action text not null,
  target_type text,
  target_id text,
  target_label text,
  previous_value jsonb not null default '{}'::jsonb,
  new_value jsonb not null default '{}'::jsonb,
  reason text,
  ip_address text,
  device text,
  created_at timestamptz not null default now()
);
grant select on public.admin_audit_logs to authenticated;
grant select, insert on public.admin_audit_logs to service_role;
alter table public.admin_audit_logs enable row level security;
create policy "platform admins read audit" on public.admin_audit_logs
  for select to authenticated using (public.is_platform_admin(auth.uid()));
create index idx_admin_audit_created on public.admin_audit_logs (created_at desc);
create index idx_admin_audit_action on public.admin_audit_logs (action);

-- ============ per-user platform state ============
create table public.platform_user_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  account_status text not null default 'active',
  login_disabled boolean not null default false,
  credits integer not null default 0,
  trial_ends_at timestamptz,
  suspended_at timestamptz,
  suspended_reason text,
  deleted_at timestamptz,
  country text,
  timezone text,
  device text,
  login_count integer not null default 0,
  last_login_at timestamptz,
  last_activity_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.platform_user_state to authenticated;
grant all on public.platform_user_state to service_role;
alter table public.platform_user_state enable row level security;
create policy "own or admin read user state" on public.platform_user_state
  for select to authenticated using (user_id = auth.uid() or public.is_platform_admin(auth.uid()));
create trigger t_platform_user_state_updated before update on public.platform_user_state
  for each row execute function public.touch_updated_at();

-- ============ plans ============
create table public.platform_plans (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  description text,
  price_monthly numeric not null default 0,
  price_annual numeric not null default 0,
  interval text not null default 'month',
  features jsonb not null default '[]'::jsonb,
  limits jsonb not null default '{}'::jsonb,
  branding jsonb not null default '{}'::jsonb,
  sort_order integer not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.platform_plans to authenticated, anon;
grant all on public.platform_plans to service_role;
alter table public.platform_plans enable row level security;
create policy "plans readable" on public.platform_plans for select to authenticated, anon using (true);
create trigger t_platform_plans_updated before update on public.platform_plans
  for each row execute function public.touch_updated_at();

insert into public.platform_plans (key, name, description, price_monthly, price_annual, features, limits, sort_order) values
 ('free','Free','Explore FounderOS with core memory and chat.',0,0,
  '["Founder Brain chat","1 workspace","Basic CRM"]',
  '{"seats":2,"storage_gb":1,"api_calls":1000,"ai_tokens":100000,"voice_minutes":10}',1),
 ('starter','Starter','For solo founders getting operational.',49,490,
  '["Founder Brain","CRM & Pipeline","Tasks","Knowledge Base"]',
  '{"seats":3,"storage_gb":10,"api_calls":25000,"ai_tokens":1000000,"voice_minutes":120}',2),
 ('professional','Professional','For founding teams running weekly cadence.',149,1490,
  '["Everything in Starter","Automation Agents","Meeting Assistant","Decision Copilot"]',
  '{"seats":10,"storage_gb":100,"api_calls":150000,"ai_tokens":6000000,"voice_minutes":600}',3),
 ('business','Business','Scale-up teams with advanced governance.',490,4900,
  '["Everything in Professional","API access","Workflows","Priority support"]',
  '{"seats":25,"storage_gb":500,"api_calls":750000,"ai_tokens":25000000,"voice_minutes":3000}',4),
 ('enterprise','Enterprise','Custom deployment, SSO and dedicated support.',1500,15000,
  '["Everything in Business","SSO / SAML","Custom retention","Dedicated CSM"]',
  '{"seats":-1,"storage_gb":5000,"api_calls":-1,"ai_tokens":-1,"voice_minutes":-1}',5);

-- ============ feature flags ============
create table public.feature_flags (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  description text,
  enabled_globally boolean not null default true,
  rollout_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.feature_flags to authenticated;
grant all on public.feature_flags to service_role;
alter table public.feature_flags enable row level security;
create policy "flags readable by authenticated" on public.feature_flags
  for select to authenticated using (true);
create trigger t_feature_flags_updated before update on public.feature_flags
  for each row execute function public.touch_updated_at();

create table public.feature_flag_overrides (
  id uuid primary key default gen_random_uuid(),
  flag_key text not null references public.feature_flags(key) on delete cascade,
  scope_type text not null,
  scope_id text not null,
  enabled boolean not null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (flag_key, scope_type, scope_id)
);
grant select on public.feature_flag_overrides to authenticated;
grant all on public.feature_flag_overrides to service_role;
alter table public.feature_flag_overrides enable row level security;
create policy "overrides readable by authenticated" on public.feature_flag_overrides
  for select to authenticated using (true);
create trigger t_flag_overrides_updated before update on public.feature_flag_overrides
  for each row execute function public.touch_updated_at();

insert into public.feature_flags (key, name, description) values
 ('ai_chat','AI Chat','Founder Brain conversational surface'),
 ('voice','Voice Features','Voice capture and transcription'),
 ('automation','Automation','Autonomous agent runs'),
 ('crm','CRM','Leads, deals and pipeline'),
 ('api_access','API Access','Programmatic API keys'),
 ('workflows','Workflows','Multi-step workflow builder'),
 ('meeting_assistant','Meeting Assistant','Transcripts, summaries, action items'),
 ('content_studio','Content Studio','AI content generation'),
 ('beta','Beta Features','Early access surfaces');

-- ============ announcements ============
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  kind text not null default 'banner',
  audience_type text not null default 'all',
  audience_id text,
  status text not null default 'draft',
  scheduled_at timestamptz,
  sent_at timestamptz,
  delivered_count integer not null default 0,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.announcements to authenticated;
grant all on public.announcements to service_role;
alter table public.announcements enable row level security;
create policy "announcements readable when sent" on public.announcements
  for select to authenticated using (status = 'sent' or public.is_platform_admin(auth.uid()));
create trigger t_announcements_updated before update on public.announcements
  for each row execute function public.touch_updated_at();

-- ============ support ============
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.organizations(id) on delete set null,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  requester_id uuid references auth.users(id) on delete set null,
  requester_email text,
  subject text not null,
  body text not null,
  status text not null default 'open',
  priority text not null default 'normal',
  assigned_to uuid references auth.users(id) on delete set null,
  first_response_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert on public.support_tickets to authenticated;
grant all on public.support_tickets to service_role;
alter table public.support_tickets enable row level security;
create policy "own or admin read tickets" on public.support_tickets
  for select to authenticated using (requester_id = auth.uid() or public.is_platform_admin(auth.uid()));
create policy "users create own tickets" on public.support_tickets
  for insert to authenticated with check (requester_id = auth.uid());
create trigger t_support_tickets_updated before update on public.support_tickets
  for each row execute function public.touch_updated_at();

create table public.support_ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  author_kind text not null default 'admin',
  body text not null,
  internal boolean not null default false,
  created_at timestamptz not null default now()
);
grant select, insert on public.support_ticket_messages to authenticated;
grant all on public.support_ticket_messages to service_role;
alter table public.support_ticket_messages enable row level security;
create policy "read ticket messages" on public.support_ticket_messages
  for select to authenticated using (
    public.is_platform_admin(auth.uid())
    or (internal = false and exists (
      select 1 from public.support_tickets t where t.id = ticket_id and t.requester_id = auth.uid()
    ))
  );
create policy "requester replies" on public.support_ticket_messages
  for insert to authenticated with check (
    internal = false and author_id = auth.uid() and exists (
      select 1 from public.support_tickets t where t.id = ticket_id and t.requester_id = auth.uid()
    )
  );

-- ============ support access grants ============
create table public.support_access_grants (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  admin_id uuid not null references auth.users(id) on delete cascade,
  reason text not null,
  ticket_id uuid references public.support_tickets(id) on delete set null,
  granted_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.support_access_grants to authenticated;
grant all on public.support_access_grants to service_role;
alter table public.support_access_grants enable row level security;
create policy "admin or org member read grants" on public.support_access_grants
  for select to authenticated using (
    public.is_platform_admin(auth.uid()) or public.is_org_member(org_id)
  );
create trigger t_support_access_updated before update on public.support_access_grants
  for each row execute function public.touch_updated_at();

create or replace function public.has_support_access(_admin uuid, _org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.support_access_grants g
    where g.admin_id = _admin and g.org_id = _org
      and g.revoked_at is null and g.expires_at > now()
  );
$$;

-- ============ platform settings ============
create table public.platform_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.platform_settings to authenticated;
grant all on public.platform_settings to service_role;
alter table public.platform_settings enable row level security;
create policy "platform admins read settings" on public.platform_settings
  for select to authenticated using (public.is_platform_admin(auth.uid()));
create trigger t_platform_settings_updated before update on public.platform_settings
  for each row execute function public.touch_updated_at();

insert into public.platform_settings (key, value) values
 ('platform', '{"name":"FounderOS","support_email":"support@founderos.app","signups_enabled":true,"maintenance_mode":false}');
