// Gemini key pool. Set GEMINI_API_KEYS="key1,key2,key3" (comma or newline separated).
// GEMINI_API_KEY (single) is still honoured and tried last. Keys never appear in logs or responses.

export function geminiKeys(): string[] {
  const raw = [Deno.env.get("GEMINI_API_KEYS") ?? "", Deno.env.get("GEMINI_API_KEY") ?? ""].join(",");
  const clean = raw
    .split(/[,\n\r;]+/)
    .map((k) => k.trim().replace(/^["']|["']$/g, ""))
    .filter((k) => k.length > 0);
  return [...new Set(clean)];
}

/** A failure that another key may fix: bad/expired key, quota or rate limit, or a Google-side error. */
export function isKeyProblem(status: number, detail: string): boolean {
  if (status === 401 || status === 403 || status === 429) return true;
  if (status >= 500) return true;
  return status === 400 && /api key|API_KEY|expired|invalid.*key|billing|quota/i.test(detail);
}

export class GeminiError extends Error {
  constructor(public status: number, message: string, public detail = "") {
    super(message);
  }
}

/**
 * Model priority, in this order: 3.8 Flash first; when its quota is used up, 3.6 Flash; then 4 Hydrogen as the last resort.
 * GEMINI_MODEL / GEMINI_MODELS (comma separated) only ADD models after these, so an old secret can never change the order.
 * Google retires names, so a name that stops working falls through to the next one (and finally to model discovery).
 */
export const MODEL_PRIORITY = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-4-hydrogen"];

export function geminiModels(): string[] {
  const extra = [Deno.env.get("GEMINI_MODELS") ?? "", Deno.env.get("GEMINI_MODEL") ?? ""]
    .join(",")
    .split(/[,\n\r;]+/)
    .map((m) => m.trim().replace(/^models\//, ""))
    .filter(Boolean);
  return [...new Set([...MODEL_PRIORITY, ...extra])];
}

/** The model name itself is the problem (retired, unknown, or not available to this account). */
export function isModelProblem(status: number, detail: string): boolean {
  return status === 404 || (status === 400 && /model/i.test(detail) && /not (found|supported|available)|no longer available|unsupported/i.test(detail));
}

/**
 * Ask Google which models THIS key can use, newest flash first. Used only after the configured names all failed,
 * so a retired model name never needs a code change.
 */
export async function discoverModels(key: string, exclude: string[] = []): Promise<string[]> {
  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": key } });
    if (!res.ok) return [];
    const body = await res.json();
    // deno-lint-ignore no-explicit-any
    const names: string[] = (body.models ?? [])
      // deno-lint-ignore no-explicit-any
      .filter((m: any) => (m.supportedGenerationMethods ?? []).includes("generateContent"))
      // deno-lint-ignore no-explicit-any
      .map((m: any) => String(m.name).replace(/^models\//, ""))
      .filter((n: string) => n.startsWith("gemini") && !/embed|tts|image|live|native-audio|robotics|computer-use|vision|exp\b/i.test(n) && !exclude.includes(n));
    const version = (n: string) => Number(n.match(/(\d+(?:\.\d+)?)/)?.[1] ?? 0);
    const score = (n: string) => (n.includes("flash") ? 1000 : 0) - (n.includes("lite") ? 200 : 0) + (n.includes("preview") ? -50 : 0) + version(n) * 10;
    return names.sort((a, b) => score(b) - score(a)).slice(0, 4);
  } catch {
    return [];
  }
}
