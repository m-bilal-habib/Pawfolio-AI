import { useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AudioLines, Headphones, Mic, Pause, Play, ShieldCheck, Square, Upload } from "lucide-react";
import { useData } from "@/app/providers";
import { useDoctor } from "@/app/doctor-context";
import { Button, Card, EmptyState, ErrorState, PageHeader, Pill, SkeletonList, type Tone } from "@/components/kit";
import { useRecorder } from "@/hooks/useRecorder";
import { fileToWav16k } from "@/lib/audio";
import { formatDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { AwaitingVet } from "./AwaitingVet";
import type { ScribeSession, ScribeStatus } from "@/shared/scribe";

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

const statusTone: Record<ScribeStatus, Tone> = {
  uploaded: "neutral",
  processing: "amber",
  ready: "sky",
  failed: "rose",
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
  const { data: sessions = [], isLoading: sessionsLoading, isError: sessionsError, refetch: refetchSessions } = useQuery({
    queryKey: ["scribe-sessions"],
    queryFn: () => data.listScribeSessions(),
  });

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
    <section className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <PageHeader
        title="Scribe"
        subtitle={pet ? `Recording for ${pet.name}. Speak naturally; the notes are a draft until you verify them.` : "Record the consultation. The patient is detected from the conversation, and you review every note before it is saved."}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card className="space-y-5 p-6">
          {!recording && (
            <div className="flex flex-col items-center gap-4 py-6">
              <div className="flex items-center gap-6 text-primary/60">
                <span className="wave-bars hidden h-12 items-center gap-1 sm:flex" aria-hidden>
                  {[14, 26, 18, 34, 22, 12].map((h, i) => <i key={i} style={{ height: h }} />)}
                </span>
                <button
                  type="button"
                  onClick={() => void rec.start()}
                  disabled={busy || rec.state === "starting"}
                  aria-label="Start recording"
                  className="mic-halo grid size-32 cursor-pointer place-items-center rounded-full bg-gradient-to-b from-[#3b7a57] to-[#2c6e49] text-white shadow-lift transition duration-150 hover:-translate-y-0.5 hover:brightness-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transform-none"
                >
                  <Mic className="relative size-12" aria-hidden />
                </button>
                <span className="wave-bars hidden h-12 items-center gap-1 sm:flex" aria-hidden>
                  {[12, 22, 34, 18, 26, 14].map((h, i) => <i key={i} style={{ height: h }} />)}
                </span>
              </div>
              <p className="font-display text-xl font-extrabold text-[#1b3b2b]">
                {busy ? "Uploading the recording…" : rec.state === "starting" ? "Starting the microphone…" : "Start recording"}
              </p>
              <Button variant="soft" disabled={busy} onClick={() => fileRef.current?.click()}>
                <Upload className="size-4" /> Upload a recording
              </Button>
              <input ref={fileRef} type="file" accept="audio/*" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
            </div>
          )}

          {recording && (
            <div className="space-y-5 py-4">
              <div className="text-center">
                <div className="font-display text-5xl font-black text-[#1b3b2b] tabular-nums">{mmss(rec.seconds)}</div>
                <div className="mt-1 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                  <span className={cn("size-2.5 rounded-full", rec.state === "paused" ? "bg-[#e3a54a]" : "animate-pulse bg-[#c2412c]")} aria-hidden />
                  {rec.state === "paused" ? "Paused" : "Recording"}
                </div>
              </div>
              <LiveWave level={rec.state === "paused" ? 0 : rec.level} />
              <div className="flex flex-wrap justify-center gap-3">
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
            <p role="alert" className="rounded-2xl border border-destructive/30 bg-pill-rose px-4 py-2.5 text-sm text-pill-rose-ink">
              {error || rec.error}
            </p>
          )}
        </Card>

        <Card className="space-y-4 bg-gradient-to-br from-[#fffdf8] to-[#eef4ea] p-6">
          <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-[#1b3b2b]">
            <span className="grid size-8 place-items-center rounded-xl bg-accent text-primary">
              <ShieldCheck className="size-4" aria-hidden />
            </span>
            Privacy first
          </h2>
          <p className="text-sm text-muted-foreground">
            Tell the owner the visit is being recorded. Audio is stored privately for this clinic and used only to write the notes.
          </p>
          <ul className="space-y-2 text-sm">
            <li className="flex gap-2"><span aria-hidden className="text-primary">1.</span> Record or upload the consultation.</li>
            <li className="flex gap-2"><span aria-hidden className="text-primary">2.</span> Pawfolio drafts the notes, medicines and follow-ups.</li>
            <li className="flex gap-2"><span aria-hidden className="text-primary">3.</span> You review, correct and verify. Only then is anything saved.</li>
          </ul>
        </Card>
      </div>

      <AwaitingVet />

      <div className="space-y-3">
        <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-[#1b3b2b]">
          <span className="grid size-8 place-items-center rounded-xl bg-accent text-primary">
            <AudioLines className="size-4" aria-hidden />
          </span>
          Recent recordings
        </h2>
        {sessionsLoading ? (
          <SkeletonList rows={3} label="Loading recordings" />
        ) : sessionsError ? (
          <ErrorState message="Could not load recordings." onRetry={() => void refetchSessions()} />
        ) : sessions.length === 0 ? (
          <EmptyState icon={<Mic className="size-5" aria-hidden />} title="Nothing recorded yet">
            Your recordings appear here with their status, ready to review.
          </EmptyState>
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {sessions.map((s) => (
              <RecordingRow key={s.id} session={s} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** Bars that follow the microphone level while recording. */
function LiveWave({ level }: { level: number }) {
  const shape = [0.35, 0.6, 0.45, 0.8, 1, 0.7, 0.9, 0.55, 0.75, 1, 0.65, 0.4, 0.85, 0.6, 0.95, 0.5, 0.7, 0.35];
  return (
    <div className="mx-auto flex h-16 max-w-sm items-center justify-center gap-1.5" aria-hidden>
      {shape.map((k, i) => (
        <span
          key={i}
          className="w-1.5 rounded-full bg-primary/80 transition-[height] duration-100 motion-reduce:transition-none"
          style={{ height: `${Math.max(6, Math.round(64 * Math.min(1, level * 1.6) * k))}px` }}
        />
      ))}
    </div>
  );
}

function RecordingRow({ session: s }: { session: ScribeSession }) {
  const data = useData();
  const [listening, setListening] = useState(false);
  const url = useQuery({
    queryKey: ["recording-url", s.audioPath],
    queryFn: () => data.recordingUrl(s.audioPath!),
    enabled: listening && !!s.audioPath,
    staleTime: 8 * 60_000,
  });
  const title = s.draft?.visit_summary.purpose_one_liner || s.draft?.patient_detection.pet_name || "Consultation";
  const who = s.draft?.patient_detection.pet_name;
  const action = s.status === "ready" ? "Review" : s.status === "failed" ? "Retry" : "Open";
  return (
    <li className="rounded-2xl border bg-card p-4 shadow-card">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent text-primary">
          <Mic className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{title}</div>
          <div className="text-xs text-muted-foreground">
            {[who && who !== title ? who : undefined, formatDay(s.visitDate), s.durationSec ? mmss(s.durationSec) : undefined, s.examinedByName].filter(Boolean).join(" · ")}
          </div>
        </div>
        <Pill tone={statusTone[s.status]}>{statusText[s.status]}</Pill>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Link
          to={`/clinic/scribe/${s.id}`}
          className={cn(
            "inline-flex min-h-9 items-center rounded-xl px-4 text-sm font-semibold transition",
            s.status === "ready" ? "bg-primary text-primary-foreground hover:brightness-110" : "border bg-card hover:bg-secondary",
          )}
        >
          {action}
        </Link>
        {s.audioPath && (
          <Button variant="ghost" className="min-h-9" aria-expanded={listening} onClick={() => setListening((v) => !v)}>
            <Headphones className="size-4" /> {listening ? "Hide player" : "Listen"}
          </Button>
        )}
      </div>
      {listening && (
        <div className="mt-3">
          {url.isLoading ? (
            <p className="text-xs text-muted-foreground">Getting the recording…</p>
          ) : url.isError ? (
            <p role="alert" className="text-xs text-pill-rose-ink">Could not open the recording. Try again in a moment.</p>
          ) : url.data ? (
            <audio controls preload="none" src={url.data} className="w-full" aria-label={`Recording: ${title}`} />
          ) : (
            <p className="text-xs text-muted-foreground">Playback needs the live clinic backend.</p>
          )}
        </div>
      )}
    </li>
  );
}
