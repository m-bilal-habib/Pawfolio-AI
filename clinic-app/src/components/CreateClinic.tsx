import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Building2, ClipboardCheck } from "lucide-react";
import { ClinicProfileForm } from "@/components/ClinicProfileForm";
import { BrandLockup } from "@/components/BrandMark";
import { setActiveClinicId } from "@/lib/active-clinic";
import { getSupabase } from "@/lib/supabase";
import { listMissing, profileRpcArgs, profileToValues, profileUpdateArgs, type ClinicField, type ClinicProfile } from "@/shared/clinic-profile";

function Shell({ icon, title, intro, children }: { icon: ReactNode; title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <main className="botanical-canvas grid min-h-full place-items-center bg-background p-4 sm:p-6" data-mode="clinic">
      <div className="w-full max-w-xl space-y-4">
      <BrandLockup tagline className="mx-auto flex w-fit" />
      <div className="space-y-4 rounded-3xl border bg-card p-5 shadow-card sm:p-7">
        <div className="flex items-center gap-2.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-accent text-primary">{icon}</span>
          <h1 className="font-display text-2xl font-black text-[#1b3b2b]">{title}</h1>
        </div>
        <p className="text-sm text-muted-foreground">{intro}</p>
        {children}
      </div>
      </div>
    </main>
  );
}

/**
 * "Create your clinic": the signed-in person becomes the new clinic's admin vet (create_clinic() in the database,
 * migrations 0016 and 0025). Shown to accounts with no clinic, and from the clinic switcher to add another one.
 */
export function CreateClinic({ email, onCancel, onSignOut }: { email?: string; onCancel?: () => void; onSignOut?: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();

  return (
    <Shell
      icon={<Building2 className="size-5 text-sage-deep" aria-hidden />}
      title="Create your clinic"
      intro="You will be the clinic's admin vet. These details appear on visit reports and prescriptions, and pet owners see them when they book. You can change them later in Clinic settings."
    >
      <ClinicProfileForm
        initial={profileToValues({ name: "" }, email)}
        askDoctor
        submitLabel="Create clinic"
        busyLabel="Creating…"
        onSubmit={async (d) => {
          const sb = getSupabase();
          if (!sb) throw new Error("The clinic app is not connected to its database.");
          const { data, error } = await sb.rpc("create_clinic", {
            ...profileRpcArgs(d),
            p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || undefined,
          });
          if (error) throw new Error(error.message);
          setActiveClinicId(data as string);
          await qc.invalidateQueries();
          navigate("/clinic/dashboard", { replace: true });
        }}
      >
        {onCancel && (
          <button type="button" onClick={onCancel} className="block w-full text-center text-xs text-muted-foreground hover:underline">
            Cancel
          </button>
        )}
        {onSignOut && (
          <p className="text-center text-xs text-muted-foreground">
            Pet owner? <a href="/owner" className="underline">Open the owner app</a> ·{" "}
            <button type="button" onClick={onSignOut} className="underline">Sign out</button>
          </p>
        )}
      </ClinicProfileForm>
    </Shell>
  );
}

/**
 * "Complete your clinic profile": an admin whose clinic is missing a required detail (name, address, city, phone,
 * email) fills it in before the workspace opens, so every report and owner screen shows the real clinic.
 */
export function CompleteClinicProfile({
  clinicId,
  profile,
  missing,
  email,
  onSignOut,
}: {
  clinicId: string;
  profile: ClinicProfile;
  missing: ClinicField[];
  email?: string;
  onSignOut: () => void;
}) {
  const qc = useQueryClient();
  return (
    <Shell
      icon={<ClipboardCheck className="size-5 text-sage-deep" aria-hidden />}
      title="Complete your clinic profile"
      intro={
        <>
          Visit reports, prescriptions and pet owners show your clinic's details. Please add the {listMissing(missing)} to open
          your workspace. You can change these later in Clinic settings.
        </>
      }
    >
      <ClinicProfileForm
        initial={profileToValues(profile, email)}
        askDoctor
        submitLabel="Save and open workspace"
        busyLabel="Saving…"
        onSubmit={async (d) => {
          const sb = getSupabase();
          if (!sb) throw new Error("The clinic app is not connected to its database.");
          const { error } = await sb.rpc("update_clinic_profile", profileUpdateArgs(clinicId, d));
          if (error) throw new Error(error.message);
          await qc.invalidateQueries({ queryKey: ["clinic-member"] });
        }}
      >
        <p className="text-center text-xs text-muted-foreground">
          <button type="button" onClick={onSignOut} className="underline">Sign out</button>
        </p>
      </ClinicProfileForm>
    </Shell>
  );
}
