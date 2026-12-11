// The clinic a multi-clinic vet is working in, remembered on this device. Every clinic-wide list (queue, patients,
// awaiting vet, follow-ups) and every new record uses it. Falls back to the first clinic the account belongs to.
const KEY = "pawfolio.clinic.active";

export function getActiveClinicId(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setActiveClinicId(id: string) {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // private mode: the first clinic is used
  }
}
