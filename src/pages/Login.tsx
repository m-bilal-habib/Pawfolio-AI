import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { PawPrint } from "lucide-react";
import { useAuth } from "@/app/auth";
import { fieldClass } from "@/components/kit";
import { env } from "@/lib/env";
import { getSupabase } from "@/lib/supabase";

const roles = {
  clinic: { title: "Sign in for Clinic", to: "/clinic/queue", other: { label: "Pet owner? Sign in here", to: "/owner/login" } },
  owner: { title: "Sign in for Pet Owner", to: "/app/today", other: { label: "Clinic? Sign in here", to: "/clinic/login" } },
} as const;

export default function Login({ role }: { role: keyof typeof roles }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { enabled, session } = useAuth();
  const r = roles[role];
  const dest = (location.state as { from?: string } | null)?.from ?? r.to;
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (enabled && session) return <Navigate to={dest} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    setError("");
    const { error: err } = await sb.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}${dest}` },
    });
    setBusy(false);
    if (err) setError(err.message);
    else setSent(true);
  };

  return (
    <main className="grid min-h-full place-items-center bg-background p-6" data-mode={role === "clinic" ? "clinic" : "owner"}>
      <div className="w-full max-w-sm space-y-5 rounded-2xl border bg-card p-6">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold">
          <PawPrint className="size-5 text-sage-deep" aria-hidden /> Pawfolio AI
        </Link>
        <h1 className="text-xl font-semibold">{r.title}</h1>

        {env.dataMode === "mock" ? (
          <button onClick={() => navigate(r.to)} className="min-h-10 w-full rounded-lg bg-primary text-sm font-medium text-primary-foreground">
            Continue
          </button>
        ) : sent ? (
          <p className="text-sm text-muted-foreground">Check your email for the sign-in link.</p>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Email</span>
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={fieldClass} />
            </label>
            {error && <p className="text-xs text-destructive">{error}</p>}
            <button disabled={busy} className="min-h-10 w-full rounded-lg bg-primary text-sm font-medium text-primary-foreground disabled:opacity-50">
              Email me a link
            </button>
          </form>
        )}

        <Link to={r.other.to} className="block text-center text-sm text-muted-foreground hover:underline">
          {r.other.label}
        </Link>
      </div>
    </main>
  );
}
