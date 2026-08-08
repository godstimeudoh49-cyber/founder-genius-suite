REVOKE EXECUTE ON FUNCTION public.rollup_weekly_revenue(date) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rollup_weekly_revenue(date) TO service_role;