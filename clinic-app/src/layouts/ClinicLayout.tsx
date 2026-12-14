import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { setActiveClinicId } from "@/lib/active-clinic";
import { AudioLines, ClipboardList, LogOut, Menu, Mic, Repeat, Settings, Stethoscope, Users, X, type LucideIcon } from "lucide-react";
import { listMissing } from "@/shared/clinic-profile";
import { cn } from "@/lib/utils";
import { useAuth } from "@/app/auth";
import { useClinic } from "@/app/clinic-context";
import { DoctorProvider, useDoctor } from "@/app/doctor-context";
import { DoctorChooser } from "@/components/DoctorChooser";
import { BrandMark } from "@/components/BrandMark";
import { useLiveSync } from "@/hooks/useLiveSync";
import { getSupabase } from "@/lib/supabase";

const items: { to: string; label: string; icon: LucideIcon }[] = [
  { to: "/clinic/queue", label: "Queue", icon: ClipboardList },
  { to: "/clinic/scribe", label: "Scribe", icon: AudioLines },
  { to: "/clinic/quick-visit", label: "Quick Visit", icon: Mic },
  { to: "/clinic/patients", label: "Patients", icon: Users },
  { to: "/clinic/follow-ups", label: "Follow-ups", icon: Repeat },
  { to: "/clinic/settings", label: "Clinic settings", icon: Settings },
];

export function ClinicLayout() {
  useLiveSync();
  return (
    <DoctorProvider>
      <ClinicShell />
    </DoctorProvider>
  );
}

function ClinicShell() {
  const clinic = useClinic();
  const doctor = useDoctor();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  // Close the mobile menu after navigating.
  useEffect(() => setMenuOpen(false), [location.pathname]);

  return (
    <div data-mode="clinic" className="flex h-full flex-col bg-background md:flex-row">
      <aside className="hidden w-56 shrink-0 flex-col bg-sidebar p-3 text-sidebar-foreground md:flex">
        <SidebarContent />
      </aside>

      {/* Narrow screens: a top bar with the doctor on duty and a menu (navigation, clinic, sign out). */}
      <header className="flex items-center gap-2 bg-sidebar px-3 py-2 text-sidebar-foreground md:hidden">
        <button type="button" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} className="rounded-lg p-2 hover:bg-white/10">
          <Menu className="size-5" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 font-serif text-base font-bold leading-tight">
            <BrandMark className="size-5" rule={false} />
            Pawfolio
          </div>
          <div className="truncate text-xs opacity-80">{clinic.clinicName}</div>
        </div>
        <button type="button" onClick={doctor.openPicker} className="max-w-[45%] truncate rounded-full bg-white/15 px-3 py-1 text-xs">
          {doctor.doctor?.name ?? "Select doctor"}
        </button>
      </header>
      {menuOpen && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-foreground/50" onClick={() => setMenuOpen(false)} />
          <aside className="relative flex h-full w-72 max-w-[85%] flex-col bg-sidebar p-3 text-sidebar-foreground shadow-xl">
            <button type="button" aria-label="Close menu" onClick={() => setMenuOpen(false)} className="absolute right-2 top-2 rounded-lg p-2 hover:bg-white/10">
              <X className="size-4" />
            </button>
            <SidebarContent />
          </aside>
        </div>
      )}

      <main className="min-w-0 flex-1 overflow-y-auto">
        {clinic.profileMissing.length > 0 && !clinic.isDemo && (
          <p role="status" className="border-b bg-warn/20 px-4 py-2 text-sm">
            This clinic's profile is missing its {listMissing(clinic.profileMissing)}. Visit reports print what is saved, so please
            ask a clinic admin to complete it in Clinic settings.
          </p>
        )}
        <Outlet />
      </main>
      <DoctorChooser />
    </div>
  );
}

function SidebarContent() {
  const { enabled, signOut } = useAuth();
  const clinic = useClinic();
  const doctor = useDoctor();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const switchClinic = (value: string) => {
    if (value === "__new") return navigate("/clinic/new-clinic");
    if (value === clinic.clinicId) return;
    setActiveClinicId(value);
    void qc.invalidateQueries(); // every screen reloads for the chosen clinic
    navigate("/clinic/queue");
  };
  return (
    <>
      <div className="px-3 py-4">
        <div className="flex items-center gap-2.5 font-serif text-[22px] font-bold leading-none tracking-[-.01em]">
          <BrandMark className="size-8 -rotate-3" />
          Pawfolio
        </div>
        {enabled ? (
          <label className="mt-1 block">
            <span className="sr-only">Clinic</span>
            <select
              value={clinic.clinicId}
              onChange={(e) => switchClinic(e.target.value)}
              className="w-full truncate rounded-md bg-white/10 px-1.5 py-1 text-xs text-sidebar-foreground outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              {clinic.clinics.map((c) => (
                <option key={c.clinicId} value={c.clinicId} className="text-foreground">
                  {c.clinicName}
                </option>
              ))}
              <option value="__new" className="text-foreground">+ Add a clinic…</option>
            </select>
          </label>
        ) : (
          <div className="mt-1 truncate text-xs opacity-80">{clinic.clinicName}</div>
        )}
        {clinic.profile.city && <div className="mt-1 truncate px-0.5 text-[11px] opacity-70">{clinic.profile.city}</div>}
        <div className="mt-1.5 flex flex-wrap gap-1">
          <span className="inline-block rounded-full bg-white/15 px-2 py-0.5 text-xs">{clinic.role === "vet" ? "Vet" : "Staff"}</span>
          {clinic.isDemo && (
            <span className="inline-block rounded-full border border-white/30 px-2 py-0.5 text-xs" title="Sample data for trying Pawfolio">
              Demo account
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={doctor.openPicker}
          className="mt-3 flex w-full items-center gap-2 rounded-lg bg-white/10 px-2 py-2 text-left text-xs hover:bg-white/15"
        >
          <Stethoscope className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block opacity-70">Examining</span>
            <span className="block truncate font-medium">{doctor.doctor?.name ?? "No doctor selected"}</span>
          </span>
          <span className="opacity-70">Change</span>
        </button>
        {enabled && <NewPatientsSwitch />}
      </div>
      <nav className="flex flex-col gap-1">
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm",
                isActive ? "bg-white/15 font-medium" : "opacity-80 hover:bg-white/10",
              )
            }
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>
      {enabled && (
        <div className="mt-auto space-y-1 border-t border-white/15 pt-3">
          {clinic.email && <div className="truncate px-3 text-[11px] opacity-70" title={clinic.email}>{clinic.email}</div>}
          <button
            type="button"
            disabled={signingOut}
            onClick={() => {
              setSigningOut(true);
              void signOut();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg bg-white/10 px-3 py-2 text-left text-sm font-medium hover:bg-white/20 disabled:opacity-60"
          >
            <LogOut className="size-4" aria-hidden /> {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      )}
    </>
  );
}

/**
 * "Accepting new patients": when on, owners whose pet has never been to this clinic can send it a booking request
 * (the clinic still confirms every request). Only a clinic admin can change it; demo clinics stay closed.
 */
function NewPatientsSwitch() {
  const clinic = useClinic();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const on = clinic.acceptsNewPatients;
  const canChange = clinic.isAdmin && !clinic.isDemo;
  const toggle = async () => {
    const sb = getSupabase();
    if (!sb || busy || !canChange) return;
    setBusy(true);
    setError(null);
    const { error: err } = await sb.rpc("set_clinic_accepts_new_patients", { p_clinic: clinic.clinicId, p_on: !on });
    if (err) setError(err.message);
    await qc.invalidateQueries({ queryKey: ["clinic-member"] });
    setBusy(false);
  };
  const hint = clinic.isDemo
    ? "Demo clinics don't take new patients."
    : !clinic.isAdmin
      ? "Only a clinic admin can change this."
      : on
        ? "New owners can send you booking requests."
        : "Only your existing patients can book.";
  return (
    <div className="mt-3 rounded-lg bg-white/5 px-2 py-2">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={!canChange || busy}
        onClick={toggle}
        className="flex w-full items-center justify-between gap-2 text-left text-xs disabled:cursor-default"
      >
        <span>Accepting new patients</span>
        <span className={cn("relative h-4 w-7 shrink-0 rounded-full transition-colors", on ? "bg-white/70" : "bg-white/20", busy && "opacity-60")}>
          <span className={cn("absolute top-0.5 size-3 rounded-full bg-sidebar transition-all", on ? "left-3.5" : "left-0.5")} />
        </span>
      </button>
      <p className="mt-1 text-[11px] leading-snug opacity-70">{error ?? hint}</p>
    </div>
  );
}
