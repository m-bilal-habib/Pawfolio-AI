import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../components/BrandText';
import { CalendarPickerModal } from '../../components/CalendarPickerModal';
import { QRCode } from '../../components/QRCode';
import { SheetModal } from '../../components/SheetModal';
import { Avatar, Btn, Card, Chip, ChipRow, EmptyState, Pill, PetSwitcher, Screen, ScreenHeader, SectionTitle } from '../../components/ui';
import { addDays, diffDays, fmtFull, fromISO, startOfToday, toISO } from '../../dates';
import { showAlert, useToast } from '../../feedback';
import { useData, Vaccine } from '../../store';
import { Palette, useStyles, useTheme } from '../../theme';

const COMMON = ['Rabies', 'DHPP (combination)', 'Leptospirosis', 'Bordetella (kennel cough)', 'Lyme', 'FVRCP', 'FeLV', 'Other'];

function status(v: Vaccine): { label: string; tone: 'sage' | 'terracotta' | 'sand' } {
  if (!v.nextDueISO) return { label: 'Given', tone: 'sand' };
  const n = diffDays(fromISO(v.nextDueISO), startOfToday());
  if (n < 0) return { label: `Past due date · ${-n}d`, tone: 'terracotta' };
  if (n <= 30) return { label: `Due in ${n}d`, tone: 'terracotta' };
  return { label: 'Up to date', tone: 'sage' };
}

export default function VaccinesScreen() {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { activePetId, setActivePetId, petById, pets, vaccines, addVaccine, removeVaccine } = useData();
  const pet = petById(activePetId) ?? pets[0];
  const [addOpen, setAddOpen] = useState(false);

  const mine = vaccines.filter((v) => v.petId === pet.id).sort((a, b) => b.givenISO.localeCompare(a.givenISO));
  const verified = mine.filter((v) => v.source === 'vet');
  const owner = mine.filter((v) => v.source === 'owner');
  const qrValue = useMemo(
    () => `PAWFOLIO|${pet.name}|${pet.microchip || pet.id}|` + verified.map((v) => `${v.name}:${v.givenISO}`).join(';'),
    [pet, verified]
  );

  const confirmRemove = (v: Vaccine) =>
    showAlert('Remove this entry?', `${v.name} was added by you. Clinic entries cannot be removed.`, [
      { text: 'Keep', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => { removeVaccine(v.id); toast('Entry removed'); } },
    ]);

  const row = (v: Vaccine) => {
    const st = status(v);
    return (
      <Card key={v.id} onPress={v.source === 'owner' ? () => confirmRemove(v) : undefined} style={styles.vRow}>
        <View style={styles.flex}>
          <Text style={styles.vName}>{v.name}</Text>
          <Text style={styles.sub}>Given {fmtFull(fromISO(v.givenISO))}</Text>
          {v.nextDueISO && <Text style={styles.sub}>Next due {fmtFull(fromISO(v.nextDueISO))}</Text>}
          {v.source === 'vet' && (v.vet || v.batch) && <Text style={styles.sub}>{[v.vet, v.batch && `batch ${v.batch}`].filter(Boolean).join(' · ')}</Text>}
        </View>
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          <Pill tone={st.tone} label={st.label} />
          {v.source === 'owner' && <Text style={styles.tapHint}>Tap to remove</Text>}
        </View>
      </Card>
    );
  };

  return (
    <Screen header={<ScreenHeader title="Vaccine card" subtitle="Verified and reported shots" back right={<Btn label="Add" icon="add" small onPress={() => setAddOpen(true)} />} />}>
      <PetSwitcher value={pet.id} onChange={setActivePetId} />

      <Card tone="accent" delay={0} style={styles.cardId}>
        <View style={styles.idTop}>
          <Avatar pet={pet} size={58} />
          <View style={styles.flex}>
            <Text style={styles.petName}>{pet.name}</Text>
            <Text style={styles.sub}>{[pet.breed, pet.sex].filter(Boolean).join(' · ') || pet.species}</Text>
            <Text style={styles.sub}>Chip: {pet.microchip || 'not added'}</Text>
          </View>
        </View>
        <View style={styles.qrWrap}>
          <QRCode value={qrValue} size={168} color={colors.text} bg="#FFFFFF" />
          <Text style={styles.qrNote}>Display only. Shows the clinic-verified vaccines. Reported entries are not included.</Text>
        </View>
        <View style={styles.pillRow}>
          <Pill tone="sage" label={`✓ ${verified.length} verified`} />
          <Pill tone="terracotta" label={`${owner.length} reported by you`} />
        </View>
      </Card>

      <SectionTitle title="Verified by clinic" />
      {verified.length === 0 ? <Card tone="sand"><EmptyState emoji="💉" title="No verified vaccines yet" text="After your vet gives a vaccine, it shows up here with a ✓." /></Card> : verified.map(row)}

      <SectionTitle title="Reported by you · not verified" />
      {owner.length === 0 ? (
        <Card tone="sand"><EmptyState emoji="📖" title="Nothing added by you" text="Add a vaccine from an old booklet. Your vet can confirm it at the next visit." action={{ label: 'Add a vaccine', onPress: () => setAddOpen(true) }} /></Card>
      ) : owner.map(row)}

      <Btn label="Add from a photo (Snap to add)" icon="camera-outline" variant="secondary" onPress={() => router.push({ pathname: '/more/snap', params: { type: 'vaccination' } })} />

      <AddVaccineSheet visible={addOpen} petId={pet.id} onClose={() => setAddOpen(false)} onSave={(v) => { addVaccine(v); toast('Vaccine added · not verified yet'); setAddOpen(false); }} />
    </Screen>
  );
}

function AddVaccineSheet({ visible, petId, onClose, onSave }: { visible: boolean; petId: string; onClose: () => void; onSave: (v: Omit<Vaccine, 'id' | 'source'>) => void }) {
  const styles = useStyles(makeStyles);
  const [name, setName] = useState('');
  const [given, setGiven] = useState(toISO(startOfToday()));
  const [due, setDue] = useState<string | null>(null);
  const [cal, setCal] = useState<'given' | 'due' | null>(null);
  const reset = () => { setName(''); setGiven(toISO(startOfToday())); setDue(null); };
  const close = () => { reset(); onClose(); };
  return (
    <SheetModal visible={visible} title="Add vaccine" onClose={close} onConfirm={() => { onSave({ petId, name: name.trim(), givenISO: given, nextDueISO: due ?? undefined }); reset(); }} confirmDisabled={!name.trim()}>
      <View style={{ gap: 18 }}>
        <Text style={styles.sub}>This will be saved as “Reported by you · not verified” until a vet confirms it.</Text>
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>Vaccine</Text>
          <ChipRow wrap>{COMMON.map((c) => <Chip key={c} label={c} active={name === c} onPress={() => setName(c === 'Other' ? '' : c)} />)}</ChipRow>
        </View>
        <DateBtn label="Date given" value={given} onPress={() => setCal('given')} />
        <View style={{ gap: 8 }}>
          <DateBtn label="Next dose due (optional)" value={due} onPress={() => setCal('due')} />
          <ChipRow wrap>
            <Chip label="In 1 year" onPress={() => setDue(toISO(addDays(fromISO(given), 365)))} />
            <Chip label="In 3 weeks" onPress={() => setDue(toISO(addDays(fromISO(given), 21)))} />
            {due && <Chip label="Clear" onPress={() => setDue(null)} />}
          </ChipRow>
        </View>
        <CalendarPickerModal visible={cal !== null} selectedDate={fromISO(cal === 'due' ? due ?? given : given)} title={cal === 'due' ? 'Next dose due' : 'Date given'} onSelectDate={(d) => (cal === 'due' ? setDue(toISO(d)) : setGiven(toISO(d)))} onClose={() => setCal(null)} />
      </View>
    </SheetModal>
  );
}

function DateBtn({ label, value, onPress }: { label: string; value: string | null; onPress: () => void }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.label}>{label}</Text>
      <Text onPress={onPress} accessibilityRole="button" style={styles.dateBtn}>📅 {value ? fmtFull(fromISO(value)) : 'Choose date'}</Text>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    cardId: { gap: 16 },
    idTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    petName: { fontSize: 22, fontWeight: '900', color: colors.text },
    sub: { fontSize: 13.5, fontWeight: '600', color: colors.muted, marginTop: 2, lineHeight: 19 },
    qrWrap: { alignItems: 'center', gap: 10, backgroundColor: colors.bgSoft, borderRadius: 20, paddingVertical: 18, paddingHorizontal: 14 },
    qrNote: { fontSize: 12.5, fontWeight: '600', color: colors.muted, textAlign: 'center', lineHeight: 18 },
    pillRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
    vRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
    vName: { fontSize: 16.5, fontWeight: '800', color: colors.text },
    tapHint: { fontSize: 11, fontWeight: '700', color: colors.muted },
    label: { fontSize: 14.5, fontWeight: '800', color: colors.text },
    dateBtn: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingVertical: 14, fontSize: 15.5, fontWeight: '700', color: colors.text, overflow: 'hidden' },
  });
