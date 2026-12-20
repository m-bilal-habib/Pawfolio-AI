import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AlertTriangle, Plus, Settings, Stethoscope, X } from "lucide-react";
import { useDoctor } from "@/app/doctor-context";
import { useClinic } from "@/app/clinic-context";
import { Button, fieldClass } from "@/components/kit";
import { cn } from "@/lib/utils";
import { similarDoctors } from "@/shared/doctors";
import type { Doctor } from "@/shared/schemas";

/**
 * "Who's examining?" One clinic login is shared by its doctors; whoever is on duty picks their profile in one tap.
 * Shown right after sign-in (until a choice is made) and from the doctor switcher.
 */
export function DoctorChooser() {
  const d = useDoctor();
  const { clinicName, isAdmin, isDemo } = useClinic();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const canAdd = isAdmin && !isDemo;
  const [similar, setSimilar] = useState<Doctor[]>([]);
  const [name, setName] = useState("");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  if (!d.needsChoice && !d.pickerOpen) return null;
  // On Clinic settings the doctor list is being managed: the "who is on duty?" question waits until the user leaves,
  // so it never covers the page that fixes the list (a deleted or duplicate profile).
  if (d.needsChoice && !d.pickerOpen && pathname.startsWith("/clinic/settings")) return null;
  const canClose = !d.needsChoice;
  const manage = () => {
    d.closePicker();
    navigate("/clinic/settings?tab=doctors");
  };

  const add = async (e?: FormEvent, confirmed = false) => {
    e?.preventDefault();
    if (name.trim().replace(/^(dr\.?|doctor)\s*/i, "").length < 2) return setError("Enter the doctor's name.");
    // Typo guard: "Dr. Saleem" when "Dr. Salim" is already on the list.
    const close = confirmed ? [] : similarDoctors(name, d.doctors);
    if (close.length) return setSimilar(close);
    setSimilar([]);
    setBusy(true);
    setError(undefined);
    try {
      await d.addAndChoose(name);
      setName("");
      setAdding(false);
    } catch (err) {
      setError((err as Error).message || "Could not add the doctor. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0d1f16]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-6">
      <div role="dialog" aria-modal="true" aria-labelledby="doctor-chooser-title" className="w-full max-w-md space-y-4 rounded-t-3xl border bg-card p-6 shadow-lift sm:rounded-3xl">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-accent text-primary"><Stethoscope className="size-5" aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <h2 id="doctor-chooser-title" className="font-display text-xl font-extrabold text-forest">Select Doctor Profile</h2>
            <p className="text-sm text-muted-foreground">Who's examining at {clinicName}? New visits and Scribe recordings are saved under this doctor.</p>
          </div>
          {canClose && (
            <button type="button" aria-label="Close" onClick={d.closePicker} className="rounded-lg p-2 hover:bg-secondary">
              <X className="size-4" />
            </button>
          )}
        </div>

        {d.loading && <p className="text-sm text-muted-foreground">Loading doctors…</p>}
        {d.error && <p role="alert" className="text-sm text-destructive">Could not load the doctors: {d.error}</p>}
        {!d.loading && !d.error && d.doctors.length === 0 && (
          <p className="rounded-lg bg-secondary px-3 py-2 text-sm text-muted-foreground">No doctor profiles yet.{canAdd ? " Add the first one below." : " Ask the clinic admin to add them."}</p>
        )}

        <ul className="grid gap-2">
          {d.doctors.map((doc) => (
            <li key={doc.id}>
              <button
                type="button"
                onClick={() => d.choose(doc.id)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition hover:bg-secondary",
                  d.doctor?.id === doc.id && "border-primary bg-primary/5",
                )}
              >
                <span className="grid size-8 place-items-center rounded-full bg-secondary text-xs font-semibold" aria-hidden>
                  {doc.name.replace(/^Dr\.?\s*/i, "").slice(0, 1).toUpperCase()}
                </span>
                <span className="flex-1">{doc.name}</span>
                {d.doctor?.id === doc.id && <span className="text-xs text-primary">On duty</span>}
              </button>
            </li>
          ))}
        </ul>

        {!canAdd ? (
          <p className="text-xs text-muted-foreground">Only the clinic admin can add doctor profiles.</p>
        ) : adding || d.doctors.length === 0 ? (
          <form onSubmit={add} className="space-y-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Doctor's name</span>
              <input autoFocus value={name} onChange={(e) => { setName(e.target.value); setSimilar([]); }} maxLength={60} placeholder="e.g. Dr. Salim" className={fieldClass} />
            </label>
            {similar.length > 0 && (
              <div role="alert" className="space-y-2 rounded-lg border border-warn bg-warn/15 p-3 text-sm">
                <p className="flex items-start gap-2 font-medium">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {similar.map((x) => x.name).join(", ")} {similar.length === 1 ? "is" : "are"} already on the list. Same doctor?
                </p>
                <div className="flex flex-wrap gap-2">
                  {similar.map((x) => (
                    <Button key={x.id} type="button" variant="soft" onClick={() => { d.choose(x.id); setName(""); setSimilar([]); setAdding(false); }}>Select {x.name}</Button>
                  ))}
                  <Button type="button" variant="soft" loading={busy} onClick={() => add(undefined, true)}>Add as a new doctor</Button>
                </div>
              </div>
            )}
            <Button type="submit" loading={busy} className="w-full"><Plus className="size-4" /> Add and select</Button>
          </form>
        ) : (
          <Button variant="soft" className="w-full" onClick={() => setAdding(true)}><Plus className="size-4" /> Add Doctor Profile</Button>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {(canClose || canAdd) && (
          <button
            type="button"
            onClick={manage}
            className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg text-center text-sm font-medium text-primary underline-offset-2 hover:underline"
          >
            <Settings className="size-4" aria-hidden />
            {canAdd ? "Manage, edit or delete doctors →" : "View doctor profiles →"}
          </button>
        )}

        {d.needsChoice && (
          <button type="button" onClick={d.skip} className="min-h-10 w-full cursor-pointer rounded-xl text-center text-xs text-muted-foreground underline-offset-2 hover:bg-secondary hover:underline">
            Continue without a doctor profile (front desk)
          </button>
        )}
      </div>
    </div>
  );
}
