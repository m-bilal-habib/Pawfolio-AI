// File: d:\Pawfolio AI\src\app\api\clinic\vox-soap\patients\route.ts
import { NextRequest, NextResponse } from 'next/server';
import { voxSoapStore } from '@/features/voxsoap/lib/vox-soap.catalog';
import type { PatientSnapshotContext } from '@/features/voxsoap/lib/vox-soap.types';
import { extractStaffSession } from '@/features/voxsoap/lib/vox-soap.workflow';

const ALLOWED_SPECIES = new Set<PatientSnapshotContext['species']>([
  'canine',
  'feline',
  'other',
]);

/** Lists curated clinic roster + dynamically created VoxSOAP patients. */
export async function GET() {
  return NextResponse.json({ patients: voxSoapStore.listPatients() }, { status: 200 });
}

/**
 * Registers or resolves a patient profile with any pet name and any species
 * (canine, feline, or other/exotic) directly from the VoxSOAP workspace.
 * Enforces FR-6 receptionist restriction.
 */
export async function POST(req: NextRequest) {
  try {
    const staff = extractStaffSession(req);
    if (staff.role === 'receptionist') {
      return NextResponse.json(
        { error: 'Forbidden (FR-6): Receptionists cannot create clinical patient records here.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      petName?: unknown;
      species?: unknown;
      ageYears?: unknown;
      lastRecordedWeightKg?: unknown;
      knownAllergies?: unknown;
    };

    const petName = typeof body.petName === 'string' ? body.petName.trim() : '';
    if (!petName || petName.length < 1) {
      return NextResponse.json({ error: 'Patient name is required.' }, { status: 400 });
    }

    const rawSpecies =
      typeof body.species === 'string' ? body.species.trim().toLowerCase() : 'other';
    const species: PatientSnapshotContext['species'] = ALLOWED_SPECIES.has(
      rawSpecies as PatientSnapshotContext['species']
    )
      ? (rawSpecies as PatientSnapshotContext['species'])
      : 'other';

    const existing = voxSoapStore.findPatientByName(petName);
    if (existing) {
      return NextResponse.json(
        { patient: existing, patients: voxSoapStore.listPatients(), existed: true },
        { status: 200 }
      );
    }

    const parsedAge =
      typeof body.ageYears === 'number' && Number.isFinite(body.ageYears) && body.ageYears >= 0
        ? body.ageYears
        : typeof body.ageYears === 'string' && body.ageYears.trim()
        ? Math.max(0, Number(body.ageYears) || 0)
        : 0;

    const parsedWeight =
      typeof body.lastRecordedWeightKg === 'number' &&
      Number.isFinite(body.lastRecordedWeightKg) &&
      body.lastRecordedWeightKg > 0
        ? body.lastRecordedWeightKg
        : typeof body.lastRecordedWeightKg === 'string' &&
          Number(body.lastRecordedWeightKg) > 0
        ? Number(body.lastRecordedWeightKg)
        : null;

    const allergies = Array.isArray(body.knownAllergies)
      ? body.knownAllergies.map((a) => String(a).trim()).filter(Boolean)
      : typeof body.knownAllergies === 'string'
      ? body.knownAllergies
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean)
      : [];

    const slug =
      petName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 20) || 'patient';

    const created = voxSoapStore.upsertPatient({
      petId: `pet-${slug}-${Date.now().toString(36).slice(-4)}`,
      petName,
      species,
      ageYears: parsedAge,
      lastRecordedWeightKg: parsedWeight,
      knownAllergies: allergies,
      activeMedications: [],
    });

    voxSoapStore.recordAudit({
      clinicId: staff.clinicId,
      actorId: staff.userId,
      actorRole: staff.role,
      petId: created.petId,
      visitId: 'patient-directory',
      action: 'PATIENT_PROFILE_AUTO_CREATED',
      previousState: null,
      newState: 'Draft',
      metadata: {
        petName: created.petName,
        species: created.species,
        ageYears: created.ageYears,
        lastRecordedWeightKg: created.lastRecordedWeightKg,
        knownAllergies: created.knownAllergies,
        source: 'clinician_quick_create',
      },
    });

    return NextResponse.json(
      { patient: created, patients: voxSoapStore.listPatients(), existed: false },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: 'Failed to create patient profile',
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
