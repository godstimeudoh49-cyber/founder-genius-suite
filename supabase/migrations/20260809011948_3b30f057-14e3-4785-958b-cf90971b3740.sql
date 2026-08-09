CREATE TABLE IF NOT EXISTS public.automation_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  token text NOT NULL DEFAULT encode(gen_random_bytes(32), 'hex'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.automation_credentials FROM anon, authenticated;
GRANT ALL ON public.automation_credentials TO service_role;

ALTER TABLE public.automation_credentials ENABLE ROW LEVEL SECURITY;
-- Intentionally no policies: only service_role (which bypasses RLS) may read this table.

CREATE TRIGGER t_automation_credentials_updated
  BEFORE UPDATE ON public.automation_credentials
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

INSERT INTO public.automation_credentials (name)
VALUES ('cron')
ON CONFLICT (name) DO NOTHING;

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobid = 2;

SELECT cron.schedule(
  'founderos-hourly-automations',
  '7 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://project--ac330eec-7a70-40b5-9db6-43d076e03314.lovable.app/api/public/automations/run',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-automation-token', (SELECT token FROM public.automation_credentials WHERE name = 'cron')
    ),
    body := '{"source": "pg_cron"}'::jsonb
  );
  $$
);