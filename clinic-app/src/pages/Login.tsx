import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { PawPrint } from "lucide-react";
import { useAuth } from "@/app/auth";
import { Button, fieldClass } from "@/components/kit";
import { PawLoader } from "@/components/PawLoader";
import { env } from "@/lib/env";
import { DEMO_VETS, demoLoginEnabled } from "@/lib/demo";
import { CONFIG_HELP, getSupabase, supabaseMisconfigured } from "@/lib/supabase";

const roles = {
  clinic: { title: "Sign in for Clinic", to: "/clinic/queue", other: { label: "Pet owner? Sign in here", to: "/owner/login" } },
  owner: { title: "Sign in for Pet Owner", to: "/app/today", other: { label: "Clinic? Sign in here", to: "/clinic/login" } },
} as const;

export default function Login({ role }: { role: keyof typeof roles }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { enabled, session, loading } = useAuth();
  const r = roles[role];
  const dest = (location.state as { from?: string } | null)?.from ?? r.to;
  const [mode, setMode] = useState<"link" | "password">("link");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (enabled && loading) return <PawLoader label="Checking your session" fullScreen />;
  if (enabled && session) return <Navigate to={dest} replace />;

  const tryDemo = async (email: string) => {
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    setError("");
    const { error: err } = await sb.auth.signInWithPassword({ email, password: env.demoPassword });
    if (err) {
      setError(`Demo sign-in failed: ${err.message}`);
      setBusy(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) {
      setError(CONFIG_HELP);
      return;
    }
    setBusy(true);
    setError("");
    if (mode === "password") {
      const { error: err } = await sb.auth.signInWithPassword({ email: email.trim(), password });
      if (err) setError(err.message);
      else return; // signed in: keep the button busy while the app opens
    } else {
      const { error: err } = await sb.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: `${window.location.origin}${dest}` },
      });
      if (err) setError(err.message);
      else setSent(true);
    }
    setBusy(false);
  };

  return (
    <main className="grid min-h-full place-items-center bg-background p-6" data-mode={role === "clinic" ? "clinic" : "owner"}>
      <div className="w-full max-w-sm space-y-5 rounded-2xl border bg-card p-6">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold">
          <PawPrint className="size-5 text-sage-deep" aria-hidden /> Pawfolio AI
        </Link>
        <h1 className="text-xl font-semibold">{r.title}</h1>

        {supabaseMisconfigured() ? (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {CONFIG_HELP}
          </p>
        ) : env.dataMode === "mock" ? (
          <Button onClick={() => navigate(r.to)} className="w-full">
            Continue
          </Button>
        ) : sent ? (
          <p className="text-sm text-muted-foreground">Check your email for the sign-in link.</p>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Email</span>
              <input placeholder="e.g. you@example.com" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={fieldClass} />
            </label>
            {mode === "password" && (
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Password</span>
                <input placeholder="Your password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={fieldClass} />
              </label>
            )}
            {error && (
              <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" loading={busy} className="w-full">
              {busy ? (mode === "password" ? "Signing in…" : "Sending link…") : mode === "password" ? "Sign in" : "Email me a link"}
            </Button>
            <button
              type="button"
              onClick={() => {
                setMode(mode === "link" ? "password" : "link");
                setError("");
              }}
              className="block w-full text-center text-xs text-muted-foreground hover:underline"
            >
              {mode === "link" ? "Use a password instead" : "Email me a link instead"}
            </button>
          </form>
        )}

        {demoLoginEnabled && role === "clinic" && !sent && (
          <div className="space-y-2 border-t pt-4">
            <p className="text-xs text-muted-foreground">Just looking? Try Pawfolio with sample patients:</p>
            {DEMO_VETS.map((d) => (
              <Button key={d.email} type="button" variant="soft" disabled={busy} onClick={() => void tryDemo(d.email)} className="w-full">
                Demo vet · {d.clinic}
              </Button>
            ))}
          </div>
        )}

        <Link to={r.other.to} className="block text-center text-sm text-muted-foreground hover:underline">
          {r.other.label}
        </Link>
      </div>
    </main>
  );
}
