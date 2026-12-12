import { useState, type FormEvent } from "react";
import { Plus, Stethoscope, X } from "lucide-react";
import { useDoctor } from "@/app/doctor-context";
import { useClinic } from "@/app/clinic-context";
import { Button, fieldClass } from "@/components/kit";
import { cn } from "@/lib/utils";

/**
 * "Who's examining?" One clinic login is shared by its doctors; whoever is on duty picks their profile in one tap.
 * Shown right after sign-in (until a choice is made) and from the doctor switcher.
 */
export function DoctorChooser() {
  const d = useDoctor();
  const { clinicName } = useClinic();
  const [name, setName] = useState("");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  if (!d.needsChoice && !d.pickerOpen) return null;
  const canClose = !d.needsChoice;

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().replace(/^(dr\.?|doctor)\s*/i, "").length < 2) return setError("Enter the doctor's name.");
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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/50 p-0 sm:items-center sm:p-6">
      <div role="dialog" aria-modal="true" aria-labelledby="doctor-chooser-title" className="w-full max-w-md space-y-4 rounded-t-2xl bg-card p-5 shadow-lg sm:rounded-2xl">
        <div className="flex items-start gap-3">
          <Stethoscope className="mt-1 size-5 text-primary" aria-hidden />
          <div className="min-w-0 flex-1">
            <h2 id="doctor-chooser-title" className="text-lg font-semibold">Select Doctor Profile</h2>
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
          <p className="rounded-lg bg-secondary px-3 py-2 text-sm text-muted-foreground">No doctor profiles yet. Add the first one below.</p>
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

        {adding || d.doctors.length === 0 ? (
          <form onSubmit={add} className="space-y-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Doctor's name</span>
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Dr. Salim" className={fieldClass} />
            </label>
            <Button type="submit" loading={busy} className="w-full"><Plus className="size-4" /> Add and select</Button>
          </form>
        ) : (
          <Button variant="soft" className="w-full" onClick={() => setAdding(true)}><Plus className="size-4" /> Add Doctor Profile</Button>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

        {d.needsChoice && (
          <button type="button" onClick={d.skip} className="w-full text-center text-xs text-muted-foreground underline-offset-2 hover:underline">
            Continue without a doctor profile (front desk)
          </button>
        )}
      </div>
    </div>
  );
}
