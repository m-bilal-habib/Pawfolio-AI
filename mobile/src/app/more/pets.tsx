import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../components/BrandText';
import { Avatar, Btn, Card, EmptyState, Pill, Screen, ScreenHeader } from '../../components/ui';
import { ageText, fmtShort, fromISO } from '../../dates';
import { fmtWeight, medicineNames, useData } from '../../store';
import { speciesBreed } from '../../report-kit/model.ts';
import { Palette, useStyles } from '../../theme';

export default function PetsScreen() {
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const { pets, activePetId, setActivePetId, nextVisitFor, settings, dosesFor } = useData();
  return (
    <Screen header={<ScreenHeader title="My pets" subtitle="Tap a pet to see the full profile" back right={<Btn label="Add" icon="add" small onPress={() => router.push('/more/pet-edit')} />} />}>
      {pets.length === 0 && <Card tone="sand"><EmptyState emoji="🐾" title="No pets yet" text="Add your first pet to start tracking medicines, visits and records." action={{ label: 'Add a pet', onPress: () => router.push('/more/pet-edit') }} /></Card>}
      {pets.map((p, i) => {
        const nv = nextVisitFor(p.id);
        const medCount = medicineNames(p, dosesFor(p.id)).length;
        return (
          <Card key={p.id} delay={i * 80} style={{ gap: 14 }}>
            {/* The pet opens its profile; Switch sits beside it (a button inside a button is invalid). */}
            <View style={styles.row}>
              <Pressable onPress={() => router.push(`/more/pet/${p.id}`)} style={({ pressed }) => [styles.open, pressed && { opacity: 0.75 }]} accessibilityRole="button" accessibilityLabel={`Open ${p.name}'s profile`}>
              <Avatar pet={p} size={64} />
              <View style={styles.flex}>
                <Text style={styles.name}>{p.name}</Text>
                <Text style={styles.sub}>{[speciesBreed(p.species, p.breed), p.birthISO && !p.dobIsApprox ? ageText(p.birthISO) : 'Age not recorded'].join(' · ')}</Text>
                <Text style={styles.sub}>{[p.sex, p.weightKg > 0 ? fmtWeight(p.weightKg, settings.units) : ''].filter(Boolean).join(' · ') || 'Add sex and weight in Edit'}</Text>
              </View>
              </Pressable>
              {p.id === activePetId ? <Pill tone="sage" label="Showing now" /> : <Btn label="Switch" small variant="secondary" onPress={() => setActivePetId(p.id)} />}
            </View>
            <View style={styles.pillRow}>
              <Pill icon="medkit-outline" label={`${medCount} ${medCount === 1 ? 'medicine' : 'medicines'}`} />
              <Pill icon="calendar-outline" label={nv ? `Visit ${fmtShort(fromISO(nv.dateISO))}` : 'No visit booked'} />
            </View>
          </Card>
        );
      })}
      <Btn label="Add another pet" icon="add-circle-outline" variant="secondary" onPress={() => router.push('/more/pet-edit')} />
    </Screen>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 },
    name: { fontSize: 20, fontWeight: '800', color: colors.text },
    sub: { fontSize: 13.5, fontWeight: '600', color: colors.muted, marginTop: 2 },
    pillRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  });
