// Shared helpers for Pawfolio Edge Functions (Deno runtime).
import { createClient, type SupabaseClient, type User } from "npm:@supabase/supabase-js@2";
import { geminiKeys, isKeyProblem } from "./keys.ts";

export const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function handle(fn: (req: Request) => Promise<Response>) {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    try {
      return await fn(req);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "Something went wrong" }, 500);
    }
  });
}

/** Client that acts as the caller, so Row Level Security applies to every query. */
export async function requireUser(req: Request): Promise<{ client: SupabaseClient; user: User }> {
  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new HttpError(401, "Sign in first");
  return { client, user: data.user };
}

export function anonClient(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
}

/** The caller must be able to see the pet (RLS decides). */
export async function requirePet(client: SupabaseClient, petId: string) {
  const { data } = await client.from("pets").select("id, name, species, allergies").eq("id", petId).maybeSingle();
  if (!data) throw new HttpError(403, "No access to this pet");
  return data as { id: string; name: string; species: string; allergies: string[] };
}

// deno-lint-ignore no-explicit-any
type Schema = Record<string, any>;

/** One Gemini call returning JSON that matches `schema`. The model name is an env var. */
export async function gemini(opts: {
  system: string;
  parts: unknown[];
  schema: Schema;
}): Promise<unknown> {
  const keys = geminiKeys();
  if (!keys.length) throw new HttpError(503, "AI is not configured");
  const model = Deno.env.get("GEMINI_MODEL") ?? "gemini-2.5-flash";

  // Try each key in turn; move on only for key, quota or Google-side problems.
  let res: Response | null = null;
  for (let i = 0; i < keys.length; i++) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": keys[i] },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: opts.system }] },
        contents: [{ role: "user", parts: opts.parts }],
        generationConfig: { temperature: 0.1, responseMimeType: "application/json", responseSchema: opts.schema },
      }),
    });
    if (r.ok) {
      res = r;
      break;
    }
    const detail = await r.text();
    console.error("gemini", `key#${i + 1}/${keys.length}`, r.status, detail.slice(0, 300));
    if (!isKeyProblem(r.status, detail) || i === keys.length - 1) {
      throw new HttpError(502, "The AI service could not answer. Try again.");
    }
  }
  if (!res) throw new HttpError(502, "The AI service could not answer. Try again.");
  const body = await res.json();
  const text = body?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new HttpError(502, "The AI service returned nothing.");
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(502, "The AI service returned an unreadable answer.");
  }
}

export const CLINICAL = /\b(dose|dosage|how much|how many|diagnos\w*|what (disease|illness)|can i give|should i give|is it safe)\b/i;
