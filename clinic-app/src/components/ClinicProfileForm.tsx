import { useState, type FormEvent, type ReactNode } from "react";
import { Button, Field, fieldClass } from "@/components/kit";
import {
  checkClinicProfile,
  type ClinicProfileClean,
  type ClinicProfileErrors,
  type ClinicProfileValues,
} from "@/shared/clinic-profile";

/**
 * The clinic profile form, used to create a clinic, to complete a profile before the workspace opens, and in Clinic
 * settings. It checks the input with the same rules as the database; the database checks again on save.
 */
export function ClinicProfileForm({
  initial,
  submitLabel,
  busyLabel,
  askDoctor = false,
  letterhead = false,
  readOnly = false,
  onSubmit,
  onValuesChange,
  children,
}: {
  initial: ClinicProfileValues;
  submitLabel: string;
  busyLabel: string;
  /** Show the optional "Attending veterinarian" field (adds a doctor profile). */
  askDoctor?: boolean;
  /** Show the letterhead fields (tagline and clinic ID), saved by update_clinic_profile. */
  letterhead?: boolean;
  readOnly?: boolean;
  /** Called on every change (the live letterhead preview). */
  onValuesChange?: (values: ClinicProfileValues) => void;
  /** Saves the cleaned values. Throw an Error with a readable message to show it above the button. */
  onSubmit: (values: ClinicProfileClean) => Promise<void>;
  /** Shown under the button (cancel, sign out). */
  children?: ReactNode;
}) {
  const [values, setValues] = useState<ClinicProfileValues>(initial);
  const [errors, setErrors] = useState<ClinicProfileErrors>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k: keyof ClinicProfileValues) => (e: { target: { value: string } }) => {
    const next = { ...values, [k]: e.target.value };
    setValues(next);
    onValuesChange?.(next);
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (readOnly || busy) return;
    const r = checkClinicProfile(values);
    if (!r.ok) {
      setErrors(r.errors);
      setError("Please check the highlighted fields.");
      return;
    }
    setErrors({});
    setError("");
    setBusy(true);
    try {
      await onSubmit(r.data);
    } catch (err) {
      setError((err as Error).message || "Could not save. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const input = (k: keyof ClinicProfileValues, props: Record<string, unknown> = {}) => (
    <input
      value={values[k] ?? ""}
      onChange={set(k)}
      disabled={readOnly}
      aria-invalid={errors[k] ? true : undefined}
      className={`${fieldClass} disabled:opacity-80 ${errors[k] ? "border-destructive" : ""}`}
      {...props}
    />
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <fieldset className="space-y-3">
        <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Clinic</legend>
        <Field label="Clinic name *" error={errors.name}>
          {input("name", { required: true, maxLength: 120, autoComplete: "organization", placeholder: "e.g. Green Paws Veterinary Clinic" })}
        </Field>
        <Field label="Address (street and area) *" error={errors.addressLine}>
          {input("addressLine", { required: true, maxLength: 200, autoComplete: "street-address", placeholder: "e.g. 12 Main Boulevard, Gulberg III" })}
        </Field>
        <Field label="City *" error={errors.city}>
          {input("city", { required: true, maxLength: 80, autoComplete: "address-level2", placeholder: "e.g. Lahore" })}
        </Field>
      </fieldset>

      {letterhead && (
        <fieldset className="space-y-3">
          <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Letterhead (optional)</legend>
          <Field label="Tagline (under the clinic name)" error={errors.tagline}>
            {input("tagline", { maxLength: 120, placeholder: "e.g. Veterinary Clinic & Pet Hospital · Compassionate Care" })}
          </Field>
          <Field label="Clinic ID (printed on reports)" error={errors.clinicCode}>
            {input("clinicCode", { maxLength: 40, placeholder: "e.g. VC-1024" })}
          </Field>
        </fieldset>
      )}

      <fieldset className="space-y-3">
        <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Contact</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Phone *" error={errors.phone}>
            {input("phone", { required: true, type: "tel", maxLength: 24, autoComplete: "tel", placeholder: "e.g. +92 42 3500 1122" })}
          </Field>
          <Field label="Clinic email *" error={errors.email}>
            {input("email", { required: true, type: "email", maxLength: 120, autoComplete: "email", placeholder: "e.g. hello@greenpaws.pk" })}
          </Field>
          <Field label="WhatsApp (optional)" error={errors.whatsapp}>
            {input("whatsapp", { type: "tel", maxLength: 24, placeholder: "e.g. +92 300 0001122" })}
          </Field>
          <Field label="Website (optional)" error={errors.website}>
            {input("website", { type: "url", inputMode: "url", maxLength: 200, autoComplete: "url", placeholder: "e.g. greenpaws.pk" })}
          </Field>
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">More (optional)</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Opening hours" error={errors.hours}>
            {input("hours", { maxLength: 120, placeholder: "e.g. Mon to Sat, 10 am to 8 pm" })}
          </Field>
          <Field label="PVMC registration no." error={errors.registrationNo}>
            {input("registrationNo", { maxLength: 60, placeholder: "e.g. PVMC-12345" })}
          </Field>
        </div>
        {askDoctor && (
          <Field label="Attending veterinarian (adds a doctor profile)" error={errors.doctor}>
            {input("doctor", { maxLength: 60, placeholder: "e.g. Dr. Salim" })}
          </Field>
        )}
      </fieldset>

      {error && (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}
      {!readOnly && (
        <Button type="submit" loading={busy} className="w-full">
          {busy ? busyLabel : submitLabel}
        </Button>
      )}
      {children}
    </form>
  );
}
