import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import { getSupabase } from "@/lib/supabase";

interface AuthValue {
  /** False in mock mode: every screen is open. */
  enabled: boolean;
  loading: boolean;
  session: Session | null;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthValue>({ enabled: false, loading: false, session: null, signOut: async () => {} });
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const sb = env.dataMode === "supabase" ? getSupabase() : null;
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(!!sb);

  useEffect(() => {
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [sb]);

  return (
    <Ctx.Provider value={{ enabled: !!sb, loading, session, signOut: async () => void (await sb?.auth.signOut()) }}>
      {children}
    </Ctx.Provider>
  );
}

/** Route guard. Clinic routes also need a clinic membership. */
export function RequireAuth({ role }: { role: "owner" | "clinic" }) {
  const { enabled, loading, session } = useAuth();
  const location = useLocation();
  const sb = getSupabase();

  const { data: member, isLoading: checking } = useQuery({
    queryKey: ["clinic-member", session?.user.id],
    enabled: enabled && role === "clinic" && !!session && !!sb,
    queryFn: async () => (await sb!.from("clinic_members").select("clinic_id").limit(1).maybeSingle()).data,
  });

  if (!enabled) return <Outlet />;
  if (loading || (role === "clinic" && session && checking)) return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  if (!session) {
    return <Navigate to={role === "clinic" ? "/clinic/login" : "/owner/login"} state={{ from: location.pathname + location.search }} replace />;
  }
  if (role === "clinic" && !member) {
    return (
      <main className="grid min-h-full place-items-center p-6">
        <div className="max-w-sm space-y-3 rounded-2xl border bg-card p-6 text-center text-sm">
          <p className="font-medium">This account is not linked to a clinic.</p>
          <p className="text-muted-foreground">Ask your clinic admin to add {session.user.email}.</p>
        </div>
      </main>
    );
  }
  return <Outlet />;
}
