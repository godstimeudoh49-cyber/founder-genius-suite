
create extension if not exists vector;

-- ============ enums ============
create type public.org_role as enum ('owner','admin','manager','member','viewer');
create type public.project_status as enum ('planning','active','on_hold','completed','archived');
create type public.task_status as enum ('backlog','todo','in_progress','review','done','cancelled');
create type public.task_priority as enum ('low','medium','high','urgent');
create type public.memory_source as enum ('email','meeting','document','note','voice','web','customer','task','chat');
create type public.deal_stage as enum ('lead','qualified','proposal','negotiation','won','lost');
create type public.agent_key as enum ('ceo','sales','marketing','finance','support','hr','operations','research');
create type public.run_status as enum ('queued','running','succeeded','failed');
create type public.invoice_status as enum ('draft','sent','paid','overdue','void');

-- ============ shared helpers ============
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end; $$;

-- ============ profiles ============
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  job_title text,
  timezone text default 'UTC',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "own profile read" on public.profiles for select to authenticated using (id = auth.uid());
create policy "own profile write" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "own profile update" on public.profiles for update to authenticated using (id = auth.uid());
create trigger t_profiles_updated before update on public.profiles for each row execute function public.touch_updated_at();

-- ============ organizations ============
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  industry text,
  logo_url text,
  plan text not null default 'trial',
  billing_status text not null default 'trialing',
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.organizations to authenticated;
grant all on public.organizations to service_role;
alter table public.organizations enable row level security;
create trigger t_orgs_updated before update on public.organizations for each row execute function public.touch_updated_at();

create table public.org_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.org_role not null default 'member',
  created_at timestamptz not null default now(),
  unique (org_id, user_id)
);
grant select, insert, update, delete on public.org_members to authenticated;
grant all on public.org_members to service_role;
alter table public.org_members enable row level security;

create or replace function public.is_org_member(_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.org_members m where m.org_id = _org and m.user_id = auth.uid());
$$;

create or replace function public.has_org_role(_org uuid, _roles public.org_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.org_members m where m.org_id = _org and m.user_id = auth.uid() and m.role = any(_roles));
$$;

create policy "members read own orgs" on public.organizations for select to authenticated using (public.is_org_member(id));
create policy "create org" on public.organizations for insert to authenticated with check (created_by = auth.uid());
create policy "admins update org" on public.organizations for update to authenticated using (public.has_org_role(id, array['owner','admin']::public.org_role[]));
create policy "owners delete org" on public.organizations for delete to authenticated using (public.has_org_role(id, array['owner']::public.org_role[]));

create policy "members read memberships" on public.org_members for select to authenticated using (public.is_org_member(org_id));
create policy "self join" on public.org_members for insert to authenticated with check (user_id = auth.uid() or public.has_org_role(org_id, array['owner','admin']::public.org_role[]));
create policy "admins manage memberships" on public.org_members for update to authenticated using (public.has_org_role(org_id, array['owner','admin']::public.org_role[]));
create policy "admins remove memberships" on public.org_members for delete to authenticated using (public.has_org_role(org_id, array['owner','admin']::public.org_role[]));

-- ============ generic org-scoped table maker ============
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (team_id, user_id)
);
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  description text,
  status public.project_status not null default 'active',
  health text not null default 'on_track',
  progress int not null default 0,
  budget numeric(14,2) default 0,
  start_date date,
  due_date date,
  owner_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  title text not null,
  description text,
  status public.task_status not null default 'todo',
  priority public.task_priority not null default 'medium',
  assignee_id uuid references auth.users(id) on delete set null,
  due_date date,
  effort_hours numeric(6,2),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  domain text,
  industry text,
  size text,
  location text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  company_id uuid references public.companies(id) on delete set null,
  full_name text not null,
  email text,
  phone text,
  title text,
  source text,
  score int not null default 0,
  status text not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.deals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  company_id uuid references public.companies(id) on delete set null,
  lead_id uuid references public.leads(id) on delete set null,
  name text not null,
  value numeric(14,2) not null default 0,
  currency text not null default 'USD',
  stage public.deal_stage not null default 'lead',
  probability int not null default 20,
  expected_close date,
  owner_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  company_id uuid references public.companies(id) on delete set null,
  name text not null,
  email text,
  mrr numeric(14,2) not null default 0,
  status text not null default 'active',
  health_score int not null default 80,
  started_at date default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  entity_type text not null,
  entity_id uuid,
  kind text not null,
  summary text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  title text not null,
  starts_at timestamptz not null default now(),
  duration_minutes int not null default 30,
  attendees jsonb not null default '[]'::jsonb,
  recording_url text,
  transcript text,
  summary text,
  action_items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  title text not null,
  file_path text,
  mime_type text,
  size_bytes bigint,
  content text,
  status text not null default 'ready',
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.memories (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  source public.memory_source not null default 'note',
  source_id uuid,
  title text,
  content text not null,
  embedding vector(3072),
  importance int not null default 5,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.agents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  key public.agent_key not null,
  name text not null,
  description text,
  system_prompt text,
  tools jsonb not null default '[]'::jsonb,
  temperature numeric(3,2) not null default 0.4,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, key)
);
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  agent_key public.agent_key not null default 'ceo',
  title text not null default 'New conversation',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  role text not null,
  content text not null,
  parts jsonb,
  cited_memory_ids uuid[] not null default '{}',
  tokens_in int not null default 0,
  tokens_out int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  agent_key public.agent_key not null,
  input text not null,
  output text,
  reasoning text,
  status public.run_status not null default 'queued',
  tokens_used int not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  number text not null,
  amount numeric(14,2) not null default 0,
  currency text not null default 'USD',
  status public.invoice_status not null default 'draft',
  issued_on date default current_date,
  due_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  plan text not null default 'trial',
  status text not null default 'trialing',
  seats int not null default 1,
  amount numeric(14,2) not null default 0,
  interval text not null default 'month',
  current_period_end timestamptz,
  external_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.analytics_daily (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  day date not null default current_date,
  mrr numeric(14,2) not null default 0,
  revenue numeric(14,2) not null default 0,
  new_customers int not null default 0,
  churned_customers int not null default 0,
  active_users int not null default 0,
  ai_tokens int not null default 0,
  storage_mb numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, day)
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text,
  kind text not null default 'info',
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  provider text not null,
  status text not null default 'disconnected',
  config jsonb not null default '{}'::jsonb,
  connected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, provider)
);
create table public.api_keys (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  prefix text not null,
  key_hash text not null,
  scopes text[] not null default '{}',
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text,
  entity_id uuid,
  ip_address text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ============ grants + RLS for org-scoped tables ============
do $$
declare t text;
begin
  foreach t in array array['teams','team_members','projects','tasks','companies','leads','deals','customers',
    'activities','meetings','documents','memories','agents','conversations','messages','agent_runs',
    'invoices','subscriptions','analytics_daily','integrations','api_keys']
  loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "org members read" on public.%I for select to authenticated using (public.is_org_member(org_id))', t);
    execute format('create policy "org members insert" on public.%I for insert to authenticated with check (public.is_org_member(org_id))', t);
    execute format('create policy "org members update" on public.%I for update to authenticated using (public.is_org_member(org_id))', t);
    execute format('create policy "org members delete" on public.%I for delete to authenticated using (public.is_org_member(org_id))', t);
    execute format('create trigger t_%s_updated before update on public.%I for each row execute function public.touch_updated_at()', t, t);
    execute format('create index idx_%s_org on public.%I (org_id)', t, t);
  end loop;
end $$;

-- tighten sensitive tables to admins for writes
drop policy "org members insert" on public.api_keys;
drop policy "org members update" on public.api_keys;
drop policy "org members delete" on public.api_keys;
drop policy "org members read" on public.api_keys;
create policy "admins read keys" on public.api_keys for select to authenticated using (public.has_org_role(org_id, array['owner','admin']::public.org_role[]));
create policy "admins write keys" on public.api_keys for insert to authenticated with check (public.has_org_role(org_id, array['owner','admin']::public.org_role[]));
create policy "admins update keys" on public.api_keys for update to authenticated using (public.has_org_role(org_id, array['owner','admin']::public.org_role[]));
create policy "admins delete keys" on public.api_keys for delete to authenticated using (public.has_org_role(org_id, array['owner','admin']::public.org_role[]));

drop policy "org members insert" on public.integrations;
drop policy "org members update" on public.integrations;
drop policy "org members delete" on public.integrations;
create policy "admins write integrations" on public.integrations for insert to authenticated with check (public.has_org_role(org_id, array['owner','admin']::public.org_role[]));
create policy "admins update integrations" on public.integrations for update to authenticated using (public.has_org_role(org_id, array['owner','admin']::public.org_role[]));
create policy "admins delete integrations" on public.integrations for delete to authenticated using (public.has_org_role(org_id, array['owner','admin']::public.org_role[]));

drop policy "org members insert" on public.subscriptions;
drop policy "org members update" on public.subscriptions;
drop policy "org members delete" on public.subscriptions;
create policy "admins write subs" on public.subscriptions for insert to authenticated with check (public.has_org_role(org_id, array['owner','admin']::public.org_role[]));
create policy "admins update subs" on public.subscriptions for update to authenticated using (public.has_org_role(org_id, array['owner','admin']::public.org_role[]));

-- notifications are per-user
grant select, insert, update, delete on public.notifications to authenticated;
grant all on public.notifications to service_role;
alter table public.notifications enable row level security;
create policy "own notifications" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "own notifications update" on public.notifications for update to authenticated using (user_id = auth.uid());
create policy "org insert notifications" on public.notifications for insert to authenticated with check (public.is_org_member(org_id));
create policy "own notifications delete" on public.notifications for delete to authenticated using (user_id = auth.uid());
create trigger t_notifications_updated before update on public.notifications for each row execute function public.touch_updated_at();
create index idx_notifications_user on public.notifications (user_id, read_at);

-- audit logs: admin read, insert by members, immutable
grant select, insert on public.audit_logs to authenticated;
grant all on public.audit_logs to service_role;
alter table public.audit_logs enable row level security;
create policy "admins read audit" on public.audit_logs for select to authenticated using (public.has_org_role(org_id, array['owner','admin']::public.org_role[]));
create policy "members write audit" on public.audit_logs for insert to authenticated with check (public.is_org_member(org_id));
create index idx_audit_org on public.audit_logs (org_id, created_at desc);

-- vector index + semantic search
create index idx_memories_embedding on public.memories using hnsw ((embedding::halfvec(3072)) halfvec_cosine_ops);
create index idx_memories_org_source on public.memories (org_id, source);

create or replace function public.match_memories(_org uuid, query_embedding vector(3072), match_count int default 6)
returns table (id uuid, title text, content text, source public.memory_source, similarity float)
language sql stable security definer set search_path = public as $$
  select m.id, m.title, m.content, m.source,
         1 - (m.embedding::halfvec(3072) <=> query_embedding::halfvec(3072)) as similarity
  from public.memories m
  where m.org_id = _org
    and m.embedding is not null
    and public.is_org_member(_org)
  order by m.embedding::halfvec(3072) <=> query_embedding::halfvec(3072)
  limit match_count;
$$;
grant execute on function public.match_memories(uuid, vector, int) to authenticated, service_role;
