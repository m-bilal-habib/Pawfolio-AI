import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../components/BrandText';
import { Article, EDU_DISCLAIMER, LIBRARY } from '../../content';
import { Card, Chip, ChipRow, EmptyState, IconTile, Pill, PetSwitcher, Screen, ScreenHeader } from '../../components/ui';
import { useData } from '../../store';
import { Palette, useStyles, useTheme } from '../../theme';

const CATS = ['All', 'Allergies', 'Environment', 'Care', 'Safety'] as const;

export default function LibraryScreen() {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { activePetId, setActivePetId, petById, pets } = useData();
  const pet = petById(activePetId) ?? pets[0];
  const [cat, setCat] = useState<(typeof CATS)[number]>('All');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>('a1');

  const list = LIBRARY.filter((a) => a.species.includes(pet.species) && (cat === 'All' || a.category === cat) && (!q.trim() || `${a.title} ${a.points.join(' ')}`.toLowerCase().includes(q.trim().toLowerCase())));
  const row = (a: Article, i: number) => {
    const isOpen = open === a.id;
    return (
      <Card key={a.id} delay={i * 40} onPress={() => setOpen(isOpen ? null : a.id)} style={{ gap: 12 }}>
        <View style={styles.top}>
          <IconTile emoji={a.emoji} />
          <View style={styles.flex}>
            <Text style={styles.title}>{a.title}</Text>
            <Text style={styles.sub}>{a.category} · {a.mins} min read</Text>
          </View>
          <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={20} color={colors.tanInk} />
        </View>
        {isOpen && (
          <View style={{ gap: 8 }}>
            {a.points.map((p) => (
              <View key={p} style={styles.bullet}><View style={styles.dot} /><Text style={styles.body}>{p}</Text></View>
            ))}
            <Pill label="General information" icon="information-circle-outline" />
          </View>
        )}
      </Card>
    );
  };
  return (
    <Screen header={<ScreenHeader title="Pet care library" subtitle="Learn about allergies, environment and care" back />}>
      <PetSwitcher value={pet.id} onChange={setActivePetId} />
      <Card tone="sand"><Text style={styles.sub}>{EDU_DISCLAIMER}</Text></Card>
      <View style={styles.search}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder="Search the library…" placeholderTextColor={colors.muted} style={styles.input} accessibilityLabel="Search library" />
      </View>
      <ChipRow>{CATS.map((c) => <Chip key={c} label={c} active={cat === c} onPress={() => setCat(c)} />)}</ChipRow>
      {list.length === 0 ? <Card tone="sand"><EmptyState emoji="📚" title="No articles found" text="Try another word or category." action={{ label: 'Clear filters', onPress: () => { setQ(''); setCat('All'); } }} /></Card> : list.map(row)}
    </Screen>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    top: { flexDirection: 'row', alignItems: 'center', gap: 13 },
    title: { fontSize: 16.5, fontWeight: '800', color: colors.text },
    sub: { fontSize: 13, fontWeight: '600', color: colors.muted, marginTop: 2, lineHeight: 19 },
    body: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text, lineHeight: 22 },
    bullet: { flexDirection: 'row', gap: 10 },
    dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.caramel, marginTop: 8 },
    search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14 },
    input: { flex: 1, fontSize: 15.5, fontWeight: '600', color: colors.text, paddingVertical: 12 },
  });
