import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useClinic } from "@/app/clinic-context";
import { useAuth } from "@/app/auth";
import { useData } from "@/app/providers";
import { Card } from "@/components/kit";
import { getSupabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

/** Clinic settings → Operations & Booking: who can book, and what visit reports include. Admin only; others read. */
export function OperationsSettings() {
  const clinic = useClinic();
  const data = useData();
  const { enabled } = useAuth();
  const qc = useQueryClient();
  const canEdit = clinic.isAdmin && !clinic.isDemo;
  const reload = () => qc.invalidateQueries({ queryKey: ["clinic-member"] });

  return (
    <div className="space-y-4">
      {!canEdit && (
        <p className="rounded-lg bg-secondary px-3 py-2 text-sm text-muted-foreground">
          {clinic.isDemo ? "Demo clinics are sample data and cannot be changed." : "Only a clinic admin can change these settings."}
        </p>
      )}
      <Card className="space-y-4">
        <h2 className="text-base font-semibold">Booking</h2>
        <Setting
          label="Accepting new patients"
          on={clinic.acceptsNewPatients}
          disabled={!canEdit || !enabled}
          help={clinic.acceptsNewPatients ? "Owners whose pet has never been here can send you a booking request. You still confirm every request." : "Only your existing patients can send booking requests."}
          onChange={async (on) => {
            const sb = getSupabase();
            if (!sb) throw new Error("The clinic app is not connected to its database.");
            const { error } = await sb.rpc("set_clinic_accepts_new_patients", { p_clinic: clinic.clinicId, p_on: on });
            if (error) throw new Error(error.message);
            await reload();
          }}
        />
      </Card>
      <Card className="space-y-4">
        <h2 className="text-base font-semibold">Visit reports</h2>
        <Setting
          label="Include the Urdu summary"
          on={clinic.profile.reportUrdu !== false}
          disabled={!canEdit}
          help="Adds the Urdu summary of the examination and care at home, written by the Scribe, under the treatment table. Owners see the same report."
          onChange={async (on) => {
            await data.setReportUrdu(on);
            await reload();
          }}
        />
      </Card>
    </div>
  );
}

function Setting({ label, help, on, disabled, onChange }: { label: string; help: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const toggle = async () => {
    if (disabled || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await onChange(!on);
    } catch (e) {
      setError((e as Error).message || "Could not save. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-1">
      <button type="button" role="switch" aria-checked={on} disabled={disabled || busy} onClick={toggle} className="flex min-h-11 w-full items-center justify-between gap-3 text-left disabled:cursor-default">
        <span className="text-sm font-medium">{label}</span>
        <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", on ? "bg-primary" : "bg-muted", (busy || disabled) && "opacity-60")}>
          <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", on ? "left-[1.375rem]" : "left-0.5")} />
        </span>
      </button>
      <p className="text-xs text-muted-foreground">{help}</p>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
