import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Image, Linking, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../components/BrandText';
import { SheetModal } from '../components/SheetModal';
import { Btn, Card, Chip, ChipRow, EmptyState, IconTile, PetSwitcher, Pill, Screen, ScreenHeader, Trust } from '../components/ui';
import { fmtFull, fmtMonthYear, fmtShort, fromISO } from '../dates';
import { showAlert, useToast } from '../feedback';
import { buildTimeline, TimelineItem, TimelineKind, useData } from '../store';
import { Palette, useStyles, useTheme } from '../theme';

/** Clinic reports can be PDFs (an Image cannot show those). The signed link keeps the file name before the query. */
const isPdf = (uri: string) => /\.pdf(\?|$)/i.test(uri);

type Filter = 'all' | 'visit' | 'medicine' | 'test' | 'vaccine' | 'document' | 'note';
const FILTERS: { id: Filter; label: string; emoji: string }[] = [
  { id: 'all', label: 'History', emoji: '🕒' },
  { id: 'visit', label: 'Visits', emoji: '🩺' },
  { id: 'medicine', label: 'Medicines', emoji: '💊' },
  { id: 'test', label: 'Tests', emoji: '🧪' },
  { id: 'vaccine', label: 'Vaccines', emoji: '💉' },
  { id: 'document', label: 'Documents', emoji: '📄' },
  { id: 'note', label: 'Notes', emoji: '📝' },
];
const KIND_EMOJI: Record<TimelineKind, string> = { visit: '🩺', medicine: '💊', test: '🧪', vaccine: '💉', document: '📄', note: '📝' };
const KIND_TINT: Record<TimelineKind, string> = { visit: '#8FA58A', medicine: '#D4A77E', test: '#B68B65', vaccine: '#8FA58A', document: '#E8D5BD', note: '#D99578' };

export default function TimelineScreen() {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ doc?: string; filter?: string }>();
  const data = useData();
  const { activePetId, setActivePetId, petById, pets } = data;
  const [filter, setFilter] = useState<Filter>('all');
  // Opened from a pet's Medicines row (or another link) on one kind of record.
  useEffect(() => {
    if (FILTERS.some((f) => f.id === params.filter)) setFilter(params.filter as Filter);
  }, [params.filter]);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<TimelineItem | null>(null);

  const pet = petById(activePetId) ?? pets[0];
  const all = useMemo(() => buildTimeline(data, pet.id), [data.visits, data.doseLog, data.vaccines, data.documents, data.notes, data.checkups, data.pets, pet.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // open a document directly (links from visit summaries and Ask Records)
  useEffect(() => {
    if (!params.doc) return;
    const d = data.documents.find((x) => x.id === params.doc);
    if (d) {
      if (d.petId !== activePetId) setActivePetId(d.petId);
      setOpen({ id: `dc-${d.id}`, petId: d.petId, kind: 'document', ts: 0, dateISO: d.dateISO, title: d.title, trust: d.source === 'vet' ? 'verified' : 'owner', ref: { type: 'document', id: d.id } });
    }
  }, [params.doc]); // eslint-disable-line react-hooks/exhaustive-deps

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: all.length };
    all.forEach((i) => (c[i.kind] = (c[i.kind] ?? 0) + 1));
    return c;
  }, [all]);

  const items = all.filter((i) => (filter === 'all' || i.kind === filter) && (!query.trim() || `${i.title} ${i.subtitle ?? ''}`.toLowerCase().includes(query.trim().toLowerCase())));
  const groups = useMemo(() => {
    const g: { key: string; label: string; items: TimelineItem[] }[] = [];
    items.forEach((i) => {
      const d = fromISO(i.dateISO);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      let grp = g.find((x) => x.key === key);
      if (!grp) { grp = { key, label: fmtMonthYear(d), items: [] }; g.push(grp); }
      grp.items.push(i);
    });
    return g;
  }, [items]);

  return (
    <Screen header={<ScreenHeader title="Timeline" subtitle={`${pet.emoji} ${pet.name}'s history in one place`} />}>
      <PetSwitcher value={pet.id} onChange={setActivePetId} />

      <View style={styles.search}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Search visits, medicines, tests…" placeholderTextColor={colors.muted} style={styles.searchInput} accessibilityLabel="Search timeline" />
        {!!query && (
          <Ionicons name="close-circle" size={18} color={colors.muted} onPress={() => setQuery('')} accessibilityLabel="Clear search" />
        )}
      </View>

      <ChipRow>
        {FILTERS.map((f) => (
          <Chip key={f.id} label={f.label} emoji={f.emoji} active={filter === f.id} count={counts[f.id] ?? 0} onPress={() => setFilter(f.id)} />
        ))}
      </ChipRow>

      <View style={styles.legend}>
        <Pill tone="sage" label="✓ Verified by clinic" />
        <Pill tone="terracotta" label="Reported by you" />
      </View>

      {groups.length === 0 ? (
        <Card tone="sand">
          <EmptyState emoji="🔍" title="Nothing found" text={query ? 'Try a different word or clear the search.' : `No ${FILTERS.find((f) => f.id === filter)?.label.toLowerCase()} yet for ${pet.name}.`} action={query || filter !== 'all' ? { label: 'Show everything', onPress: () => { setQuery(''); setFilter('all'); } } : undefined} />
        </Card>
      ) : (
        groups.map((g) => (
          <View key={g.key} style={{ gap: 10 }}>
            <Text style={styles.month}>{g.label}</Text>
            {g.items.map((i, idx) => (
              <View key={i.id} style={styles.itemRow}>
                <View style={styles.rail}>
                  <View style={[styles.railDot, { backgroundColor: i.trust === 'verified' ? colors.sage : colors.terracotta }]} />
                  {idx < g.items.length - 1 && <View style={styles.railLine} />}
                </View>
                <Card onPress={() => setOpen(i)} style={styles.itemCard}>
                  <IconTile emoji={KIND_EMOJI[i.kind]} size={42} tint={KIND_TINT[i.kind]} />
                  <View style={styles.flex}>
                    <Text style={styles.itemDate}>{fmtShort(fromISO(i.dateISO))}</Text>
                    <Text style={styles.itemTitle} numberOfLines={2}>{i.title}</Text>
                    {!!i.subtitle && <Text style={styles.itemSub} numberOfLines={2}>{i.subtitle}</Text>}
                    <View style={{ marginTop: 7 }}><Trust verified={i.trust === 'verified'} clinic={i.ref.type === 'document' ? '✓ From your clinic' : undefined} /></View>
                  </View>
                </Card>
              </View>
            ))}
          </View>
        ))
      )}

      <RecordSheet item={open} onClose={() => setOpen(null)} />
    </Screen>
  );
}

function RecordSheet({ item, onClose }: { item: TimelineItem | null; onClose: () => void }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { visits, documents, vaccines, notes, checkups, doseLog, removeDocument, removeNote, petById } = useData();
  if (!item) return <SheetModal visible={false} title="" onClose={onClose}><View /></SheetModal>;

  const go = (path: string) => { onClose(); setTimeout(() => router.push(path as never), 50); };
  let body: React.ReactNode = null;
  let title = 'Record';

  if (item.ref.type === 'visit') {
    const v = visits.find((x) => x.id === item.ref.id);
    title = 'Visit';
    body = v && (
      <>
        <Text style={styles.dTitle}>{v.reason}</Text>
        <Text style={styles.dSub}>{fmtFull(fromISO(v.dateISO))} · {v.vet}</Text>
        <Trust verified />
        <Text style={styles.dBody}>{v.summary?.headline}</Text>
        <Btn label="Open full summary" icon="document-text-outline" onPress={() => go(`/visits/${v.id}`)} />
      </>
    );
  } else if (item.ref.type === 'document') {
    const d = documents.find((x) => x.id === item.ref.id);
    title = 'Document';
    body = d && (
      <>
        <Text style={styles.dTitle}>{d.title}</Text>
        <Text style={styles.dSub}>{fmtFull(fromISO(d.dateISO))} · {d.pages} {d.pages === 1 ? 'page' : 'pages'}</Text>
        <Trust verified={d.source === 'vet'} clinic="✓ From your clinic" owner={d.confirmed ? 'Reported by you · not verified' : 'Added by you · needs confirming'} />
        {d.uri && isPdf(d.uri) ? (
          <View style={styles.originalPlaceholder}>
            <Ionicons name="document-text-outline" size={46} color={colors.tanInk} />
            <Text style={styles.dSub}>PDF report</Text>
          </View>
        ) : d.uri ? (
          <Image source={{ uri: d.uri }} style={styles.original} resizeMode="contain" />
        ) : (
          <View style={styles.originalPlaceholder}>
            <Ionicons name="document-text-outline" size={46} color={colors.tanInk} />
            <Text style={styles.dSub}>Original file (demo preview)</Text>
          </View>
        )}
        {d.fields.length > 0 && (
          <Card tone="sand" style={{ gap: 8 }}>
            {d.fields.map((f) => (
              <View key={f.label} style={styles.fieldRow}>
                <Text style={styles.fieldLabel}>{f.label}</Text>
                <Text style={styles.fieldValue}>{f.value}</Text>
              </View>
            ))}
          </Card>
        )}
        {d.uri && (
          // Secure link that expires after an hour; reopening the app makes a fresh one.
          <Btn label={isPdf(d.uri) ? 'Open the PDF' : 'Open full size'} variant="secondary" icon="open-outline" onPress={() => void Linking.openURL(d.uri!)} />
        )}
        {d.linkedVisitId && <Btn label="Open the visit" variant="secondary" icon="medkit-outline" onPress={() => go(`/visits/${d.linkedVisitId}`)} />}
        {d.source === 'owner' && (
          <Btn label="Delete document" variant="danger" icon="trash-outline" onPress={() => showAlert('Delete this document?', 'This removes it from the records.', [
            { text: 'Keep it', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: () => { removeDocument(d.id); onClose(); toast('Document deleted'); } },
          ])} />
        )}
      </>
    );
  } else if (item.ref.type === 'vaccine') {
    const v = vaccines.find((x) => x.id === item.ref.id);
    title = 'Vaccine';
    body = v && (
      <>
        <Text style={styles.dTitle}>{v.name}</Text>
        <Text style={styles.dSub}>Given {fmtFull(fromISO(v.givenISO))}{v.nextDueISO ? ` · next due ${fmtFull(fromISO(v.nextDueISO))}` : ''}</Text>
        <Trust verified={v.source === 'vet'} />
        {v.vet && <Text style={styles.dBody}>Given by {v.vet}{v.batch ? ` · batch ${v.batch}` : ''}</Text>}
        <Btn label="Open vaccination card" icon="shield-checkmark-outline" onPress={() => go('/more/vaccines')} />
      </>
    );
  } else if (item.ref.type === 'dose') {
    const e = doseLog[item.ref.id];
    title = 'Medicine log';
    body = e && (
      <>
        <Text style={styles.dTitle}>{item.title}</Text>
        <Text style={styles.dSub}>{item.subtitle}</Text>
        <Trust verified={item.trust === 'verified'} owner="Logged by you · not verified" />
        <Text style={styles.dBody}>Each dose can be logged only once, so this record cannot be changed.</Text>
      </>
    );
  } else if (item.ref.type === 'note') {
    const n = notes.find((x) => x.id === item.ref.id);
    title = 'Note';
    body = n && (
      <>
        <Text style={styles.dTitle}>{fmtFull(new Date(n.ts))}</Text>
        <Trust verified={false} />
        {n.chips.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{n.chips.map((c) => <Pill key={c} label={c} />)}</View>}
        {!!n.text && <Text style={styles.dBody}>{n.text}</Text>}
        {n.voice && <Text style={styles.dBody}>🎙️ {n.voice} (demo)</Text>}
        {n.photoUri && <Image source={{ uri: n.photoUri }} style={styles.original} resizeMode="cover" />}
        <Btn label="Delete note" variant="danger" icon="trash-outline" onPress={() => { removeNote(n.id); onClose(); toast('Note deleted'); }} />
      </>
    );
  } else if (item.ref.type === 'checkup') {
    const c = checkups.find((x) => x.id === item.ref.id);
    title = 'Health check-in';
    body = c && (
      <>
        <Text style={styles.dTitle}>{fmtFull(new Date(c.ts))}</Text>
        <Trust verified={false} />
        {c.answers.map((a) => (
          <View key={a.q} style={{ gap: 2 }}>
            <Text style={styles.fieldLabel}>{a.q}</Text>
            <Text style={styles.dBody}>{a.a}</Text>
          </View>
        ))}
      </>
    );
  }
  void petById;
  return (
    <SheetModal visible title={title} onClose={onClose}>
      <View style={{ gap: 14 }}>{body ?? <Text style={styles.dBody}>This record is no longer available.</Text>}</View>
    </SheetModal>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingVertical: 4 },
    searchInput: { flex: 1, fontSize: 15.5, fontWeight: '600', color: colors.text, paddingVertical: 11 },
    legend: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    month: { fontSize: 15, fontWeight: '800', color: colors.tanInk, letterSpacing: 0.4, marginTop: 6 },
    itemRow: { flexDirection: 'row', gap: 10 },
    rail: { width: 16, alignItems: 'center' },
    railDot: { width: 12, height: 12, borderRadius: 6, marginTop: 22 },
    railLine: { flex: 1, width: 2, backgroundColor: colors.line, marginTop: 4, marginBottom: -14 },
    itemCard: { flex: 1, flexDirection: 'row', gap: 12, padding: 14, alignItems: 'flex-start' },
    itemDate: { fontSize: 12, fontWeight: '800', color: colors.muted },
    itemTitle: { fontSize: 15.5, fontWeight: '800', color: colors.text, marginTop: 2 },
    itemSub: { fontSize: 13, fontWeight: '600', color: colors.muted, marginTop: 3, lineHeight: 18 },
    dTitle: { fontSize: 22, fontWeight: '800', color: colors.text },
    dSub: { fontSize: 14, fontWeight: '600', color: colors.muted },
    dBody: { fontSize: 15.5, fontWeight: '600', color: colors.text, lineHeight: 23 },
    original: { width: '100%', height: 260, borderRadius: 18, backgroundColor: colors.bgSoft },
    originalPlaceholder: { height: 180, borderRadius: 18, backgroundColor: colors.bgSoft, alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.tan },
    fieldRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
    fieldLabel: { fontSize: 13.5, fontWeight: '700', color: colors.muted },
    fieldValue: { fontSize: 14.5, fontWeight: '800', color: colors.text, flexShrink: 1, textAlign: 'right' },
  });
