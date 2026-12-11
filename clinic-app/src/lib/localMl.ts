import { env } from "./env";

/**
 * Backup scribe engine: the local VoxSOAP service (Whisper ASR + Qwen draft) from ml-serving/.
 * The browser talks to it directly, so it works only on a machine where the service is running.
 * It is slower and less accurate than Gemini, so the app offers it only after every Gemini key has failed.
 */
const base = () => env.localMlUrl.replace(/\/$/, "");

export type LocalLanguage = "auto" | "en" | "ur";

export async function localMlAvailable(): Promise<boolean> {
  try {
    const r = await fetch(`${base()}/health`, { signal: AbortSignal.timeout(2500) });
    return r.ok;
  } catch {
    return false;
  }
}

interface Envelope {
  ok?: boolean;
  text?: string;
  error?: string | number;
  message?: string;
  sections?: { subjective: string; objective_text: string; assessment: string; plan: string };
  draft?: string;
  guard?: { review_hint?: string; facts?: { unsupported_numbers_in_draft?: string[]; unsupported_med_tokens_in_draft?: string[] } };
  status?: string;
  job_id?: string;
  stage_label?: string;
  elapsed_s?: number;
  result?: Envelope;
}

const fail = (e: Envelope, fallback: string) => new Error(e.message || (typeof e.error === "string" ? e.error : "") || fallback);

async function readJson(res: Response): Promise<Envelope> {
  try {
    return (await res.json()) as Envelope;
  } catch {
    return {};
  }
}

/** Whisper transcription of a 16 kHz mono WAV. Takes minutes on CPU. */
export async function localTranscribe(wav: Blob, language: LocalLanguage, signal?: AbortSignal): Promise<string> {
  const form = new FormData();
  form.append("audio", wav, "consultation-16k.wav");
  form.append("language", language);
  const res = await fetch(`${base()}/transcribe`, { method: "POST", body: form, signal });
  const env_ = await readJson(res);
  if (!res.ok || env_.ok === false) throw fail(env_, `Local transcription failed (${res.status})`);
  const text = (env_.text ?? "").trim();
  if (!text) throw new Error("The local model heard no speech in this recording.");
  return text;
}

export interface LocalDraftResult {
  sections?: Envelope["sections"];
  draft?: string;
  reviewHint?: string;
  unsupportedNumbers: string[];
  unsupportedMeds: string[];
}

/** Qwen SOAP draft through the async job API: start, poll every 2 s, return when completed. */
export async function localDraft(
  transcript: string,
  onProgress?: (label: string, elapsedS: number) => void,
  signal?: AbortSignal,
): Promise<LocalDraftResult> {
  const start = await fetch(`${base()}/draft/start`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ transcript, format: "vet_scribenote" }),
    signal,
  });
  const job = await readJson(start);
  if (!job.job_id) throw fail(job, `Local draft could not start (${start.status})`);

  const t0 = Date.now();
  for (;;) {
    if (signal?.aborted) {
      void fetch(`${base()}/draft/cancel/${job.job_id}`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => undefined);
      throw new DOMException("Cancelled", "AbortError");
    }
    await new Promise((r) => setTimeout(r, 2000));
    const snap = await readJson(await fetch(`${base()}/draft/status/${job.job_id}`, { signal }));
    onProgress?.(snap.stage_label ?? snap.status ?? "Working", snap.elapsed_s ?? Math.round((Date.now() - t0) / 1000));
    if (snap.status === "completed" && snap.result) {
      const r = snap.result;
      return {
        sections: r.sections,
        draft: r.draft,
        reviewHint: r.guard?.review_hint,
        unsupportedNumbers: r.guard?.facts?.unsupported_numbers_in_draft ?? [],
        unsupportedMeds: r.guard?.facts?.unsupported_med_tokens_in_draft ?? [],
      };
    }
    if (snap.status === "failed" || snap.status === "cancelled") throw fail(snap, `The local draft ${snap.status}.`);
  }
}
