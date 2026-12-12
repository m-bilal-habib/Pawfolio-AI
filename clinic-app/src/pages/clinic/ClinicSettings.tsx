import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Stethoscope } from "lucide-react";
import { useClinic } from "@/app/clinic-context";
import { useDoctor } from "@/app/doctor-context";
import { useAuth } from "@/app/auth";
import { ClinicProfileForm } from "@/components/ClinicProfileForm";
import { Button, Card } from "@/components/kit";
import { getSupabase } from "@/lib/supabase";
import { clinicHeaderLines, profileRpcArgs, profileToValues } from "@/shared/clinic-profile";

/**
 * Clinic settings: the clinic's name, address and contact details used on visit reports, prescriptions and in the
 * owner app. A clinic admin edits them; other staff see them read-only. Demo clinics are sample data.
 */
export default function ClinicSettings() {
  const clinic = useClinic();
  const doctor = useDoctor();
  const { enabled } = useAuth();
  const qc = useQueryClient();
  const [saved, setSaved] = useState(false);
  const canEdit = enabled && clinic.isAdmin && !clinic.isDemo;
  const lines = clinicHeaderLines(clinic.profile);

  return (
    <section className="max-w-3xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-lg font-semibold">Clinic settings</h1>
        <p className="text-sm text-muted-foreground">These details print at the top of every visit report and prescription, and pet owners see them in their app.</p>
      </div>

      <Card className="space-y-1">
        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">How your reports show the clinic</div>
        <div className="text-base font-semibold text-sage-deep">{clinic.profile.name || clinic.clinicName}</div>
        {lines.length ? lines.map((l) => <div key={l} className="text-sm text-muted-foreground">{l}</div>) : <div className="text-sm text-muted-foreground">No details yet.</div>}
        {clinic.profile.hours && <div className="text-sm text-muted-foreground">Hours: {clinic.profile.hours}</div>}
      </Card>

      <Card className="p-5">
        {!canEdit && (
          <p className="mb-4 rounded-lg bg-secondary px-3 py-2 text-sm text-muted-foreground">
            {clinic.isDemo ? "Demo clinics are sample data and cannot be changed." : "Only a clinic admin can change these details."}
          </p>
        )}
        <ClinicProfileForm
          key={clinic.clinicId}
          initial={profileToValues(clinic.profile)}
          readOnly={!canEdit}
          submitLabel="Save changes"
          busyLabel="Saving…"
          onSubmit={async (d) => {
            const sb = getSupabase();
            if (!sb) throw new Error("The clinic app is not connected to its database.");
            setSaved(false);
            const { error } = await sb.rpc("update_clinic_profile", { p_clinic: clinic.clinicId, ...profileRpcArgs(d) });
            if (error) throw new Error(error.message);
            await qc.invalidateQueries({ queryKey: ["clinic-member"] });
            setSaved(true);
          }}
        >
          {saved && (
            <p role="status" className="flex items-center justify-center gap-1.5 text-sm text-success">
              <CheckCircle2 className="size-4" aria-hidden /> Saved. New reports use these details.
            </p>
          )}
        </ClinicProfileForm>
      </Card>

      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm">
          <Stethoscope className="size-4 text-sage-deep" aria-hidden />
          <span>Doctor profiles are managed from the doctor switcher.</span>
        </div>
        <Button variant="soft" onClick={doctor.openPicker}>Manage doctors</Button>
      </Card>
    </section>
  );
}
