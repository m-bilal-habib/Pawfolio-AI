// Reminders the clinic set (vaccine due dates and follow-up visits, migration 0017), with a one-tap Book Visit that
// opens pre-filled for the right pet, reason and clinic. Shown on Today ("Coming up") and in Schedule > Reminders.
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { Text } from './BrandText';
import type { ClinicReminder } from '../backend';
import { diffDays, fmtShort, fromISO, startOfToday } from '../dates';
import { useData } from '../store';
import { Palette, useStyles } from '../theme';
import { UpcomingRow } from './UpcomingRow';

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function dueText(r: ClinicReminder) {
  const d = diffDays(fromISO(r.dueISO), startOfToday());
  if (d < 0) return `was due ${fmtShort(fromISO(r.dueISO))}`;
  if (d === 0) return 'due today';
  if (d === 1) return 'due tomorrow';
  return `due ${fmtShort(fromISO(r.dueISO))}`;
}

/**
 * @param petId    only this pet's reminders, or 'all' (then each row names the pet)
 * @param withinDays only reminders due within this many days (overdue ones always show); omit for all
 */
export function ClinicReminderRows({ petId, withinDays, showClinic }: { petId: string; withinDays?: number; showClinic?: boolean }) {
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const { clinicReminders, petById } = useData();
  const today = startOfToday();
  const list = clinicReminders.filter(
    (r) => (petId === 'all' || r.petId === petId) && (withinDays === undefined || diffDays(fromISO(r.dueISO), today) <= withinDays)
  );
  if (!list.length) return null;
  return (
    <>
      {list.map((r) => {
        const late = diffDays(fromISO(r.dueISO), today) < 0;
        const book = () =>
          router.push({
            pathname: '/visits/book',
            params: {
              petId: r.petId,
              reason: r.kind === 'vaccine' ? 'vaccine' : 'followup',
              ...(r.clinicId ? { clinicId: r.clinicId } : {}),
              note: `${r.title} (${dueText(r)})`,
            },
          });
        return (
          <UpcomingRow
            key={r.id}
            icon={r.kind === 'vaccine' ? 'medkit-outline' : 'repeat-outline'}
            title={`${petId === 'all' ? `${petById(r.petId)?.name ?? 'Pet'}: ` : ''}${r.title}`}
            tag={late ? 'Overdue' : undefined}
            meta={[cap(dueText(r)), showClinic ? `From ${r.clinicName}` : ''].filter(Boolean).join(' · ')}
            action={
              <Pressable
                onPress={book}
                hitSlop={6}
                style={({ pressed }) => [styles.book, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
                accessibilityLabel={`Book a visit for ${r.title}`}
              >
                <Text style={styles.bookText}>Book</Text>
              </Pressable>
            }
          />
        );
      })}
    </>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    book: { backgroundColor: c.primary, borderRadius: 999, paddingHorizontal: 16, minHeight: 36, justifyContent: 'center' },
    bookText: { color: c.onPrimary, fontWeight: '800', fontSize: 13 },
  });
