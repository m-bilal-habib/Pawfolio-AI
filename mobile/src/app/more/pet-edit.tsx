import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../components/BrandText';
import { CalendarPickerModal } from '../../components/CalendarPickerModal';
import { Btn, Chip, ChipRow, Field, Screen, ScreenHeader, ToggleRow } from '../../components/ui';
import { fmtFull, fromISO, startOfToday, toISO } from '../../dates';
import { showAlert, useToast } from '../../feedback';
import { getPhoto } from '../../media';
import { PET_EMOJIS, useData } from '../../store';
import { Palette, useStyles } from '../../theme';

export default function PetEdit() {
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { petById, addPet, updatePet, settings } = useData();
  const existing = id ? petById(id) : undefined;

  const [name, setName] = useState(existing?.name ?? '');
  const [emoji, setEmoji] = useState(existing?.emoji ?? '🐶');
  const [photo, setPhoto] = useState<string | null>(existing?.photoUri ?? null);
  const [species, setSpecies] = useState<'Dog' | 'Cat' | 'Other'>(existing?.species ?? 'Dog');
  const [breed, setBreed] = useState(existing?.breed ?? '');
  const [sex, setSex] = useState<'Male' | 'Female' | ''>(existing?.sex ?? '');
  // Empty until someone picks the date of birth: nothing is guessed.
  const [birth, setBirth] = useState(existing?.birthISO ?? '');
  const [weight, setWeight] = useState(existing ? String(settings.units === 'kg' ? existing.weightKg : (existing.weightKg * 2.20462).toFixed(1)) : '');
  const [neutered, setNeutered] = useState(existing?.neutered ?? false);
  const [chip, setChip] = useState(existing?.microchip ?? '');
  const [allergies, setAllergies] = useState(existing?.allergies.join(', ') ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [calOpen, setCalOpen] = useState(false);

  const choosePhoto = () =>
    showAlert('Pet photo', 'Choose how to add a picture', [
      { text: 'Take photo', onPress: () => setTimeout(async () => { const u = await getPhoto('camera', { square: true }); if (u) setPhoto(u); }, 350) },
      { text: 'Choose from gallery', onPress: () => setTimeout(async () => { const u = await getPhoto('library', { square: true }); if (u) setPhoto(u); }, 350) },
      ...(photo ? [{ text: 'Remove photo', style: 'destructive' as const, onPress: () => setPhoto(null) }] : []),
      { text: 'Cancel', style: 'cancel' as const },
    ]);

  const w = parseFloat(weight.replace(',', '.'));
  const valid = name.trim().length > 0 && !Number.isNaN(w) && w > 0;
  const save = () => {
    if (!valid) return;
    const kg = settings.units === 'kg' ? w : Math.round((w / 2.20462) * 10) / 10;
    const patch = {
      name: name.trim(), emoji, photoUri: photo, species, breed: breed.trim(), sex, weightKg: kg,
      // A date picked here is exact; an unchanged clinic estimate keeps its "estimated" mark.
      ...(birth !== (existing?.birthISO ?? '') ? { birthISO: birth, dobIsApprox: false } : {}),
      // An unrecorded answer stays unrecorded unless the owner switches it on.
      neutered: existing?.neutered == null && !neutered ? (existing?.neutered ?? null) : neutered, microchip: chip.trim(), allergies: allergies.split(',').map((a) => a.trim()).filter(Boolean), notes: notes.trim(),
    };
    if (existing) {
      updatePet(existing.id, patch);
      toast(`${patch.name} updated ✓`);
      router.back();
    } else {
      const newId = addPet({ ...patch, birthISO: birth, dobIsApprox: false });
      toast(`${patch.name} added 🐾`);
      router.replace(`/more/pet/${newId}`);
    }
  };

  return (
    <Screen
      header={<ScreenHeader title={existing ? `Edit ${existing.name}` : 'Add a pet'} back fallback="/more/pets" />}
      footer={<View style={styles.footer}><Btn label={existing ? 'Save changes' : 'Add pet'} icon="checkmark-circle" disabled={!valid} onPress={save} /></View>}
    >
      <View style={{ alignItems: 'center', gap: 10 }}>
        <Pressable onPress={choosePhoto} style={styles.photo} accessibilityRole="button" accessibilityLabel="Change pet photo">
          {photo ? <Image source={{ uri: photo }} style={styles.photoImg} /> : <Text style={{ fontSize: 56 }}>{emoji}</Text>}
          <View style={styles.cam}><Text style={{ fontSize: 15 }}>📷</Text></View>
        </Pressable>
        <Text style={styles.hint}>Tap to take or choose a photo</Text>
      </View>

      <View style={{ gap: 8 }}>
        <Text style={styles.label}>Or pick an emoji</Text>
        <ChipRow>{PET_EMOJIS.map((e) => <Chip key={e} label="" emoji={e} active={emoji === e && !photo} onPress={() => { setEmoji(e); setPhoto(null); }} />)}</ChipRow>
      </View>

      <Field label="Name" required value={name} onChangeText={setName} placeholder="e.g. Bruno" autoCapitalize="words" maxLength={24} />

      <View style={{ gap: 8 }}>
        <Text style={styles.label}>Species</Text>
        <ChipRow wrap>{(['Dog', 'Cat', 'Other'] as const).map((s) => <Chip key={s} label={s} active={species === s} onPress={() => setSpecies(s)} />)}</ChipRow>
      </View>
      <Field label="Breed" value={breed} onChangeText={setBreed} placeholder="e.g. Beagle" autoCapitalize="words" />
      <View style={{ gap: 8 }}>
        <Text style={styles.label}>Sex</Text>
        <ChipRow wrap>{(['Male', 'Female'] as const).map((s) => <Chip key={s} label={s} active={sex === s} onPress={() => setSex(s)} />)}</ChipRow>
      </View>

      <View style={{ gap: 8 }}>
        <Text style={styles.label}>Date of birth</Text>
        <Pressable onPress={() => setCalOpen(true)} style={styles.dateBtn} accessibilityRole="button" accessibilityLabel="Choose the date of birth">
          <Text style={styles.dateText}>📅 {birth && !(existing?.dobIsApprox && birth === existing.birthISO) ? fmtFull(fromISO(birth)) : 'Not recorded: tap to choose the exact date'}</Text>
        </Pressable>
        <Text style={styles.hint}>Your vet's reports show the exact age from this date.</Text>
      </View>

      <Field label={`Weight (${settings.units})`} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" placeholder="e.g. 11.4" required hint="Entered by you. Your vet confirms weight at visits." />
      <ToggleRow title="Neutered / spayed" value={neutered} onValueChange={setNeutered} last />
      <Field label="Microchip number (optional)" value={chip} onChangeText={setChip} placeholder="15 digits" keyboardType="numbers-and-punctuation" />
      <Field label="Allergies you noticed (optional)" value={allergies} onChangeText={setAllergies} placeholder="Separate with commas" hint="Saved as “Reported by you · not verified”." />
      <Field label="Notes (optional)" value={notes} onChangeText={setNotes} multiline placeholder="Anything useful: favourite toy, fears…" />

      <CalendarPickerModal visible={calOpen} selectedDate={birth ? fromISO(birth) : startOfToday()} title="Date of birth" onSelectDate={(d) => setBirth(toISO(d))} onClose={() => setCalOpen(false)} />
    </Screen>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    footer: { padding: 16, paddingBottom: 22, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.line },
    photo: { width: 118, height: 118, borderRadius: 59, backgroundColor: colors.bgSoft, borderWidth: 3, borderColor: colors.caramel, alignItems: 'center', justifyContent: 'center' },
    photoImg: { width: 112, height: 112, borderRadius: 56 },
    cam: { position: 'absolute', right: -2, bottom: 2, width: 36, height: 36, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
    hint: { fontSize: 13, fontWeight: '600', color: colors.muted },
    label: { fontSize: 14.5, fontWeight: '800', color: colors.text },
    dateBtn: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingVertical: 14 },
    dateText: { fontSize: 15.5, fontWeight: '700', color: colors.text },
  });
