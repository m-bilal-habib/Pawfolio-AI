import { useEffect, useRef, type ButtonHTMLAttributes, type HTMLAttributes, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { AlertTriangle, Loader2, PawPrint, RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Provenance } from "@/shared/schemas";

export function Card({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-2xl border bg-card p-4 shadow-card", className)} {...p} />;
}

type Variant = "primary" | "soft" | "ghost" | "sage" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-primary text-primary-foreground shadow-[inset_0_-2px_0_rgb(0_0_0/0.18)]",
  soft: "bg-card text-foreground border hover:bg-secondary",
  ghost: "text-foreground hover:bg-secondary",
  sage: "bg-sage-deep text-white",
  danger: "bg-pill-rose text-pill-rose-ink border border-pill-rose-ink/20 hover:border-pill-rose-ink/40",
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
        "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm leading-tight font-semibold select-none",
        "transition duration-150 ease-out hover:-translate-y-px hover:shadow-sm hover:brightness-105",
        "active:translate-y-0 active:scale-[0.98] active:brightness-95 motion-reduce:transform-none",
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

/** Status colours: sage = done/confirmed, amber = waiting/due soon, rose = declined/overdue, sky = checked in/info. */
export type Tone = "neutral" | "sage" | "amber" | "rose" | "sky" | "tan" | "warn";
const tones: Record<Tone, string> = {
  neutral: "bg-secondary text-muted-foreground",
  sage: "bg-pill-sage text-pill-sage-ink",
  amber: "bg-pill-amber text-pill-amber-ink",
  rose: "bg-pill-rose text-pill-rose-ink",
  sky: "bg-pill-sky text-pill-sky-ink",
  tan: "bg-pill-amber text-pill-amber-ink",
  warn: "bg-pill-amber text-pill-amber-ink",
};

export function Pill({ tone = "neutral", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}

const provenance: Record<Provenance, { label: string; tone: Tone }> = {
  clinic_verified: { label: "Clinic-verified", tone: "sage" },
  clinic_draft: { label: "Clinic (awaiting vet)", tone: "amber" },
  from_document: { label: "From document", tone: "amber" },
  owner_added: { label: "Owner-added", tone: "neutral" },
};

export function ProvenanceBadge({ value }: { value: Provenance }) {
  return <Pill tone={provenance[value].tone}>{provenance[value].label}</Pill>;
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  label?: string;
}) {
  // Tabs keyboard pattern: one Tab stop, arrow keys (and Home/End) move between options.
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const at = options.findIndex((o) => o.value === value);
    const to =
      e.key === "ArrowRight" ? (at + 1) % options.length
      : e.key === "ArrowLeft" ? (at - 1 + options.length) % options.length
      : e.key === "Home" ? 0
      : e.key === "End" ? options.length - 1
      : -1;
    if (to < 0) return;
    e.preventDefault();
    onChange(options[to].value);
    (e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[to])?.focus();
  };
  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex gap-1 overflow-x-auto rounded-2xl border bg-secondary p-1 [scrollbar-width:thin]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          tabIndex={value === o.value ? 0 : -1}
          onClick={() => onChange(o.value)}
          className={cn(
            "inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm whitespace-nowrap transition sm:px-3",
            value === o.value ? "bg-card font-semibold text-foreground shadow-card" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

type SheetProps = { open: boolean; onClose: () => void; title: string; children: ReactNode };

/** A modal panel (bottom sheet on phones). Focus moves inside and stays there, Escape closes it, and focus returns
 * to whatever opened it. */
export function Sheet(props: SheetProps) {
  return props.open ? <SheetPanel {...props} /> : null;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function SheetPanel({ onClose, title, children }: SheetProps) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const box = panel.current;
    const items = () => [...(box?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    // The first field (skipping the close button in the header), or the panel itself when it has none.
    (items().find((el) => el.getAttribute("aria-label") !== "Close") ?? box)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close.current();
      } else if (e.key === "Tab" && box) {
        const all = items();
        if (!all.length) return;
        const first = all[0], last = all[all.length - 1];
        if (!box.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        } else if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/40 sm:items-center sm:p-4" onClick={onClose}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="max-h-[90%] w-full max-w-md overflow-y-auto rounded-t-3xl bg-card p-5 pb-8 shadow-lift outline-none sm:rounded-3xl sm:pb-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="-mr-2 grid size-10 cursor-pointer place-items-center rounded-xl hover:bg-secondary">
            <X className="size-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const fieldClass =
  "min-h-10 w-full rounded-xl border border-input bg-card px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring aria-[invalid=true]:border-destructive disabled:cursor-not-allowed disabled:opacity-60";

export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      {children}
      {error && <span role="alert" className="block text-xs font-medium text-destructive">{error}</span>}
    </label>
  );
}

/** Page title row: a paw, the title in the display face, a one-line purpose and optional actions on the right. */
export function PageHeader({ title, subtitle, actions, art }: { title: string; subtitle?: ReactNode; actions?: ReactNode; art?: ReactNode }) {
  return (
    <header className="relative flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="flex items-center gap-2.5 text-[clamp(26px,3.2vw,36px)] leading-tight font-extrabold text-forest">
          <PawPrint className="size-[0.8em] shrink-0 text-primary" aria-hidden />
          {title}
        </h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      {art}
    </header>
  );
}

/** A grey placeholder block while data loads. Screen readers hear one "Loading…" per group (see SkeletonList). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton h-4", className)} />;
}

export function SkeletonList({ rows = 3, label = "Loading…", className }: { rows?: number; label?: string; className?: string }) {
  return (
    <div role="status" aria-label={label} className={cn("space-y-2", className)}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-14" />
      ))}
    </div>
  );
}

/** Nothing to show yet: what that means and, where useful, the next step. */
export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed bg-card/60 px-4 py-8 text-center">
      <span className="grid size-11 place-items-center rounded-full bg-accent text-primary">{icon ?? <PawPrint className="size-5" aria-hidden />}</span>
      <p className="font-semibold">{title}</p>
      {children && <div className="max-w-sm text-sm text-muted-foreground">{children}</div>}
      {action}
    </div>
  );
}

/** A failed load: what went wrong and a retry. */
export function ErrorState({ message = "Could not load this. Check your connection and try again.", onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl border border-pill-rose-ink/20 bg-pill-rose px-4 py-3 text-sm text-pill-rose-ink">
      <AlertTriangle className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">{message}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-card px-3 font-semibold text-foreground hover:bg-secondary">
          <RotateCcw className="size-3.5" aria-hidden /> Try again
        </button>
      )}
    </div>
  );
}
