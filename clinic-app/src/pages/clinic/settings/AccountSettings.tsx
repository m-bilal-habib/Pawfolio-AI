import { useState, type FormEvent } from "react";
import { KeyRound, LogOut } from "lucide-react";
import { useAuth } from "@/app/auth";
import { useClinic } from "@/app/clinic-context";
import { useOptionalDoctor } from "@/app/doctor-context";
import { Button, Card, Field, fieldClass, Pill } from "@/components/kit";
import { AUTH_TIMEOUT_MS, checkNewPassword, friendlyAuthError, MIN_PASSWORD, withTimeout } from "@/lib/login";
import { getSupabase } from "@/lib/supabase";

/** Clinic settings → Account & Session: who is signed in, their role here, the doctor on duty on this device. */
export function AccountSettings() {
  const clinic = useClinic();
  const doctor = useOptionalDoctor();
  const { enabled, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <h2 className="text-base font-semibold">Signed in</h2>
        <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted-foreground">Account</dt>
          <dd className="break-all font-medium">{clinic.email ?? (enabled ? "Not available" : "Sample data (not signed in)")}</dd>
          <dt className="text-muted-foreground">Clinic</dt>
          <dd className="font-medium">{clinic.profile.name || clinic.clinicName}</dd>
          <dt className="text-muted-foreground">Role here</dt>
          <dd className="flex flex-wrap gap-1.5">
            <Pill tone="sage">{clinic.role === "vet" ? "Vet" : "Staff"}</Pill>
            {clinic.isAdmin && <Pill tone="sage">Clinic admin</Pill>}
            {clinic.isDemo && <Pill tone="tan">Demo account</Pill>}
          </dd>
          <dt className="text-muted-foreground">Doctor on duty</dt>
          <dd className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{doctor?.doctor?.name ?? "No doctor selected"}</span>
            {doctor && <button type="button" onClick={doctor.openPicker} className="text-xs text-primary underline-offset-2 hover:underline">Change</button>}
          </dd>
        </dl>
        <p className="text-xs text-muted-foreground">
          {clinic.role === "vet" ? "Vets verify records and can correct who examined a visit." : "Staff prepare visits; a vet verifies them."}
          {clinic.isAdmin ? " As the admin you manage the clinic's details and doctor profiles." : " Ask the clinic admin to change clinic details or doctor profiles."}
        </p>
      </Card>

      {enabled && !clinic.isDemo && <PasswordCard />}

      {enabled && (
        <Card className="space-y-3">
          <h2 className="text-base font-semibold">Session</h2>
          <p className="text-sm text-muted-foreground">
            Signing out ends the session in this browser and forgets the clinic and doctor chosen on this device. Do this on shared computers.
          </p>
          <Button
            variant="soft"
            loading={signingOut}
            onClick={() => {
              setSigningOut(true);
              void signOut();
            }}
          >
            <LogOut className="size-4" /> {signingOut ? "Signing out…" : "Sign out"}
          </Button>
        </Card>
      )}
    </div>
  );
}

/**
 * Set or change this login's password, so the next sign-in needs no email (Supabase's built-in email service sends only
 * a few emails an hour). Works for accounts that so far only signed in with an email code or link.
 */
function PasswordCard() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const problem = checkNewPassword(password, confirm);
    setDone(false);
    if (problem) return setError(problem);
    const sb = getSupabase();
    if (!sb) return setError("Pawfolio is missing its Supabase settings.");
    setBusy(true);
    setError(undefined);
    try {
      const { error: err } = await withTimeout(sb.auth.updateUser({ password }), AUTH_TIMEOUT_MS);
      if (err) throw err;
      setPassword("");
      setConfirm("");
      setDone(true);
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-3">
      <h2 className="flex items-center gap-2 text-base font-semibold"><KeyRound className="size-4" aria-hidden /> Password</h2>
      <p className="text-sm text-muted-foreground">
        Set a password to sign in without waiting for an email. It replaces any earlier password for this login.
      </p>
      <form onSubmit={save} noValidate className="grid gap-3 sm:grid-cols-2">
        <Field label="New password">
          <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={`At least ${MIN_PASSWORD} characters`} className={fieldClass} />
        </Field>
        <Field label="Type it again">
          <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={fieldClass} />
        </Field>
        <div className="space-y-2 sm:col-span-2">
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {done && <p role="status" className="text-sm text-primary">Password saved. Next time, choose "Password" on the sign-in page.</p>}
          <Button type="submit" loading={busy}>{busy ? "Saving…" : "Save password"}</Button>
        </div>
      </form>
    </Card>
  );
}
