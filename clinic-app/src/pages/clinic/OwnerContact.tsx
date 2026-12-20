import { MessageCircle, Phone } from "lucide-react";
import { env } from "@/lib/env";
import { toInternational } from "@/lib/phone";
import type { Pet } from "@/shared/schemas";

/** One-tap Call and WhatsApp to the owner. The WhatsApp text carries only what the owner needs. */
export function OwnerContact({ pet, message }: { pet: Pet; message?: string }) {
  if (!pet.ownerPhone) return <span className="text-xs text-muted-foreground">No phone on file</span>;
  const intl = toInternational(pet.ownerPhone, env.defaultCountryCode);
  const cls = "inline-flex min-h-10 items-center gap-1.5 rounded-xl border bg-secondary px-3 text-sm font-medium hover:bg-accent";
  return (
    <div className="flex gap-2">
      <a href={`tel:+${intl}`} className={cls}>
        <Phone className="size-4" aria-hidden /> Call
      </a>
      <a href={`https://wa.me/${intl}${message ? `?text=${encodeURIComponent(message)}` : ""}`} target="_blank" rel="noreferrer" className={cls}>
        <MessageCircle className="size-4" aria-hidden /> WhatsApp
      </a>
    </div>
  );
}
