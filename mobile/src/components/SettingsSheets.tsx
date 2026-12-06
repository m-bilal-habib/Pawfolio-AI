import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { showAlert, useToast } from '../feedback';
import { useProfile } from '../profile';
import { useData } from '../store';
import { Palette, useStyles, useTheme } from '../theme';
import { SheetModal } from './SheetModal';
import { Btn, Card, Chip, ChipRow, ListRow, Pill, ToggleRow } from './ui';

export const LANGUAGES = ['English', 'Urdu (اردو)', 'Arabic', 'Spanish', 'French'];

type P = { visible: boolean; onClose: () => void };

// ------------------------------------------------------------ Language & units
export function GeneralSheet({ visible, onClose }: P) {
  const styles = useStyles(makeStyles);
  const toast = useToast();
  const { settings, updateSettings } = useData();
  return (
    <SheetModal visible={visible} title="Language & units" onClose={onClose}>
      <View style={{ gap: 20 }}>
        <View style={{ gap: 10 }}>
          <Text style={styles.label}>Language</Text>
          <Card style={{ paddingVertical: 4 }}>
            {LANGUAGES.map((l, i) => (
              <ListRow key={l} title={l} last={i === LANGUAGES.length - 1} onPress={() => { updateSettings({ language: l }); toast(l === 'English' ? 'Language: English' : `${l} saved. Full translation comes with the final app.`); }} right={settings.language === l ? <Ionicons name="checkmark-circle" size={22} color="#8FA58A" /> : <View />} />
            ))}
          </Card>
        </View>
        <View style={{ gap: 10 }}>
          <Text style={styles.label}>Weight units</Text>
          <ChipRow wrap>
            <Chip label="Kilograms (kg)" active={settings.units === 'kg'} onPress={() => updateSettings({ units: 'kg' })} />
            <Chip label="Pounds (lb)" active={settings.units === 'lb'} onPress={() => updateSettings({ units: 'lb' })} />
          </ChipRow>
        </View>
      </View>
    </SheetModal>
  );
}

// ------------------------------------------------------------ Notifications
export function NotificationPrefsSheet({ visible, onClose }: P) {
  const styles = useStyles(makeStyles);
  const { notificationsOn, setNotificationsOn } = useProfile();
  const { settings, updateNotif } = useData();
  const n = settings.notif;
  return (
    <SheetModal visible={visible} title="Notifications" onClose={onClose}>
      <View style={{ gap: 16 }}>
        <Card style={{ paddingVertical: 4 }}>
          <ToggleRow emoji="🔔" tint="#F7E7CE" title="Allow notifications" subtitle="Turn everything on or off" value={notificationsOn} onValueChange={setNotificationsOn} last />
        </Card>
        <Text style={styles.label}>What to tell me about</Text>
        <Card style={{ paddingVertical: 4, opacity: notificationsOn ? 1 : 0.5 }} >
          <ToggleRow emoji="💊" tint="#F7E2D8" title="Medicine doses" subtitle="When a dose is due" value={n.doses && notificationsOn} onValueChange={(v) => notificationsOn && updateNotif({ doses: v })} />
          <ToggleRow emoji="🩺" tint="#F1E5D8" title="Visits" subtitle="Reminders, queue and check-in" value={n.visits && notificationsOn} onValueChange={(v) => notificationsOn && updateNotif({ visits: v })} />
          <ToggleRow emoji="💉" tint="#E3EADF" title="Vaccines" subtitle="When a vaccine is coming due" value={n.vaccines && notificationsOn} onValueChange={(v) => notificationsOn && updateNotif({ vaccines: v })} />
          <ToggleRow emoji="💬" tint="#E2ECF2" title="Clinic messages" value={n.messages && notificationsOn} onValueChange={(v) => notificationsOn && updateNotif({ messages: v })} />
          <ToggleRow emoji="🗓️" tint="#DFEBE8" title="Routine tasks" subtitle="Walks, feeding, grooming" value={n.routine && notificationsOn} onValueChange={(v) => notificationsOn && updateNotif({ routine: v })} />
          <ToggleRow emoji="🌙" tint="#EFE4EE" title="Quiet hours" subtitle="No sounds from 10 PM to 7 AM" value={n.quiet && notificationsOn} onValueChange={(v) => notificationsOn && updateNotif({ quiet: v })} last />
        </Card>
        <Text style={styles.note}>Demo: choices are saved for this session. Real phone notifications are connected with the backend.</Text>
      </View>
    </SheetModal>
  );
}

// ------------------------------------------------------------ Privacy
export function PrivacySheet({ visible, onClose, onOpenPolicy }: P & { onOpenPolicy: () => void }) {
  const styles = useStyles(makeStyles);
  const toast = useToast();
  const { settings, updatePrivacy, setShareOff } = useDataPrivacy();
  const p = settings.privacy;
  return (
    <SheetModal visible={visible} title="Privacy settings" onClose={onClose}>
      <View style={{ gap: 16 }}>
        <Card style={{ paddingVertical: 4 }}>
          <ToggleRow emoji="🔐" tint="#DFEBE8" title="Lock with Face ID / fingerprint" subtitle="Ask before opening the app" value={p.biometric} onValueChange={(v) => updatePrivacy({ biometric: v })} />
          <ToggleRow emoji="🙈" tint="#EFE4EE" title="Hide details on lock screen" subtitle="Hide pet names in notifications" value={p.hideOnLock} onValueChange={(v) => updatePrivacy({ hideOnLock: v })} />
          <ToggleRow emoji="🩺" tint="#E3EADF" title="Share verified records with my clinic" subtitle="Lets the clinic see records they created" value={p.shareVerifiedWithVets} onValueChange={(v) => updatePrivacy({ shareVerifiedWithVets: v })} />
          <ToggleRow emoji="📊" tint="#F7E7CE" title="Help improve Pawfolio" subtitle="Share anonymous usage numbers" value={p.analytics} onValueChange={(v) => updatePrivacy({ analytics: v })} last />
        </Card>
        <Card style={{ paddingVertical: 4 }}>
          <ListRow icon="link-outline" title="Turn off all share links" subtitle="Other clinics lose access" onPress={() => { const n = setShareOff(); toast(n ? `${n} link${n > 1 ? 's' : ''} turned off` : 'No active links'); }} />
          <ListRow icon="document-text-outline" title="Read the privacy policy" onPress={onOpenPolicy} last />
        </Card>
        <Text style={styles.note}>Your rights: you can ask to see, correct or delete your data at any time.</Text>
        <Btn label="Delete my data…" icon="trash-outline" variant="danger" onPress={() => showAlert('Delete all my data?', 'In the full app this removes your records from the server. In this demo nothing is sent anywhere.', [{ text: 'Cancel', style: 'cancel' }, { text: 'I understand', onPress: () => toast('Request noted (demo)') }])} />
      </View>
    </SheetModal>
  );
}
function useDataPrivacy() {
  const d = useData();
  return { settings: d.settings, updatePrivacy: d.updatePrivacy, setShareOff: () => { const act = d.shareLinks.filter((l) => !l.revoked); act.forEach((l) => d.revokeShareLink(l.id)); return act.length; } };
}

// ------------------------------------------------------------ Legal text
const POLICY = [
  ['What we keep', 'Your name, email, your pets and the records you or your clinic add (visits, medicines, vaccines, documents, notes).'],
  ['Who sees it', 'You and the people you add to your household. Your clinic sees records it created and what you choose to share. Other clinics only see what you share with a time-limited link.'],
  ['What we do not do', 'We do not sell your data. We do not show ads based on your pet\'s health records.'],
  ['Verified vs reported', 'Records from your clinic are marked “Verified by clinic”. Things you add yourself are marked “Reported by you · not verified”.'],
  ['Your choices', 'You can edit or delete what you added, turn share links off, and ask for your data to be exported or deleted.'],
];
const TERMS = [
  ['What Pawfolio is', 'Pawfolio helps you keep pet records, reminders and visit information in one place.'],
  ['What it is not', 'Pawfolio does not diagnose, prescribe or give medical advice. It cannot tell you how serious a problem is. For any health concern, contact your vet. In an emergency, call the clinic or an emergency vet right away.'],
  ['Your records', 'You are responsible for what you add yourself. Entries you add are not checked by the clinic unless they say so.'],
  ['Reminders', 'Reminders can be late or missed (for example if your phone is off). Please do not rely on them alone for important medicines.'],
  ['Demo version', 'This is a student project demo. Data in this version is made up and is not stored on a server.'],
];
export function LegalSheet({ visible, onClose, kind }: P & { kind: 'policy' | 'terms' }) {
  const styles = useStyles(makeStyles);
  const rows = kind === 'policy' ? POLICY : TERMS;
  return (
    <SheetModal visible={visible} title={kind === 'policy' ? 'Privacy policy' : 'Terms of service'} onClose={onClose}>
      <View style={{ gap: 14 }}>
        <Pill label={kind === 'policy' ? 'Summary · demo text' : 'Summary · demo text'} icon="information-circle-outline" />
        {rows.map(([h, t]) => (
          <View key={h} style={{ gap: 4 }}>
            <Text style={styles.h}>{h}</Text>
            <Text style={styles.body}>{t}</Text>
          </View>
        ))}
        <Text style={styles.note}>Last updated: this demo build.</Text>
      </View>
    </SheetModal>
  );
}

// ------------------------------------------------------------ Subscription
export function SubscriptionSheet({ visible, onClose }: P) {
  const styles = useStyles(makeStyles);
  const toast = useToast();
  const { colors } = useTheme();
  return (
    <SheetModal visible={visible} title="Subscription" onClose={onClose}>
      <View style={{ gap: 14 }}>
        <Card tone="accent" style={{ gap: 8 }}>
          <Pill tone="sage" label="Your plan" />
          <Text style={styles.plan}>Pawfolio Free</Text>
          <Text style={styles.body}>Pets, medicines, schedule, visits, timeline, vaccination card and chat with your clinic.</Text>
        </Card>
        <Card style={{ gap: 8 }}>
          <Pill tone="dark" label="👑 Coming soon" />
          <Text style={styles.plan}>Pawfolio Plus</Text>
          {['More than 3 pets', 'Extra household members', 'Longer share links', 'Priority support'].map((f) => (
            <View key={f} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Ionicons name="checkmark-circle" size={18} color={colors.sage} />
              <Text style={styles.body}>{f}</Text>
            </View>
          ))}
          <Btn label="Tell me when it is ready" icon="notifications-outline" onPress={() => { toast('We will let you know 🐾'); onClose(); }} style={{ marginTop: 6 }} />
        </Card>
        <Text style={styles.note}>No payment is needed. Nothing is charged in this demo.</Text>
      </View>
    </SheetModal>
  );
}

// ------------------------------------------------------------ About
export function AboutSheet({ visible, onClose }: P) {
  const styles = useStyles(makeStyles);
  return (
    <SheetModal visible={visible} title="About Pawfolio" onClose={onClose}>
      <View style={{ gap: 14, alignItems: 'center' }}>
        <Text style={{ fontSize: 60 }}>🐾</Text>
        <Text style={styles.plan}>Pawfolio AI</Text>
        <Text style={styles.note}>Version 1.3.0 · demo build</Text>
        <Card tone="sand" style={{ gap: 6, alignSelf: 'stretch' }}>
          <Text style={styles.h}>Important</Text>
          <Text style={styles.body}>Pawfolio does not diagnose, prescribe or give medical advice. Records from your clinic are marked ✓ Verified. Things you add are marked “Reported by you · not verified”.</Text>
        </Card>
        <Card style={{ gap: 6, alignSelf: 'stretch' }}>
          <Text style={styles.h}>Made for pet owners</Text>
          <Text style={styles.body}>A final-year project. The vet website is built by a teammate and connects to this app.</Text>
        </Card>
      </View>
    </SheetModal>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    label: { fontSize: 15, fontWeight: '800', color: colors.text },
    h: { fontSize: 16, fontWeight: '800', color: colors.text },
    body: { fontSize: 15, fontWeight: '600', color: colors.text, lineHeight: 22 },
    note: { fontSize: 13, fontWeight: '600', color: colors.muted, lineHeight: 19 },
    plan: { fontSize: 24, fontWeight: '900', color: colors.text },
  });
