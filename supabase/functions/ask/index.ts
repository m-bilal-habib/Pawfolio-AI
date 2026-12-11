// Ask Pawfolio: cited Q&A over one pet's own records. Diagnosis and dosing questions are refused in code.
import { CLINICAL, gemini, handle, HttpError, isClinicForPet, json, REMINDER_TYPES, requirePet, requireUser } from "../_shared/mod.ts";

handle(async (req) => {
  const { client } = await requireUser(req);
  const { petId, question } = (await req.json().catch(() => ({}))) as { petId?: string; question?: string };
  if (!petId || !question?.trim() || question.length > 500) throw new HttpError(400, "Bad request");
  const pet = await requirePet(client, petId);

  if (CLINICAL.test(question)) {
    return json({ text: "I can't advise on diagnosis or doses. Please ask your clinic.", citations: [], refused: "clinical_advice" });
  }

  // Owners only get records a vet has checked (unverified clinic drafts are never presented as facts to them);
  // clinic staff also see drafts, labelled as such. Reminders (vaccine due / follow-up) are not medicines.
  const clinic = await isClinicForPet(client, petId);
  let entryQ = client.from("health_entries").select("id, kind, title, detail, occurred_on, due_on, provenance").eq("pet_id", petId)
    .order("occurred_on", { ascending: false }).limit(300);
  let careQ = client.from("care_items").select("id, title, dose, instructions, active, provenance").eq("pet_id", petId).eq("active", true)
    .not("type", "in", REMINDER_TYPES);
  if (!clinic) {
    entryQ = entryQ.neq("provenance", "clinic_draft");
    careQ = careQ.neq("provenance", "clinic_draft");
  }
  const [{ data: entries }, { data: care }] = await Promise.all([entryQ, careQ]);
  const rows = entries ?? [];
  const lines = rows.map((e) =>
    `[${e.id}] ${e.occurred_on} ${e.kind}${e.provenance === "clinic_draft" ? " (draft, not yet checked by a vet)" : ""}: ${e.title}${e.detail ? ` (${e.detail})` : ""}${e.due_on ? ` next due ${e.due_on}` : ""}`
  );
  const meds = (care ?? []).map((c) =>
    `Active${c.provenance === "clinic_draft" ? " (draft)" : ""}: ${c.title}${c.dose ? ` ${c.dose}` : ""}${c.instructions ? `, ${c.instructions}` : ""}`
  );

  const out = await gemini({
    system: `You answer questions about one pet, using only the records provided.
- If the records do not contain the answer, say you could not find it. Never guess.
- Never give a diagnosis, a dose, or treatment advice.
- Keep the answer to one or two plain sentences.
- Cite the record ids you used in citations.`,
    schema: {
      type: "OBJECT",
      properties: { text: { type: "STRING" }, citations: { type: "ARRAY", items: { type: "STRING" } } },
      required: ["text", "citations"],
    },
    parts: [{ text: `Pet: ${pet.name} (${pet.species}). Allergies: ${pet.allergies.join(", ") || "none recorded"}.\n\nRecords:\n${lines.join("\n")}\n${meds.join("\n")}\n\nQuestion: ${question}` }],
    // deno-lint-ignore no-explicit-any
  }) as any;

  const byId = new Map(rows.map((e) => [e.id, e]));
  const citations = [...new Set<string>(out.citations ?? [])]
    .filter((id) => byId.has(id))
    .map((id) => ({ entryId: id, label: `${byId.get(id)!.title}, ${byId.get(id)!.occurred_on}` }));
  return json({ text: String(out.text ?? "").slice(0, 600), citations });
});
