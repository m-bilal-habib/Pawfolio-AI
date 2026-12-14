// The doctor profile on duty in this browser, per clinic ("Who's examining?"). One clinic login is shared, so this
// is a device choice, not an account: every new visit and Scribe recording is attributed to it unless changed.
// "none" means someone chose to work without a doctor profile (front desk), so the chooser is not shown again.
const PREFIX = "pawfolio.doctor.";
export const NO_DOCTOR = "none";

export function getActiveDoctorId(clinicId: string): string | null {
  try {
    return localStorage.getItem(PREFIX + clinicId);
  } catch {
    return null;
  }
}

export function setActiveDoctorId(clinicId: string, doctorId: string) {
  try {
    localStorage.setItem(PREFIX + clinicId, doctorId);
  } catch {
    // private mode: asked again next time
  }
}

/** Forget the doctor chosen for this clinic on this device (the profile was deleted): the chooser asks again. */
export function clearActiveDoctorId(clinicId: string) {
  try {
    localStorage.removeItem(PREFIX + clinicId);
  } catch {
    // nothing stored
  }
}

/** Sign-out: forget the chosen doctor for every clinic, and the active clinic. */
export function clearClinicDeviceChoices() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(PREFIX) || key === "pawfolio.clinic.active") localStorage.removeItem(key);
    }
  } catch {
    // nothing stored
  }
}
