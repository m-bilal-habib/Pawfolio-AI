import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AudioLines,
  Bell,
  ChevronRight,
  Clock3,
  Home,
  LogOut,
  Menu,
  Mic,
  RefreshCw,
  Settings,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { setActiveClinicId } from "@/lib/active-clinic";
import { listMissing } from "@/shared/clinic-profile";
import { cn } from "@/lib/utils";
import { useAuth } from "@/app/auth";
import { useClinic } from "@/app/clinic-context";
import { DoctorProvider, useDoctor } from "@/app/doctor-context";
import { DoctorChooser } from "@/components/DoctorChooser";
import { BrandLogo, BrandMascot } from "@/components/BrandMark";
import { useLiveSync } from "@/hooks/useLiveSync";
import { useClinicAlerts, useConnection, type ClinicAlert } from "@/hooks/useClinicSignals";
import { getSupabase } from "@/lib/supabase";

const items: { to: string; label: string; icon: LucideIcon; badge?: "requests" }[] = [
  { to: "/clinic/dashboard", label: "Dashboard", icon: Home },
  { to: "/clinic/queue", label: "Queue", icon: Clock3, badge: "requests" },
  { to: "/clinic/scribe", label: "Scribe", icon: AudioLines },
  { to: "/clinic/quick-visit", label: "Quick Visit", icon: Mic },
  { to: "/clinic/patients", label: "Patients", icon: Users },
  { to: "/clinic/follow-ups", label: "Follow-ups", icon: RefreshCw },
  { to: "/clinic/settings", label: "Clinic Settings", icon: Settings },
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
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  // Close the mobile menu after navigating.
  useEffect(() => setMenuOpen(false), [location.pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    // App frame: exactly the window's height, never taller, so the browser window itself never scrolls. Only the main
    // pane scrolls (and the sidebar, when its menu is longer than the screen). "relative overflow-hidden" keeps anything
    // positioned inside from making the page taller than the window.
    <div data-mode="clinic" className="relative flex h-full flex-col overflow-hidden bg-background lg:flex-row">
      <a href="#clinic-main" className="sr-only z-50 rounded-lg bg-card px-3 py-2 font-semibold focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Skip to content
      </a>
      <aside aria-label="Clinic navigation" className="sidebar-forest on-dark hidden w-64 shrink-0 flex-col overflow-y-auto px-3 pt-4 pb-3 text-sidebar-foreground lg:flex">
        <SidebarContent />
      </aside>

      {/* Narrow screens: a forest-green top bar with the menu, the mascot and the alerts. */}
      <header className="sidebar-forest on-dark flex items-center gap-2 px-3 py-2 text-sidebar-foreground lg:hidden">
        <button type="button" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl hover:bg-white/10">
          <Menu className="size-5" />
        </button>
        <Link to="/clinic/dashboard" className="flex min-h-11 min-w-0 flex-1 items-center gap-2" aria-label="Dashboard">
          <BrandMascot className="size-9 shrink-0" />
          <span className="min-w-0">
            <span className="block font-display text-base leading-tight font-black">
              Pawfolio <span className="text-[#5fd3c6]">AI</span>
            </span>
            <span className="block truncate text-xs text-white/75">{clinic.clinicName}</span>
          </span>
        </Link>
        <AlertsBell dark />
      </header>
      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-[#0d1f16]/55" onClick={() => setMenuOpen(false)} />
          <aside className="sidebar-forest on-dark relative flex h-full w-72 max-w-[86%] flex-col overflow-y-auto px-3 pt-4 pb-3 text-sidebar-foreground shadow-xl">
            <button type="button" aria-label="Close menu" onClick={() => setMenuOpen(false)} className="absolute top-2 right-2 z-10 rounded-lg p-2 hover:bg-white/10">
              <X className="size-4" />
            </button>
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* "relative": absolutely positioned content inside a page (screen-reader-only text such as the chart's data table)
          is placed within this scrolling pane. Without it, it was placed against the whole page, stretched the document
          below the frame and gave the window a second scrollbar that pushed the frame up over blank space. */}
      <main id="clinic-main" tabIndex={-1} className="botanical-canvas relative min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain outline-none">
        <div className="hidden items-center justify-end gap-2 px-6 pt-4 lg:flex">
          <ConnectionPill />
          <AlertsBell />
        </div>
        <div className="flex justify-end px-4 pt-3 lg:hidden">
          <ConnectionPill />
        </div>
        {clinic.profileMissing.length > 0 && !clinic.isDemo && (
          <p role="status" className="mx-4 mt-3 rounded-2xl border border-pill-amber-ink/15 bg-pill-amber px-4 py-2 text-sm text-pill-amber-ink sm:mx-6">
            This clinic's profile is missing its {listMissing(clinic.profileMissing)}. Visit reports print what is saved, so please ask a clinic
            admin to complete it in <Link to="/clinic/settings" className="font-semibold underline">Clinic Settings</Link>.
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
  const { pendingRequests } = useClinicAlerts();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const switchClinic = (value: string) => {
    if (value === "__new") return navigate("/clinic/new-clinic");
    if (value === clinic.clinicId) return;
    setActiveClinicId(value);
    void qc.invalidateQueries(); // every screen reloads for the chosen clinic
    navigate("/clinic/dashboard");
  };
  const name = doctor.doctor?.name;
  const initials = (name ?? "?")
    .replace(/^dr\.?\s+/i, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <>
      <Link to="/clinic/dashboard" className="mx-auto block w-44 rounded-2xl" aria-label="Pawfolio AI dashboard">
        <BrandLogo className="w-full drop-shadow-[0_6px_14px_rgba(0,0,0,0.25)]" />
      </Link>
      <p className="mt-1 text-center text-[11px] font-medium tracking-wide text-white/75">Vet Connect · Care More</p>

      <div className="mt-4 rounded-2xl bg-white/[0.07] p-2.5">
        {enabled ? (
          <label className="block">
            <span className="sr-only">Clinic</span>
            <select
              value={clinic.clinicId}
              onChange={(e) => switchClinic(e.target.value)}
              className="min-h-10 w-full cursor-pointer truncate rounded-xl bg-white/10 px-2 py-2 text-sm font-semibold text-sidebar-foreground outline-none hover:bg-white/15"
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
          <div className="truncate px-1 text-sm font-semibold">{clinic.clinicName}</div>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-1 px-1 text-[11px] text-white/75">
          {clinic.profile.city && <span className="truncate">{clinic.profile.city}</span>}
          <span className="rounded-full bg-white/15 px-2 py-0.5 text-white">{clinic.role === "vet" ? "Vet" : "Staff"}</span>
          {clinic.isDemo && (
            <span className="rounded-full border border-white/30 px-2 py-0.5" title="Sample data for trying Pawfolio">
              Demo account
            </span>
          )}
        </div>
        {enabled && <NewPatientsSwitch />}
      </div>

      <nav aria-label="Main" className="mt-4 flex flex-col gap-1">
        {items.map(({ to, label, icon: Icon, badge }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                "group flex min-h-11 items-center gap-3 rounded-2xl px-3 text-[15px] transition",
                isActive ? "bg-white/[0.14] font-semibold text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]" : "text-white/85 hover:bg-white/[0.08] hover:text-white",
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon className="size-[18px] shrink-0" aria-hidden />
                <span className="flex-1">{label}</span>
                {badge === "requests" && pendingRequests > 0 && (
                  <span className="grid min-w-6 place-items-center rounded-full bg-[#f3c46b] px-1.5 text-xs font-bold text-[#3b2a06]" aria-label={`${pendingRequests} booking ${pendingRequests === 1 ? "request" : "requests"}`}>
                    {pendingRequests}
                  </span>
                )}
                {isActive && <span aria-hidden className="text-[13px] opacity-80">🐾</span>}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto space-y-2 pt-5">
        <button
          type="button"
          onClick={doctor.openPicker}
          className="flex w-full items-center gap-3 rounded-2xl bg-white/[0.08] px-3 py-2.5 text-left hover:bg-white/[0.13]"
          aria-label={name ? `Doctor on duty: ${name}. Change doctor` : "Choose the doctor on duty"}
        >
          <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-sidebar-foreground font-display text-sm font-black text-forest">
            {initials || "?"}
            {name && <span className="absolute -top-0.5 -right-0.5 size-3 rounded-full border-2 border-forest bg-[#4ade80]" aria-hidden />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{name ?? "No doctor selected"}</span>
            <span className="block truncate text-xs text-white/70">{name ? doctor.doctor?.designation || "Veterinarian" : "Tap to choose who is examining"}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 opacity-70" aria-hidden />
        </button>
        {enabled && (
          <>
            {clinic.email && (
              <div className="truncate px-3 text-[11px] text-white/60" title={clinic.email}>
                {clinic.email}
              </div>
            )}
            <button
              type="button"
              disabled={signingOut}
              onClick={() => {
                setSigningOut(true);
                void signOut();
              }}
              className="flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 text-left text-[15px] font-semibold text-white/90 hover:bg-white/[0.08] disabled:opacity-60"
            >
              <LogOut className="size-[18px]" aria-hidden /> {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </>
        )}
      </div>
    </>
  );
}

/** Live connection: green when Realtime is listening, amber while connecting, rose when the browser is offline. */
function ConnectionPill() {
  const c = useConnection();
  const look = {
    online: { text: "Online", dot: "bg-[#22a35a]", cls: "bg-card text-forest" },
    connecting: { text: "Connecting…", dot: "bg-warn animate-pulse", cls: "bg-pill-amber text-pill-amber-ink" },
    offline: { text: "Offline", dot: "bg-alert", cls: "bg-pill-rose text-pill-rose-ink" },
    sample: { text: "Sample data", dot: "bg-sage", cls: "bg-card text-muted-foreground" },
  }[c];
  const title = {
    online: "Live: changes from owners and other screens appear straight away.",
    connecting: "Connecting to live updates. Screens refresh every 30 seconds meanwhile.",
    offline: "No internet connection. Changes will load when you are back online.",
    sample: "This workspace is showing sample data.",
  }[c];
  return (
    <span role="status" title={title} className={cn("inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm font-semibold shadow-card", look.cls)}>
      <span className={cn("size-2.5 rounded-full", look.dot)} aria-hidden />
      {look.text}
    </span>
  );
}

const alertDot: Record<ClinicAlert["tone"], string> = {
  amber: "bg-warn",
  rose: "bg-alert",
  sage: "bg-primary",
  sky: "bg-info",
};

/** The bell: what needs attention (from saved records), with a count of the ones not yet looked at. */
function AlertsBell({ dark = false }: { dark?: boolean }) {
  const { alerts, unread, markSeen, isLoading, isError, retry } = useClinicAlerts();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={wrap} className="relative">
      <button
        type="button"
        aria-label={unread ? `Alerts, ${unread} new` : "Alerts"}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen((o) => !o);
          if (!open) markSeen();
        }}
        className={cn(
          "relative grid size-10 place-items-center rounded-full transition",
          dark ? "text-white hover:bg-white/10" : "border bg-card text-forest shadow-card hover:-translate-y-px",
        )}
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-alert px-1 text-[11px] leading-5 font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div role="dialog" aria-label="Clinic alerts" className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border bg-card p-2 text-foreground shadow-lift">
          <div className="flex items-center justify-between px-2 py-1.5">
            <h2 className="font-display text-base font-extrabold">Clinic alerts</h2>
            <span className="text-xs text-muted-foreground">{alerts.length ? `${alerts.length} open` : ""}</span>
          </div>
          {isLoading ? (
            <p className="px-2 py-4 text-sm text-muted-foreground">Checking…</p>
          ) : isError ? (
            <div className="space-y-2 px-2 py-3 text-sm">
              <p role="alert" className="text-pill-rose-ink">Could not load alerts.</p>
              <button type="button" onClick={retry} className="font-semibold text-primary underline">
                Try again
              </button>
            </div>
          ) : alerts.length === 0 ? (
            <p className="px-2 py-5 text-center text-sm text-muted-foreground">All caught up. No requests, recordings or due vaccines need you.</p>
          ) : (
            <ul className="max-h-[60vh] space-y-0.5 overflow-y-auto">
              {alerts.map((a) => (
                <li key={a.id}>
                  <Link to={a.to} onClick={() => setOpen(false)} className="flex gap-3 rounded-xl px-2 py-2 hover:bg-secondary">
                    <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", alertDot[a.tone])} aria-hidden />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{a.title}</span>
                      {a.detail && <span className="block truncate text-xs text-muted-foreground">{a.detail}</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link to="/clinic/dashboard" onClick={() => setOpen(false)} className="mt-1 block rounded-xl px-2 py-2 text-center text-sm font-semibold text-primary hover:bg-secondary">
            Open the dashboard
          </Link>
        </div>
      )}
    </div>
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
    <div className="mt-2 rounded-xl bg-white/[0.06] px-2 py-2">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={!canChange || busy}
        onClick={toggle}
        className="flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 text-left text-sm leading-snug disabled:cursor-default"
      >
        <span>Accepting new patients</span>
        <span className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", on ? "bg-[#4ade80]/80" : "bg-white/25", busy && "opacity-60")}>
          <span className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow transition-all", on ? "left-[18px]" : "left-0.5")} />
        </span>
      </button>
      <p className="mt-1 text-[11px] leading-snug text-white/70" role={error ? "alert" : undefined}>
        {error ?? hint}
      </p>
    </div>
  );
}
