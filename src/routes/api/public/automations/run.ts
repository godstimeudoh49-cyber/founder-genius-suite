import { createFileRoute } from "@tanstack/react-router";

/**
 * Scheduled automation runner. Called by the database scheduler (pg_cron)
 * once per hour; runs every agent whose schedule is due and closes out the week.
 */
export const Route = createFileRoute("/api/public/automations/run")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const provided =
          request.headers.get("x-automation-token") ?? request.headers.get("x-automation-secret") ?? "";
        if (provided.length < 16) return new Response("Unauthorized", { status: 401 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        // The trigger token lives in a service-role-only table; app users can never read it.
        const { data: credential } = await supabaseAdmin
          .from("automation_credentials")
          .select("token")
          .eq("name", "cron")
          .maybeSingle();

        const expected = credential?.token ?? process.env["AUTOMATION_TRIGGER_SECRET"] ?? "";
        const a = new TextEncoder().encode(provided);
        const b = new TextEncoder().encode(expected);
        const equal = a.length === b.length && a.reduce((acc, byte, i) => acc | (byte ^ b[i]!), 0) === 0;
        if (!expected || !equal) {
          return new Response("Unauthorized", { status: 401 });
        }

        try {
          const { runDueAutomations } = await import("@/lib/agents.server");

          const results = await runDueAutomations(supabaseAdmin, new Date());


          // Keep the current week's revenue rollup fresh for live dashboards.
          const { error: rollupError } = await supabaseAdmin.rpc("rollup_weekly_revenue", {});
          if (rollupError) console.error("[automations] rollup failed", rollupError);

          return Response.json({
            ran: results.filter((r) => r.status === "succeeded").length,
            skipped: results.filter((r) => r.status === "skipped").length,
            failed: results.filter((r) => r.status === "failed"),
          });
        } catch (error) {
          console.error("[automations] runner failed", error);
          return new Response(error instanceof Error ? error.message : "Automation runner failed", {
            status: 500,
          });
        }
      },
    },
  },
});
