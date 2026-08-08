import { createFileRoute } from "@tanstack/react-router";

/**
 * Scheduled automation runner. Called by the database scheduler (pg_cron)
 * once per hour; runs every agent whose schedule is due and closes out the week.
 */
export const Route = createFileRoute("/api/public/automations/run")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = request.headers.get("apikey") ?? request.headers.get("x-api-key");
        const expected = process.env["SUPABASE_PUBLISHABLE_KEY"];
        if (!expected || key !== expected) {
          return new Response("Unauthorized", { status: 401 });
        }

        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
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
