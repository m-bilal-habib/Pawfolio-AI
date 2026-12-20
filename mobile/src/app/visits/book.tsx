import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/BrandText';
import { callClinic } from '../../components/PreVisit';
import { Btn, Card, Field, IconTile, PetSwitcher, Screen, ScreenHeader, SectionTitle, StepDots } from '../../components/ui';
import { addDays, fmtWeekday, fromISO, relativeDay, startOfToday, toISO, DAY_NAMES } from '../../dates';
import { useToast } from '../../feedback';
import { CLINIC, slotsFor, useData, Visit } from '../../store';
import { Palette, useStyles, useTheme } from '../../theme';

const MIN_PER_PERSON = 12;

const REASONS = [
  { id: 'checkup', emoji: '🩺', title: 'Check-up', text: 'A regular health check', tint: '#8FA58A' },
  { id: 'vaccine', emoji: '💉', title: 'Vaccination', text: 'Vaccines or boosters', tint: '#D4A77E' },
  { id: 'unwell', emoji: '🤒', title: 'Not feeling well', text: 'See the vet soon', tint: '#D99578' },
  { id: 'followup', emoji: '🔁', title: 'Follow-up', text: 'A recheck after a visit', tint: '#B68B65' },
  { id: 'emergency', emoji: '🚨', title: 'Emergency', text: 'Needs help right now', tint: '#D99578' },
] as const;

export default function BookVisit() {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  // reason / clinicId / note: pre-filled from a clinic reminder ("Vaccine due", "Follow-up visit").
  const params = useLocalSearchParams<{ petId?: string; reschedule?: string; reason?: string; clinicId?: string; note?: string }>();
  const { pets, petById, visits, bookVisit, rescheduleVisit, activePetId, setActivePetId, clinicsForPet } = useData();

  const existing = params.reschedule ? visits.find((v) => v.id === params.reschedule) : undefined;
  const [petId, setPetId] = useState(existing?.petId ?? params.petId ?? activePetId);
  const presetReason = REASONS.some((r) => r.id === params.reason) ? params.reason! : null;
  const [reasonId, setReasonId] = useState<string | null>(existing?.reasonId ?? presetReason);
  const [step, setStep] = useState(existing || presetReason ? 1 : 0);
  const [dateISO, setDateISO] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [note, setNote] = useState(params.note ?? '');
  const [done, setDone] = useState<Visit | null>(null);

  const pet = petById(petId) ?? pets[0];
  // Which clinic the request goes to (live mode). Defaults to where this pet was seen most recently.
  const clinicOptions = clinicsForPet(pet.id);
  const [clinicChoice, setClinicChoice] = useState<string | null>(params.clinicId ?? null);
  const clinic = clinicOptions.find((c) => c.id === clinicChoice) ?? clinicOptions[0];
  const clinicName = clinic?.name ?? CLINIC.name;
  const reason = REASONS.find((r) => r.id === reasonId);
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDays(startOfToday(), i)), []);
  const slots = useMemo(() => (dateISO ? slotsFor(dateISO, visits.filter((v) => v.id !== existing?.id)) : []), [dateISO, visits, existing?.id]);
  const chosen = slots.find((s) => s.time === time);
  const urgent = reasonId === 'emergency';

  // "Not feeling well" jumps to the soonest day that has a free slot
  useEffect(() => {
    if (step !== 1 || dateISO) return;
    for (const d of days) {
      const iso = toISO(d);
      const s = slotsFor(iso, visits);
      const first = s.find((x) => !x.taken);
      if (first && (reasonId === 'unwell' || reasonId === 'emergency' || !reasonId)) {
        setDateISO(iso);
        if (reasonId === 'unwell') setTime(first.time);
        return;
      }
      if (first) {
        // default to tomorrow-ish for normal visits
        continue;
      }
    }
    const firstOpen = days.find((d) => slotsFor(toISO(d), visits).some((x) => !x.taken));
    if (firstOpen) setDateISO(toISO(firstOpen));
  }, [step, dateISO, reasonId, days, visits]);

  const pickReason = (id: string) => {
    setReasonId(id);
    setStep(id === 'emergency' ? 0 : 1);
  };

  const confirm = () => {
    if (!dateISO || !time || !chosen) return;
    if (existing) {
      rescheduleVisit(existing.id, dateISO, time, chosen.ahead);
      toast('Visit moved ✓');
      router.replace('/visits');
      return;
    }
    const v = bookVisit({ petId, dateISO, time, reason: reason?.title ?? 'Visit', reasonId: reason?.id ?? 'checkup', note: note.trim() || undefined, ahead: chosen.ahead, clinicId: clinic?.id });
    setDone(v);
    setStep(3);
  };

  // ---------------------------------------------------------------- success
  if (done) {
    return (
      <Screen header={<ScreenHeader title={done.pending ? 'Request sent' : 'Booked!'} back onBack={() => router.replace('/visits')} fallback="/visits" />}>
        <Card tone="sage" delay={0} style={{ alignItems: 'center', gap: 10, paddingVertical: 26 }}>
          <Text style={{ fontSize: 54 }}>{done.pending ? '📨' : '🎉'}</Text>
          <Text style={styles.bigTitle}>{done.pending ? `Request sent for ${pet.name}` : `See you soon, ${pet.name}!`}</Text>
          <Text style={styles.centerText}>{done.reason} with {done.vet}</Text>
          <Text style={styles.bigWhen}>{fmtWeekday(fromISO(done.dateISO))} · {done.time}</Text>
        </Card>
        {done.pending ? (
          <Card tone="accent" delay={120} style={{ alignItems: 'center', gap: 6 }}>
            <Text style={styles.small}>NOT CONFIRMED YET</Text>
            <Text style={styles.centerText}>
              The clinic will confirm this time, suggest another one, or tell you if it cannot be done. You will get a message here, and your token once it is confirmed.
            </Text>
          </Card>
        ) : null}
        {done.pending ? null : <Card tone="accent" delay={120} style={{ alignItems: 'center', gap: 4 }}>
          <Text style={styles.small}>YOUR TOKEN</Text>
          <Text style={styles.token}>{done.token}</Text>
          <Text style={styles.centerText}>
            About {done.queueAhead} {done.queueAhead === 1 ? 'person' : 'people'} before you · ~{(done.queueAhead ?? 0) * MIN_PER_PERSON} min wait
          </Text>
        </Card>}
        <Card delay={240} style={{ gap: 12 }}>
          <Text style={styles.sectionBold}>What happens next</Text>
          <Step icon="calendar" text={done.pending ? 'Shown in your Schedule as requested.' : 'Added to your Schedule.'} />
          <Step icon="notifications" text={done.pending ? 'We will tell you as soon as the clinic replies.' : 'We will remind you 1 hour before.'} />
          <Step icon="document-text" text="Add a quick note or answer 4 questions before you go." />
        </Card>
        <Btn label="View my visit" icon="medkit" onPress={() => router.replace('/visits')} />
        <Btn label="See it in Schedule" icon="calendar-outline" variant="secondary" onPress={() => router.replace('/schedule')} />
      </Screen>
    );
  }

  const back = () => {
    if (existing) return router.back();
    if (step === 0) return router.back();
    if (step === 1) { setStep(0); setDateISO(null); setTime(null); return; }
    setStep(1);
  };

  return (
    <Screen
      header={<ScreenHeader title={existing ? 'Reschedule' : 'Book a visit'} subtitle={existing ? `${existing.reason} · ${pet.name}` : clinicName} back onBack={back} fallback="/visits" />}
      footer={
        step >= 1 ? (
          <View style={styles.footer}>
            {step === 1 ? (
              <Btn label={time ? `Continue · ${time}` : 'Pick a time'} disabled={!time} onPress={() => (existing ? confirm() : setStep(2))} />
            ) : (
              <Btn label="Confirm booking" icon="checkmark-circle" onPress={confirm} />
            )}
          </View>
        ) : undefined
      }
    >
      {!existing && <StepDots step={Math.min(step, 2)} total={3} />}

      {/* ---------------- Step 0: reason ---------------- */}
      {step === 0 && (
        <>
          {pets.length > 1 && (
            <View style={{ gap: 8 }}>
              <Text style={styles.label}>Who is it for?</Text>
              <PetSwitcher value={petId} onChange={(id) => { setPetId(id); setActivePetId(id); }} />
            </View>
          )}
          <Text style={styles.question}>What is the visit for?</Text>
          <View style={styles.grid}>
            {REASONS.map((r, i) => (
              <Pressable
                key={r.id}
                onPress={() => pickReason(r.id)}
                style={({ pressed }) => [styles.tile, i === 4 && styles.tileWide, reasonId === r.id && styles.tileOn, pressed && { opacity: 0.88, transform: [{ scale: 0.98 }] }]}
                accessibilityRole="button"
                accessibilityLabel={r.title}
              >
                <IconTile emoji={r.emoji} size={54} tint={r.tint} />
                <Text style={styles.tileTitle}>{r.title}</Text>
                <Text style={styles.tileText}>{r.text}</Text>
              </Pressable>
            ))}
          </View>

          {urgent && (
            <Card tone="terracotta" delay={0} style={{ gap: 12, borderWidth: 1.5, borderColor: colors.terracotta }}>
              <Text style={styles.urgentTitle}>🚨 Please call the clinic now</Text>
              <Text style={styles.urgentText}>
                For an emergency, the fastest help is a phone call. Pawfolio cannot judge how serious something is.
              </Text>
              <Btn label={CLINIC.phone ? `Call ${CLINIC.phone}` : 'Call the clinic'} icon="call" onPress={callClinic} />
              {!!CLINIC.address && <Text style={styles.urgentText}>📍 {CLINIC.address}</Text>}
              <Text style={styles.urgentText}>If the clinic is closed, go to the nearest emergency vet.</Text>
              <Btn label="Book the soonest slot instead" variant="secondary" small onPress={() => setStep(1)} />
            </Card>
          )}
        </>
      )}

      {/* ---------------- Step 1: date & time ---------------- */}
      {step === 1 && (
        <>
          <View style={styles.whoRow}>
            <IconTile emoji={reason?.emoji ?? '🩺'} tint={reason?.tint} />
            <View style={styles.flex}>
              <Text style={styles.reasonTitle}>{reason?.title ?? 'Visit'}</Text>
              <Text style={styles.small2}>{pet.emoji} {pet.name}</Text>
            </View>
            {!existing && <Btn label="Change" small variant="ghost" onPress={() => { setStep(0); setDateISO(null); setTime(null); }} />}
          </View>
          {reasonId === 'unwell' && (
            <Card tone="sand" style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Ionicons name="flash" size={18} color={colors.tanInk} />
              <Text style={[styles.small2, styles.flex]}>We picked the soonest free time. If you are worried, you can also call the clinic.</Text>
              <Btn label="Call" small variant="secondary" icon="call-outline" onPress={callClinic} />
            </Card>
          )}

          <SectionTitle title="Pick a day" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 20 }}>
            {days.map((d) => {
              const iso = toISO(d);
              const closed = d.getDay() === 0;
              const full = !closed && !slotsFor(iso, visits).some((s) => !s.taken);
              const on = dateISO === iso;
              const off = closed || full;
              return (
                <Pressable
                  key={iso}
                  disabled={off}
                  onPress={() => { setDateISO(iso); setTime(null); }}
                  style={[styles.day, on && styles.dayOn, off && { opacity: 0.4 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`${fmtWeekday(d)}${closed ? ', closed' : full ? ', full' : ''}`}
                >
                  <Text style={[styles.dayName, on && styles.dayTextOn]}>{DAY_NAMES[d.getDay()].slice(0, 3)}</Text>
                  <Text style={[styles.dayNum, on && styles.dayTextOn]}>{d.getDate()}</Text>
                  <Text style={[styles.dayTag, on && styles.dayTextOn]}>{closed ? 'Closed' : full ? 'Full' : relativeDay(d) === 'Today' ? 'Today' : relativeDay(d) === 'Tomorrow' ? 'Tmrw' : ' '}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <SectionTitle title="Pick a time" />
          {dateISO && slots.length > 0 ? (
            <View style={styles.slotGrid}>
              {slots.map((s) => (
                <Pressable
                  key={s.time}
                  disabled={s.taken}
                  onPress={() => setTime(s.time)}
                  style={[styles.slot, time === s.time && styles.slotOn, s.taken && styles.slotTaken]}
                  accessibilityRole="button"
                  accessibilityLabel={`${s.time}${s.taken ? ', taken' : ''}`}
                >
                  <Text style={[styles.slotText, time === s.time && styles.dayTextOn, s.taken && { textDecorationLine: 'line-through' }]}>{s.time}</Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Card tone="sand"><Text style={styles.centerText}>No free times this day. Please pick another day.</Text></Card>
          )}

          {chosen && (
            <Card tone="sage" delay={0} style={{ gap: 4 }}>
              <Text style={styles.sectionBold}>Estimated wait</Text>
              <Text style={styles.small2}>
                About {chosen.ahead} {chosen.ahead === 1 ? 'person' : 'people'} booked before this time · around {chosen.ahead * MIN_PER_PERSON} min. This is an estimate and can change.
              </Text>
            </Card>
          )}
        </>
      )}

      {/* ---------------- Step 2: review ---------------- */}
      {step === 2 && dateISO && time && (
        <>
          <Card style={{ gap: 14 }}>
            <Text style={styles.sectionBold}>Check your booking</Text>
            <ReviewRow icon="paw" label="Pet" value={`${pet.emoji} ${pet.name}`} />
            <ReviewRow icon="medkit" label="Reason" value={reason?.title ?? 'Visit'} />
            <ReviewRow icon="calendar" label="Day" value={fmtWeekday(fromISO(dateISO))} />
            <ReviewRow icon="time" label="Time" value={time} />
            {clinicOptions.length > 1 && !existing ? (
              <View style={{ gap: 8 }}>
                <ReviewRow icon="location" label="Where" value="" />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Choose the clinic">
                  {clinicOptions.map((c) => {
                    const on = c.id === clinic?.id;
                    return (
                      <Pressable
                        key={c.id}
                        onPress={() => setClinicChoice(c.id)}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        style={[styles.clinicChip, on && styles.clinicChipOn]}
                      >
                        <Text style={[styles.clinicChipText, on && styles.clinicChipTextOn]}>{c.name}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : (
              <ReviewRow icon="location" label="Where" value={existing ? existing.vet.replace(/ team$/, '') : clinicName} />
            )}
          </Card>
          <Field label="Anything the vet should know? (optional)" value={note} onChangeText={setNote} multiline placeholder="e.g. Scratching the left ear since Monday" />
          <Text style={styles.small2}>
            {clinicOptions.length > 0
              ? `${clinicName} will confirm the time. You get your token and a reminder once it is confirmed.`
              : 'You will get a token, your place in the queue, and a reminder 1 hour before.'}
          </Text>
        </>
      )}
    </Screen>
  );
}

function Step({ icon, text }: { icon: React.ComponentProps<typeof Ionicons>['name']; text: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Ionicons name={icon} size={20} color={colors.tanInk} />
      <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: colors.text }}>{text}</Text>
    </View>
  );
}

function ReviewRow({ icon, label, value }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Ionicons name={icon} size={19} color={colors.tanInk} />
      <Text style={{ width: 66, fontSize: 14, fontWeight: '700', color: colors.muted }}>{label}</Text>
      <Text style={{ flex: 1, fontSize: 15.5, fontWeight: '800', color: colors.text }}>{value}</Text>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    clinicChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.bgSoft },
    clinicChipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    clinicChipText: { fontSize: 13.5, fontWeight: '700', color: colors.text },
    clinicChipTextOn: { color: colors.onPrimary },
    footer: { padding: 16, paddingBottom: 22, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.line },
    question: { fontSize: 24, fontWeight: '800', color: colors.text },
    label: { fontSize: 14.5, fontWeight: '800', color: colors.text },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    tile: { width: '47.8%', flexGrow: 1, backgroundColor: colors.card, borderRadius: 22, padding: 16, gap: 6, alignItems: 'flex-start', borderWidth: 1.5, borderColor: colors.line, borderBottomWidth: 3.5, borderBottomColor: colors.line },
    tileWide: { width: '100%' },
    tileOn: { borderColor: colors.primary, borderBottomColor: colors.primaryEdge },
    tileTitle: { fontSize: 16.5, fontWeight: '800', color: colors.text, marginTop: 6 },
    tileText: { fontSize: 13, fontWeight: '600', color: colors.muted },
    urgentTitle: { fontSize: 19, fontWeight: '800', color: colors.terracottaDark },
    urgentText: { fontSize: 14.5, fontWeight: '600', color: colors.terracottaDark, lineHeight: 21 },
    whoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    reasonTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
    small2: { fontSize: 13.5, fontWeight: '600', color: colors.muted, lineHeight: 19 },
    day: { width: 64, backgroundColor: colors.card, borderRadius: 20, paddingVertical: 12, alignItems: 'center', gap: 2, borderWidth: 1, borderColor: colors.line },
    dayOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    dayName: { fontSize: 12.5, fontWeight: '800', color: colors.muted },
    dayNum: { fontSize: 22, fontWeight: '900', color: colors.text },
    dayTag: { fontSize: 10.5, fontWeight: '800', color: colors.tanInk },
    dayTextOn: { color: colors.onPrimary },
    slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    slot: { width: '30.5%', flexGrow: 1, backgroundColor: colors.card, borderRadius: 14, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: colors.line },
    slotOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    slotTaken: { backgroundColor: colors.bgSoft, opacity: 0.55 },
    slotText: { fontSize: 14, fontWeight: '800', color: colors.text },
    bigTitle: { fontSize: 24, fontWeight: '900', color: colors.sageDark },
    bigWhen: { fontSize: 18, fontWeight: '800', color: colors.text, marginTop: 4 },
    centerText: { fontSize: 14.5, fontWeight: '600', color: colors.muted, textAlign: 'center', lineHeight: 21 },
    small: { fontSize: 12, fontWeight: '800', letterSpacing: 1.4, color: colors.muted },
    token: { fontSize: 50, fontWeight: '900', color: colors.text, letterSpacing: 1 },
    sectionBold: { fontSize: 17, fontWeight: '800', color: colors.text },
  });
