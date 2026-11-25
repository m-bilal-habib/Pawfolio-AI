// File: d:\Pawfolio AI\src\lib\vox-soap\vox-soap.catalog.ts
import {
  PatientDirectoryEntry,
  PatientSnapshotContext,
  StaffSessionContext,
  VoxSoapAuditEvent,
  VoxSoapVisitRecord,
} from './vox-soap.types';

export interface ReviewedDrugEntry {
  canonicalName: string;
  aliases: string[];
  activeIngredientClass: string;
  defaultRoute: string;
  allergyClasses?: string[];
  containsAnimalProtein?: boolean;
}

export const CLINIC_REVIEWED_DRUG_CATALOG: ReviewedDrugEntry[] = [
  {
    canonicalName: 'Posatex Otic Suspension',
    aliases: ['Posatex', 'Posatex ear drops', 'Posatex drops', 'Orbifloxacin Mometasone Posaconazole'],
    activeIngredientClass: 'Orbifloxacin / Mometasone / Posaconazole',
    defaultRoute: 'otic (ear)',
    allergyClasses: ['fluoroquinolone', 'steroid'],
  },
  {
    canonicalName: 'Epi-Otic Advanced Ear Cleaner',
    aliases: ['Epi-Otic', 'EpiOtic', 'daily ear cleaner', 'medicated ear cleaner'],
    activeIngredientClass: 'Salicylic Acid Otic Cleanser',
    defaultRoute: 'otic (ear)',
    allergyClasses: ['salicylate'],
  },
  {
    canonicalName: 'Apoquel 16mg Chewable',
    aliases: ['Apoquel', 'Apoquel 16mg', 'Apoquel 16 mg', 'Oclacitinib'],
    activeIngredientClass: 'JAK Inhibitor',
    defaultRoute: 'oral',
    allergyClasses: ['jak inhibitor'],
    containsAnimalProtein: true,
  },
  {
    canonicalName: 'Clavamox Drops / Tablets',
    aliases: ['Clavamox', 'Amoxicillin-Clavulanate', 'Amoxicillin Clavulanate', 'Augmentin'],
    activeIngredientClass: 'Penicillin / Beta-Lactam',
    defaultRoute: 'oral',
    allergyClasses: ['penicillin', 'beta-lactam', 'amoxicillin'],
  },
  {
    canonicalName: 'Metacam Oral Suspension',
    aliases: ['Metacam', 'Meloxicam'],
    activeIngredientClass: 'NSAIDs / Meloxicam',
    defaultRoute: 'oral',
    allergyClasses: ['nsaid', 'nsaids', 'meloxicam'],
  },
  {
    canonicalName: 'Simplicef (Cefpodoxime Proxetil)',
    aliases: ['Simplicef', 'Cefpodoxime', 'Cefpodoxime Proxetil'],
    activeIngredientClass: 'Cephalosporin / Beta-Lactam Cross-Reactive',
    defaultRoute: 'oral',
    allergyClasses: ['cephalosporin', 'beta-lactam'],
  },
  {
    canonicalName: 'Terramycin Ophthalmic Ointment',
    aliases: ['Terramycin', 'Terramycin eye ointment', 'Oxytetracycline'],
    activeIngredientClass: 'Tetracycline Ophthalmic',
    defaultRoute: 'ophthalmic',
    allergyClasses: ['tetracycline'],
  },
  {
    canonicalName: 'Rimadyl (Carprofen)',
    aliases: ['Rimadyl', 'Carprofen', 'Carprofen chewable'],
    activeIngredientClass: 'NSAIDs / Carprofen',
    defaultRoute: 'oral',
    allergyClasses: ['nsaid', 'nsaids', 'carprofen'],
    containsAnimalProtein: true,
  },
  {
    canonicalName: 'Gabapentin',
    aliases: ['Gabapentin', 'Neurontin'],
    activeIngredientClass: 'Gabapentinoid Analgesic',
    defaultRoute: 'oral',
    allergyClasses: ['gabapentin'],
  },
  {
    canonicalName: 'Semintra Oral Solution',
    aliases: ['Semintra', 'Telmisartan'],
    activeIngredientClass: 'Angiotensin Receptor Blocker',
    defaultRoute: 'oral',
    allergyClasses: ['arb', 'telmisartan'],
  },
  {
    canonicalName: 'Revolution Plus',
    aliases: ['Revolution Plus', 'Revolution', 'Selamectin', 'Sarolaner'],
    activeIngredientClass: 'Isoxazoline / Avermectin Parasiticide',
    defaultRoute: 'topical',
    allergyClasses: ['isoxazoline', 'selamectin'],
  },
  {
    canonicalName: 'Cerenia (Maropitant)',
    aliases: ['Cerenia', 'Maropitant', 'Maropitant citrate'],
    activeIngredientClass: 'NK-1 Receptor Antagonist Antiemetic',
    defaultRoute: 'oral / subcutaneous',
    allergyClasses: ['maropitant'],
  },
  {
    canonicalName: 'Metronidazole',
    aliases: ['Metronidazole', 'Flagyl'],
    activeIngredientClass: 'Nitroimidazole Antibiotic',
    defaultRoute: 'oral',
    allergyClasses: ['metronidazole', 'nitroimidazole'],
  },
  {
    canonicalName: 'FortiFlora Probiotic',
    aliases: ['FortiFlora', 'Purina FortiFlora', 'Fortiflora probiotic'],
    activeIngredientClass: 'Probiotic Supplement',
    defaultRoute: 'oral (top-dressed)',
    allergyClasses: [],
    containsAnimalProtein: true,
  },
  {
    canonicalName: 'Sulfadimethoxine (Albon)',
    aliases: ['Sulfadimethoxine', 'Albon', 'TMS', 'Trimethoprim-Sulfa', 'Sulfa'],
    activeIngredientClass: 'Sulfonamides',
    defaultRoute: 'oral',
    allergyClasses: ['sulfonamide', 'sulfonamides', 'sulfa'],
  },
];

export const CLINIC_APPROVED_VACCINES = [
  'DHPP',
  'Rabies',
  'Bordetella',
  'Leptospirosis',
  'FVRCP',
];

const PET_NAME_STOPWORDS = new Set([
  'today',
  'well',
  'good',
  'hello',
  'hi',
  'hey',
  'sorry',
  'please',
  'thank',
  'thanks',
  'actually',
  'since',
  'yesterday',
  'morning',
  'evening',
  'afternoon',
  'owner',
  'clinic',
  'vet',
  'doctor',
  'dr',
  'patient',
  'pet',
  'dog',
  'puppy',
  'cat',
  'kitten',
  'rabbit',
  'bird',
  'parrot',
  'subjective',
  'objective',
  'assessment',
  'plan',
  'none',
  'unknown',
  'normal',
  'not',
  'auto',
  'here',
  'there',
  'this',
  'that',
  'they',
  'them',
  'he',
  'she',
  'it',
  'we',
  'you',
  'i',
  'my',
  'our',
  'your',
  'his',
  'her',
  'the',
  'a',
  'an',
  'okay',
  'ok',
  'yes',
  'no',
]);

/**
 * Deterministically infer patient species from transcript/note terminology.
 * Supports canine, feline, and explicit other/exotic species cleanly.
 */
export function inferSpeciesFromText(text: string): PatientSnapshotContext['species'] {
  const low = (text || '').toLowerCase();
  if (!low) return 'other';
  const felineHits = (
    low.match(/\b(cat|cats|kitten|kitty|feline|fvrcp|felv|fiv|tabby|siamese|persian|billi)\b/g) ?? []
  ).length;
  const canineHits = (
    low.match(
      /\b(dog|dogs|puppy|pup|canine|dhpp|da2pp|dapp|leptospirosis|bordetella|labrador|retriever|poodle|beagle|shepherd|terrier|spaniel|husky|kutta)\b/g
    ) ?? []
  ).length;
  const otherHits = (
    low.match(
      /\b(rabbit|bunny|avian|bird|parrot|cockatiel|parakeet|budgie|hamster|guinea pig|ferret|reptile|turtle|tortoise|snake|lizard|iguana|horse|equine|pony|goat|sheep|exotic)\b/g
    ) ?? []
  ).length;
  if (felineHits > canineHits && felineHits >= otherHits) return 'feline';
  if (canineHits > felineHits && canineHits >= otherHits) return 'canine';
  return 'other';
}

/**
 * Extracts grounded pet name and species from consultation text without inventing
 * unspoken names. Returns null for petName when none is clearly introduced.
 */
export function extractPetIdentityFromText(text: string): {
  petName: string | null;
  species: PatientSnapshotContext['species'];
} {
  const source = (text || '').trim();
  const species = inferSpeciesFromText(source);
  if (!source) return { petName: null, species };

  const patterns: RegExp[] = [
    /\b(?:patient(?:\s+name)?|pet(?:\s+name)?)\s*(?:is|:)\s*([A-Z][a-zA-Z0-9'-]{1,24})\b/,
    /\b(?:how is|how's|bringing in|here with|see|check on|examining|meet)\s+([A-Z][a-zA-Z0-9'-]{1,24})\s+(?:doing|today|this|for|now|who|is|has|weighs)\b/,
    /\b(?:my|our|their)\s+(?:dog|puppy|cat|kitten|pet|rabbit|bunny|bird|parrot|horse|ferret|turtle|lizard|hamster)\s+(?:named|called)\s+([A-Z][a-zA-Z0-9'-]{1,24})\b/i,
    /\b(?:my|our)\s+(?:dog|puppy|cat|kitten|rabbit|bunny|bird|parrot)\s+([A-Z][a-zA-Z0-9'-]{1,24})\b/,
    /\b(?:named|called)\s+([A-Z][a-zA-Z0-9'-]{1,24})\b/,
    /\b([A-Z][a-z]{1,20})\s+(?:has been|is a\s+\d|weighs|presented with|came in)\b/,
  ];

  for (const re of patterns) {
    const match = source.match(re);
    const candidate = match?.[1]?.trim();
    if (!candidate) continue;
    if (PET_NAME_STOPWORDS.has(candidate.toLowerCase())) continue;
    return { petName: candidate, species };
  }

  return { petName: null, species };
}

function parseAgeYears(ageMentioned: string | null | undefined): number {
  const match = (ageMentioned ?? '').match(/(\d+(?:\.\d+)?)\s*(year|yr|month|mon|week|wk)/i);
  if (!match) return 0;
  const val = Number(match[1]);
  if (!Number.isFinite(val) || val < 0) return 0;
  if (/month|mon/i.test(match[2])) return Number((val / 12).toFixed(2));
  if (/week|wk/i.test(match[2])) return Number((val / 52).toFixed(2));
  return val;
}

const MOCK_PATIENT_SNAPSHOTS: Record<string, PatientSnapshotContext> = {
  buddy: {
    petId: 'buddy',
    petName: 'Buddy',
    species: 'canine',
    ageYears: 4,
    lastRecordedWeightKg: 28.4,
    knownAllergies: ['Penicillin'],
    activeMedications: ['Amoxicillin 500 mg', 'Ear drops'],
  },
  milo: {
    petId: 'milo',
    petName: 'Milo',
    species: 'feline',
    ageYears: 2,
    lastRecordedWeightKg: 4.6,
    knownAllergies: [],
    activeMedications: [],
  },
  luna: {
    petId: 'luna',
    petName: 'Luna',
    species: 'feline',
    ageYears: 6,
    lastRecordedWeightKg: 3.9,
    knownAllergies: [],
    activeMedications: ['Methimazole 2.5 mg'],
  },
  coco: {
    petId: 'coco',
    petName: 'Coco',
    species: 'canine',
    ageYears: 7,
    lastRecordedWeightKg: 12.1,
    knownAllergies: ['Chicken protein'],
    activeMedications: ['Joint supplement'],
  },
};

class VoxSoapMemoryStore {
  private visits = new Map<string, VoxSoapVisitRecord>();
  private auditTrail: VoxSoapAuditEvent[] = [];
  private idempotencyCache = new Map<string, string>();
  /**
   * Dynamic patient directory: VoxSOAP conversations can AUTO-GENERATE a
   * patient profile when the spoken pet name matches nothing on the roster
   * (grounded strictly in what was said — FR-27/28). The roster patients
   * (MOCK_PATIENT_SNAPSHOTS) always take precedence when ids collide.
   */
  private patients = new Map<string, PatientDirectoryEntry>();

  public getPatientSnapshot(petId: string): PatientSnapshotContext {
    return (
      this.patients.get(petId) ??
      MOCK_PATIENT_SNAPSHOTS[petId] ?? {
        petId,
        petName: petId === 'auto' ? 'Auto-Detected Patient' : 'New Patient',
        species: 'other',
        ageYears: 0,
        lastRecordedWeightKg: null,
        knownAllergies: [],
        activeMedications: [],
      }
    );
  }

  /**
   * Resolves an explicit roster/custom patient OR matches/auto-creates a
   * grounded patient profile from spoken consultation text for ANY pet name
   * and ANY species ('canine' | 'feline' | 'other').
   */
  public resolveOrCreatePatient(params: {
    petId: string;
    spokenName?: string | null;
    speciesHint?: PatientSnapshotContext['species'] | null;
    ageMentioned?: string | null;
    weightKg?: number | null;
    transcript?: string | null;
    staff?: StaffSessionContext;
    visitId?: string | null;
  }): { snapshot: PatientSnapshotContext; mode: 'explicit' | 'matched' | 'created' | 'unresolved' } {
    const requestedId = (params.petId || '').trim() || 'auto';
    if (requestedId !== 'auto' && this.hasPatient(requestedId)) {
      return { snapshot: this.getPatientSnapshot(requestedId), mode: 'explicit' };
    }

    const combinedText = params.transcript ?? '';
    const inferred = extractPetIdentityFromText(combinedText);
    const effectiveName = (params.spokenName ?? '').trim() || inferred.petName || '';
    const effectiveSpecies =
      params.speciesHint && (params.speciesHint === 'canine' || params.speciesHint === 'feline' || params.speciesHint === 'other')
        ? params.speciesHint
        : inferred.species;

    if (effectiveName) {
      const matched = this.findPatientByName(effectiveName);
      if (matched) {
        return { snapshot: matched, mode: 'matched' };
      }

      const slug = effectiveName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 20) || 'patient';
      const created = this.upsertPatient({
        petId:
          requestedId !== 'auto' && !this.hasPatient(requestedId)
            ? requestedId
            : `pet-${slug}-${Date.now().toString(36).slice(-4)}`,
        petName: effectiveName,
        species: effectiveSpecies,
        ageYears: parseAgeYears(params.ageMentioned),
        lastRecordedWeightKg: params.weightKg ?? null,
        knownAllergies: [],
        activeMedications: [],
      });

      if (params.staff) {
        this.recordAudit({
          clinicId: params.staff.clinicId,
          actorId: params.staff.userId,
          actorRole: params.staff.role,
          petId: created.petId,
          visitId: params.visitId ?? 'pending-visit',
          action: 'PATIENT_PROFILE_AUTO_CREATED',
          previousState: null,
          newState: 'Draft',
          metadata: {
            petName: created.petName,
            species: created.species,
            ageYears: created.ageYears,
            lastRecordedWeightKg: created.lastRecordedWeightKg,
            groundedOn:
              'conversation transcript only (FR-27/28) — unspoken profile fields stay empty',
          },
        });
      }
      return { snapshot: created, mode: 'created' };
    }

    return {
      snapshot: this.getPatientSnapshot(requestedId),
      mode: 'unresolved',
    };
  }

  /** True when the id belongs to a known roster or generated patient. */
  public hasPatient(petId: string): boolean {
    return !!MOCK_PATIENT_SNAPSHOTS[petId] || this.patients.has(petId);
  }

  /** Case-insensitive pet-name lookup across roster + generated profiles. */
  public findPatientByName(petName: string): PatientSnapshotContext | null {
    const target = petName.trim().toLowerCase();
    if (!target) return null;
    const rosterHit = Object.values(MOCK_PATIENT_SNAPSHOTS).find(
      (p) => p.petName.toLowerCase() === target
    );
    if (rosterHit) return rosterHit;
    for (const entry of this.patients.values()) {
      if (entry.petName.trim().toLowerCase() === target) return entry;
    }
    return null;
  }

  /** Single source of truth for auto-generated patient profiles. */
  public upsertPatient(
    profile: Omit<PatientDirectoryEntry, 'createdAtIso'> & { createdAtIso?: string }
  ): PatientDirectoryEntry {
    const entry: PatientDirectoryEntry = {
      ...profile,
      createdAtIso: profile.createdAtIso ?? new Date().toISOString(),
    };
    this.patients.set(entry.petId, entry);
    return entry;
  }

  /** Roster (curated) + dynamically generated patients, newest profiles last. */
  public listPatients(): PatientDirectoryEntry[] {
    const roster = Object.values(MOCK_PATIENT_SNAPSHOTS).map((p) => ({
      ...p,
      createdAtIso: 'roster',
    }));
    return [...roster, ...Array.from(this.patients.values())];
  }

  public saveVisit(record: VoxSoapVisitRecord): VoxSoapVisitRecord {
    this.visits.set(record.visitId, record);
    return record;
  }

  public getVisit(visitId: string): VoxSoapVisitRecord | undefined {
    return this.visits.get(visitId);
  }

  public getVisitsByPet(petId: string): VoxSoapVisitRecord[] {
    return Array.from(this.visits.values()).filter((v) => v.petId === petId);
  }

  public listAllVisits(): VoxSoapVisitRecord[] {
    return Array.from(this.visits.values());
  }

  public recordAudit(event: Omit<VoxSoapAuditEvent, 'auditId' | 'timestamp'>): VoxSoapAuditEvent {
    const fullEvent: VoxSoapAuditEvent = {
      ...event,
      auditId: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
    };
    this.auditTrail.push(fullEvent);
    return fullEvent;
  }

  public getAuditTrail(visitId?: string): VoxSoapAuditEvent[] {
    if (!visitId) return [...this.auditTrail];
    return this.auditTrail.filter((a) => a.visitId === visitId);
  }

  public getIdempotentVisitId(key: string): string | undefined {
    return this.idempotencyCache.get(key);
  }

  public setIdempotentVisitId(key: string, visitId: string): void {
    this.idempotencyCache.set(key, visitId);
  }
}

const globalForVoxSoap = globalThis as unknown as {
  voxSoapStore?: VoxSoapMemoryStore;
};

export const voxSoapStore =
  globalForVoxSoap.voxSoapStore ?? new VoxSoapMemoryStore();

if (process.env.NODE_ENV !== 'production') {
  globalForVoxSoap.voxSoapStore = voxSoapStore;
}
