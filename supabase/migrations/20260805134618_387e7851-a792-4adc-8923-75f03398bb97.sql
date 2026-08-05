
revoke execute on function public.is_org_member(uuid) from anon, public;
revoke execute on function public.has_org_role(uuid, public.org_role[]) from anon, public;
revoke execute on function public.match_memories(uuid, vector, int) from anon, public;
revoke execute on function public.touch_updated_at() from anon, public;
grant execute on function public.is_org_member(uuid) to authenticated, service_role;
grant execute on function public.has_org_role(uuid, public.org_role[]) to authenticated, service_role;
grant execute on function public.match_memories(uuid, vector, int) to authenticated, service_role;

create or replace function public.bootstrap_workspace(_full_name text default null, _company text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  uemail text;
  org uuid;
  slug text;
  p_launch uuid; p_gtm uuid; p_ops uuid;
  c_acme uuid; c_north uuid; c_vertex uuid;
  d int;
begin
  if uid is null then raise exception 'Not authenticated'; end if;

  select email into uemail from auth.users where id = uid;

  insert into public.profiles (id, email, full_name, job_title)
  values (uid, uemail, coalesce(_full_name, split_part(coalesce(uemail,'founder'),'@',1)), 'Founder')
  on conflict (id) do update set full_name = coalesce(excluded.full_name, public.profiles.full_name);

  select m.org_id into org from public.org_members m where m.user_id = uid limit 1;
  if org is not null then return org; end if;

  slug := lower(regexp_replace(coalesce(nullif(_company,''), 'workspace'), '[^a-zA-Z0-9]+', '-', 'g')) || '-' || substr(replace(uid::text,'-',''),1,6);

  insert into public.organizations (name, slug, industry, plan, billing_status, created_by)
  values (coalesce(nullif(_company,''), 'My Company'), slug, 'Technology', 'growth', 'active', uid)
  returning id into org;

  insert into public.org_members (org_id, user_id, role) values (org, uid, 'owner');

  insert into public.subscriptions (org_id, plan, status, seats, amount, interval, current_period_end)
  values (org, 'growth', 'active', 12, 490, 'month', now() + interval '21 days');

  insert into public.teams (org_id, name, description) values
    (org, 'Leadership', 'Founders and executives'),
    (org, 'Growth', 'Sales and marketing'),
    (org, 'Product', 'Engineering and design');

  insert into public.agents (org_id, key, name, description, system_prompt, tools, temperature) values
    (org,'ceo','CEO Agent','Strategy, prioritisation and decision support','You are the CEO agent. Think in terms of leverage, runway and focus. Be decisive and quantitative.','["search_memory","read_metrics","create_task"]',0.3),
    (org,'sales','Sales Agent','Pipeline, outreach and deal strategy','You are the Sales agent. You know the pipeline and write outreach that converts.','["search_memory","read_pipeline","draft_email"]',0.5),
    (org,'marketing','Marketing Agent','Positioning, content and campaigns','You are the Marketing agent. You write sharp, non-generic copy grounded in company memory.','["search_memory","generate_content"]',0.7),
    (org,'finance','Finance Agent','Runway, MRR, invoices and forecasting','You are the Finance agent. Always show the numbers and the assumptions behind them.','["search_memory","read_invoices","forecast"]',0.2),
    (org,'support','Support Agent','Customer questions and escalations','You are the Support agent. Resolve issues using documented product knowledge.','["search_memory","read_customers"]',0.3),
    (org,'hr','HR Agent','Hiring, onboarding and people ops','You are the HR agent. You help hire and retain excellent people.','["search_memory","draft_jd"]',0.4),
    (org,'operations','Operations Agent','Process, automation and execution','You are the Operations agent. You turn intent into workflows and owners.','["search_memory","create_task","build_workflow"]',0.3),
    (org,'research','Research Agent','Market, competitor and customer research','You are the Research agent. You gather evidence and cite sources.','["search_memory","web_research"]',0.4);

  insert into public.projects (org_id, name, description, status, health, progress, budget, start_date, due_date, owner_id) values
    (org,'Q3 Product Launch','Ship the v2 platform and launch publicly','active','on_track',68,120000,current_date - 40, current_date + 25, uid) returning id into p_launch;
  insert into public.projects (org_id, name, description, status, health, progress, budget, start_date, due_date, owner_id) values
    (org,'Enterprise GTM Motion','Move upmarket with a repeatable sales playbook','active','at_risk',41,80000,current_date - 25, current_date + 45, uid) returning id into p_gtm;
  insert into public.projects (org_id, name, description, status, health, progress, budget, start_date, due_date, owner_id) values
    (org,'Ops Automation','Automate onboarding, billing and reporting','planning','on_track',12,35000,current_date - 5, current_date + 70, uid) returning id into p_ops;

  insert into public.tasks (org_id, project_id, title, status, priority, assignee_id, due_date, effort_hours) values
    (org,p_launch,'Finalise pricing page copy','in_progress','high',uid,current_date + 2,6),
    (org,p_launch,'Security review for SOC2 evidence','review','urgent',uid,current_date + 4,12),
    (org,p_launch,'Launch email sequence (5 touches)','todo','medium',uid,current_date + 6,8),
    (org,p_launch,'Migrate legacy accounts','done','high',uid,current_date - 3,20),
    (org,p_gtm,'Build enterprise objection handling doc','in_progress','medium',uid,current_date + 8,5),
    (org,p_gtm,'Hire second AE','todo','urgent',uid,current_date + 14,10),
    (org,p_gtm,'Define ICP scoring model','done','high',uid,current_date - 6,7),
    (org,p_ops,'Map onboarding workflow','todo','medium',uid,current_date + 12,4),
    (org,p_ops,'Automate invoice reminders','backlog','low',uid,current_date + 30,3);

  insert into public.companies (org_id, name, domain, industry, size, location) values
    (org,'Acme Industries','acme.com','Manufacturing','1000-5000','Chicago, US') returning id into c_acme;
  insert into public.companies (org_id, name, domain, industry, size, location) values
    (org,'Northwind Health','northwind.health','Healthcare','500-1000','Boston, US') returning id into c_north;
  insert into public.companies (org_id, name, domain, industry, size, location) values
    (org,'Vertex Capital','vertexcap.io','Financial Services','200-500','London, UK') returning id into c_vertex;

  insert into public.leads (org_id, company_id, full_name, email, title, source, score, status) values
    (org,c_acme,'Dana Whitfield','dana@acme.com','VP Operations','Inbound',82,'qualified'),
    (org,c_north,'Marcus Reed','marcus@northwind.health','Director of IT','Referral',64,'contacted'),
    (org,c_vertex,'Priya Nandan','priya@vertexcap.io','Head of Strategy','Outbound',91,'qualified'),
    (org,null,'Tomas Berg','tomas@fieldworks.co','Founder','Webinar',48,'new');

  insert into public.deals (org_id, company_id, name, value, stage, probability, expected_close, owner_id) values
    (org,c_acme,'Acme — Platform rollout',96000,'negotiation',70,current_date + 18,uid),
    (org,c_north,'Northwind — Pilot expansion',48000,'proposal',45,current_date + 30,uid),
    (org,c_vertex,'Vertex — Enterprise licence',180000,'qualified',30,current_date + 55,uid),
    (org,null,'Fieldworks — Starter',12000,'lead',15,current_date + 60,uid),
    (org,c_acme,'Acme — Add-on seats',24000,'won',100,current_date - 12,uid);

  insert into public.customers (org_id, company_id, name, email, mrr, status, health_score, started_at) values
    (org,c_acme,'Acme Industries','billing@acme.com',8000,'active',88,current_date - 240),
    (org,c_north,'Northwind Health','ap@northwind.health',4000,'active',72,current_date - 120),
    (org,null,'Lumen Studio','hello@lumen.studio',1200,'active',94,current_date - 60);

  insert into public.invoices (org_id, number, amount, status, issued_on, due_on) values
    (org,'INV-1041',8000,'paid',current_date - 20,current_date - 6),
    (org,'INV-1042',4000,'sent',current_date - 5,current_date + 9),
    (org,'INV-1043',1200,'overdue',current_date - 40,current_date - 26);

  insert into public.meetings (org_id, title, starts_at, duration_minutes, attendees, summary, action_items, transcript) values
    (org,'Weekly leadership sync', now() - interval '2 days', 45,
     '["You","Head of Growth","Head of Product"]',
     'Reviewed launch readiness. Pricing page is the last blocker. Enterprise pipeline is healthy but understaffed on AE capacity.',
     '[{"title":"Ship pricing page copy","owner":"You"},{"title":"Open AE role","owner":"Head of Growth"}]',
     'We opened with launch status. Product confirmed the v2 migration is complete for 92% of accounts...'),
    (org,'Acme negotiation call', now() - interval '5 days', 30,
     '["You","Dana Whitfield"]',
     'Acme wants annual billing with a 10% discount and SSO before signature. Legal review starts next week.',
     '[{"title":"Send revised annual quote","owner":"You"},{"title":"Confirm SSO timeline","owner":"Head of Product"}]',
     'Dana raised procurement timelines and asked about SAML support...');

  insert into public.documents (org_id, title, mime_type, size_bytes, content, uploaded_by) values
    (org,'Company Strategy 2026.pdf','application/pdf',482113,'Our wedge is AI-native operations for founder-led companies. We win on memory depth, not model access.',uid),
    (org,'Enterprise Security Overview.pdf','application/pdf',221904,'Data is encrypted in transit and at rest. Tenant isolation is enforced at the database layer with row level security.',uid);

  insert into public.memories (org_id, source, title, content, importance, created_by) values
    (org,'meeting','Launch blocker: pricing page','The only remaining blocker for the Q3 launch is pricing page copy. Everything else is green.',9,uid),
    (org,'meeting','Acme wants SSO before signature','Acme requires SAML SSO and annual billing with a 10% discount to close.',9,uid),
    (org,'document','Strategic wedge','We compete on depth of company memory rather than access to models.',8,uid),
    (org,'customer','Northwind health risk','Northwind usage dropped 18% last month; champion changed roles.',7,uid),
    (org,'note','Hiring priority','Second AE is the highest-leverage hire this quarter.',8,uid),
    (org,'email','Vertex procurement','Vertex procurement requires a security questionnaire before the enterprise licence moves forward.',6,uid);

  insert into public.activities (org_id, actor_id, entity_type, kind, summary) values
    (org,uid,'deal','stage_change','Acme — Platform rollout moved to Negotiation'),
    (org,uid,'task','completed','Migrate legacy accounts marked done'),
    (org,uid,'meeting','summarised','Weekly leadership sync summarised by AI'),
    (org,uid,'customer','risk_flag','Northwind Health flagged as at-risk');

  insert into public.notifications (org_id, user_id, title, body, kind) values
    (org,uid,'Northwind Health is at risk','Usage dropped 18% month over month.','warning'),
    (org,uid,'Invoice INV-1043 is overdue','Payment was due 26 days ago.','error'),
    (org,uid,'Launch is 68% complete','One blocker remaining: pricing page copy.','info');

  insert into public.integrations (org_id, provider, status, connected_at) values
    (org,'gmail','connected',now() - interval '30 days'),
    (org,'google_calendar','connected',now() - interval '30 days'),
    (org,'slack','disconnected',null),
    (org,'stripe','connected',now() - interval '60 days');

  for d in 0..89 loop
    insert into public.analytics_daily (org_id, day, mrr, revenue, new_customers, churned_customers, active_users, ai_tokens, storage_mb)
    values (org, current_date - d,
      13200 - (d * 62) + ((d % 7) * 45),
      420 + ((89 - d) * 9) + ((d % 5) * 60),
      case when d % 11 = 0 then 1 else 0 end,
      case when d % 37 = 0 then 1 else 0 end,
      8 + (d % 5),
      14000 - (d * 90) + ((d % 6) * 400),
      1800 - (d * 12))
    on conflict (org_id, day) do nothing;
  end loop;

  insert into public.audit_logs (org_id, actor_id, action, entity_type, metadata)
  values (org, uid, 'workspace.bootstrapped', 'organization', jsonb_build_object('seeded', true));

  return org;
end $$;

revoke execute on function public.bootstrap_workspace(text, text) from anon, public;
grant execute on function public.bootstrap_workspace(text, text) to authenticated, service_role;
