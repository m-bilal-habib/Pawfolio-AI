import { ageText, fmtFull, fmtShort, fromISO, diffDays, startOfToday, relativeDay } from './dates';
import type { DataValue } from './store';

// =====================================================================
//  ASK YOUR RECORDS (feature O10)
//  This does NOT guess or give medical advice. It only looks inside the
//  saved records and answers with a source. If nothing matches, it says
//  "not found in the records".
// =====================================================================
export type Cite = { label: string; href: string };
export type RecordsAnswer = { text: string; cites: Cite[]; found: boolean };

export const SUGGESTED_QUESTIONS = [
  'When is the next vaccine due?',
  'What medicines is {pet} on?',
  'When is the next visit?',
  'What happened at the last visit?',
  "What is {pet}'s weight?",
  'Does {pet} have any allergies on record?',
  'Show the lab results',
  'How old is {pet}?',
];

const has = (q: string, words: string[]) => words.some((w) => q.includes(w));

export function answerFromRecords(data: DataValue, petId: string, question: string): RecordsAnswer {
  const q = question.toLowerCase();
  const pet = data.petById(petId);
  if (!pet) return notFound();
  const today = startOfToday();

  // ---- vaccines
  if (has(q, ['vaccin', 'shot', 'rabies', 'booster', 'immuni'])) {
    const vs = data.vaccines.filter((v) => v.petId === petId);
    if (vs.length === 0) return notFound();
    const named = vs.find((v) => q.includes(v.name.toLowerCase().split(' ')[0]));
    if (named && named.nextDueISO) {
      return {
        found: true,
        text: `${pet.name}'s ${named.name} vaccine was given on ${fmtFull(fromISO(named.givenISO))}. The next dose is due ${fmtFull(fromISO(named.nextDueISO))} (${relativeDay(fromISO(named.nextDueISO))}). ${named.source === 'vet' ? 'This is verified by the clinic.' : 'You added this yourself, so it is not verified.'}`,
        cites: [{ label: `Vaccine card · ${named.name}`, href: '/more/vaccines' }],
      };
    }
    const upcoming = vs.filter((v) => v.nextDueISO).sort((a, b) => a.nextDueISO!.localeCompare(b.nextDueISO!));
    const next = upcoming.find((v) => diffDays(fromISO(v.nextDueISO!), today) >= 0) ?? upcoming[0];
    const overdue = upcoming.filter((v) => diffDays(fromISO(v.nextDueISO!), today) < 0);
    let text = `On record, ${pet.name} has ${vs.length} vaccine${vs.length === 1 ? '' : 's'}: ${vs.map((v) => v.name).join(', ')}. `;
    if (next) text += `The next one due is ${next.name} on ${fmtFull(fromISO(next.nextDueISO!))} (${relativeDay(fromISO(next.nextDueISO!))}). `;
    if (overdue.length) text += `Past the due date on record: ${overdue.map((v) => v.name).join(', ')}. Please ask the clinic about these.`;
    return { found: true, text: text.trim(), cites: [{ label: 'Vaccination card', href: '/more/vaccines' }] };
  }

  // ---- medicines
  if (has(q, ['medicin', 'tablet', 'dose', 'drug', 'antibiotic', 'amox', 'prescri', 'pill'])) {
    const doses = data.dosesFor(petId);
    if (doses.length === 0) return notFound();
    const lines = doses.map((d) => `${d.medicine} at ${d.time} (${d.detail})`).join('; ');
    const visit = data.visits.find((v) => v.petId === petId && v.summary?.medicines.length);
    return {
      found: true,
      text: `${pet.name} has these medicines in the records: ${lines}. ${doses.some((d) => d.source === 'vet') ? 'Vet-ordered doses come from the clinic.' : ''}`.trim(),
      cites: [
        { label: 'Today · medicines', href: '/' },
        ...(visit ? [{ label: `Visit summary · ${fmtShort(fromISO(visit.dateISO))}`, href: `/visits/${visit.id}` }] : []),
      ],
    };
  }

  // ---- next visit
  if (has(q, ['next visit', 'next appointment', 'appointment', 'when is the visit', 'upcoming'])) {
    const v = data.nextVisitFor(petId);
    if (!v) return notFound();
    return {
      found: true,
      text: `${pet.name}'s next visit is "${v.reason}" with ${v.vet} on ${fmtFull(fromISO(v.dateISO))} at ${v.time} (${relativeDay(fromISO(v.dateISO))}).${v.token ? ` Your token is ${v.token}.` : ''}`,
      cites: [{ label: 'Visits', href: '/visits' }],
    };
  }

  // ---- last visit
  if (has(q, ['last visit', 'what happened', 'previous visit', 'visit summary', 'last appointment', 'vet say', 'vet said'])) {
    const v = data.visits.filter((x) => x.petId === petId && x.status === 'completed').sort((a, b) => b.dateISO.localeCompare(a.dateISO))[0];
    if (!v?.summary) return notFound();
    return {
      found: true,
      text: `At the visit on ${fmtFull(fromISO(v.dateISO))} (${v.vet}): ${v.summary.headline} ${v.summary.whatHappened.slice(0, 2).join(' ')}`,
      cites: [{ label: `Visit summary · ${fmtShort(fromISO(v.dateISO))}`, href: `/visits/${v.id}` }],
    };
  }

  // ---- warning signs (only what the vet wrote)
  if (has(q, ['warning', 'watch for', 'signs', 'when to call'])) {
    const v = data.visits.filter((x) => x.petId === petId && x.summary?.warningSigns.length).sort((a, b) => b.dateISO.localeCompare(a.dateISO))[0];
    if (!v?.summary) return notFound();
    return {
      found: true,
      text: `After the visit on ${fmtShort(fromISO(v.dateISO))}, ${v.vet} listed these signs to call about: ${v.summary.warningSigns.join('; ')}.`,
      cites: [{ label: `Visit summary · ${fmtShort(fromISO(v.dateISO))}`, href: `/visits/${v.id}` }],
    };
  }

  // ---- weight
  if (has(q, ['weight', 'weigh', 'kg', 'heavy'])) {
    const v = data.visits.filter((x) => x.petId === petId && x.summary?.whatHappened.some((t) => /weigh/i.test(t))).sort((a, b) => b.dateISO.localeCompare(a.dateISO))[0];
    return {
      found: true,
      text: `${pet.name}'s weight on record is ${pet.weightKg} kg${v ? `, last confirmed at the visit on ${fmtShort(fromISO(v.dateISO))}` : ' (entered by you, not verified)'}.`,
      cites: [{ label: `${pet.name}'s profile`, href: `/more/pet/${pet.id}` }, ...(v ? [{ label: `Visit summary · ${fmtShort(fromISO(v.dateISO))}`, href: `/visits/${v.id}` }] : [])],
    };
  }

  // ---- allergies (owner-entered)
  if (has(q, ['allerg'])) {
    if (pet.allergies.length === 0) return { found: true, text: `No allergies are saved for ${pet.name}. This only reflects what you or the clinic added.`, cites: [{ label: `${pet.name}'s profile`, href: `/more/pet/${pet.id}` }] };
    return { found: true, text: `You noted these for ${pet.name}: ${pet.allergies.join(', ')}. This was reported by you and is not verified by the clinic.`, cites: [{ label: `${pet.name}'s profile`, href: `/more/pet/${pet.id}` }] };
  }

  // ---- lab / documents
  if (has(q, ['lab', 'test', 'result', 'report', 'x-ray', 'xray', 'document', 'blood', 'swab'])) {
    const docs = data.documents.filter((d) => d.petId === petId && (has(q, ['lab', 'test', 'result', 'blood', 'swab']) ? d.type === 'lab' || d.type === 'xray' : true));
    if (docs.length === 0) return notFound();
    return {
      found: true,
      text: `Found ${docs.length} record${docs.length === 1 ? '' : 's'} for ${pet.name}: ${docs.map((d) => `${d.title} (${fmtShort(fromISO(d.dateISO))})`).join('; ')}. I can show the originals but I cannot read results as medical advice. Your vet explains what they mean.`,
      cites: docs.slice(0, 3).map((d) => ({ label: d.title, href: `/timeline?doc=${d.id}` })),
    };
  }

  // ---- microchip, age, breed
  if (has(q, ['microchip', 'chip'])) {
    return pet.microchip
      ? { found: true, text: `${pet.name}'s microchip number on record is ${pet.microchip} (entered by you).`, cites: [{ label: `${pet.name}'s profile`, href: `/more/pet/${pet.id}` }] }
      : notFound();
  }
  if (has(q, ['old', 'age', 'birthday', 'born'])) {
    // Only an exact date of birth answers this; an estimate from a spoken age is never given as a fact.
    if (!pet.birthISO || pet.dobIsApprox) return notFound();
    const born = fmtFull(fromISO(pet.birthISO));
    return { found: true, text: `${pet.name} was born on ${born}, so ${pet.name} is ${ageText(pet.birthISO)} old.`, cites: [{ label: `${pet.name}'s profile`, href: `/more/pet/${pet.id}` }] };
  }
  if (has(q, ['breed'])) {
    if (!pet.breed) return notFound();
    return { found: true, text: `${pet.name} is recorded as a ${pet.breed} ${pet.species.toLowerCase()}.`, cites: [{ label: `${pet.name}'s profile`, href: `/more/pet/${pet.id}` }] };
  }

  // ---- fallback: search note and document text
  const words = q.split(/\W+/).filter((w) => w.length > 3);
  if (words.length) {
    const doc = data.documents.find((d) => d.petId === petId && words.some((w) => (d.searchText ?? d.title).toLowerCase().includes(w)));
    if (doc) return { found: true, text: `I found a record that may match: "${doc.title}" from ${fmtShort(fromISO(doc.dateISO))}.`, cites: [{ label: doc.title, href: `/timeline?doc=${doc.id}` }] };
    const note = data.notes.find((n) => n.petId === petId && words.some((w) => n.text.toLowerCase().includes(w)));
    if (note) return { found: true, text: `You wrote this note: "${note.text}".`, cites: [{ label: 'Timeline · notes', href: '/timeline' }] };
  }
  return notFound();
}

function notFound(): RecordsAnswer {
  return {
    found: false,
    text: 'I could not find that in the records. I only answer from what is saved here, and I cannot give medical advice. Please ask your vet through Chat with clinic.',
    cites: [],
  };
}
