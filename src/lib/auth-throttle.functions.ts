import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { emailSchema } from "./auth-validation";

const WINDOW_MINUTES = 15;
const MAX_FAILURES_PER_EMAIL = 5;
const MAX_FAILURES_PER_IP = 20;

function requestIp(): string | null {
  const request = getRequest();
  const header =
    request?.headers.get("cf-connecting-ip") ??
    request?.headers.get("x-forwarded-for") ??
    null;
  return header ? (header.split(",")[0]?.trim() ?? null) : null;
}

/**
 * Throttle gate for password sign-in. Public on purpose (it runs before the
 * user has a session) and only ever returns a boolean + retry hint.
 */
export const checkLoginAllowed = createServerFn({ method: "POST" })
  .inputValidator((input: { email: string }) => ({ email: emailSchema.parse(input.email) }))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - WINDOW_MINUTES * 60_000).toISOString();
    const ip = requestIp();

    const [byEmail, byIp] = await Promise.all([
      supabaseAdmin
        .from("auth_attempts")
        .select("id", { count: "exact", head: true })
        .eq("email", data.email)
        .eq("succeeded", false)
        .gte("created_at", since),
      ip
        ? supabaseAdmin
            .from("auth_attempts")
            .select("id", { count: "exact", head: true })
            .eq("ip_address", ip)
            .eq("succeeded", false)
            .gte("created_at", since)
        : Promise.resolve({ count: 0 }),
    ]);

    const emailFailures = byEmail.count ?? 0;
    const ipFailures = byIp.count ?? 0;
    const blocked = emailFailures >= MAX_FAILURES_PER_EMAIL || ipFailures >= MAX_FAILURES_PER_IP;

    return {
      allowed: !blocked,
      retryInMinutes: blocked ? WINDOW_MINUTES : 0,
      attemptsLeft: Math.max(0, MAX_FAILURES_PER_EMAIL - emailFailures),
    };
  });

/** Records the outcome of a password sign-in attempt for throttling + audit. */
export const recordLoginAttempt = createServerFn({ method: "POST" })
  .inputValidator((input: { email: string; succeeded: boolean }) => ({
    email: emailSchema.parse(input.email),
    succeeded: Boolean(input.succeeded),
  }))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("auth_attempts").insert({
      email: data.email,
      succeeded: data.succeeded,
      ip_address: requestIp(),
    });
    return { ok: true };
  });
