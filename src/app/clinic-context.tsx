import { createContext, useContext, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase";
import { useAuth } from "./auth";

export interface ClinicInfo {
  clinicId: string;
  clinicName: string;
  /** Only a vet can verify records. Staff prepare drafts. */
  role: "vet" | "staff";
  isAdmin: boolean;
  email?: string;
}

const DEMO: ClinicInfo = { clinicId: "clinic-1", clinicName: "Demo Clinic", role: "vet", isAdmin: true };

/** The signed-in user's clinic and role. Null when the account is not linked to a clinic. */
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
        .select("clinic_id, role, is_admin, clinics(name)")
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      const clinic = data.clinics as unknown as { name: string } | null;
      return {
        clinicId: data.clinic_id,
        clinicName: clinic?.name ?? "Clinic",
        role: data.role === "vet" ? "vet" : "staff",
        isAdmin: !!data.is_admin,
        email: session?.user.email,
      };
    },
  });
}

const Ctx = createContext<ClinicInfo>(DEMO);
export const useClinic = () => useContext(Ctx);

export function ClinicProvider({ value, children }: { value: ClinicInfo; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
