// =====================================================================
//  ACTIVE PET: the one pet every owner screen shows (Today, Schedule, Visits, Timeline, Ask Paw, the pet profile,
//  Documents). Choosing a pet anywhere changes it everywhere. The choice is kept per account on this device
//  (localStorage on the web, AsyncStorage on phones) and removed on sign-out.
// =====================================================================
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

/**
 * The first wanted id that is still one of the owner's pets, else the first pet ('' with no pets). Wanted ids come
 * in order of preference: a pet just added, the pet on screen, the saved choice.
 */
export function pickActivePet(petIds: readonly string[], wanted: readonly (string | null | undefined)[]): string {
  for (const id of wanted) if (id && petIds.includes(id)) return id;
  return petIds[0] ?? '';
}

const key = (userId: string) => `pawfolio.owner.activePet.v1.${userId}`;
const web = Platform.OS === 'web';

export async function readActivePet(userId: string): Promise<string | null> {
  try {
    if (web) return typeof localStorage === 'undefined' ? null : localStorage.getItem(key(userId));
    return await AsyncStorage.getItem(key(userId));
  } catch {
    return null;
  }
}

export async function writeActivePet(userId: string, petId: string): Promise<void> {
  try {
    if (web) {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key(userId), petId);
    } else await AsyncStorage.setItem(key(userId), petId);
  } catch {
    // Losing the saved choice only means the first pet shows next time.
  }
}

export async function clearActivePet(userId: string): Promise<void> {
  try {
    if (web) {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key(userId));
    } else await AsyncStorage.removeItem(key(userId));
  } catch {
    // Nothing to clear.
  }
}
