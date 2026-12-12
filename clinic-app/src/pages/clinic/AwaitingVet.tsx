import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useClinic } from "@/app/clinic-context";
import { useData } from "@/app/providers";
import { Button, Card, Pill } from "@/components/kit";
import { formatDay } from "@/lib/dates";

/** Visits saved by staff that still need a vet's confirmation. Only a vet can verify. */
export function AwaitingVet() {
  const data = useData();
  const qc = useQueryClient();
  const { role } = useClinic();
  const { data: rows = [] } = useQuery({ queryKey: ["awaiting-vet"], queryFn: () => data.listAwaitingVet() });
  const verify = useMutation({
    mutationFn: (id: string) => data.verifyVisit(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["awaiting-vet"] }),
  });

  if (rows.length === 0) return null;
  return (
    <div className="space-y-2">
      <h2 className="flex items-center gap-2 text-sm font-semibold">Awaiting vet <Pill tone="tan">{rows.length}</Pill></h2>
      {verify.error && <p role="alert" className="text-xs text-destructive">{(verify.error as Error).message}</p>}
      {rows.map(({ visit, pet }) => (
        <Card key={visit.id} className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link to={`/clinic/patients/${pet.id}`} className="font-medium hover:underline">{pet.name}</Link>
            <div className="text-xs text-muted-foreground">{visit.reason ?? "Visit"} · {formatDay(visit.createdAt.slice(0, 10))}{visit.examinedByName ? ` · Examined by ${visit.examinedByName}` : ""}</div>
          </div>
          {role === "vet" ? (
            <Button className="min-h-9" loading={verify.isPending && verify.variables === visit.id} onClick={() => verify.mutate(visit.id)}>
              Verify
            </Button>
          ) : (
            <span className="text-xs text-muted-foreground">Waiting for a vet</span>
          )}
        </Card>
      ))}
    </div>
  );
}
