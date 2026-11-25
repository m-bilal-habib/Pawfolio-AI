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
