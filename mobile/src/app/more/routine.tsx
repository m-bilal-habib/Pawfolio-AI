import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../components/BrandText';
import { ACTIVITY_TYPES, ActivityTypeId, getActivityType, TIME_PRESETS } from '../../components/ScheduleModals';
import { SheetModal } from '../../components/SheetModal';
import { Btn, Card, Chip, ChipRow, EmptyState, Field, IconTile, PetSwitcher, Pill, Screen, ScreenHeader, SectionTitle } from '../../components/ui';
import { addDays, DAY_LETTERS, DAY_NAMES, startOfToday, timeToMinutes, toISO } from '../../dates';
import { showAlert, useToast } from '../../feedback';
import { RoutineTask, useData } from '../../store';
import { Palette, useStyles, useTheme } from '../../theme';

const CATEGORY: Record<ActivityTypeId, 'Diet' | 'Exercise' | 'Grooming' | 'Care'> = {
  feeding: 'Diet', walk: 'Exercise', training: 'Exercise', grooming: 'Grooming', tooth_brushing: 'Grooming', eye_care: 'Care', medicine: 'Care', vet_visit: 'Care',
};
const CATS = [
  { id: 'Diet', emoji: '🥣' }, { id: 'Exercise', emoji: '🏃' }, { id: 'Grooming', emoji: '✨' }, { id: 'Care', emoji: '💚' },
] as const;
const ALL = [0, 1, 2, 3, 4, 5, 6];

const freqLabel = (days: number[]) => (days.length === 7 ? 'Every day' : days.length === 0 ? 'Never' : days.map((d) => DAY_NAMES[d].slice(0, 3)).join(', '));

export default function RoutineScreen() {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const toast = useToast();
  const { activePetId, setActivePetId, petById, pets, tasks, tasksOn, completedMap, toggleTask, removeTask } = useData();
  const pet = petById(activePetId) ?? pets[0];
  const todayIdx = startOfToday().getDay();
  const [day, setDay] = useState(todayIdx);
  const [editing, setEditing] = useState<RoutineTask | null>(null);
  const [adding, setAdding] = useState(false);

  const date = addDays(startOfToday(), (day - todayIdx + 7) % 7);
  const iso = toISO(date);
  const list = tasksOn(pet.id, date).sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));
  const isToday = day === todayIdx;
  const total = tasks.filter((t) => t.petId === pet.id).length;

  return (
    <Screen header={<ScreenHeader title="Weekly routine" subtitle="Diet, exercise, grooming and care" back right={<Btn label="Add" icon="add" small onPress={() => setAdding(true)} />} />}>
      <PetSwitcher value={pet.id} onChange={setActivePetId} />

      <View style={styles.week}>
        {DAY_LETTERS.map((l, i) => (
          <Pressable key={i} onPress={() => setDay(i)} style={[styles.dayBtn, day === i && styles.dayOn]} accessibilityRole="button" accessibilityLabel={DAY_NAMES[i]}>
            <Text style={[styles.dayL, day === i && { color: colors.onPrimary }]}>{l}</Text>
            <Text style={[styles.dayCount, day === i && { color: colors.onPrimary }]}>{tasks.filter((t) => t.petId === pet.id && t.days.includes(i)).length}</Text>
            {i === todayIdx && <View style={[styles.todayDot, day === i && { backgroundColor: colors.onPrimary }]} />}
          </Pressable>
        ))}
      </View>
      <Text style={styles.sub}>{DAY_NAMES[day]}{isToday ? ' (today)' : ''} · {list.length} {list.length === 1 ? 'task' : 'tasks'}{isToday ? ' · tick them off as you go' : ''}</Text>

      {list.length === 0 && <Card tone="sand"><EmptyState emoji="🌿" title="A free day" text={total ? `Nothing planned for ${DAY_NAMES[day]}.` : `Build ${pet.name}'s weekly routine.`} action={{ label: 'Add a task', onPress: () => setAdding(true) }} /></Card>}

      {CATS.map((c) => {
        const items = list.filter((t) => CATEGORY[t.type] === c.id);
        if (!items.length) return null;
        return (
          <View key={c.id} style={{ gap: 8 }}>
            <SectionTitle title={`${c.emoji} ${c.id}`} />
            {items.map((t) => {
              const a = getActivityType(t.type);
              const done = !!completedMap[`${iso}-${t.id}`];
              return (
                <Card key={t.id} style={styles.task}>
                  <Pressable
                    onPress={() => { if (isToday) toggleTask(t.id, iso); else toast('You can tick tasks on the day itself'); }}
                    hitSlop={8}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: done }}
                    style={[styles.check, done && styles.checkOn, !isToday && { opacity: 0.5 }]}
                  >
                    {done && <Ionicons name="checkmark" size={17} color="#fff" />}
                  </Pressable>
                  {/* The checkbox ticks the task; the rest of the row opens it for editing (no button inside a button). */}
                  <Pressable onPress={() => setEditing(t)} style={({ pressed }) => [styles.open, pressed && { opacity: 0.75 }]} accessibilityRole="button" accessibilityLabel={`Edit ${t.title}`}>
                    <IconTile emoji={a.emoji} size={40} tint={a.bg} />
                    <View style={styles.flex}>
                      <Text style={[styles.tTitle, done && { textDecorationLine: 'line-through', color: colors.doneMuted }]}>{t.title}</Text>
                      <Text style={styles.tSub}>{t.time} · {freqLabel(t.days)}</Text>
                    </View>
                    {t.fromVisit && <Pill label="From vet" tone="sage" />}
                  </Pressable>
                </Card>
              );
            })}
          </View>
        );
      })}
      <Text style={styles.note}>Routine ideas are your own plan. Always follow your vet's advice for your pet.</Text>

      <TaskSheet visible={adding} petId={pet.id} onClose={() => setAdding(false)} />
      <TaskSheet visible={!!editing} petId={pet.id} task={editing ?? undefined} onClose={() => setEditing(null)} onDelete={(t) => showAlert('Delete this task?', t.title, [{ text: 'Keep', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { removeTask(t.id); setEditing(null); toast('Task deleted'); } }])} />
    </Screen>
  );
}

function TaskSheet({ visible, petId, task, onClose, onDelete }: { visible: boolean; petId: string; task?: RoutineTask; onClose: () => void; onDelete?: (t: RoutineTask) => void }) {
  const styles = useStyles(makeStyles);
  const toast = useToast();
  const { addTask, updateTask } = useData();
  const [type, setType] = useState<ActivityTypeId>('walk');
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('7:00 AM');
  const [days, setDays] = useState<number[]>(ALL);
  const [key, setKey] = useState('');
  const k = `${visible}-${task?.id ?? 'new'}`;
  if (k !== key) {
    setKey(k);
    if (visible) {
      setType(task?.type ?? 'walk');
      setTitle(task?.title ?? '');
      setTime(task?.time ?? '7:00 AM');
      setDays(task?.days ?? ALL);
    }
  }
  const save = () => {
    const t = title.trim() || getActivityType(type).label;
    const frequency = days.length === 7 ? 'Daily' : 'Weekly';
    if (task) { updateTask(task.id, { type, title: t, time, days, frequency }); toast('Task updated ✓'); }
    else { addTask({ petId, type, title: t, time, days, frequency }); toast('Task added ✓'); }
    onClose();
  };
  return (
    <SheetModal visible={visible} title={task ? 'Edit task' : 'New task'} onClose={onClose} onConfirm={save} confirmDisabled={days.length === 0}>
      <View style={{ gap: 18 }}>
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>Type</Text>
          <ChipRow wrap>{ACTIVITY_TYPES.filter((a) => a.id !== 'vet_visit').map((a) => <Chip key={a.id} emoji={a.emoji} label={a.label} active={type === a.id} onPress={() => setType(a.id)} />)}</ChipRow>
        </View>
        <Field label="Name (optional)" value={title} onChangeText={setTitle} placeholder={getActivityType(type).label} />
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>Time</Text>
          <ChipRow wrap>{TIME_PRESETS.concat(['6:00 PM']).map((t) => <Chip key={t} label={t} active={time === t} onPress={() => setTime(t)} />)}</ChipRow>
        </View>
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>Days</Text>
          <View style={styles.week}>
            {DAY_LETTERS.map((l, i) => (
              <Pressable key={i} onPress={() => setDays((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i].sort()))} style={[styles.pickDay, days.includes(i) && styles.dayOn]} accessibilityRole="button" accessibilityLabel={DAY_NAMES[i]} accessibilityState={{ selected: days.includes(i) }}>
                <Text style={[styles.dayL, days.includes(i) && { color: '#fff' }]}>{l}</Text>
              </Pressable>
            ))}
          </View>
          <ChipRow wrap><Chip label="Every day" onPress={() => setDays(ALL)} /><Chip label="Weekdays" onPress={() => setDays([1, 2, 3, 4, 5])} /><Chip label="Weekends" onPress={() => setDays([0, 6])} /></ChipRow>
        </View>
        {task && onDelete && <Btn label="Delete task" icon="trash-outline" variant="danger" onPress={() => onDelete(task)} />}
      </View>
    </SheetModal>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    sub: { fontSize: 13.5, fontWeight: '700', color: colors.muted },
    note: { fontSize: 12.5, fontWeight: '600', color: colors.muted, textAlign: 'center', lineHeight: 18 },
    label: { fontSize: 14.5, fontWeight: '800', color: colors.text },
    week: { flexDirection: 'row', gap: 6, justifyContent: 'space-between' },
    dayBtn: { flex: 1, backgroundColor: colors.card, borderRadius: 16, paddingVertical: 10, alignItems: 'center', gap: 2, borderWidth: 1, borderColor: colors.line },
    pickDay: { flex: 1, backgroundColor: colors.card, borderRadius: 14, paddingVertical: 13, alignItems: 'center', borderWidth: 1, borderColor: colors.line },
    dayOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    dayL: { fontSize: 14.5, fontWeight: '800', color: colors.text },
    dayCount: { fontSize: 11.5, fontWeight: '800', color: colors.muted },
    todayDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.tan },
    task: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
    open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
    check: { width: 28, height: 28, borderRadius: 10, borderWidth: 2, borderColor: colors.tan, alignItems: 'center', justifyContent: 'center' },
    checkOn: { backgroundColor: colors.sage, borderColor: colors.sage },
    tTitle: { fontSize: 15.5, fontWeight: '800', color: colors.text },
    tSub: { fontSize: 12.5, fontWeight: '600', color: colors.muted, marginTop: 2 },
  });
