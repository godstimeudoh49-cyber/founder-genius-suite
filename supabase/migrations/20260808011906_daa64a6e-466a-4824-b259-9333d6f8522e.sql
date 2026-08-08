-- Extensions for scheduling
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- 1) Automation fields on agents
ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS objective text,
  ADD COLUMN IF NOT EXISTS schedule text NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS last_run_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'agents_schedule_check') THEN
    ALTER TABLE public.agents
      ADD CONSTRAINT agents_schedule_check CHECK (schedule IN ('manual','daily','weekly'));
  END IF;
END $$;

UPDATE public.agents SET objective = COALESCE(objective, CASE key
  WHEN 'ceo' THEN 'Review the whole business state and produce the top 3 priorities with owners.'
  WHEN 'sales' THEN 'Inspect the pipeline and propose next actions for the deals most likely to move.'
  WHEN 'marketing' THEN 'Propose this period''s highest-leverage marketing action based on customers and memory.'
  WHEN 'finance' THEN 'Report MRR, revenue trend and runway risks, then flag anything needing action.'
  WHEN 'support' THEN 'Scan open issues and customers, and flag anything at risk of churn.'
  WHEN 'hr' THEN 'Review team load and hiring needs, and propose the next people action.'
  WHEN 'operations' THEN 'Find process gaps in open tasks and propose automations.'
  ELSE 'Research the market and competitors, and summarise what changed that matters.'
END);

-- 2) Weekly revenue rollup
CREATE TABLE IF NOT EXISTS public.weekly_revenue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  week_start date NOT NULL,
  week_end date NOT NULL,
  revenue numeric(14,2) NOT NULL DEFAULT 0,
  mrr_end numeric(14,2) NOT NULL DEFAULT 0,
  new_customers integer NOT NULL DEFAULT 0,
  churned_customers integer NOT NULL DEFAULT 0,
  deals_won integer NOT NULL DEFAULT 0,
  deals_won_value numeric(14,2) NOT NULL DEFAULT 0,
  ai_tokens integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, week_start)
);

CREATE INDEX IF NOT EXISTS idx_weekly_revenue_org ON public.weekly_revenue (org_id, week_start DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.weekly_revenue TO authenticated;
GRANT ALL ON public.weekly_revenue TO service_role;

ALTER TABLE public.weekly_revenue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "org members read weekly revenue" ON public.weekly_revenue;
CREATE POLICY "org members read weekly revenue" ON public.weekly_revenue
  FOR SELECT TO authenticated USING (public.is_org_member(org_id));

DROP TRIGGER IF EXISTS t_weekly_revenue_updated ON public.weekly_revenue;
CREATE TRIGGER t_weekly_revenue_updated BEFORE UPDATE ON public.weekly_revenue
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Rollup function: closes out a given week for every organization
CREATE OR REPLACE FUNCTION public.rollup_weekly_revenue(_week_start date DEFAULT date_trunc('week', CURRENT_DATE)::date)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _week_end date := _week_start + 6;
  _rows integer;
BEGIN
  INSERT INTO public.weekly_revenue AS w (
    org_id, week_start, week_end, revenue, mrr_end,
    new_customers, churned_customers, deals_won, deals_won_value, ai_tokens
  )
  SELECT
    o.id,
    _week_start,
    _week_end,
    COALESCE(a.revenue, 0),
    COALESCE(a.mrr_end, 0),
    COALESCE(a.new_customers, 0),
    COALESCE(a.churned_customers, 0),
    COALESCE(d.deals_won, 0),
    COALESCE(d.deals_won_value, 0),
    COALESCE(a.ai_tokens, 0)
  FROM public.organizations o
  LEFT JOIN (
    SELECT
      org_id,
      SUM(revenue) AS revenue,
      SUM(new_customers)::int AS new_customers,
      SUM(churned_customers)::int AS churned_customers,
      SUM(ai_tokens)::int AS ai_tokens,
      (ARRAY_AGG(mrr ORDER BY day DESC))[1] AS mrr_end
    FROM public.analytics_daily
    WHERE day BETWEEN _week_start AND _week_end
    GROUP BY org_id
  ) a ON a.org_id = o.id
  LEFT JOIN (
    SELECT org_id, COUNT(*)::int AS deals_won, SUM(value) AS deals_won_value
    FROM public.deals
    WHERE stage = 'won' AND updated_at::date BETWEEN _week_start AND _week_end
    GROUP BY org_id
  ) d ON d.org_id = o.id
  ON CONFLICT (org_id, week_start) DO UPDATE SET
    revenue = EXCLUDED.revenue,
    mrr_end = EXCLUDED.mrr_end,
    new_customers = EXCLUDED.new_customers,
    churned_customers = EXCLUDED.churned_customers,
    deals_won = EXCLUDED.deals_won,
    deals_won_value = EXCLUDED.deals_won_value,
    ai_tokens = EXCLUDED.ai_tokens,
    updated_at = now();

  SELECT COUNT(*) INTO _rows FROM public.weekly_revenue WHERE week_start = _week_start;
  RETURN _rows;
END;
$$;

REVOKE ALL ON FUNCTION public.rollup_weekly_revenue(date) FROM public;
GRANT EXECUTE ON FUNCTION public.rollup_weekly_revenue(date) TO service_role;

-- Backfill the last 16 weeks so the app has real weekly history immediately
DO $$
DECLARE i integer;
BEGIN
  FOR i IN 0..15 LOOP
    PERFORM public.rollup_weekly_revenue((date_trunc('week', CURRENT_DATE)::date - (i * 7)));
  END LOOP;
END $$;

-- Weekly close-out: Sundays 23:55 UTC
SELECT cron.unschedule('weekly-revenue-rollup') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'weekly-revenue-rollup');
SELECT cron.schedule(
  'weekly-revenue-rollup',
  '55 23 * * 0',
  $$SELECT public.rollup_weekly_revenue(date_trunc('week', CURRENT_DATE)::date);$$
);