import { useState } from "react";
import { LogOut } from "lucide-react";
import { useAuth } from "@/app/auth";
import { useClinic } from "@/app/clinic-context";
import { useOptionalDoctor } from "@/app/doctor-context";
import { Button, Card, Pill } from "@/components/kit";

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
