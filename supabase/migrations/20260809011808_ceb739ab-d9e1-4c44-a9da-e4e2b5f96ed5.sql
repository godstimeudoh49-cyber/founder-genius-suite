-- agents: writes limited to operator roles
DROP POLICY IF EXISTS "org members insert" ON public.agents;
DROP POLICY IF EXISTS "org members update" ON public.agents;
DROP POLICY IF EXISTS "org members delete" ON public.agents;

CREATE POLICY "org operators insert agents" ON public.agents
  FOR INSERT TO authenticated
  WITH CHECK (public.has_org_role(org_id, ARRAY['owner','admin','manager']::org_role[]));

CREATE POLICY "org operators update agents" ON public.agents
  FOR UPDATE TO authenticated
  USING (public.has_org_role(org_id, ARRAY['owner','admin','manager']::org_role[]))
  WITH CHECK (public.has_org_role(org_id, ARRAY['owner','admin','manager']::org_role[]));

CREATE POLICY "org admins delete agents" ON public.agents
  FOR DELETE TO authenticated
  USING (public.has_org_role(org_id, ARRAY['owner','admin']::org_role[]));

-- agent_runs: only operators can trigger/modify runs
DROP POLICY IF EXISTS "org members insert" ON public.agent_runs;
DROP POLICY IF EXISTS "org members update" ON public.agent_runs;
DROP POLICY IF EXISTS "org members delete" ON public.agent_runs;

CREATE POLICY "org operators insert agent_runs" ON public.agent_runs
  FOR INSERT TO authenticated
  WITH CHECK (public.has_org_role(org_id, ARRAY['owner','admin','manager']::org_role[]));

CREATE POLICY "org operators update agent_runs" ON public.agent_runs
  FOR UPDATE TO authenticated
  USING (public.has_org_role(org_id, ARRAY['owner','admin','manager']::org_role[]))
  WITH CHECK (public.has_org_role(org_id, ARRAY['owner','admin','manager']::org_role[]));

CREATE POLICY "org admins delete agent_runs" ON public.agent_runs
  FOR DELETE TO authenticated
  USING (public.has_org_role(org_id, ARRAY['owner','admin']::org_role[]));