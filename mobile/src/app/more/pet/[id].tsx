import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/BrandText';
import { Avatar, Btn, Card, EmptyState, ListRow, Pill, Screen, ScreenHeader, Trust } from '../../../components/ui';
import { ageText, fmtFull, fromISO, relativeDay } from '../../../dates';
import { showAlert, useToast } from '../../../feedback';
import { fmtWeight, medicineNames, useData } from '../../../store';
import { speciesBreed } from '../../../report-kit/model.ts';
import { Palette, useStyles } from '../../../theme';

export default function PetProfile() {
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { petById, vaccines, nextVisitFor, settings, removePet, setActivePetId, activePetId, dosesFor } = useData();
  const pet = petById(id);
  if (!pet) {
    return (
      <Screen header={<ScreenHeader title="Pet" back fallback="/more/pets" />}>
        <EmptyState emoji="🐾" title="Pet not found" action={{ label: 'My pets', onPress: () => router.replace('/more/pets') }} />
      </Screen>
    );
  }
  const nv = nextVisitFor(pet.id);
  const vx = vaccines.filter((v) => v.petId === pet.id);
  const meds = medicineNames(pet, dosesFor(pet.id));

  const facts: { label: string; value: string }[] = [
    { label: 'Species', value: pet.species },
    { label: 'Breed', value: pet.breed || 'Not recorded' },
    { label: 'Sex', value: pet.sex || 'Not recorded' },
    { label: 'Age', value: ageText(pet.birthISO, pet.dobIsApprox) },
    // Only an exact date of birth is shown; an old estimate from a spoken age counts as not recorded.
    { label: 'Born', value: pet.birthISO && !pet.dobIsApprox ? fmtFull(fromISO(pet.birthISO)) : 'Not recorded · Add exact DOB' },
    { label: 'Weight', value: pet.weightKg > 0 ? fmtWeight(pet.weightKg, settings.units) : 'Not recorded' },
    { label: 'Neutered', value: pet.neutered == null ? 'Not recorded' : pet.neutered ? 'Yes' : 'No' },
    { label: 'Microchip', value: pet.microchip || 'Not added' },
  ];

  const del = () =>
    showAlert(`Remove ${pet.name}?`, 'This deletes this pet and all their records from the app. This cannot be undone.', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          removePet(pet.id);
          toast(`${pet.name} removed`);
          router.replace('/more/pets');
        },
      },
    ]);

  return (
    <Screen header={<ScreenHeader title={pet.name} back fallback="/more/pets" right={<Btn label="Edit" icon="create-outline" small variant="secondary" onPress={() => router.push({ pathname: '/more/pet-edit', params: { id: pet.id } })} />} />}>
      <Card delay={0} style={{ alignItems: 'center', gap: 8 }}>
        <Avatar pet={pet} size={104} />
        <Text style={styles.name}>{pet.name}</Text>
        <Text style={styles.sub}>{[speciesBreed(pet.species, pet.breed), pet.birthISO && !pet.dobIsApprox ? ageText(pet.birthISO) : ''].filter(Boolean).join(' · ')}</Text>
        {pet.id === activePetId ? <Pill tone="sage" label="Showing on Today" /> : <Btn label="Show on Today" small variant="secondary" onPress={() => { setActivePetId(pet.id); toast(`Showing ${pet.name}`); }} />}
      </Card>

      <Card delay={80} style={{ gap: 4 }}>
        <View style={styles.titleRow}>
          <Text style={styles.section}>Details</Text>
          <Trust verified={false} owner="Entered by you · not verified" />
        </View>
        {facts.map((f) => (
          <View key={f.label} style={styles.fact}>
            <Text style={styles.factLabel}>{f.label}</Text>
            <Text style={styles.factValue}>{f.value}</Text>
          </View>
        ))}
      </Card>

      <Card delay={140} style={{ gap: 8 }}>
        <View style={styles.titleRow}>
          <Text style={styles.section}>Allergies you noted</Text>
          <Trust verified={false} />
        </View>
        {pet.allergies.length ? <View style={styles.pillRow}>{pet.allergies.map((a) => <Pill key={a} tone="terracotta" label={a} />)}</View> : <Text style={styles.sub}>None noted</Text>}
        {!!pet.notes && (<><Text style={[styles.section, { marginTop: 8 }]}>Notes</Text><Text style={styles.body}>{pet.notes}</Text></>)}
      </Card>

      <Card delay={200} style={{ paddingVertical: 4 }}>
        <ListRow emoji="💊" title="Medicines" subtitle={meds.length ? `${meds.length} now: ${meds.join(' · ')}` : 'No medicines right now'} onPress={() => { setActivePetId(pet.id); router.push({ pathname: '/timeline', params: { filter: 'medicine' } }); }} />
        <ListRow emoji="💉" title="Vaccines" subtitle={`${vx.length} on record`} onPress={() => { setActivePetId(pet.id); router.push('/more/vaccines'); }} />
        <ListRow emoji="🩺" title="Next visit" subtitle={nv ? `${relativeDay(fromISO(nv.dateISO))} · ${nv.time} · ${nv.reason}` : 'None booked'} onPress={() => { setActivePetId(pet.id); router.push('/visits'); }} />
        <ListRow emoji="🕒" title="Timeline" subtitle="Full history" onPress={() => { setActivePetId(pet.id); router.push('/timeline'); }} last />
      </Card>

      <Btn label={`Remove ${pet.name}`} icon="trash-outline" variant="danger" onPress={del} />
    </Screen>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    name: { fontSize: 26, fontWeight: '900', color: colors.text },
    sub: { fontSize: 14, fontWeight: '600', color: colors.muted },
    body: { fontSize: 15, fontWeight: '600', color: colors.text, lineHeight: 22 },
    titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 6 },
    section: { fontSize: 17, fontWeight: '800', color: colors.text },
    fact: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line, gap: 12 },
    factLabel: { fontSize: 14.5, fontWeight: '700', color: colors.muted },
    factValue: { fontSize: 15, fontWeight: '800', color: colors.text, flexShrink: 1, textAlign: 'right' },
    pillRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  });
