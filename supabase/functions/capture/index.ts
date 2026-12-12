// Smart Capture: one multimodal Gemini call turns a photo, PDF or voice note into an editable draft.
// The AI only drafts. Nothing is saved here; a person reviews and saves in the app.
import { gemini, handle, HttpError, json, requirePet, requireUser } from "../_shared/mod.ts";

const MIME = new Set([
  "image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf",
  "audio/webm", "audio/wav", "audio/mpeg", "audio/mp4", "audio/ogg",
]);
const MAX_BASE64 = 9_000_000; // about 6.7 MB of file

const RULES = `You read veterinary paperwork or a spoken consultation and fill a form.
Rules:
- Copy values exactly as written or said. Do not guess, correct or add anything.
- If a value is missing or unreadable, leave it out and add its field name to unreadFields.
- Never suggest a diagnosis, a dose, or treatment advice.
- Frequency only if explicit, as one of: OD, BD, TDS, QID, SOS, until_finished.
- Dates are ISO (YYYY-MM-DD). If the year is not written, leave the date out.
- If nextVisitOn is filled, do not repeat that date or interval in homeCare: it is shown once, in its own section.
- Slips may be handwritten and mix English and Urdu.`;

const str = { type: "STRING" };
const strList = { type: "ARRAY", items: str };

const visitSchema = {
  type: "OBJECT",
  properties: {
    whatHappened: str,
    homeCare: strList,
    medicines: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { name: str, dose: str, frequency: str, durationDays: { type: "INTEGER" } },
        required: ["name"],
      },
    },
    vaccines: { type: "ARRAY", items: { type: "OBJECT", properties: { name: str, dueOn: str }, required: ["name"] } },
    weightKg: { type: "NUMBER" },
    nextVisitOn: str,
    unreadFields: strList,
  },
  required: ["whatHappened", "medicines", "vaccines", "homeCare", "unreadFields"],
};

const recordsSchema = {
  type: "OBJECT",
  properties: {
    entries: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { kind: str, title: str, occurredOn: str, dueOn: str, detail: str, unreadFields: strList },
        required: ["kind", "title", "unreadFields"],
      },
    },
  },
  required: ["entries"],
};

const FREQ = new Set(["OD", "BD", "TDS", "QID", "SOS", "until_finished"]);
const KIND = new Set(["visit", "medicine", "vaccine", "document"]);
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const date = (v: unknown) => (typeof v === "string" && ISO.test(v) ? v : undefined);
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

handle(async (req) => {
  const { client } = await requireUser(req);
  const body = await req.json().catch(() => null);
  const { petId, mode, mime, dataBase64 } = body ?? {};
  if (!petId || !["visit", "records"].includes(mode)) throw new HttpError(400, "Bad request");
  if (!MIME.has(mime)) throw new HttpError(415, "That file type is not supported");
  if (typeof dataBase64 !== "string" || dataBase64.length > MAX_BASE64) throw new HttpError(413, "File is too large");
  await requirePet(client, petId);

  const out = await gemini({
    system: RULES,
    schema: mode === "visit" ? visitSchema : recordsSchema,
    parts: [
      { text: mode === "visit" ? "Fill the visit form from this." : "List each record in this document." },
      { inlineData: { mimeType: mime, data: dataBase64 } },
    ],
    // deno-lint-ignore no-explicit-any
  }) as any;

  if (mode === "visit") {
    return json({
      draft: {
        whatHappened: text(out.whatHappened) ?? "",
        homeCare: (out.homeCare ?? []).map(text).filter(Boolean),
        medicines: (out.medicines ?? [])
          // deno-lint-ignore no-explicit-any
          .map((m: any) => ({
            name: text(m.name) ?? "",
            dose: text(m.dose),
            frequency: FREQ.has(m.frequency) ? m.frequency : undefined,
            durationDays: Number.isInteger(m.durationDays) && m.durationDays > 0 ? m.durationDays : undefined,
          }))
          .filter((m: { name: string }) => m.name),
        vaccines: (out.vaccines ?? [])
          // deno-lint-ignore no-explicit-any
          .map((v: any) => ({ name: text(v.name) ?? "", dueOn: date(v.dueOn) }))
          .filter((v: { name: string }) => v.name),
        weightKg: typeof out.weightKg === "number" && out.weightKg > 0 ? out.weightKg : undefined,
        nextVisitOn: date(out.nextVisitOn),
      },
      unreadFields: out.unreadFields ?? [],
    });
  }

  return json({
    entries: (out.entries ?? [])
      // deno-lint-ignore no-explicit-any
      .filter((e: any) => text(e.title))
      // deno-lint-ignore no-explicit-any
      .map((e: any) => ({
        kind: KIND.has(e.kind) ? e.kind : "document",
        title: text(e.title),
        occurredOn: date(e.occurredOn),
        dueOn: date(e.dueOn),
        fields: text(e.detail) ? { detail: text(e.detail) } : {},
        unreadFields: e.unreadFields ?? [],
      })),
  });
});
