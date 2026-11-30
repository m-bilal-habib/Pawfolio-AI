import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useData } from "@/app/providers";
import { Button, Card, Pill } from "@/components/kit";
import { PawLoader } from "@/components/PawLoader";
import { formatDay } from "@/lib/dates";
import { env } from "@/lib/env";
import { toInternational } from "@/lib/phone";
import type { ScribeSession } from "@/shared/scribe";

/** Shown once a recording has been saved. Read-only, with the WhatsApp handoff to the owner. */
export function ScribeSaved({ session }: { session: ScribeSession }) {
  const data = useData();
  const { data: visit } = useQuery({ queryKey: ["visit", session.visitId], queryFn: () => data.getVisit(session.visitId!), enabled: !!session.visitId });
  const { data: pet } = useQuery({ queryKey: ["pet", session.petId], queryFn: () => data.getPet(session.petId!), enabled: !!session.petId });
  const { data: token } = useQuery({
    queryKey: ["handoff", session.visitId],
    queryFn: () => data.createHandoff(session.visitId!).catch(() => null),
    enabled: !!session.visitId,
  });

  if (!visit || !pet) return <PawLoader label="Opening the saved visit" />;

  const link = token ? `${window.location.origin}/share/${token}` : `${window.location.origin}/app/visits/${visit.id}`;
  const msg = `Hi${pet.ownerName ? ` ${pet.ownerName}` : ""}, here is ${pet.name}'s visit summary and care plan: ${link}`;
  const phone = pet.ownerPhone ? toInternational(pet.ownerPhone, env.defaultCountryCode) : "";
  const awaiting = visit.verification === "awaiting_vet";

  return (
    <section className="max-w-xl space-y-4 p-6">
      <Card className="space-y-3 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-sage-soft/40 text-sage-deep"><Check className="size-6" /></div>
        <h1 className="text-lg font-semibold">Saved to {pet.name}'s record</h1>
        <div className="flex justify-center"><Pill tone={awaiting ? "tan" : "sage"}>{awaiting ? "Clinic (awaiting vet)" : "Clinic-verified"}</Pill></div>
        {visit.summary?.nextVisitOn && <p className="text-sm text-muted-foreground">Follow-up on {formatDay(visit.summary.nextVisitOn)}</p>}
        <p className="text-sm text-muted-foreground">
          {pet.ownerLinked ? "The owner sees the summary in the Pawfolio app." : "Send the summary to the owner on WhatsApp."}
        </p>
        {phone && (
          <a href={`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" className="inline-flex min-h-10 w-full items-center justify-center rounded-lg bg-primary text-sm font-medium text-primary-foreground transition hover:brightness-110">
            {pet.ownerLinked ? "Also send on WhatsApp" : "Send on WhatsApp"}
          </a>
        )}
      </Card>
      <div className="flex gap-2">
        <Link to="/clinic/scribe" className="flex-1"><Button variant="soft" className="w-full">New recording</Button></Link>
        <Link to={`/clinic/patients/${pet.id}`} className="flex-1"><Button variant="soft" className="w-full">Patient record</Button></Link>
      </div>
    </section>
  );
}
