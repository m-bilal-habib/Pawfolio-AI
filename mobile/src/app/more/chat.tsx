import { Ionicons } from '@expo/vector-icons';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../components/BrandText';
import { callClinic, UrgentNudge } from '../../components/PreVisit';
import { Btn, Chip, ChipRow, PetSwitcher, Screen, ScreenHeader } from '../../components/ui';
import { fmtShort, fmtStamp } from '../../dates';
import { showAlert, useToast } from '../../feedback';
import { getPhoto } from '../../media';
import { shadow } from '../../pawfolio';
import { CLINIC, looksUrgent, useData } from '../../store';
import { Palette, useStyles, useTheme } from '../../theme';

const QUICK = ['I have a question about my visit', 'Can I get a copy of the records?', 'I need to change my appointment', 'I have a question about a medicine'];

export default function ChatScreen() {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const toast = useToast();
  const { activePetId, setActivePetId, petById, pets, messages, sendMessage } = useData();
  const pet = petById(activePetId) ?? pets[0];
  const [text, setText] = useState('');
  const [rec, setRec] = useState(false);
  const [secs, setSecs] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const thread = messages.filter((m) => m.petId === pet.id);
  const urgent = looksUrgent(text) || thread.slice(-1)[0]?.urgent;

  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80); }, [thread.length, pet.id]);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  const send = () => {
    if (!text.trim()) return;
    sendMessage(pet.id, { text: text.trim() });
    setText('');
  };
  const attach = () =>
    showAlert('Send a photo', 'Photos help the clinic see what you mean.', [
      { text: 'Take photo', onPress: () => setTimeout(async () => { const u = await getPhoto('camera'); if (u) sendMessage(pet.id, { photoUri: u }); }, 350) },
      { text: 'Choose from gallery', onPress: () => setTimeout(async () => { const u = await getPhoto('library'); if (u) sendMessage(pet.id, { photoUri: u }); }, 350) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  const toggleRec = () => {
    if (rec) {
      if (timer.current) clearInterval(timer.current);
      setRec(false);
      sendMessage(pet.id, { voice: `Voice message 0:${String(Math.max(secs, 1)).padStart(2, '0')}` });
      toast('Voice message sent (demo)');
    } else {
      setSecs(0);
      setRec(true);
      timer.current = setInterval(() => setSecs((s) => s + 1), 1000);
    }
  };

  let lastDay = '';
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen
        scroll={false}
        header={
          <ScreenHeader
            title="Chat with clinic"
            subtitle={CLINIC.name}
            back
            right={<Btn label="Call" icon="call" small onPress={callClinic} />}
          />
        }
      >
        <View style={styles.petBar}><PetSwitcher value={pet.id} onChange={setActivePetId} /></View>
        <ScrollView ref={scroll} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <Text style={styles.disclaimer}>The clinic team replies during opening hours (Mon–Sat, 9 AM – 6 PM). Messages here are not for emergencies. For urgent problems please call.</Text>
          {thread.length === 0 && <Text style={styles.empty}>No messages yet. Say hello 👋</Text>}
          {thread.map((m) => {
            const day = fmtShort(new Date(m.ts));
            const header = day !== lastDay ? day : null;
            lastDay = day;
            const mine = m.from === 'owner';
            return (
              <View key={m.id}>
                {header && <Text style={styles.day}>{header}</Text>}
                <View style={[styles.bubbleRow, mine && { justifyContent: 'flex-end' }]}>
                  <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
                    {!mine && <Text style={styles.who}>{CLINIC.name}</Text>}
                    {!!m.photoUri && <Image source={{ uri: m.photoUri }} style={styles.pic} />}
                    {!!m.voice && (
                      <View style={styles.voice}><Ionicons name="play-circle" size={26} color={mine ? colors.onPrimary : colors.tanInk} /><Text style={[styles.msg, mine && { color: colors.onPrimary }]}>{m.voice}</Text></View>
                    )}
                    {!!m.text && <Text style={[styles.msg, mine && { color: colors.onPrimary }]}>{m.text}</Text>}
                    <Text style={[styles.time, mine && { color: colors.onPrimarySoft }]}>{fmtStamp(m.ts).split(' · ').pop()}</Text>
                  </View>
                </View>
              </View>
            );
          })}
        </ScrollView>

        <View style={styles.composerWrap}>
          {urgent && <UrgentNudge />}
          {text === '' && !rec && (
            <ChipRow>{QUICK.map((q) => <Chip key={q} label={q} onPress={() => setText(q)} />)}</ChipRow>
          )}
          <View style={styles.composer}>
            <Pressable onPress={attach} style={styles.iconBtn} accessibilityLabel="Attach photo"><Ionicons name="camera-outline" size={24} color={colors.text} /></Pressable>
            {rec ? (
              <View style={styles.recBox}><View style={styles.recDot} /><Text style={styles.recText}>Recording… 0:{String(secs).padStart(2, '0')}</Text></View>
            ) : (
              <TextInput value={text} onChangeText={setText} placeholder={`Message about ${pet.name}…`} placeholderTextColor={colors.muted} style={styles.input} multiline accessibilityLabel="Message" />
            )}
            {text.trim() ? (
              <Pressable onPress={send} style={[styles.sendBtn]} accessibilityLabel="Send message"><Ionicons name="arrow-up" size={22} color={colors.onPrimary} /></Pressable>
            ) : (
              <Pressable onPress={toggleRec} style={[styles.sendBtn, rec && { backgroundColor: colors.terracotta }]} accessibilityLabel={rec ? 'Stop and send voice message' : 'Record voice message'}>
                <Ionicons name={rec ? 'stop' : 'mic'} size={21} color={rec ? '#fff' : colors.onPrimary} />
              </Pressable>
            )}
          </View>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    petBar: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 4 },
    list: { padding: 20, paddingBottom: 12, gap: 8 },
    disclaimer: { fontSize: 12.5, fontWeight: '600', color: colors.muted, textAlign: 'center', lineHeight: 18, backgroundColor: colors.bgSoft, borderRadius: 14, padding: 10, marginBottom: 8 },
    empty: { textAlign: 'center', color: colors.muted, fontWeight: '700', marginTop: 20 },
    day: { textAlign: 'center', fontSize: 12, fontWeight: '800', color: colors.muted, marginVertical: 8 },
    bubbleRow: { flexDirection: 'row', marginBottom: 6 },
    bubble: { maxWidth: '82%', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, gap: 4 },
    mine: { backgroundColor: colors.primary, borderBottomRightRadius: 6 },
    theirs: { backgroundColor: colors.card, borderBottomLeftRadius: 6, borderWidth: 1, borderColor: colors.line },
    who: { fontSize: 11.5, fontWeight: '800', color: colors.tanInk },
    msg: { fontSize: 15.5, fontWeight: '600', color: colors.text, lineHeight: 22 },
    time: { fontSize: 11, fontWeight: '700', color: colors.muted, alignSelf: 'flex-end' },
    pic: { width: 200, height: 150, borderRadius: 14 },
    voice: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    composerWrap: { padding: 12, paddingBottom: 18, gap: 10, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.line },
    composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
    iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
    input: { flex: 1, minHeight: 44, maxHeight: 110, backgroundColor: colors.card, borderRadius: 22, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 15.5, fontWeight: '600', color: colors.text },
    sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', ...shadow },
    recBox: { flex: 1, height: 44, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.terracottaSoft, borderRadius: 22, paddingHorizontal: 16 },
    recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.terracotta },
    recText: { fontSize: 15, fontWeight: '800', color: colors.terracottaDark },
  });
