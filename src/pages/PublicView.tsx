import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { PawPrint } from "lucide-react";
import { useAuth } from "@/app/auth";
import { useClinicMembership } from "@/app/clinic-context";
import { useData } from "@/app/providers";
import { Button, Card, Pill, ProvenanceBadge } from "@/components/kit";
import { formatDay } from "@/lib/dates";
import { env } from "@/lib/env";
import { getSupabase } from "@/lib/supabase";
import type { Provenance } from "@/shared/schemas";

/* eslint-disable @typescript-eslint/no-explicit-any */
type View = {
  kind: "share" | "handoff";
  claimable: boolean;
  expiresAt: string;
  pet: any;
  visit: any | null;
  entries: any[];
  care: any[];
  weights: { date: string; kg: number }[];
};

/** Read-only view behind a share link or WhatsApp handoff. Works without an account. */
export default function PublicView() {
  const { token = "" } = useParams();
  const { enabled, session } = useAuth();
  const sb = env.dataMode === "supabase" ? getSupabase() : null;
  const clinic = useClinicMembership();
  const store = useData();
  const navigate = useNavigate();
  const [addError, setAddError] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["public-view", token],
    enabled: !!sb,
    queryFn: async () => (await sb!.rpc("shared_pet_view", { p_token: token })).data as View | null,
  });

  const claim = async () => {
    const { error } = await sb!.rpc("claim_pet_by_token", { p_token: token });
    if (!error) window.location.assign("/app/today");
  };

  const addToClinic = async () => {
    setAddError("");
    try {
      const pet = await store.addPetToClinic(token);
      navigate(`/clinic/patients/${pet.id}`);
    } catch (e) {
      setAddError((e as Error).message);
    }
  };

  return (
    <main data-mode="owner" className="mx-auto min-h-full max-w-md space-y-4 bg-background p-4">
      <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold">
        <PawPrint className="size-5 text-sage-deep" aria-hidden /> Pawfolio AI
      </Link>

      {!sb && <Card className="text-sm text-muted-foreground">Share links need the Supabase backend.</Card>}
      {sb && isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {sb && !isLoading && !data && <Card className="text-sm text-muted-foreground">This link has expired or is not valid.</Card>}

      {data && (
        <>
          <div>
            <h1 className="text-xl font-semibold">{data.pet.name}</h1>
            <p className="text-sm capitalize text-muted-foreground">
              {[data.pet.breed ?? data.pet.species, data.pet.weight_kg && `${data.pet.weight_kg} kg`].filter(Boolean).join(" · ")}
            </p>
          </div>
          {data.pet.allergies?.length > 0 && <Card className="bg-warn/30 text-sm font-medium">Allergies: {data.pet.allergies.join(", ")}</Card>}

          {data.visit?.summary && (
            <Card className="space-y-2">
              <h2 className="font-semibold">Visit summary</h2>
              <p className="text-sm leading-relaxed">{data.visit.summary.whatHappened?.en}</p>
              {data.visit.summary.homeCare?.map((t: string) => (
                <p key={t} className="text-sm text-muted-foreground">• {t}</p>
              ))}
              {data.visit.summary.nextVisitOn && <Pill tone="sage">Next visit {formatDay(data.visit.summary.nextVisitOn)}</Pill>}
            </Card>
          )}

          {data.care.length > 0 && (
            <Card className="space-y-1">
              <h2 className="font-semibold">Current care</h2>
              {data.care.map((c: any) => (
                <p key={c.id} className="text-sm">{c.title}{c.dose ? ` · ${c.dose}` : ""}</p>
              ))}
            </Card>
          )}

          <div className="space-y-2">
            <h2 className="text-sm font-semibold">Records</h2>
            {data.entries.map((e: any) => (
              <Card key={e.id} className="space-y-1">
                <div className="flex justify-between gap-2">
                  <span className="font-medium">{e.title}</span>
                  <span className="text-xs text-muted-foreground">{formatDay(e.occurred_on)}</span>
                </div>
                {e.detail && <p className="text-sm text-muted-foreground">{e.detail}</p>}
                <ProvenanceBadge value={e.provenance as Provenance} />
              </Card>
            ))}
          </div>

          {enabled && session && clinic.data && data.kind === "share" && (
            <div className="space-y-1.5">
              <Button className="w-full" onClick={addToClinic}>Add to my clinic ({clinic.data.clinicName})</Button>
              {addError && <p className="text-xs text-destructive">{addError}</p>}
            </div>
          )}

          {data.claimable && enabled && (
            session ? (
              <Button className="w-full" onClick={claim}>Save to my Pawfolio</Button>
            ) : (
              <Link to="/owner/login" state={{ from: `/share/${token}` }} className="flex min-h-10 items-center justify-center rounded-lg bg-primary text-sm font-medium text-primary-foreground">
                Sign in to keep this record
              </Link>
            )
          )}
        </>
      )}
    </main>
  );
}
