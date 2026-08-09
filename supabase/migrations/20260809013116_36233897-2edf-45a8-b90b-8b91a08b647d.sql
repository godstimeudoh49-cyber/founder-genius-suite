-- Decision Copilot: persisted founder decisions become Founder Brain memory
CREATE TABLE public.decisions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  question text NOT NULL,
  context text,
  options text,
  recommendation text,
  verdict text NOT NULL DEFAULT 'pending',
  confidence integer NOT NULL DEFAULT 0,
  reasoning jsonb NOT NULL DEFAULT '[]'::jsonb,
  risks jsonb NOT NULL DEFAULT '[]'::jsonb,
  upside jsonb NOT NULL DEFAULT '[]'::jsonb,
  alternative text,
  next_action text,
  expected_outcome text,
  status text NOT NULL DEFAULT 'draft',
  decided_at timestamp with time zone,
  cited_memory_ids uuid[] NOT NULL DEFAULT '{}',
  created_by uuid REFERENCES auth.users(id),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.decisions TO authenticated;
GRANT ALL ON public.decisions TO service_role;
ALTER TABLE public.decisions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "decisions_select_members" ON public.decisions
  FOR SELECT TO authenticated USING (public.is_org_member(org_id));
CREATE POLICY "decisions_insert_members" ON public.decisions
  FOR INSERT TO authenticated WITH CHECK (public.is_org_member(org_id));
CREATE POLICY "decisions_update_operators" ON public.decisions
  FOR UPDATE TO authenticated
  USING (public.has_org_role(org_id, ARRAY['owner','admin','manager']::org_role[]))
  WITH CHECK (public.has_org_role(org_id, ARRAY['owner','admin','manager']::org_role[]));
CREATE POLICY "decisions_delete_admins" ON public.decisions
  FOR DELETE TO authenticated
  USING (public.has_org_role(org_id, ARRAY['owner','admin']::org_role[]));

CREATE INDEX decisions_org_created_idx ON public.decisions (org_id, created_at DESC);
CREATE TRIGGER decisions_touch_updated_at BEFORE UPDATE ON public.decisions
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- AI usage ledger: every gateway call attributed to org, user, surface and model
CREATE TABLE public.ai_usage (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id),
  surface text NOT NULL,
  agent_key public.agent_key,
  model text NOT NULL,
  tokens_in integer NOT NULL DEFAULT 0,
  tokens_out integer NOT NULL DEFAULT 0,
  tokens_total integer NOT NULL DEFAULT 0,
  estimated_cost numeric NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.ai_usage TO authenticated;
GRANT ALL ON public.ai_usage TO service_role;
ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ai_usage_select_members" ON public.ai_usage
  FOR SELECT TO authenticated USING (public.is_org_member(org_id));
CREATE POLICY "ai_usage_insert_members" ON public.ai_usage
  FOR INSERT TO authenticated WITH CHECK (public.is_org_member(org_id));

CREATE INDEX ai_usage_org_created_idx ON public.ai_usage (org_id, created_at DESC);

-- Tasks gain Founder Brain provenance + AI priority scoring
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS source_id uuid,
  ADD COLUMN IF NOT EXISTS ai_generated boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ai_priority_score integer,
  ADD COLUMN IF NOT EXISTS ai_priority_reason text;