import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import type { Session } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import { clearClinicDeviceChoices } from "@/lib/active-doctor";
import { CONFIG_HELP, getSupabase, supabaseMisconfigured } from "@/lib/supabase";
import { PawLoader } from "@/components/PawLoader";
import { CompleteClinicProfile, CreateClinic } from "@/components/CreateClinic";
import { ClinicProvider, useClinicMembership } from "./clinic-context";

interface AuthValue {
  /** False in mock mode: every screen is open. */
  enabled: boolean;
  loading: boolean;
  session: Session | null;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthValue>({ enabled: false, loading: false, session: null, signOut: async () => {} });
export const useAuth = () => useContext(Ctx);

/**
 * Sign out of this browser: ends the session, forgets the active clinic and doctor on this device and opens the sign-in
 * page with a full load (so no cached patient data stays in memory). A network failure still signs out locally.
 */
async function signOutEverywhere(sb: ReturnType<typeof getSupabase>) {
  try {
    await sb?.auth.signOut();
  } catch {
    await sb?.auth.signOut({ scope: "local" }).catch(() => undefined);
  }
  clearClinicDeviceChoices();
  window.location.replace("/clinic/login");
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const sb = env.dataMode === "supabase" ? getSupabase() : null;
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(!!sb);

  useEffect(() => {
    if (!sb) return;
    sb.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      // A broken stored session must not leave the app on the loading screen: treat it as signed out.
      .catch(() => setSession(null))
      .finally(() => setLoading(false));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [sb]);

  return (
    <Ctx.Provider value={{ enabled: !!sb, loading, session, signOut: () => signOutEverywhere(sb) }}>
      {children}
    </Ctx.Provider>
  );
}

/** Route guard. Clinic routes also need a clinic membership and provide the clinic context. */
export function RequireAuth({ role }: { role: "owner" | "clinic" }) {
  const { enabled, loading, session, signOut } = useAuth();
  const location = useLocation();
  const membership = useClinicMembership();

  if (supabaseMisconfigured()) {
    return <Notice title="Backend not configured" body={CONFIG_HELP} onSignOut={signOut} />;
  }
  if (!enabled) {
    if (role === "clinic" && membership.data) return <ClinicProvider value={membership.data}><Outlet /></ClinicProvider>;
    return <Outlet />;
  }
  if (loading || (role === "clinic" && !!session && membership.isLoading)) return <Skeleton />;
  if (!session) {
    return <Navigate to={role === "clinic" ? "/clinic/login" : "/owner/login"} state={{ from: location.pathname + location.search }} replace />;
  }
  if (role === "clinic") {
    if (membership.error) return <Notice title="Could not load your clinic" body={(membership.error as Error).message} onSignOut={signOut} />;
    // No clinic yet: start one (or, for a pet owner, go to the owner app). Staff joining an existing clinic
    // are still added by that clinic's admin.
    if (!membership.data) return <CreateClinic email={session.user.email} onSignOut={() => void signOut()} />;
    // An admin completes the clinic's required details before working (staff see a reminder instead). Demo clinics
    // are sample data and cannot be edited.
    const c = membership.data;
    if (c.profileMissing.length && c.isAdmin && !c.isDemo) {
      return <CompleteClinicProfile clinicId={c.clinicId} profile={c.profile} missing={c.profileMissing} email={session.user.email} onSignOut={() => void signOut()} />;
    }
    return <ClinicProvider value={c}><Outlet /></ClinicProvider>;
  }
  return <Outlet />;
}

function Skeleton() {
  return <PawLoader label="Opening your workspace" fullScreen />;
}

function Notice({ title, body, onSignOut }: { title: string; body: string; onSignOut: () => Promise<void> }) {
  return (
    <main className="grid min-h-full place-items-center p-6">
      <div className="max-w-sm space-y-3 rounded-2xl border bg-card p-6 text-center text-sm">
        <p className="font-medium">{title}</p>
        <p className="text-muted-foreground">{body}</p>
        <button onClick={onSignOut} className="min-h-10 rounded-lg border bg-secondary px-4 font-medium">
          Sign out
        </button>
      </div>
    </main>
  );
}
