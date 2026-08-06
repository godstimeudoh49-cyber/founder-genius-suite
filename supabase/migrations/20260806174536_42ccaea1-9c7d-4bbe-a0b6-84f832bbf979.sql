CREATE TABLE public.auth_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  ip_address text,
  succeeded boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.auth_attempts TO service_role;

ALTER TABLE public.auth_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service role manages auth attempts"
ON public.auth_attempts FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE INDEX auth_attempts_email_created_idx
  ON public.auth_attempts (lower(email), created_at DESC);
CREATE INDEX auth_attempts_ip_created_idx
  ON public.auth_attempts (ip_address, created_at DESC);