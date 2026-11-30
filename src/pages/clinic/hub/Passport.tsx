import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Copy, MessageCircle, QrCode } from "lucide-react";
import { useData } from "@/app/providers";
import { Button, Sheet } from "@/components/kit";
import { env } from "@/lib/env";
import { toInternational } from "@/lib/phone";
import type { Pet } from "@/shared/schemas";

/**
 * Zero-retyping claim: the owner opens this link, signs in, and this exact profile becomes theirs.
 * Works over WhatsApp. (A printable QR is a later, one-package addition.)
 */
export function PassportButton({ pet }: { pet: Pet }) {
  const data = useData();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const make = useMutation({ mutationFn: () => data.createPassport(pet.id) });
  const token = make.data;
  const link = token ? `${window.location.origin}/share/${token}` : "";
  const phone = toInternational(pet.ownerWhatsapp || pet.ownerPhone || "", env.defaultCountryCode);
  const msg = `Hi${pet.ownerName ? ` ${pet.ownerName}` : ""}, here is ${pet.name}'s Pawfolio passport. Open it to keep ${pet.name}'s records, vaccines and care plan: ${link}`;

  return (
    <>
      <Button variant="soft" onClick={() => { setOpen(true); if (!token) make.mutate(); }}>
        <QrCode className="size-4" /> Send passport
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`${pet.name}'s passport`}>
        <div className="space-y-3 text-sm">
          <p className="text-muted-foreground">The owner opens this link and the profile becomes theirs. Nothing to retype.</p>
          {make.isPending && <p>Creating the link…</p>}
          {make.error && <p role="alert" className="text-destructive">{(make.error as Error).message}</p>}
          {!make.isPending && !token && !make.error && <p className="text-muted-foreground">Passports need the Supabase backend.</p>}
          {token && (
            <>
              <div className="break-all rounded-lg bg-secondary p-3 text-xs">{link}</div>
              <div className="flex gap-2">
                <Button variant="soft" className="flex-1" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(false); } }}>
                  <Copy className="size-4" /> {copied ? "Copied" : "Copy"}
                </Button>
                {phone && (
                  <a href={`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer"
                    className="flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-sage-deep text-sm font-medium text-white transition hover:brightness-110">
                    <MessageCircle className="size-4" /> WhatsApp owner
                  </a>
                )}
              </div>
              {!phone && <p className="text-xs text-muted-foreground">Add the owner's phone to send this on WhatsApp.</p>}
              <p className="text-xs text-muted-foreground">The link works for 90 days.</p>
            </>
          )}
        </div>
      </Sheet>
    </>
  );
}
