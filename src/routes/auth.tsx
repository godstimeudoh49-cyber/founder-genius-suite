import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate, useSearch, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Check, Loader2, Lock, MailCheck, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { checkLoginAllowed, recordLoginAttempt } from "@/lib/auth-throttle.functions";
import {
  GENERIC_AUTH_ERROR,
  fieldErrors,
  passwordRules,
  resetRequestSchema,
  signInSchema,
  signUpSchema,
} from "@/lib/auth-validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — FounderOS" },
      {
        name: "description",
        content:
          "Sign in to FounderOS to reach your company memory, AI agents, pipeline and execution cockpit.",
      },
      { property: "og:title", content: "Sign in — FounderOS" },
      { property: "og:description", content: "Secure access to your AI operating system." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): { redirect?: string } =>
    typeof search["redirect"] === "string" ? { redirect: search["redirect"] } : {},
  component: AuthPage,
});

const INTENT_KEY = "founderos-post-auth";

function AuthPage() {
  const navigate = useNavigate();
  const search = useSearch({ from: "/auth" });
  const target = search.redirect?.startsWith("/") ? search.redirect : "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"form" | "confirm" | "reset-sent">("form");

  const rules = useMemo(() => passwordRules(password), [password]);
  const strength = rules.filter((rule) => rule.ok).length;

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: target, replace: true });
    });
  }, [navigate, target]);

  useEffect(() => {
    const stored = sessionStorage.getItem(INTENT_KEY);
    if (!stored && target !== "/dashboard") sessionStorage.setItem(INTENT_KEY, target);
  }, [target]);

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    setErrors({});
    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }

    setBusy(true);
    try {
      const gate = await checkLoginAllowed({ data: { email: parsed.data.email } });
      if (!gate.allowed) {
        setErrors({
          form: `Too many failed attempts. Try again in about ${gate.retryInMinutes} minutes or reset your password.`,
        });
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      await recordLoginAttempt({ data: { email: parsed.data.email, succeeded: !error } });

      if (error) {
        setErrors({ form: GENERIC_AUTH_ERROR });
        return;
      }
      navigate({ to: target, replace: true });
    } catch {
      setErrors({ form: "We couldn't reach the authentication service. Try again." });
    } finally {
      setBusy(false);
    }
  }

  async function signUp(event: React.FormEvent) {
    event.preventDefault();
    setErrors({});
    const parsed = signUpSchema.safeParse({ fullName, email, password });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }

    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        emailRedirectTo: window.location.origin,
        data: { full_name: parsed.data.fullName },
      },
    });
    setBusy(false);

    if (error) {
      setErrors({
        form: /password/i.test(error.message)
          ? "That password appears in known breach lists. Choose a different one."
          : error.message,
      });
      return;
    }
    if (data.session) {
      navigate({ to: target, replace: true });
      return;
    }
    setView("confirm");
  }

  async function resendConfirmation() {
    const parsed = resetRequestSchema.safeParse({ email });
    if (!parsed.success) return;
    setBusy(true);
    await supabase.auth.resend({
      type: "signup",
      email: parsed.data.email,
      options: { emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    toast.success("Confirmation email sent again.");
  }

  async function requestReset() {
    setErrors({});
    const parsed = resetRequestSchema.safeParse({ email });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setBusy(true);
    await supabase.auth.resetPasswordForEmail(parsed.data.email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    setView("reset-sent");
  }

  async function google() {
    setBusy(true);
    sessionStorage.setItem(INTENT_KEY, target);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      setBusy(false);
      setErrors({ form: "Google sign-in didn't complete. Try again." });
      return;
    }
    if (result.redirected) return;
    setBusy(false);
    navigate({ to: target, replace: true });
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
          {view === "confirm" ? (
            <div className="space-y-4 text-center">
              <MailCheck className="mx-auto size-6 text-primary" />
              <h2 className="text-lg font-medium tracking-tight">Confirm your email</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                We sent a verification link to <span className="text-foreground">{email}</span>.
                Your workspace activates the moment you open it.
              </p>
              <div className="flex flex-col gap-2">
                <Button variant="outline" onClick={resendConfirmation} disabled={busy}>
                  Resend email
                </Button>
                <Button variant="ghost" onClick={() => setView("form")}>
                  Back to sign in
                </Button>
              </div>
            </div>
          ) : view === "reset-sent" ? (
            <div className="space-y-4 text-center">
              <Lock className="mx-auto size-6 text-primary" />
              <h2 className="text-lg font-medium tracking-tight">Check your inbox</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                If an account exists for <span className="text-foreground">{email}</span>, a
                password reset link is on its way.
              </p>
              <Button variant="ghost" onClick={() => setView("form")}>
                Back to sign in
              </Button>
            </div>
          ) : (
            <Tabs defaultValue="signin" onValueChange={() => setErrors({})}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="signin">Sign in</TabsTrigger>
                <TabsTrigger value="signup">Create account</TabsTrigger>
              </TabsList>

              <TabsContent value="signin" className="mt-7">
                <form onSubmit={signIn} className="space-y-4" noValidate>
                  <Field
                    id="email"
                    label="Work email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={setEmail}
                    error={errors["email"]}
                    placeholder="you@company.com"
                  />
                  <Field
                    id="password"
                    label="Password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={setPassword}
                    error={errors["password"]}
                  />
                  <button
                    type="button"
                    onClick={requestReset}
                    className="text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
                  >
                    Forgot your password?
                  </button>
                  {errors["form"] ? <FormError message={errors["form"]} /> : null}
                  <Button type="submit" className="w-full" disabled={busy}>
                    {busy ? <Loader2 className="size-4 animate-spin" /> : "Sign in"}
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="signup" className="mt-7">
                <form onSubmit={signUp} className="space-y-4" noValidate>
                  <Field
                    id="name"
                    label="Full name"
                    value={fullName}
                    onChange={setFullName}
                    error={errors["fullName"]}
                    placeholder="Ada Founder"
                  />
                  <Field
                    id="email-up"
                    label="Work email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={setEmail}
                    error={errors["email"]}
                    placeholder="you@company.com"
                  />
                  <Field
                    id="password-up"
                    label="Password"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={setPassword}
                    error={errors["password"]}
                  />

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
                            "flex items-center gap-1.5 text-[11px] transition-colors",
                            rule.ok ? "text-success" : "text-muted-foreground",
                          )}
                        >
                          <Check className="size-3" />
                          {rule.label}
                        </li>
                      ))}
                    </ul>
                  </div>

                  {errors["form"] ? <FormError message={errors["form"]} /> : null}
                  <Button type="submit" className="w-full" disabled={busy}>
                    {busy ? <Loader2 className="size-4 animate-spin" /> : "Create workspace"}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          )}

          {view === "form" ? (
            <>
              <div className="my-7 flex items-center gap-3">
                <span className="h-px flex-1 bg-border" />
                <span className="micro-label">or</span>
                <span className="h-px flex-1 bg-border" />
              </div>
              <Button variant="outline" className="w-full" onClick={google} disabled={busy}>
                Continue with Google
              </Button>
            </>
          ) : null}
        </div>

        <p className="mt-7 flex items-center justify-center gap-2 text-center text-[11px] text-muted-foreground">
          <ShieldCheck className="size-3.5" />
          Breach-checked passwords, verified email and per-organization isolation.
        </p>
      </div>
    </div>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  error,
  type = "text",
  autoComplete,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | undefined;
  type?: string;
  autoComplete?: string;
  placeholder?: string;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="micro-label">
        {label}
      </Label>
      <Input
        id={id}
        type={type}
        value={value}
        autoComplete={autoComplete}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        onChange={(event) => onChange(event.target.value)}
        className={cn(error && "border-destructive")}
      />
      {error ? <p className="text-[11px] text-destructive">{error}</p> : null}
    </div>
  );
}

function FormError({ message }: { message: string }) {
  return (
    <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
      {message}
    </p>
  );
}
