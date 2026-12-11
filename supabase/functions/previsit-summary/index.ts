// Pre-visit summary for the vet: what changed since the last visit, each point tied to a record.
import { gemini, handle, HttpError, isClinicForPet, json, REMINDER_TYPES, requirePet, requireUser } from "../_shared/mod.ts";

handle(async (req) => {
  const { client } = await requireUser(req);
  const { petId } = (await req.json().catch(() => ({}))) as { petId?: string };
  if (!petId) throw new HttpError(400, "Bad request");
  const pet = await requirePet(client, petId);
  // A summary for the vet: only staff of a clinic the pet is linked to may ask (it also spends AI quota).
  if (!(await isClinicForPet(client, petId))) throw new HttpError(403, "Only the clinic can prepare a pre-visit summary");

  const { data: last } = await client.from("visits").select("created_at").eq("pet_id", petId).eq("status", "done")
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  const since = last?.created_at?.slice(0, 10) ?? "1900-01-01";

  const [{ data: entries }, { data: care }] = await Promise.all([
    client.from("health_entries").select("id, kind, title, detail, occurred_on, due_on, provenance").eq("pet_id", petId)
      .order("occurred_on", { ascending: false }).limit(200),
    client.from("care_items").select("title, dose, active").eq("pet_id", petId).eq("active", true).not("type", "in", REMINDER_TYPES),
  ]);
  const rows = entries ?? [];
  if (!rows.length && !(care ?? []).length && !pet.allergies.length) return json({ points: [] });

  const out = await gemini({
    system: `You prepare a short pre-visit summary for a veterinarian from the records provided.
- Only state facts present in the records. Never diagnose or suggest treatment.
- Prefer what changed since ${since}: new owner-added items, upcoming vaccines, active medicines, allergies.
- At most 6 short points. Each point cites one record id when it comes from a record.`,
    schema: {
      type: "OBJECT",
      properties: {
        points: { type: "ARRAY", items: { type: "OBJECT", properties: { text: { type: "STRING" }, entryId: { type: "STRING" } }, required: ["text"] } },
      },
      required: ["points"],
    },
    parts: [{
      text: `Pet: ${pet.name}. Allergies: ${pet.allergies.join(", ") || "none"}.\nActive: ${(care ?? []).map((c) => `${c.title} ${c.dose ?? ""}`).join("; ") || "none"}\nRecords:\n${
        rows.map((e) => `[${e.id}] ${e.occurred_on} ${e.kind} (${e.provenance}): ${e.title}${e.detail ? ` (${e.detail})` : ""}${e.due_on ? ` due ${e.due_on}` : ""}`).join("\n")
      }`,
    }],
    // deno-lint-ignore no-explicit-any
  }) as any;

  const ids = new Set(rows.map((e) => e.id));
  // deno-lint-ignore no-explicit-any
  const points = (out.points ?? []).slice(0, 6).map((p: any) => ({
    text: String(p.text ?? "").slice(0, 240),
    entryId: ids.has(p.entryId) ? p.entryId : undefined,
  })).filter((p: { text: string }) => p.text);
  return json({ points });
});
