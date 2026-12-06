import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { BREED_NOTES, DIET, EDU_DISCLAIMER } from '../../content';
import { Btn, Card, Pill, PetSwitcher, Screen, ScreenHeader, SectionTitle } from '../../components/ui';
import { useData } from '../../store';
import { Palette, useStyles } from '../../theme';

export default function DietScreen() {
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const { activePetId, setActivePetId, petById, pets, tasks } = useData();
  const pet = petById(activePetId) ?? pets[0];
  const d = DIET[pet.species];
  const note = BREED_NOTES.find((b) => pet.breed.toLowerCase().includes(b.match));
  const meals = tasks.filter((t) => t.petId === pet.id && t.type === 'feeding');
  return (
    <Screen header={<ScreenHeader title="Diet plan" subtitle={`General feeding info · ${pet.species}`} back />}>
      <PetSwitcher value={pet.id} onChange={setActivePetId} />
      <Card tone="sand" style={{ gap: 6 }}>
        <Pill label="General information" icon="information-circle-outline" />
        <Text style={styles.body}>{EDU_DISCLAIMER} Demo text: in the real app your clinic reviews it.</Text>
      </Card>

      <Card delay={0} style={{ gap: 10 }}>
        <Text style={styles.h}>🍽️ Meals</Text>
        <Text style={styles.body}>{d.meals}</Text>
        {note && (
          <View style={styles.note}>
            <Text style={styles.noteTitle}>About {pet.breed}s</Text>
            <Text style={styles.body}>{note.note}</Text>
          </View>
        )}
      </Card>

      <Card delay={80} style={{ gap: 10 }}>
        <Text style={styles.h}>{pet.name}'s feeding times</Text>
        {meals.length ? meals.map((m) => <Text key={m.id} style={styles.body}>• {m.time} · {m.title}</Text>) : <Text style={styles.body}>No feeding times in the routine yet.</Text>}
        <Btn label="Edit in weekly routine" icon="calendar-outline" variant="secondary" small onPress={() => router.push('/more/routine')} />
      </Card>

      <Card delay={140} style={{ gap: 10 }}>
        <Text style={styles.h}>👍 Good habits</Text>
        {d.tips.map((t) => <Text key={t} style={styles.body}>• {t}</Text>)}
      </Card>

      <Card tone="terracotta" delay={200} style={{ gap: 10 }}>
        <Text style={[styles.h, { color: styles.warn.color }]}>🚫 Usually not safe</Text>
        {d.avoid.map((t) => <Text key={t} style={[styles.body, styles.warn]}>• {t}</Text>)}
        <Text style={[styles.small, styles.warn]}>If your pet eats any of these, call the clinic.</Text>
      </Card>

      <SectionTitle title="Questions about food?" />
      <Btn label="Ask the clinic in chat" icon="chatbubble-ellipses-outline" onPress={() => router.push('/more/chat')} />
      <Text style={styles.small}>Your vet can tell you the right food and amount for {pet.name}'s age, weight and health.</Text>
    </Screen>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    h: { fontSize: 18, fontWeight: '800', color: colors.text },
    body: { fontSize: 15, fontWeight: '600', color: colors.text, lineHeight: 22 },
    small: { fontSize: 13, fontWeight: '600', color: colors.muted, lineHeight: 19 },
    note: { backgroundColor: colors.sageSoft, borderRadius: 16, padding: 14, gap: 4 },
    noteTitle: { fontSize: 14, fontWeight: '800', color: colors.sageDark },
    warn: { color: colors.terracottaDark },
  });
