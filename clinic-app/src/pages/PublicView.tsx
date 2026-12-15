import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BrandLockup } from "@/components/BrandMark";
import { useAuth } from "@/app/auth";
import { useClinicMembership } from "@/app/clinic-context";
import { useData } from "@/app/providers";
import { Button, Card, Pill, ProvenanceBadge } from "@/components/kit";
import { formatDay } from "@/lib/dates";
import { petIdentityLine } from "@/shared/profile";
import { env } from "@/lib/env";
import { getSupabase } from "@/lib/supabase";
import { excerpt } from "@/lib/utils";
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
      <Link to="/" aria-label="Pawfolio AI home" className="inline-flex min-h-11 items-center">
        <BrandLockup />
      </Link>

      {!sb && <Card className="text-sm text-muted-foreground">Share links need the Supabase backend.</Card>}
      {sb && isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {sb && !isLoading && !data && <Card className="text-sm text-muted-foreground">This link has expired or is not valid.</Card>}

      {data && (
        <>
          <div>
            <h1 className="text-xl font-semibold">{data.pet.name}</h1>
            <p className="text-sm capitalize text-muted-foreground">
              {[petIdentityLine(data.pet), data.pet.weight_kg && `${data.pet.weight_kg} kg`].filter(Boolean).join(" · ")}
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
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 font-medium break-words">{e.title}</span>
                  <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground">{formatDay(e.occurred_on)}</span>
                </div>
                {e.detail && <p className="text-sm text-muted-foreground">{excerpt(e.detail)}</p>}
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
            // The owner app has its own sign-in page on this site; it saves this pet to the account after sign-in.
            <a href={`/owner-login?claim=${encodeURIComponent(token)}`} className="flex min-h-10 items-center justify-center rounded-lg bg-primary text-sm font-medium text-primary-foreground">
              Keep this record in my Pawfolio app
            </a>
          )}
        </>
      )}
    </main>
  );
}
