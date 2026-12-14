import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Text, TextInput } from './BrandText';
import { showAlert, useToast } from '../feedback';
import { shadow } from '../pawfolio';
import { useProfile } from '../profile';
import { fmtFull, startOfToday } from '../dates';
import { useData } from '../store';
import { backendConfigured, signOut } from '../supabase';
import { Palette, ThemeMode, useStyles, useTheme } from '../theme';
import { FadeIn } from './FadeIn';
import { ModalScreen } from './ModalScreen';
import { PawPrints } from './PawPrints';
import { EditProfileSheet, HelpSheet, ThemeSheet } from './ProfileSheets';
import { AboutSheet, GeneralSheet, LegalSheet, NotificationPrefsSheet, PrivacySheet, SubscriptionSheet } from './SettingsSheets';
import { Card, ListRow, SectionTitle, ToggleRow } from './ui';
import { appVersion } from '../appInfo';

const THEME_SUBTITLE: Record<ThemeMode, string> = {
  light: 'Light · warm cream',
  dark: 'Dark · cozy brown',
  system: 'System · follows your phone',
};

type Sheet = null | 'edit' | 'theme' | 'help' | 'general' | 'notif' | 'privacy' | 'policy' | 'terms' | 'plan' | 'about' | 'account';

export function ProfileView({ onClose }: { onClose: () => void }) {
  const styles = useStyles(makeStyles);
  const { colors, mode } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { profile, setProfile, notificationsOn } = useProfile();
  const { settings, updateSettings, pets, members, unreadCount, vaccines, documents, visits } = useData();

  // With the backend on, this screen is only reachable signed in: the data already lives in the account.
  const [hasAccount, setHasAccount] = useState(backendConfigured);
  const [syncing, setSyncing] = useState(false);
  const [lastSynced, setLastSynced] = useState('Data synced with Cloud');
  const [sheet, setSheet] = useState<Sheet>(null);
  const [emailInput, setEmailInput] = useState('');

  const avatarFloat = useRef(new Animated.Value(0)).current;
  const syncSpin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(avatarFloat, { toValue: 1, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(avatarFloat, { toValue: 0, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [avatarFloat]);
  const avatarTranslateY = avatarFloat.interpolate({ inputRange: [0, 1], outputRange: [0, -5] });
  const spinRotate = syncSpin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  const handleSyncNow = () => {
    if (syncing) return;
    setSyncing(true);
    setLastSynced('Syncing your pet records...');
    syncSpin.setValue(0);
    Animated.timing(syncSpin, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start(() => {
      setSyncing(false);
      setLastSynced('Data synced just now ✓');
    });
  };

  const handleCreateAccount = () => {
    const email = emailInput.trim();
    if (!/\S+@\S+\.\S+/.test(email)) {
      showAlert('Enter a valid email', 'Please type an email address like you@example.com to back up your pets.');
      return;
    }
    setHasAccount(true);
    setProfile({ ...profile, email });
    setSheet(null);
    showAlert('Account linked! 🎉', `Your Pawfolio records are now backed up to ${email}. (Demo: nothing is sent anywhere.)`);
  };

  const handleDeleteAccount = () =>
    showAlert('Delete Account?', 'This will permanently remove your Pawfolio profile and pet data from this device. Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { setHasAccount(false); setProfile({ ...profile, email: '' }); showAlert('Account removed', 'Your account data has been cleared. (Demo: sample pets stay for testing.)'); } },
    ]);

  const exportData = async () => {
    const text = [
      `Pawfolio export · ${fmtFull(startOfToday())}`,
      `Owner: ${profile.name}`,
      ...pets.map((p) => `• ${p.name} (${[p.species, p.breed].filter(Boolean).join(', ')}) — ${vaccines.filter((v) => v.petId === p.id).length} vaccines, ${visits.filter((v) => v.petId === p.id && v.status === 'completed').length} past visits, ${documents.filter((d) => d.petId === p.id).length} documents`),
    ].join('\n');
    try { await Share.share({ message: text }); } catch { toast('Could not open sharing'); }
  };

  const go = (href: string) => router.push(href as never);
  const closeSheet = () => setSheet(null);
  const petNames = pets.map((p) => p.name).join(' & ');

  return (
    <ModalScreen>
      <PawPrints />
      <View style={styles.topBar}>
        <Pressable onPress={onClose} style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Profile & Settings</Text>
        <View style={{ width: 42 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <FadeIn>
          <View style={styles.heroWrap}>
            <Pressable onPress={() => setSheet('edit')} style={({ pressed }) => [pressed && { transform: [{ scale: 0.96 }] }]} accessibilityRole="button" accessibilityLabel="Edit profile">
              <Animated.View style={[styles.avatarOuter, { transform: [{ translateY: avatarTranslateY }] }]}>
                {profile.photoUri ? (
                  <Image source={{ uri: profile.photoUri }} style={styles.avatarPhoto} />
                ) : (
                  <View style={styles.avatarInner}><Text style={styles.avatarEmoji}>{profile.avatarEmoji}</Text></View>
                )}
                <View style={styles.editBadge}><Ionicons name="pencil" size={14} color={colors.onPrimary} /></View>
              </Animated.View>
            </Pressable>
            <Text style={styles.userName}>{profile.name}</Text>
            {!!profile.email && <Text style={styles.lastLogin}>{profile.email}</Text>}
            <View style={[styles.statusPill, hasAccount && styles.statusPillActive]}>
              <Text style={[styles.statusPillText, hasAccount && styles.statusPillTextActive]}>{hasAccount ? '✓ Signed in · synced to your account' : 'No account yet · data stays on this device'}</Text>
            </View>
          </View>
        </FadeIn>

        {!hasAccount && (
          <FadeIn delay={40}>
            <Card tone="accent" onPress={() => setSheet('account')}>
              <ListRow emoji="🛡️" tint="#8FA58A" title="Keep your data in an account" subtitle="Otherwise the pets stay on this device only" last onPress={() => setSheet('account')} />
            </Card>
          </FadeIn>
        )}

        <SectionTitle title="Shortcuts" />
        <FadeIn delay={60}>
          <Card style={styles.group}>
            <ListRow emoji="🐾" tint="#D4A77E" title="My pets" subtitle={petNames} onPress={() => go('/more/pets')} />
            <ListRow emoji="🏡" tint="#8FA58A" title="Household" subtitle={`${members.length} ${members.length === 1 ? 'person' : 'people'} · invite family or a sitter`} onPress={() => go('/more/household')} />
            <ListRow emoji="🔔" tint="#F7E7CE" title="Notifications" subtitle={unreadCount ? `${unreadCount} new` : 'All caught up'} onPress={() => go('/more/notifications')} last />
          </Card>
        </FadeIn>

        <SectionTitle title="Preferences" />
        <FadeIn delay={90}>
          <Card style={styles.group}>
            <ToggleRow emoji="🧓" tint="#E3EADF" title="Simple Mode" subtitle="Bigger buttons and only what is due now on Today" value={settings.simpleMode} onValueChange={(v) => { updateSettings({ simpleMode: v }); toast(v ? 'Simple Mode on' : 'Simple Mode off'); }} />
            <ListRow emoji="🔔" tint="#F7E7CE" title="Notification settings" subtitle={notificationsOn ? 'On · choose what to hear about' : 'Off'} onPress={() => setSheet('notif')} />
            <ListRow emoji="🎨" tint="#EFE4EE" title="Theme" subtitle={THEME_SUBTITLE[mode]} onPress={() => setSheet('theme')} />
            <ListRow emoji="🌐" tint="#E3EADF" title="Language & units" subtitle={`${settings.language} · ${settings.units}`} onPress={() => setSheet('general')} last />
          </Card>
        </FadeIn>

        <SectionTitle title="Data" />
        <FadeIn delay={120}>
          <Card style={styles.group}>
            <Pressable onPress={handleSyncNow} accessibilityRole="button">
              <View style={styles.syncRow}>
                <View style={styles.syncTile}>
                  <Animated.View style={{ transform: [{ rotate: spinRotate }] }}><Text style={{ fontSize: 19 }}>☁️</Text></Animated.View>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Sync</Text>
                  <Text style={styles.rowSub}>{lastSynced}</Text>
                </View>
                <View style={styles.syncCheck}><Ionicons name="checkmark" size={14} color="#FFFFFF" /></View>
              </View>
            </Pressable>
            <ListRow emoji="📤" tint="#E2ECF2" title="Export my records" subtitle="Send a summary to yourself or your vet" onPress={exportData} />
            <ListRow emoji="🔒" tint="#DFEBE8" title="Privacy settings" subtitle="Lock, sharing and data rights" onPress={() => setSheet('privacy')} last />
          </Card>
        </FadeIn>

        <SectionTitle title="About" />
        <FadeIn delay={150}>
          <Card style={styles.group}>
            <ListRow emoji="👑" tint="#F7E7CE" title="Subscription" subtitle="Pawfolio Free" onPress={() => setSheet('plan')} />
            <ListRow emoji="❓" tint="#E2ECF2" title="Help & Support" subtitle="Get help and contact support" onPress={() => setSheet('help')} />
            <ListRow emoji="✋" tint="#F3E8DA" title="Privacy Policy" onPress={() => setSheet('policy')} />
            <ListRow emoji="📄" tint="#F3E8DA" title="Terms of Service" onPress={() => setSheet('terms')} />
            <ListRow emoji="ℹ️" tint="#DFEBE8" title="About Pawfolio" subtitle={`Version ${appVersion}`} onPress={() => setSheet('about')} last />
          </Card>
        </FadeIn>

        {backendConfigured && (
          <FadeIn delay={170}>
            <Card style={styles.group}>
              <ListRow
                emoji="🚪"
                tint="#F3E8DA"
                title="Sign out / Switch account"
                subtitle={profile.email ? `Signed in as ${profile.email}` : 'Sign in with another email'}
                onPress={() =>
                  showAlert('Sign out?', 'You can sign in again any time, with this or another email.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
                  ])
                }
                last
              />
            </Card>
          </FadeIn>
        )}

        <FadeIn delay={180}>
          <Card style={[styles.group, { borderWidth: 1.5, borderColor: colors.terracotta }]}>
            <ListRow emoji="🗑️" tint="#D99578" title="Delete Account" subtitle="Permanently delete your account" danger onPress={handleDeleteAccount} last />
          </Card>
        </FadeIn>
        <Text style={styles.footer}>Pawfolio does not give medical advice.</Text>
      </ScrollView>

      <EditProfileSheet visible={sheet === 'edit'} onClose={closeSheet} onDeleteAccount={handleDeleteAccount} />
      <ThemeSheet visible={sheet === 'theme'} onClose={closeSheet} />
      <HelpSheet visible={sheet === 'help'} onClose={closeSheet} />
      <GeneralSheet visible={sheet === 'general'} onClose={closeSheet} />
      <NotificationPrefsSheet visible={sheet === 'notif'} onClose={closeSheet} />
      <PrivacySheet visible={sheet === 'privacy'} onClose={closeSheet} onOpenPolicy={() => setSheet('policy')} />
      <LegalSheet visible={sheet === 'policy'} kind="policy" onClose={closeSheet} />
      <LegalSheet visible={sheet === 'terms'} kind="terms" onClose={closeSheet} />
      <SubscriptionSheet visible={sheet === 'plan'} onClose={closeSheet} />
      <AboutSheet visible={sheet === 'about'} onClose={closeSheet} />

      <Modal visible={sheet === 'account'} transparent animationType="fade" onRequestClose={closeSheet}>
        <Pressable style={styles.modalBackdrop} onPress={closeSheet}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Back up Pawfolio 🛡️</Text>
            <Text style={styles.modalSub}>Keep {petNames}'s records safe across all your devices.</Text>
            <TextInput value={emailInput} onChangeText={setEmailInput} placeholder="you@example.com" placeholderTextColor={colors.muted} keyboardType="email-address" autoCapitalize="none" style={styles.modalInput} accessibilityLabel="Email" />
            <Pressable onPress={handleCreateAccount} style={({ pressed }) => [styles.modalPrimaryBtn, pressed && styles.pressed]} accessibilityRole="button">
              <Text style={styles.modalPrimaryText}>Continue</Text>
            </Pressable>
            <Text style={styles.modalNote}>Full sign-up (password and verification) is added in the final version.</Text>
          </Pressable>
        </Pressable>
      </Modal>
    </ModalScreen>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: Platform.OS === 'android' ? 10 : 6, paddingBottom: 8 },
    backBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line, borderBottomWidth: 2.5, ...shadow },
    headerTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
    scrollContent: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 110, gap: 12 },
    heroWrap: { alignItems: 'center', marginBottom: 6 },
    avatarOuter: { width: 108, height: 108, borderRadius: 54, backgroundColor: colors.caramel, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.card, borderBottomWidth: 5, borderBottomColor: colors.tan, ...shadow, shadowOpacity: 0.18 },
    avatarInner: { width: 94, height: 94, borderRadius: 47, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
    avatarEmoji: { fontSize: 48 },
    avatarPhoto: { width: 94, height: 94, borderRadius: 47 },
    editBadge: { position: 'absolute', right: 2, top: 2, width: 30, height: 30, borderRadius: 15, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: colors.card, ...shadow },
    userName: { fontSize: 26, fontWeight: '800', color: colors.text, marginTop: 14 },
    statusPill: { marginTop: 6, backgroundColor: colors.bgSoft, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: colors.line },
    statusPillActive: { backgroundColor: colors.sageSoft, borderColor: colors.sage },
    statusPillText: { fontSize: 13, fontWeight: '700', color: colors.muted },
    statusPillTextActive: { color: colors.sageDark },
    lastLogin: { fontSize: 13, fontWeight: '600', color: colors.muted, marginTop: 2 },
    group: { paddingVertical: 2, paddingHorizontal: 16 },
    syncRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
    syncTile: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.bgSoft, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.tileBorder },
    rowTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
    rowSub: { fontSize: 13, fontWeight: '600', color: colors.muted, marginTop: 2 },
    syncCheck: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#3E8E41', alignItems: 'center', justifyContent: 'center' },
    footer: { fontSize: 12.5, fontWeight: '700', color: colors.muted, textAlign: 'center', marginTop: 6 },
    modalBackdrop: { flex: 1, backgroundColor: colors.backdrop, justifyContent: 'center', alignItems: 'center', padding: 22 },
    modalCard: { backgroundColor: colors.card, borderRadius: 26, padding: 20, borderWidth: 1.5, borderColor: colors.caramel, borderBottomWidth: 4, borderBottomColor: colors.line, width: '100%', maxWidth: 440, ...shadow },
    modalTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
    modalSub: { fontSize: 13.5, fontWeight: '600', color: colors.muted, marginTop: 4 },
    modalNote: { fontSize: 12, fontWeight: '600', color: colors.muted, marginTop: 10, textAlign: 'center' },
    modalInput: { marginTop: 16, backgroundColor: colors.bgSoft, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15.5, fontWeight: '700', color: colors.text, borderWidth: 1, borderColor: colors.line },
    modalPrimaryBtn: { marginTop: 16, backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 14, alignItems: 'center', borderBottomWidth: 3, borderBottomColor: colors.primaryEdge },
    modalPrimaryText: { color: colors.onPrimary, fontSize: 16, fontWeight: '800' },
    pressed: { opacity: 0.85, transform: [{ scale: 0.94 }] },
  });
