// What the owner app may show for the signed-in account. Pure helpers (no React Native imports) so they are unit tested.
//
// The database lets a vet read every patient of their clinic. When the same account is also a pet owner, the owner
// app must still show only the pets that account owns or shares (pet_members), never the clinic's patients, and
// only owner-facing notifications, never the clinic's "new visit request" notices.

/** A PostgREST id filter that matches nothing, for accounts with no pets. */
export const NO_ID = '00000000-0000-0000-0000-000000000000';

/** Pet ids from pet_members rows of this account (deduplicated, invalid ids dropped). */
export function ownPetIds(rows: { pet_id?: unknown }[]): string[] {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return [...new Set(rows.map((r) => String(r.pet_id ?? '')).filter((id) => uuid.test(id)))];
}

/** PostgREST `in` filter for the given ids. An empty list matches nothing (never "everything"). */
export const inList = (ids: string[]) => `in.(${(ids.length ? ids : [NO_ID]).join(',')})`;

/** Notification kinds written for the clinic side of an account (migration 0014). The owner app never shows them. */
export const CLINIC_NOTIFICATION_KINDS = ['visit_request_in', 'visit_cancelled_by_owner'] as const;

/** PostgREST filter that leaves out clinic-side notifications. */
export const ownerNotificationFilter = `kind=not.in.(${CLINIC_NOTIFICATION_KINDS.join(',')})`;

export const isOwnerNotification = (kind: string) => !(CLINIC_NOTIFICATION_KINDS as readonly string[]).includes(kind);
