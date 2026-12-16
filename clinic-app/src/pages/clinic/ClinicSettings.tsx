import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, CheckCircle2, CircleAlert } from "lucide-react";
import { useClinic } from "@/app/clinic-context";
import { useAuth } from "@/app/auth";
import { ClinicProfileForm } from "@/components/ClinicProfileForm";
import { Card, PageHeader } from "@/components/kit";
import { getSupabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { profileToValues, profileUpdateArgs, type ClinicProfileValues } from "@/shared/clinic-profile";
import { AccountSettings } from "./settings/AccountSettings";
import { DoctorsManager } from "./settings/DoctorsManager";
import { LetterheadPreview } from "./settings/LetterheadPreview";
import { OperationsSettings } from "./settings/OperationsSettings";

const TABS = [
  { id: "identity", label: "Identity & Letterhead" },
  { id: "doctors", label: "Doctors & Profiles" },
  { id: "operations", label: "Operations & Booking" },
  { id: "account", label: "Account & Session" },
] as const;
type TabId = (typeof TABS)[number]["id"];

/**
 * Clinic settings in four tabs. The clinic admin edits; other staff see everything read-only. The database checks
 * every change again (admin only, demo clinics refused).
 */
export default function ClinicSettings() {
  const [params, setParams] = useSearchParams();
  const asked = params.get("tab");
  const tab: TabId = TABS.some((t) => t.id === asked) ? (asked as TabId) : "identity";
  const choose = (id: TabId) => setParams(id === "identity" ? {} : { tab: id }, { replace: true });

  return (
    <section className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <PageHeader title="Clinic Settings" subtitle="Your clinic's details print on every visit report, and pet owners see them in their app." />

      <div role="tablist" aria-label="Clinic settings" className="flex gap-1 overflow-x-auto rounded-2xl border bg-card p-1.5 shadow-card">
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => choose(t.id)}
            className={cn(
              "min-h-10 shrink-0 rounded-xl px-4 text-sm font-semibold transition",
              tab === t.id ? "bg-primary text-white shadow-sm" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "identity" && <IdentitySettings />}
        {tab === "doctors" && <DoctorsManager />}
        {tab === "operations" && <OperationsSettings />}
        {tab === "account" && <AccountSettings />}
      </div>
    </section>
  );
}

function IdentitySettings() {
  const clinic = useClinic();
  const { enabled } = useAuth();
  const qc = useQueryClient();
  const [saved, setSaved] = useState(false);
  const [draft, setDraft] = useState<ClinicProfileValues>(() => profileToValues(clinic.profile));
  const canEdit = enabled && clinic.isAdmin && !clinic.isDemo;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <Card className="order-2 p-5">
        {!canEdit && (
          <p className="mb-4 rounded-lg bg-secondary px-3 py-2 text-sm text-muted-foreground">
            {clinic.isDemo ? "Demo clinics are sample data and cannot be changed." : enabled ? "Only a clinic admin can change these details." : "Sample data: connect the app to its database to change these details."}
          </p>
        )}
        <ClinicProfileForm
          key={clinic.clinicId}
          initial={profileToValues(clinic.profile)}
          letterhead
          readOnly={!canEdit}
          submitLabel="Save changes"
          busyLabel="Saving…"
          onValuesChange={(v) => {
            setDraft(v);
            setSaved(false);
          }}
          onSubmit={async (d) => {
            const sb = getSupabase();
            if (!sb) throw new Error("The clinic app is not connected to its database.");
            setSaved(false);
            const { error } = await sb.rpc("update_clinic_profile", profileUpdateArgs(clinic.clinicId, d));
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
      <div className="order-1 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Report preview</div>
          {clinic.profileMissing.length === 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-pill-sage px-2.5 py-1 text-xs font-semibold text-pill-sage-ink">
              <BadgeCheck className="size-3.5" aria-hidden /> Profile complete
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-pill-amber px-2.5 py-1 text-xs font-semibold text-pill-amber-ink">
              <CircleAlert className="size-3.5" aria-hidden /> {clinic.profileMissing.length} detail{clinic.profileMissing.length === 1 ? "" : "s"} missing
            </span>
          )}
        </div>
        <div className="lg:sticky lg:top-4">
          <LetterheadPreview clinic={draft} />
          <p className="mt-2 text-xs text-muted-foreground">The doctor's name and qualifications print under this, from the profile of the doctor who examined the pet.</p>
        </div>
      </div>
    </div>
  );
}
