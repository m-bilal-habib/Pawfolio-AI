import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useClinic } from "@/app/clinic-context";
import { useData } from "@/app/providers";
import { NO_DOCTOR, clearActiveDoctorId, getActiveDoctorId, setActiveDoctorId } from "@/lib/active-doctor";
import type { Doctor } from "@/shared/schemas";

interface DoctorValue {
  doctors: Doctor[];
  /** The doctor on duty in this browser, if one is chosen. */
  doctor?: Doctor;
  loading: boolean;
  error?: string;
  /** True when the chooser must be shown (no choice yet, or the chosen doctor was archived). */
  needsChoice: boolean;
  pickerOpen: boolean;
  openPicker: () => void;
  closePicker: () => void;
  choose: (doctorId: string) => void;
  /** Work without a doctor profile on this device (front desk). */
  skip: () => void;
  /** Forget the doctor on duty (their profile was deleted or archived): the chooser asks again. */
  forget: () => void;
  /** Find-or-add by name, then choose. */
  addAndChoose: (name: string) => Promise<Doctor>;
  /** Find-or-add by name without changing who is on duty (Scribe: a doctor heard in the recording). */
  ensure: (name: string) => Promise<Doctor>;
}

const Ctx = createContext<DoctorValue | null>(null);

export function useDoctor(): DoctorValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useDoctor must be used inside <DoctorProvider>");
  return v;
}

/** Same as useDoctor, but safe outside the clinic layout (returns undefined there). */
export const useOptionalDoctor = () => useContext(Ctx) ?? undefined;

export function DoctorProvider({ children }: { children: ReactNode }) {
  const { clinicId } = useClinic();
  const data = useData();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["doctors", clinicId], queryFn: () => data.listDoctors() });
  const [chosen, setChosen] = useState<string | null>(() => getActiveDoctorId(clinicId));
  const [pickerOpen, setPickerOpen] = useState(false);

  // Switching clinic switches to the doctor chosen for that clinic.
  useEffect(() => setChosen(getActiveDoctorId(clinicId)), [clinicId]);

  const doctors = useMemo(() => list.data ?? [], [list.data]);
  const doctor = doctors.find((d) => d.id === chosen);

  const choose = useCallback(
    (id: string) => {
      setActiveDoctorId(clinicId, id);
      setChosen(id);
      setPickerOpen(false);
    },
    [clinicId],
  );

  const ensure = useCallback(
    async (name: string) => {
      const d = await data.addDoctor(name);
      await qc.invalidateQueries({ queryKey: ["doctors", clinicId] });
      return d;
    },
    [data, qc, clinicId],
  );

  const value: DoctorValue = {
    doctors,
    doctor,
    loading: list.isLoading,
    error: list.isError ? (list.error as Error).message : undefined,
    needsChoice: list.isSuccess && !doctor && chosen !== NO_DOCTOR,
    pickerOpen,
    openPicker: () => setPickerOpen(true),
    closePicker: () => setPickerOpen(false),
    choose,
    skip: () => choose(NO_DOCTOR),
    forget: () => {
      clearActiveDoctorId(clinicId);
      setChosen(null);
    },
    ensure,
    addAndChoose: async (name) => {
      const d = await ensure(name);
      choose(d.id);
      return d;
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
