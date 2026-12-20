import { showAlert } from '../feedback';
import { backendConfigured, signOut } from '../supabase';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { Text, TextInput } from './BrandText';
import { shadow } from '../pawfolio';
import { useProfile } from '../profile';
import { useData } from '../store';
import { validateOwnerContact } from '../visitDetails';
import { Palette, ThemeMode, useStyles, useTheme } from '../theme';
import { SheetModal } from './SheetModal';

// Change this to your real support address later.
export const SUPPORT_EMAIL = 'support@pawfolio.ai';

export const AVATAR_CHOICES = ['😊', '🐾', '🐶', '🐱', '🦔', '🌿', '✨', '💛'];

// =====================================================================
//  1. THEME  (Light / Dark / System, like Pettify)
// =====================================================================
const THEME_OPTIONS: {
  mode: ThemeMode;
  title: string;
  subtitle: string;
  icon: 'sunny-outline' | 'moon-outline' | 'phone-portrait-outline';
  iconColor: string;
}[] = [
  { mode: 'light', title: 'Light', subtitle: 'Always use light appearance', icon: 'sunny-outline', iconColor: '#E0A030' },
  { mode: 'dark', title: 'Dark', subtitle: 'Always use dark appearance', icon: 'moon-outline', iconColor: '#7D8FB3' },
  { mode: 'system', title: 'System', subtitle: 'Follow system appearance', icon: 'phone-portrait-outline', iconColor: '#9A8A7C' },
];

export function ThemeSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const styles = useStyles(makeStyles);
  const { colors, mode, setMode } = useTheme();

  return (
    <SheetModal visible={visible} title="Theme" onClose={onClose}>
      <ScrollView contentContainerStyle={styles.sheetScroll} showsVerticalScrollIndicator={false}>
        <View style={styles.groupCard}>
          {THEME_OPTIONS.map((opt, idx) => {
            const active = opt.mode === mode;
            return (
              <View key={opt.mode}>
                {idx > 0 && <View style={styles.divider} />}
                <Pressable
                  onPress={() => setMode(opt.mode)}
                  style={({ pressed }) => [styles.optionRow, pressed && styles.pressedSoft]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                >
                  <Ionicons name={opt.icon} size={26} color={opt.iconColor} />
                  <View style={styles.rowBody}>
                    <Text style={styles.rowTitle}>{opt.title}</Text>
                    <Text style={styles.rowSub}>{opt.subtitle}</Text>
                  </View>
                  {active && <Ionicons name="checkmark-circle" size={24} color={colors.sage} />}
                </Pressable>
              </View>
            );
          })}
        </View>
        <Text style={styles.footNote}>
          Light is the warm cream look. Dark is a cozy brown that is easier on the eyes at night.
        </Text>
      </ScrollView>
    </SheetModal>
  );
}

// =====================================================================
//  2. HELP & SUPPORT
// =====================================================================
export function HelpSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const styles = useStyles(makeStyles);
  const { colors, tile } = useTheme();

  const emailSupport = async () => {
    const url = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Pawfolio support')}`;
    try {
      await Linking.openURL(url);
    } catch {
      showAlert('Email Support', `Please write to us at ${SUPPORT_EMAIL}`);
    }
  };

  return (
    <SheetModal visible={visible} title="Help & Support" onClose={onClose}>
      <View style={styles.helpWrap}>
        <View style={[styles.helpIconTile, { backgroundColor: tile('#E2ECF2') }]}>
          <Ionicons name="help" size={34} color={colors.text} />
        </View>
        <Text style={styles.helpTitle}>Help & Support</Text>
        <Text style={styles.helpSub}>Get help and contact support</Text>

        <Pressable
          onPress={emailSupport}
          style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressedSoft]}
          accessibilityRole="button"
        >
          <Ionicons name="mail-outline" size={22} color={colors.onPrimary} />
          <Text style={styles.primaryBtnText}>Email Support</Text>
        </Pressable>

        <Text style={styles.helpNote}>
          For anything about your pet's health or medicines, please contact your clinic.
        </Text>
      </View>
    </SheetModal>
  );
}

// =====================================================================
//  3. EDIT PROFILE  (photo, name, email, phone, ...)
// =====================================================================
type PhotoMenu = null | 'menu' | 'emoji';

export function EditProfileSheet({
  visible,
  onClose,
  onDeleteAccount,
}: {
  visible: boolean;
  onClose: () => void;
  onDeleteAccount: () => void;
}) {
  const styles = useStyles(makeStyles);
  const { colors, tile } = useTheme();
  const { profile, setProfile, notificationsOn, setNotificationsOn } = useProfile();
  const { liveMode, saveOwnerContact } = useData();
  // With an account, name and phone are required: the clinic sees them on the pets' records.
  const accountMode = liveMode === 'live';

  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [phone, setPhone] = useState(profile.phone);
  const [whatsapp, setWhatsapp] = useState(profile.whatsapp ?? '');
  const [address, setAddress] = useState(profile.address ?? '');
  const [saving, setSaving] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(profile.photoUri);
  const [emoji, setEmoji] = useState(profile.avatarEmoji);
  const [photoMenu, setPhotoMenu] = useState<PhotoMenu>(null);

  // Every time the sheet opens, start from the saved profile.
  useEffect(() => {
    if (visible) {
      setName(profile.name);
      setEmail(profile.email);
      setPhone(profile.phone);
      setWhatsapp(profile.whatsapp ?? '');
      setAddress(profile.address ?? '');
      setPhotoUri(profile.photoUri);
      setEmoji(profile.avatarEmoji);
      setPhotoMenu(null);
    }
  }, [visible, profile]);

  const nameOk = name.trim().length > 0;
  const changed =
    name.trim() !== profile.name ||
    email.trim() !== profile.email ||
    phone.trim() !== profile.phone ||
    whatsapp.trim() !== (profile.whatsapp ?? '') ||
    address.trim() !== (profile.address ?? '') ||
    photoUri !== profile.photoUri ||
    emoji !== profile.avatarEmoji;

  const save = async () => {
    const cleanEmail = email.trim();
    if (cleanEmail && !/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      showAlert('Check your email', 'Please enter a valid email address, like name@example.com.');
      return;
    }
    if (accountMode) {
      const errors = validateOwnerContact({ name, phone, whatsapp, address });
      const first = Object.values(errors)[0];
      if (first) return showAlert('Check your details', first);
      setSaving(true);
      try {
        await saveOwnerContact({ name, phone, whatsapp, address });
      } catch (e) {
        setSaving(false);
        return showAlert('Could not save', (e as Error)?.message || 'Check your connection and try again.');
      }
      setSaving(false);
    }
    setProfile({
      name: name.trim(),
      email: cleanEmail,
      phone: phone.trim(),
      whatsapp: whatsapp.trim(),
      address: address.trim(),
      avatarEmoji: emoji,
      photoUri,
    });
    onClose();
  };

  // --- photo helpers ---
  // We close the small menu first and open the camera/gallery a moment later,
  // because iPhone cannot open two things at the same instant.
  const runAfterMenuCloses = (action: () => Promise<void>) => {
    setPhotoMenu(null);
    setTimeout(() => {
      action().catch(() => showAlert('Something went wrong', 'Please try again.'));
    }, 350);
  };

  const takePhoto = () =>
    runAfterMenuCloses(async () => {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        showAlert(
          'Camera access needed',
          'Please allow camera access for this app in your phone settings to take a photo.'
        );
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });
      if (!result.canceled && result.assets.length > 0) setPhotoUri(result.assets[0].uri);
    });

  const chooseFromGallery = () =>
    runAfterMenuCloses(async () => {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });
      if (!result.canceled && result.assets.length > 0) setPhotoUri(result.assets[0].uri);
    });

  const comingWithAccounts = (title: string) =>
    showAlert(title, 'This will work once you sign in. Sign-in is coming soon.');

  return (
    <SheetModal
      visible={visible}
      title="Edit Profile"
      onClose={onClose}
      onConfirm={() => void save()}
      confirmDisabled={!nameOk || !changed || saving}
    >
      <ScrollView
        contentContainerStyle={styles.sheetScroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {/* ---------- Profile picture ---------- */}
        <View style={styles.avatarSection}>
          <Pressable
            onPress={() => setPhotoMenu('menu')}
            style={({ pressed }) => [pressed && { transform: [{ scale: 0.97 }] }]}
            accessibilityRole="button"
            accessibilityLabel="Change profile photo"
          >
            <View style={styles.avatarRing}>
              {photoUri ? (
                <Image source={{ uri: photoUri }} style={styles.avatarPhoto} />
              ) : (
                <View style={styles.avatarInner}>
                  <Text style={styles.avatarEmoji}>{emoji}</Text>
                </View>
              )}
            </View>
            <View style={styles.cameraBadge}>
              <Ionicons name="camera" size={16} color={colors.onPrimary} />
            </View>
          </Pressable>
          <Text style={styles.avatarHint}>Tap to change photo</Text>
        </View>

        {/* ---------- Fields ---------- */}
        <View style={styles.field}>
          <View style={styles.labelRow}>
            <Ionicons name="person" size={16} color={colors.text} />
            <Text style={styles.label}>Name</Text>
            <Text style={styles.required}>*</Text>
          </View>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Enter your name"
            placeholderTextColor={colors.muted}
            style={styles.input}
            autoCapitalize="words"
            returnKeyType="next"
          />
        </View>

        <View style={styles.field}>
          <View style={styles.labelRow}>
            <Ionicons name="mail" size={16} color={colors.text} />
            <Text style={styles.label}>Email</Text>
          </View>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="Enter email address"
            placeholderTextColor={colors.muted}
            style={styles.input}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Text style={styles.fieldHint}>Used to back up your pets' records in an account.</Text>
        </View>

        <View style={styles.field}>
          <View style={styles.labelRow}>
            <Ionicons name="call" size={16} color={colors.text} />
            <Text style={styles.label}>Phone</Text>
            {accountMode && <Text style={styles.required}>*</Text>}
          </View>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            placeholder="Enter phone number"
            placeholderTextColor={colors.muted}
            style={styles.input}
            keyboardType="phone-pad"
          />
          {accountMode && <Text style={styles.fieldHint}>Your clinic sees your name and phone on your pets' records.</Text>}
        </View>

        <View style={styles.field}>
          <View style={styles.labelRow}>
            <Ionicons name="logo-whatsapp" size={16} color={colors.text} />
            <Text style={styles.label}>WhatsApp</Text>
          </View>
          <TextInput
            value={whatsapp}
            onChangeText={setWhatsapp}
            placeholder="Leave empty if it is the same as your phone"
            placeholderTextColor={colors.muted}
            style={styles.input}
            keyboardType="phone-pad"
          />
        </View>

        <View style={styles.field}>
          <View style={styles.labelRow}>
            <Ionicons name="location" size={16} color={colors.text} />
            <Text style={styles.label}>Address</Text>
          </View>
          <TextInput
            value={address}
            onChangeText={setAddress}
            placeholder="Area, city (optional)"
            placeholderTextColor={colors.muted}
            style={styles.input}
            maxLength={200}
          />
        </View>

        {/* ---------- Settings cards ---------- */}
        <View style={styles.settingCard}>
          <View style={[styles.settingIcon, { backgroundColor: tile('#F7E7CE') }]}>
            <Text style={styles.settingEmoji}>🔔</Text>
          </View>
          <View style={styles.rowBody}>
            <Text style={styles.rowTitle}>Notifications</Text>
            <Text style={styles.rowSub}>Get notified about important events</Text>
          </View>
          <Switch
            value={notificationsOn}
            onValueChange={setNotificationsOn}
            trackColor={{ false: colors.line, true: colors.sage }}
            thumbColor="#FFFFFF"
          />
        </View>

        <Pressable
          onPress={() => comingWithAccounts('Change Password')}
          style={({ pressed }) => [styles.settingCard, pressed && styles.pressedSoft]}
        >
          <View style={[styles.settingIcon, { backgroundColor: tile('#E2ECF2') }]}>
            <Text style={styles.settingEmoji}>🔑</Text>
          </View>
          <View style={styles.rowBody}>
            <Text style={styles.rowTitle}>Change Password</Text>
            <Text style={styles.rowSub}>Update your password</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.tanInk} />
        </Pressable>

        <Pressable
          onPress={() =>
            backendConfigured
              ? showAlert('Sign out?', 'You can sign in again any time with your email.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
                ])
              : comingWithAccounts('Logout')
          }
          style={({ pressed }) => [styles.settingCard, pressed && styles.pressedSoft]}
        >
          <View style={[styles.settingIcon, { backgroundColor: tile('#F7E7CE') }]}>
            <Text style={styles.settingEmoji}>🚪</Text>
          </View>
          <View style={styles.rowBody}>
            <Text style={styles.rowTitle}>Logout</Text>
            <Text style={styles.rowSub}>Sign out of your account</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.tanInk} />
        </Pressable>

        <Pressable
          onPress={onDeleteAccount}
          style={({ pressed }) => [styles.settingCard, styles.dangerCard, pressed && styles.pressedSoft]}
        >
          <View style={[styles.settingIcon, { backgroundColor: colors.terracottaSoft }]}>
            <Text style={styles.settingEmoji}>🗑️</Text>
          </View>
          <View style={styles.rowBody}>
            <Text style={[styles.rowTitle, { color: colors.terracottaDark }]}>Delete Account</Text>
            <Text style={styles.rowSub}>Permanently delete your account</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.terracottaDark} />
        </Pressable>
      </ScrollView>

      {/* ---------- "Change photo" menu (slides over the sheet) ---------- */}
      {photoMenu !== null && (
        <Pressable style={styles.overlay} onPress={() => setPhotoMenu(null)}>
          <Pressable style={styles.menuCard} onPress={(e) => e.stopPropagation()}>
            {photoMenu === 'menu' ? (
              <>
                <Text style={styles.menuTitle}>Profile photo</Text>

                <Pressable
                  onPress={takePhoto}
                  style={({ pressed }) => [styles.menuRow, pressed && styles.pressedSoft]}
                >
                  <View style={[styles.menuIcon, { backgroundColor: colors.bgSoft }]}>
                    <Ionicons name="camera-outline" size={20} color={colors.text} />
                  </View>
                  <Text style={styles.menuRowText}>Take a photo</Text>
                </Pressable>

                <Pressable
                  onPress={chooseFromGallery}
                  style={({ pressed }) => [styles.menuRow, pressed && styles.pressedSoft]}
                >
                  <View style={[styles.menuIcon, { backgroundColor: colors.bgSoft }]}>
                    <Ionicons name="images-outline" size={20} color={colors.text} />
                  </View>
                  <Text style={styles.menuRowText}>Choose from gallery</Text>
                </Pressable>

                <Pressable
                  onPress={() => setPhotoMenu('emoji')}
                  style={({ pressed }) => [styles.menuRow, pressed && styles.pressedSoft]}
                >
                  <View style={[styles.menuIcon, { backgroundColor: colors.bgSoft }]}>
                    <Ionicons name="happy-outline" size={20} color={colors.text} />
                  </View>
                  <Text style={styles.menuRowText}>Use an emoji instead</Text>
                </Pressable>

                {photoUri !== null && (
                  <Pressable
                    onPress={() => {
                      setPhotoUri(null);
                      setPhotoMenu(null);
                    }}
                    style={({ pressed }) => [styles.menuRow, pressed && styles.pressedSoft]}
                  >
                    <View style={[styles.menuIcon, { backgroundColor: colors.terracottaSoft }]}>
                      <Ionicons name="trash-outline" size={20} color={colors.terracottaDark} />
                    </View>
                    <Text style={[styles.menuRowText, { color: colors.terracottaDark }]}>Remove photo</Text>
                  </Pressable>
                )}

                <Pressable
                  onPress={() => setPhotoMenu(null)}
                  style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressedSoft]}
                >
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
              </>
            ) : (
              <>
                <View style={styles.menuHeaderRow}>
                  <Pressable onPress={() => setPhotoMenu('menu')} hitSlop={10}>
                    <Ionicons name="chevron-back" size={22} color={colors.text} />
                  </Pressable>
                  <Text style={styles.menuTitle}>Choose an emoji</Text>
                  <View style={{ width: 22 }} />
                </View>
                <View style={styles.emojiGrid}>
                  {AVATAR_CHOICES.map((em) => (
                    <Pressable
                      key={em}
                      onPress={() => {
                        setEmoji(em);
                        setPhotoUri(null);
                        setPhotoMenu(null);
                      }}
                      style={[styles.emojiChoice, !photoUri && emoji === em && styles.emojiChoiceActive]}
                    >
                      <Text style={{ fontSize: 26 }}>{em}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}
          </Pressable>
        </Pressable>
      )}
    </SheetModal>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    sheetScroll: { padding: 18, paddingBottom: 60, gap: 14 },
    pressedSoft: { opacity: 0.88, transform: [{ scale: 0.985 }] },

    // shared rows
    rowBody: { flex: 1 },
    rowTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
    rowSub: { fontSize: 13, fontWeight: '600', color: colors.muted, marginTop: 2, lineHeight: 18 },
    divider: { height: 1, backgroundColor: colors.line, marginLeft: 56 },

    // theme sheet
    groupCard: {
      backgroundColor: colors.card,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.line,
      borderBottomWidth: 3.5,
      paddingHorizontal: 6,
      ...shadow,
    },
    optionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      paddingVertical: 16,
      paddingHorizontal: 12,
    },
    footNote: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.muted,
      textAlign: 'center',
      paddingHorizontal: 18,
      lineHeight: 19,
    },

    // help sheet
    helpWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, paddingBottom: 90 },
    helpIconTile: {
      width: 72,
      height: 72,
      borderRadius: 36,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.tileBorder,
      borderBottomWidth: 3,
      borderBottomColor: colors.line,
    },
    helpTitle: { fontSize: 26, fontWeight: '800', color: colors.text, marginTop: 22 },
    helpSub: { fontSize: 15.5, fontWeight: '600', color: colors.muted, marginTop: 8 },
    primaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      alignSelf: 'stretch',
      backgroundColor: colors.primary,
      borderRadius: 18,
      paddingVertical: 16,
      marginTop: 28,
      borderBottomWidth: 3.5,
      borderBottomColor: colors.primaryEdge,
      ...shadow,
    },
    primaryBtnText: { color: colors.onPrimary, fontSize: 17, fontWeight: '800' },
    helpNote: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.muted,
      textAlign: 'center',
      marginTop: 18,
      paddingHorizontal: 20,
      lineHeight: 19,
    },

    // edit profile
    avatarSection: { alignItems: 'center', marginTop: 6, marginBottom: 6 },
    avatarRing: {
      width: 112,
      height: 112,
      borderRadius: 56,
      backgroundColor: colors.caramel,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 3,
      borderColor: colors.card,
      borderBottomWidth: 5,
      borderBottomColor: colors.tan,
      overflow: 'hidden',
      ...shadow,
      shadowOpacity: 0.18,
    },
    avatarInner: {
      width: 98,
      height: 98,
      borderRadius: 49,
      backgroundColor: colors.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarPhoto: { width: 98, height: 98, borderRadius: 49 },
    avatarEmoji: { fontSize: 50 },
    cameraBadge: {
      position: 'absolute',
      right: 0,
      bottom: 2,
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2.5,
      borderColor: colors.card,
      ...shadow,
    },
    avatarHint: { fontSize: 13.5, fontWeight: '700', color: colors.muted, marginTop: 12 },

    field: { gap: 8 },
    labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    label: { fontSize: 15, fontWeight: '800', color: colors.text },
    required: { fontSize: 15, fontWeight: '800', color: colors.terracotta },
    input: {
      backgroundColor: colors.card,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.line,
      paddingHorizontal: 14,
      paddingVertical: 13,
      fontSize: 15.5,
      fontWeight: '700',
      color: colors.text,
    },
    fieldHint: { fontSize: 12.5, fontWeight: '600', color: colors.muted },

    settingCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 13,
      backgroundColor: colors.card,
      borderRadius: 22,
      padding: 15,
      borderWidth: 1,
      borderColor: colors.line,
      borderBottomWidth: 3.5,
      ...shadow,
    },
    dangerCard: { borderColor: colors.terracotta, backgroundColor: colors.dangerBg },
    settingIcon: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.tileBorder,
      borderBottomWidth: 2,
      borderBottomColor: colors.line,
    },
    settingEmoji: { fontSize: 19 },

    // photo menu
    overlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: colors.backdrop,
      justifyContent: 'flex-end',
    },
    menuCard: {
      backgroundColor: colors.card,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      paddingHorizontal: 18,
      paddingTop: 20,
      paddingBottom: 36,
      borderTopWidth: 1.5,
      borderColor: colors.caramel,
      gap: 6,
    },
    menuHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    menuTitle: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 6, textAlign: 'center' },
    menuRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      paddingVertical: 10,
      paddingHorizontal: 6,
      borderRadius: 16,
    },
    menuIcon: {
      width: 40,
      height: 40,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    menuRowText: { fontSize: 16, fontWeight: '700', color: colors.text },
    cancelBtn: {
      marginTop: 8,
      alignItems: 'center',
      paddingVertical: 14,
      borderRadius: 16,
      backgroundColor: colors.bgSoft,
      borderWidth: 1,
      borderColor: colors.line,
    },
    cancelText: { fontSize: 16, fontWeight: '800', color: colors.text },
    emojiGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
      marginTop: 14,
      justifyContent: 'center',
    },
    emojiChoice: {
      width: 56,
      height: 56,
      borderRadius: 18,
      backgroundColor: colors.bgSoft,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
      borderColor: colors.line,
    },
    emojiChoiceActive: {
      borderColor: colors.primary,
      backgroundColor: colors.card,
      transform: [{ scale: 1.06 }],
    },
  });
