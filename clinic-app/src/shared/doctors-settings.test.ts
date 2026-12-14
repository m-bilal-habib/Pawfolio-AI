import { describe, expect, it } from "vitest";
import { checkDoctorProfile, defaultExaminer, doctorSoundKey, similarDoctors } from "./doctors";
import { identityAdds, identityFromDetection, missingFields, petIdentityLine, vaccineStatus } from "./profile";
import type { Doctor, HealthEntry, Pet } from "./schemas";

const CLINIC = "11111111-1111-4111-8111-111111111111";
const PET = "22222222-2222-4222-8222-222222222222";
const id = () => crypto.randomUUID();
const doc = (name: string, active = true): Doctor => ({ id: id(), clinicId: CLINIC, name, active });

describe("doctor typo and duplicate guard", () => {
  const salim = doc("Dr. Salim");
  const ali = doc("Dr. Ali Khan");
  const fatima = doc("Dr. Fatima", false);
  const list = [salim, ali, fatima];

  it("finds sound-alike and near spellings, archived profiles included", () => {
    expect(doctorSoundKey("Dr. Saleem")).toBe(doctorSoundKey("Salim"));
    expect(similarDoctors("Dr. Saleem", list).map((d) => d.name)).toEqual(["Dr. Salim"]);
    expect(similarDoctors("dr salim", list).map((d) => d.name)).toEqual(["Dr. Salim"]);
    expect(similarDoctors("Fatimah", list).map((d) => d.name)).toEqual(["Dr. Fatima"]);
    expect(similarDoctors("Ali Kahn", list).map((d) => d.name)).toEqual(["Dr. Ali Khan"]);
  });
  it("does not flag different names or the profile being edited", () => {
    expect(similarDoctors("Dr. Nadia", list)).toEqual([]);
    expect(similarDoctors("Dr. Sara", list)).toEqual([]);
    expect(similarDoctors("Dr. Salim", list, salim.id)).toEqual([]);
    expect(similarDoctors("Dr.", list)).toEqual([]);
  });
});

describe("doctor profile checks (same rules as save_clinic_doctor)", () => {
  it("cleans and accepts a full profile", () => {
    const r = checkDoctorProfile({ name: "  saleem   akhtar ", urduName: "ڈاکٹر سلیم", qualifications: "D.V.M.", registrationNo: "RVMP-1" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data).toMatchObject({ name: "Dr. Saleem Akhtar", urduName: "ڈاکٹر سلیم", qualifications: "D.V.M.", specialization: "" });
  });
  it("refuses a missing name, Latin text in the Urdu fields and over-long values", () => {
    const r = checkDoctorProfile({ name: "Dr.", urduName: "Saleem", urduDetails: "x".repeat(10), qualifications: "q".repeat(121), designation: "d".repeat(81), registrationNo: "r".repeat(61) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["designation", "name", "qualifications", "registrationNo", "urduDetails", "urduName"]);
  });
});

describe("examiner default on a Scribe save", () => {
  const salim = doc("Dr. Salim");
  it("offers to add a doctor heard in the recording only to the clinic admin", () => {
    expect(defaultExaminer({ heard: "Dr. Nadia", doctors: [salim], onDutyId: salim.id })).toEqual({ kind: "new", name: "Dr. Nadia" });
    expect(defaultExaminer({ heard: "Dr. Nadia", doctors: [salim], onDutyId: salim.id, canAdd: false })).toEqual({ kind: "doctor", id: salim.id });
  });
});

const pet = (over: Partial<Pet> = {}): Pet => ({ id: PET, name: "Oreo", species: "cat", allergies: [], ownerLinked: false, ...over });

describe("pet identity line", () => {
  it("shows species with breed, then sex and neuter status, only as recorded", () => {
    expect(petIdentityLine(pet({ breed: "Persian", sex: "male", neutered: false }))).toBe("Cat · Persian · Male · Intact");
    expect(petIdentityLine(pet({ species: "dog", sex: "female", neutered: true }))).toBe("Dog · Female · Spayed");
    expect(petIdentityLine(pet({ breed: "Persian" }))).toBe("Cat · Persian");
    expect(petIdentityLine({ species: "bird" })).toBe("Bird");
  });
});

describe("exact date of birth only", () => {
  const det = (age: string) => ({ pet_name: "Oreo", species: "cat", age_or_dob_text: age }) as never;
  it("keeps a spoken full date and drops a spoken age", () => {
    expect(identityFromDetection(det("born on 12 March 2024"), "2026-12-13").birth_date).toBe("2024-03-12");
    expect(identityFromDetection(det("12/03/2024"), "2026-12-13")).toMatchObject({ birth_date: "2024-03-12", dob_is_approx: false });
    expect(identityFromDetection(det("about 2 years"), "2026-12-13").birth_date).toBeUndefined();
    expect(identityFromDetection(det("6 months old"), "2026-12-13").dob_is_approx).toBeUndefined();
  });
  it("lets an exact date replace an old estimate, never the other way round", () => {
    expect(identityAdds(pet({ birthDate: "2024-01-01", dobIsApprox: true }), { birth_date: "2024-03-12", dob_is_approx: false })).toMatchObject({ birth_date: "2024-03-12", dob_is_approx: false });
    expect(identityAdds(pet({ birthDate: "2024-01-01" }), { birth_date: "2024-03-12", dob_is_approx: false }).birth_date).toBeUndefined();
  });
  it("asks for the exact date when only an estimate is saved", () => {
    expect(missingFields(pet({ birthDate: "2024-01-01", dobIsApprox: true })).map((m) => m.key)).toContain("birthDate");
    expect(missingFields(pet({ birthDate: "2024-01-01", dobIsApprox: false })).map((m) => m.key)).not.toContain("birthDate");
  });
});

describe("vaccine tile", () => {
  const today = "2026-12-13";
  const vac = (title: string, dueOn?: string): HealthEntry => ({ id: id(), petId: PET, kind: "vaccine", title, occurredOn: "2026-01-01", dueOn, provenance: "clinic_verified" });
  it("counts a booked vaccination visit instead of saying none recorded", () => {
    expect(vaccineStatus([], today, { on: "2026-12-15", reason: "Vaccination" })).toEqual({ status: "booked", booked: { on: "2026-12-15", reason: "Vaccination" } });
    expect(vaccineStatus([], today, { on: "2026-12-15", reason: "Ear check" })).toEqual({ status: "none" });
    expect(vaccineStatus([], today, { on: "2026-12-01", reason: "Vaccination" })).toEqual({ status: "none" });
  });
  it("keeps the most urgent vaccine and adds the booking", () => {
    const s = vaccineStatus([vac("Rabies", "2026-12-01")], today, { on: "2026-12-15", reason: "Rabies booster" });
    expect(s.status).toBe("overdue");
    expect(s.worst).toEqual({ title: "Rabies", days: -12 });
    expect(s.booked?.on).toBe("2026-12-15");
  });
});
