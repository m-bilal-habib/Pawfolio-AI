import { Link, useNavigate } from "react-router-dom";
import { PawPrint } from "lucide-react";
import { env } from "@/lib/env";

const roles = {
  clinic: { title: "Sign in for Clinic", to: "/clinic/queue", other: { label: "Pet owner? Sign in here", to: "/owner/login" } },
  owner: { title: "Sign in for Pet Owner", to: "/app/today", other: { label: "Clinic? Sign in here", to: "/clinic/login" } },
} as const;

/** Mock mode continues straight in. Stage 5 replaces this with Supabase email sign-in. */
export default function Login({ role }: { role: keyof typeof roles }) {
  const navigate = useNavigate();
  const r = roles[role];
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
        ) : (
          <p className="text-sm text-muted-foreground">Sign-in is not set up yet.</p>
        )}
        <Link to={r.other.to} className="block text-center text-sm text-muted-foreground hover:underline">
          {r.other.label}
        </Link>
      </div>
    </main>
  );
}
