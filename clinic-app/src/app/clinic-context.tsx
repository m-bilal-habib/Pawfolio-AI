import { createContext, useContext, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { getActiveClinicId, setActiveClinicId } from "@/lib/active-clinic";
import { isDemoUser } from "@/lib/demo";
import { getSupabase } from "@/lib/supabase";
import { clinicFromRow, missingClinicFields, type ClinicField, type ClinicProfile } from "@/shared/clinic-profile";
import { useAuth } from "./auth";

export interface ClinicInfo {
  clinicId: string;
  clinicName: string;
  /** Only a vet can verify records. Staff prepare drafts. */
  role: "vet" | "staff";
  isAdmin: boolean;
  /** Owners whose pet has never been here can send this clinic a booking request (0019/0021). */
  acceptsNewPatients: boolean;
  /** The clinic's own details (Clinic settings): shown in the workspace, on reports and to owners. */
  profile: ClinicProfile;
  /** Required profile fields still missing (computed by the database). An admin completes them before working. */
  profileMissing: ClinicField[];
  /** The signed-in account's email. */
  email?: string;
  /** Every clinic this account belongs to (the switcher). */
  clinics: { clinicId: string; clinicName: string; role: "vet" | "staff" }[];
  /** A seeded demo account (scripts/seed-demo.mjs). */
  isDemo: boolean;
}

// Only used without a backend (mock mode, sample data).
const DEMO_PROFILE: ClinicProfile = {
  name: "Demo Clinic",
  addressLine: "12 Main Boulevard, Gulberg III",
  city: "Lahore",
  phone: "+92 42 3500 1122",
  email: "hello@demo-clinic.example",
};
const DEMO: ClinicInfo = {
  clinicId: "clinic-1", clinicName: "Demo Clinic", role: "vet", isAdmin: true, acceptsNewPatients: false,
  profile: DEMO_PROFILE, profileMissing: missingClinicFields(DEMO_PROFILE),
  clinics: [{ clinicId: "clinic-1", clinicName: "Demo Clinic", role: "vet" }], isDemo: false,
};

type ClinicRow = Parameters<typeof clinicFromRow>[0] & { accepts_new_patients?: boolean; profile_missing?: string[] | null };

/** The signed-in user's active clinic, role and all their clinics. Null when the account has no clinic. */
export function useClinicMembership() {
  const { enabled, session } = useAuth();
  const sb = getSupabase();
  return useQuery({
    queryKey: ["clinic-member", session?.user.id ?? "mock"],
    enabled: !enabled || (!!session && !!sb),
    queryFn: async (): Promise<ClinicInfo | null> => {
      if (!enabled || !sb) return DEMO;
      const { data, error } = await sb
        .from("clinic_members")
        .select("clinic_id, role, is_admin, clinics(name, accepts_new_patients, address_line, city, phone, whatsapp, email, hours, website, registration_no, tagline, clinic_code, report_urdu, profile_missing)");
      if (error) throw new Error(error.message);
      if (!data?.length) return null;
      const all = data
        .map((m) => {
          const c = (m.clinics as unknown as ClinicRow | null) ?? {};
          const profile = clinicFromRow(c);
          return {
            clinicId: m.clinic_id,
            clinicName: profile.name || "Clinic",
            acceptsNewPatients: !!c.accepts_new_patients,
            profile,
            profileMissing: (c.profile_missing ?? missingClinicFields(profile)) as ClinicField[],
            role: (m.role === "vet" ? "vet" : "staff") as "vet" | "staff",
            isAdmin: !!m.is_admin,
          };
        })
        .sort((a, b) => a.clinicName.localeCompare(b.clinicName));
      const active = all.find((c) => c.clinicId === getActiveClinicId()) ?? all[0];
      setActiveClinicId(active.clinicId);
      return {
        ...active,
        email: session?.user.email,
        clinics: all.map(({ clinicId, clinicName, role }) => ({ clinicId, clinicName, role })),
        isDemo: isDemoUser(session?.user),
      };
    },
  });
}

const Ctx = createContext<ClinicInfo>(DEMO);
export const useClinic = () => useContext(Ctx);

export function ClinicProvider({ value, children }: { value: ClinicInfo; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
