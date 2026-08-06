import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Check, Loader2, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { fieldErrors, newPasswordSchema, passwordRules } from "@/lib/auth-validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Set a new password — FounderOS" },
      {
        name: "description",
        content: "Choose a new, breach-checked password for your FounderOS workspace.",
      },
      { property: "og:title", content: "Set a new password — FounderOS" },
      { property: "og:description", content: "Complete your FounderOS password reset." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState<"checking" | "ok" | "invalid">("checking");

  const rules = useMemo(() => passwordRules(password), [password]);
  const strength = rules.filter((rule) => rule.ok).length;

  useEffect(() => {
    const isRecovery =
      window.location.hash.includes("type=recovery") ||
      new URLSearchParams(window.location.search).get("type") === "recovery";

    supabase.auth.getSession().then(({ data }) => {
      if (data.session || isRecovery) setReady("ok");
      else setReady("invalid");
    });
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors({});
    const parsed = newPasswordSchema.safeParse({ password, confirm });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }

    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
    setBusy(false);

    if (error) {
      setErrors({
        form: /password/i.test(error.message)
          ? "That password appears in known breach lists. Choose a different one."
          : error.message,
      });
      return;
    }

    toast.success("Password updated.");
    navigate({ to: "/dashboard", replace: true });
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-14">
      <div className="pointer-events-none absolute inset-0 hero-aura" />
      <div className="pointer-events-none absolute inset-0 grid-backdrop opacity-60" />

      <div className="relative w-full max-w-[26rem] animate-fade-up">
        <Link to="/" className="mb-10 flex items-center justify-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-lg bg-gradient-brand text-base font-semibold text-primary-foreground">
            F
          </span>
          <span className="text-[15px] font-semibold tracking-tight">FounderOS</span>
        </Link>

        <div className="rounded-2xl border border-border bg-card/70 p-7 shadow-panel backdrop-blur-xl sm:p-8">
          <h1 className="text-lg font-medium tracking-tight">Set a new password</h1>

          {ready === "checking" ? (
            <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Verifying your link…
            </p>
          ) : ready === "invalid" ? (
            <div className="mt-4 space-y-4">
              <p className="text-sm leading-relaxed text-muted-foreground">
                This reset link is invalid or has expired. Request a new one from the sign-in page.
              </p>
              <Button asChild variant="outline" className="w-full">
                <Link to="/auth">Back to sign in</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
              <div className="space-y-2">
                <Label htmlFor="password" className="micro-label">
                  New password
                </Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  aria-invalid={Boolean(errors["password"])}
                  onChange={(event) => setPassword(event.target.value)}
                  className={cn(errors["password"] && "border-destructive")}
                />
                {errors["password"] ? (
                  <p className="text-[11px] text-destructive">{errors["password"]}</p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirm" className="micro-label">
                  Confirm password
                </Label>
                <Input
                  id="confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  aria-invalid={Boolean(errors["confirm"])}
                  onChange={(event) => setConfirm(event.target.value)}
                  className={cn(errors["confirm"] && "border-destructive")}
                />
                {errors["confirm"] ? (
                  <p className="text-[11px] text-destructive">{errors["confirm"]}</p>
                ) : null}
              </div>

              <div className="space-y-2">
                <div className="flex gap-1">
                  {[0, 1, 2, 3].map((index) => (
                    <span
                      key={index}
                      className={cn(
                        "h-0.5 flex-1 rounded-full transition-colors duration-200",
                        index < strength ? "bg-primary" : "bg-border",
                      )}
                    />
                  ))}
                </div>
                <ul className="grid grid-cols-2 gap-1">
                  {rules.map((rule) => (
                    <li
                      key={rule.label}
                      className={cn(
                        "flex items-center gap-1.5 text-[11px]",
                        rule.ok ? "text-success" : "text-muted-foreground",
                      )}
                    >
                      <Check className="size-3" />
                      {rule.label}
                    </li>
                  ))}
                </ul>
              </div>

              {errors["form"] ? (
                <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {errors["form"]}
                </p>
              ) : null}

              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : "Update password"}
              </Button>
            </form>
          )}
        </div>

        <p className="mt-7 flex items-center justify-center gap-2 text-[11px] text-muted-foreground">
          <ShieldCheck className="size-3.5" />
          Passwords are checked against known breaches before they are accepted.
        </p>
      </div>
    </div>
  );
}
