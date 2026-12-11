import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Building2 } from "lucide-react";
import { Button, Field, fieldClass } from "@/components/kit";
import { setActiveClinicId } from "@/lib/active-clinic";
import { getSupabase } from "@/lib/supabase";

/**
 * "Create your clinic": the signed-in person becomes the new clinic's admin vet (create_clinic() in the database,
 * migration 0016). Shown to accounts with no clinic, and from the clinic switcher to add another one.
 */
export function CreateClinic({ onCancel, onSignOut }: { onCancel?: () => void; onSignOut?: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    setError("");
    const { data, error: err } = await sb.rpc("create_clinic", {
      p_name: name,
      p_phone: phone || null,
      p_whatsapp: whatsapp || null,
      p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || null,
    });
    if (err) {
      setError(err.message);
      setBusy(false);
      return;
    }
    setActiveClinicId(data as string);
    await qc.invalidateQueries();
    navigate("/clinic/queue", { replace: true });
  };

  return (
    <main className="grid min-h-full place-items-center p-6" data-mode="clinic">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl border bg-card p-6">
        <div className="flex items-center gap-2">
          <Building2 className="size-5 text-sage-deep" aria-hidden />
          <h1 className="text-lg font-semibold">Create your clinic</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          You will be the clinic's admin vet. Pet owners can then book visits with you, and you can add patients and staff.
        </p>
        <Field label="Clinic name">
          <input required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Green Paws Veterinary Clinic" className={fieldClass} />
        </Field>
        <Field label="Phone (optional)">
          <input type="tel" maxLength={40} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="e.g. +92 42 3500 1122" className={fieldClass} />
        </Field>
        <Field label="WhatsApp (optional)">
          <input type="tel" maxLength={40} value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="e.g. +92 300 0001122" className={fieldClass} />
        </Field>
        {error && (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" loading={busy} className="w-full">
          {busy ? "Creating…" : "Create clinic"}
        </Button>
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
      </form>
    </main>
  );
}
