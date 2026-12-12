import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Cpu } from "lucide-react";
import { useData } from "@/app/providers";
import { Button, Card, fieldClass } from "@/components/kit";
import { localDraft, localMlAvailable, localTranscribe, type LocalDraftResult, type LocalLanguage } from "@/lib/localMl";
import { scribeDraftFromLocal } from "@/shared/localDraft";
import { mmss } from "./Scribe";

type Phase = "idle" | "transcribing" | "drafting";

/**
 * Backup engine, shown only after the main AI failed. Runs the local VoxSOAP models (Whisper + Qwen) on this
 * computer. Slower and less accurate, so every extracted value is flagged and nothing is saved to a record.
 */
export function LocalFallback({ sessionId }: { sessionId: string }) {
  const data = useData();
  const qc = useQueryClient();
  const [language, setLanguage] = useState<LocalLanguage>("auto");
  const [phase, setPhase] = useState<Phase>("idle");
  const [label, setLabel] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const abort = useRef<AbortController | null>(null);

  const { data: available, refetch, isFetching } = useQuery({ queryKey: ["local-ml"], queryFn: localMlAvailable, retry: false });

  useEffect(() => {
    if (phase === "idle") return;
    const t = window.setInterval(() => setSeconds((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [phase]);
  useEffect(() => () => abort.current?.abort(), []);

  const run = async () => {
    setError("");
    setSeconds(0);
    const ctl = new AbortController();
    abort.current = ctl;
    try {
      setPhase("transcribing");
      setLabel("Listening to the recording");
      const wav = await data.getScribeAudio(sessionId);
      const transcript = await localTranscribe(wav, language, ctl.signal);

      setPhase("drafting");
      setLabel("Writing the clinical notes");
      let result: LocalDraftResult | undefined;
      let draftError = "";
      try {
        result = await localDraft(transcript, (l) => setLabel(l), ctl.signal);
      } catch (e) {
        if ((e as Error).name === "AbortError") throw e;
        draftError = (e as Error).message; // keep the transcript even if the SOAP step fails
      }

      const draft = scribeDraftFromLocal({
        transcript,
        sections: result?.sections,
        reviewHint: result?.reviewHint,
        unsupportedNumbers: result?.unsupportedNumbers,
        unsupportedMeds: result?.unsupportedMeds,
      });
      if (draftError) draft.missing_or_unclear_fields.unshift(`The local clinical notes could not be written (${draftError}). Only the transcript is available.`);
      await data.setScribeDraft(sessionId, draft);
      await qc.invalidateQueries({ queryKey: ["scribe", sessionId] });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      setPhase("idle");
      abort.current = null;
    }
  };

  const busy = phase !== "idle";

  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2">
        <Cpu className="size-4 text-sage-deep" aria-hidden />
        <h2 className="font-semibold">Use the local backup model</h2>
      </div>
      <p className="text-sm text-muted-foreground">
        Runs on this computer with your own trained models. It is slower and less accurate than the main AI, so every value it finds is marked "Please check".
      </p>

      {busy ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">
            {label}… <span className="tabular-nums text-muted-foreground">{mmss(seconds)}</span>
          </p>
          <p className="text-xs text-muted-foreground">A long consultation can take several minutes. Keep this page open.</p>
          <Button variant="soft" onClick={() => abort.current?.abort()}>
            Cancel
          </Button>
        </div>
      ) : available ? (
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Spoken language" value={language} onChange={(e) => setLanguage(e.target.value as LocalLanguage)} className={`${fieldClass} w-auto`}>
            <option value="auto">Language: detect</option>
            <option value="en">English</option>
            <option value="ur">Urdu</option>
          </select>
          <Button onClick={() => void run()}>Write notes with the local model</Button>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-sm">The local model is not running on this computer.</p>
          <p className="text-xs text-muted-foreground">Start it with start-voxsoap-local.bat, wait for it to load, then check again.</p>
          <Button variant="soft" loading={isFetching} onClick={() => void refetch()}>
            Check again
          </Button>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </Card>
  );
}
