import { createContext, useContext, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { getActiveClinicId, setActiveClinicId } from "@/lib/active-clinic";
import { isDemoUser } from "@/lib/demo";
import { getSupabase } from "@/lib/supabase";
import { useAuth } from "./auth";

export interface ClinicInfo {
  clinicId: string;
  clinicName: string;
  /** Only a vet can verify records. Staff prepare drafts. */
  role: "vet" | "staff";
  isAdmin: boolean;
  /** Owners whose pet has never been here can send this clinic a booking request (0019/0021). */
  acceptsNewPatients: boolean;
  email?: string;
  /** Every clinic this account belongs to (the switcher). */
  clinics: { clinicId: string; clinicName: string; role: "vet" | "staff" }[];
  /** A seeded demo account (scripts/seed-demo.mjs). */
  isDemo: boolean;
}

const DEMO: ClinicInfo = {
  clinicId: "clinic-1", clinicName: "Demo Clinic", role: "vet", isAdmin: true, acceptsNewPatients: false,
  clinics: [{ clinicId: "clinic-1", clinicName: "Demo Clinic", role: "vet" }], isDemo: false,
};

/** The signed-in user's active clinic, role and all their clinics. Null when the account has no clinic. */
export function useClinicMembership() {
  const { enabled, session } = useAuth();
  const sb = getSupabase();
  return useQuery({
    queryKey: ["clinic-member", session?.user.id ?? "mock"],
    enabled: !enabled || (!!session && !!sb),
    queryFn: async (): Promise<ClinicInfo | null> => {
      if (!enabled || !sb) return DEMO;
      const { data, error } = await sb.from("clinic_members").select("clinic_id, role, is_admin, clinics(name, accepts_new_patients)");
      if (error) throw new Error(error.message);
      if (!data?.length) return null;
      const all = data
        .map((m) => ({
          clinicId: m.clinic_id,
          clinicName: (m.clinics as unknown as { name: string } | null)?.name ?? "Clinic",
          acceptsNewPatients: !!(m.clinics as unknown as { accepts_new_patients?: boolean } | null)?.accepts_new_patients,
          role: (m.role === "vet" ? "vet" : "staff") as "vet" | "staff",
          isAdmin: !!m.is_admin,
        }))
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
