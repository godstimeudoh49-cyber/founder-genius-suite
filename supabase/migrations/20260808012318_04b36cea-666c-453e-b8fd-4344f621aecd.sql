SELECT cron.unschedule('founderos-automations') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'founderos-automations');
SELECT cron.schedule(
  'founderos-automations',
  '7 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://project--ac330eec-7a70-40b5-9db6-43d076e03314.lovable.app/api/public/automations/run',
    headers := '{"Content-Type": "application/json", "apikey": "sb_publishable_Ck_Z0-AlT0u2Dg4kaOxq_w_v48xC05u"}'::jsonb,
    body := '{"source": "pg_cron"}'::jsonb
  );
  $$
);