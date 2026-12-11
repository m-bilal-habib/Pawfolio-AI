// =====================================================================
//  OWNER DATA: the owner app's own lists (routine, completed tasks, schedule, notes, check-ups, checklist,
//  household, settings, hidden items, visit overrides) kept per account in `owner_data` (migration 0017), so the
//  web app and Expo Go show the same thing. Row Level Security: each account reads and writes only its own rows.
//
//  A copy is also cached on the device (localStorage on the web, AsyncStorage on phones) so the app opens with the
//  last known state and keeps working offline. Chat and the notification list stay device-only.
// =====================================================================
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { supabase } from './supabase';

/** Keys stored in the account. Anything else in the device cache stays on the device. */
export const SYNC_KEYS = [
  'tasks',
  'completedMap',
  'events',
  'reminders',
  'notes',
  'checkups',
  'checklist',
  'members',
  'settings',
  'hidden',
  'overrides',
] as const;
export type SyncKey = (typeof SYNC_KEYS)[number];
export type OwnerBlob = Record<string, unknown>;

const cacheKey = (userId: string) => `pawfolio.owner.local.v1.${userId}`;
const web = Platform.OS === 'web';

export async function readCache(userId: string): Promise<OwnerBlob> {
  try {
    const raw = web
      ? typeof localStorage === 'undefined'
        ? null
        : localStorage.getItem(cacheKey(userId))
      : await AsyncStorage.getItem(cacheKey(userId));
    return raw ? (JSON.parse(raw) as OwnerBlob) : {};
  } catch {
    return {};
  }
}

export async function writeCache(userId: string, blob: OwnerBlob): Promise<void> {
  try {
    const raw = JSON.stringify(blob);
    if (web) {
      if (typeof localStorage !== 'undefined') localStorage.setItem(cacheKey(userId), raw);
    } else {
      await AsyncStorage.setItem(cacheKey(userId), raw);
    }
  } catch {
    // A full or unavailable device store only loses the offline copy; the account still has the data.
  }
}

/** The account's saved values, or null when they could not be read (offline, or the table is not there yet). */
export async function fetchOwnerData(): Promise<Partial<Record<SyncKey, unknown>> | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('owner_data').select('key,value');
  if (error) return null;
  const out: Partial<Record<SyncKey, unknown>> = {};
  for (const row of data ?? []) {
    if ((SYNC_KEYS as readonly string[]).includes(row.key)) out[row.key as SyncKey] = row.value;
  }
  return out;
}

/** Save changed values to the account. Throws on failure so the caller can retry later. */
export async function pushOwnerData(userId: string, changes: Partial<Record<SyncKey, unknown>>): Promise<void> {
  if (!supabase) return;
  const rows = Object.entries(changes)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => ({ user_id: userId, key, value }));
  if (!rows.length) return;
  const { error } = await supabase.from('owner_data').upsert(rows, { onConflict: 'user_id,key' });
  if (error) throw new Error(error.message);
}

/** JSON with object keys sorted, so a value read back from Postgres (jsonb reorders keys) compares equal. */
export function stableJson(v: unknown): string {
  return JSON.stringify(v ?? null, (_k, val) =>
    val && typeof val === 'object' && !Array.isArray(val)
      ? Object.fromEntries(Object.keys(val).sort().map((k) => [k, (val as Record<string, unknown>)[k]]))
      : val
  );
}
