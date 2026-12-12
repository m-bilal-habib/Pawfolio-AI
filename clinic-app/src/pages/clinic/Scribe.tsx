import { useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Mic, Pause, Play, Square, Upload } from "lucide-react";
import { useData } from "@/app/providers";
import { useDoctor } from "@/app/doctor-context";
import { Button, Card, Pill } from "@/components/kit";
import { useRecorder } from "@/hooks/useRecorder";
import { fileToWav16k } from "@/lib/audio";
import { formatDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { AwaitingVet } from "./AwaitingVet";
import type { ScribeStatus } from "@/shared/scribe";

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

const statusTone: Record<ScribeStatus, "neutral" | "tan" | "sage" | "warn"> = {
  uploaded: "neutral",
  processing: "tan",
  ready: "sage",
  failed: "warn",
  saved: "sage",
};
const statusText: Record<ScribeStatus, string> = {
  uploaded: "Uploaded",
  processing: "Writing notes",
  ready: "Ready to review",
  failed: "Failed",
  saved: "Saved",
};

export default function Scribe() {
  const data = useData();
  const { doctor } = useDoctor();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const petId = params.get("pet") ?? undefined;
  const visitId = params.get("visit") ?? undefined;
  const rec = useRecorder();
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");

  const { data: pet } = useQuery({ queryKey: ["pet", petId], queryFn: () => data.getPet(petId!), enabled: !!petId });
  const { data: sessions = [] } = useQuery({ queryKey: ["scribe-sessions"], queryFn: () => data.listScribeSessions() });

  const send = useMutation({
    mutationFn: async (input: { wav: Blob; seconds: number }) =>
      data.createScribeSession({ audio: input.wav, durationSec: input.seconds, petId, visitId, doctorId: doctor?.id }),
    onSuccess: (s) => navigate(`/clinic/scribe/${s.id}`),
    onError: (e) => setError((e as Error).message),
  });

  const stopAndSend = async () => {
    setError("");
    try {
      send.mutate(await rec.stop());
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    setError("");
    try {
      send.mutate(await fileToWav16k(file));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const recording = rec.state === "recording" || rec.state === "paused";
  const busy = send.isPending;

  return (
    <section className="max-w-3xl space-y-5 p-6">
      <div>
        <h1 className="text-lg font-semibold">Scribe</h1>
        <p className="text-sm text-muted-foreground">
          {pet ? `Recording for ${pet.name}.` : "Record the consultation. The patient is detected from the conversation."}
        </p>
      </div>

      <Card className="space-y-5">
        {!recording && (
          <div className="flex flex-col items-center gap-4 py-4">
            <button
              type="button"
              onClick={() => void rec.start()}
              disabled={busy || rec.state === "starting"}
              aria-label="Start recording"
              className="grid size-24 cursor-pointer place-items-center rounded-full bg-primary text-primary-foreground transition duration-150 hover:-translate-y-px hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Mic className="size-9" aria-hidden />
            </button>
            <p className="text-sm font-medium">{busy ? "Uploading the recording…" : rec.state === "starting" ? "Starting the microphone…" : "Start recording"}</p>
            <Button variant="soft" disabled={busy} onClick={() => fileRef.current?.click()}>
              <Upload className="size-4" /> Upload a recording
            </Button>
            <input ref={fileRef} type="file" accept="audio/*" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
            <p className="max-w-sm text-center text-xs text-muted-foreground">Tell the owner the visit is being recorded. Audio is stored privately and used only to write the notes.</p>
          </div>
        )}

        {recording && (
          <div className="space-y-5 py-2">
            <div className="text-center">
              <div className="text-4xl font-semibold tabular-nums">{mmss(rec.seconds)}</div>
              <div className="mt-1 text-sm text-muted-foreground">{rec.state === "paused" ? "Paused" : "Recording"}</div>
            </div>
            <div className="mx-auto h-2 w-64 max-w-full overflow-hidden rounded-full bg-border" aria-hidden>
              <div className={cn("h-full rounded-full bg-sage-deep transition-[width] duration-100")} style={{ width: `${Math.round(rec.level * 100)}%` }} />
            </div>
            <div className="flex justify-center gap-3">
              <Button variant="soft" onClick={rec.togglePause}>
                {rec.state === "paused" ? <Play className="size-4" /> : <Pause className="size-4" />}
                {rec.state === "paused" ? "Resume" : "Pause"}
              </Button>
              <Button loading={busy} onClick={() => void stopAndSend()}>
                <Square className="size-4" /> Stop and write notes
              </Button>
              <Button variant="ghost" disabled={busy} onClick={rec.cancel}>
                Discard
              </Button>
            </div>
          </div>
        )}

        {(error || rec.error) && (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error || rec.error}
          </p>
        )}
      </Card>

      <AwaitingVet />

      <div className="space-y-2">
        <h2 className="text-sm font-semibold">Recent recordings</h2>
        {sessions.length === 0 && <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>}
        {sessions.map((s) => (
          <Link key={s.id} to={`/clinic/scribe/${s.id}`}>
            <Card className="mb-2 flex items-center justify-between hover:bg-secondary">
              <div>
                <div className="font-medium">{s.draft?.visit_summary.purpose_one_liner || s.draft?.patient_detection.pet_name || "Consultation"}</div>
                <div className="text-xs text-muted-foreground">
                  {formatDay(s.visitDate)}
                  {s.durationSec ? ` · ${mmss(s.durationSec)}` : ""}
                </div>
              </div>
              <Pill tone={statusTone[s.status]}>{statusText[s.status]}</Pill>
            </Card>
          </Link>
        ))}
      </div>
    </section>
  );
}
