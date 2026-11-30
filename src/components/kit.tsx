import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { Loader2, MessageCircle, Phone, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { env } from "@/lib/env";
import type { Provenance } from "@/shared/schemas";

export function Card({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-2xl border bg-card p-4", className)} {...p} />;
}

type Variant = "primary" | "soft" | "ghost" | "sage";
const variants: Record<Variant, string> = {
  primary: "bg-primary text-primary-foreground",
  soft: "bg-secondary text-secondary-foreground border",
  ghost: "text-foreground hover:bg-secondary",
  sage: "bg-sage-deep text-white",
};

export function Button({
  variant = "primary",
  loading = false,
  className,
  children,
  disabled,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium",
        "transition duration-150 ease-out hover:-translate-y-px hover:shadow-sm hover:brightness-110",
        "active:translate-y-0 active:scale-[0.98] active:brightness-95",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        "disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 disabled:hover:shadow-none disabled:hover:brightness-100",
        variants[variant],
        className,
      )}
      {...p}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

type Tone = "neutral" | "sage" | "tan" | "warn";
const tones: Record<Tone, string> = {
  neutral: "bg-secondary text-muted-foreground",
  sage: "bg-sage-soft/40 text-sage-deep",
  tan: "bg-caramel/30 text-foreground",
  warn: "bg-warn/30 text-foreground",
};

export function Pill({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", tones[tone])}>{children}</span>;
}

const provenance: Record<Provenance, { label: string; tone: Tone }> = {
  clinic_verified: { label: "Clinic-verified", tone: "sage" },
  clinic_draft: { label: "Clinic (awaiting vet)", tone: "tan" },
  from_document: { label: "From document", tone: "tan" },
  owner_added: { label: "Owner-added", tone: "neutral" },
};

export function ProvenanceBadge({ value }: { value: Provenance }) {
  return <Pill tone={provenance[value].tone}>{provenance[value].label}</Pill>;
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div role="tablist" className="flex gap-1 rounded-xl bg-secondary p-1">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "flex-1 rounded-lg px-3 py-1.5 text-sm",
            value === o.value ? "bg-card font-medium shadow-sm" : "text-muted-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/40" onClick={onClose}>
      <div
        role="dialog"
        aria-label={title}
        className="max-h-[90%] w-full max-w-md overflow-y-auto rounded-t-2xl bg-card p-4 pb-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button aria-label="Close" onClick={onClose} className="rounded-lg p-2 hover:bg-secondary">
            <X className="size-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const fieldClass =
  "w-full rounded-lg border bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring";

export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
      {error && <span className="block text-xs text-destructive">{error}</span>}
    </label>
  );
}

/** Call and WhatsApp shortcuts. Hidden until the clinic number is configured. */
export function ClinicContact({ message }: { message?: string }) {
  const { clinicPhone, clinicWhatsapp } = env;
  if (!clinicPhone && !clinicWhatsapp) return null;
  const wa = clinicWhatsapp.replace(/\D/g, "");
  return (
    <div className="flex gap-2">
      {clinicPhone && (
        <a href={`tel:${clinicPhone}`} className="flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border bg-secondary text-sm font-medium">
          <Phone className="size-4" /> Call
        </a>
      )}
      {wa && (
        <a
          href={`https://wa.me/${wa}${message ? `?text=${encodeURIComponent(message)}` : ""}`}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border bg-secondary text-sm font-medium"
        >
          <MessageCircle className="size-4" /> WhatsApp
        </a>
      )}
    </div>
  );
}
