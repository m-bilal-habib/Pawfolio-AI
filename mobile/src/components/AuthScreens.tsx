import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from './BrandText';
import type { Pet } from '../store';
import { validateOwnerContact, type OwnerContactErrors, type OwnerContactInput } from '../visitDetails';
import { demoLoginEnabled, sendEmailCode, signInAsDemoOwner, signInWithPassword, signOut, verifyEmailCode } from '../supabase';
import { RESEND_COOLDOWN_S, codeProblem, emailProblem, friendlyAuthMessage, isEmailLimit, normalizeCode, waitSeconds } from '../authRules';
import { Palette, useStyles, useTheme } from '../theme';

// =====================================================================
//  Sign-in and first-pet screens. Shown by the data store before the app itself:
//  signed out -> SignInScreen; no contact details yet -> ContactScreen; no pet -> WelcomeScreen. Web and Expo Go.
// =====================================================================

type Tab = 'login' | 'signup';

/** The Pawfolio bookplate mark (built by scripts/build-brand-assets.mjs). */
const BRAND_MARK = require('../../assets/images/brand-mark.png');

/**
 * Log in: email and password, or an emailed code for owners without a password.
 * Sign up: an emailed code verifies the address and creates the account (no password needed).
 */
export function SignInScreen() {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const [tab, setTab] = useState<Tab>('login');
  const [loginByCode, setLoginByCode] = useState(false);
  const byCode = tab === 'signup' || loginByCode;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [emailLimited, setEmailLimited] = useState(false);
  const [wait, setWait] = useState(0);

  // Resend countdown, one tick a second.
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const reset = () => {
    setError('');
    setEmailLimited(false);
  };
  const switchTab = (next: Tab, withCode = false) => {
    setTab(next);
    setLoginByCode(withCode);
    setCodeSent(false);
    setCode('');
    reset();
  };

  const run = async (task: () => Promise<void>) => {
    reset();
    const problem = emailProblem(email);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      await task();
    } catch (e) {
      const message = e instanceof Error ? e.message : '';
      setError(friendlyAuthMessage(message));
      if (isEmailLimit(message)) setEmailLimited(true);
      const secs = waitSeconds(message);
      if (secs !== null) setWait(secs);
    } finally {
      setBusy(false);
    }
  };

  const logIn = () =>
    run(async () => {
      if (!password) throw new Error('Enter your password.');
      await signInWithPassword(email, password);
    });
  const sendCode = () =>
    run(async () => {
      if (wait > 0) throw new Error(`An email was sent a moment ago. You can ask for another in ${wait} seconds; meanwhile, use the code from that email.`);
      await sendEmailCode(email);
      setCodeSent(true);
      setWait(RESEND_COOLDOWN_S);
    });
  const verify = () =>
    run(async () => {
      const problem = codeProblem(code);
      if (problem) throw new Error(problem);
      await verifyEmailCode(email, normalizeCode(code));
    });
  const enterCode = () => {
    reset();
    const problem = emailProblem(email);
    if (problem) return setError(problem);
    setCodeSent(true);
  };

  return (
    <Wrap>
      <Image source={BRAND_MARK} style={styles.logo} accessible={false} />
      <Text style={styles.title}>Pawfolio</Text>
      <Text style={styles.sub}>Your pet's health records, medicines and visits, kept in step with your clinic.</Text>

      <View style={styles.tabs} accessibilityRole="tablist">
        {(
          [
            ['login', 'Log in'],
            ['signup', 'Sign up'],
          ] as const
        ).map(([key, label]) => (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === key }}
            onPress={() => switchTab(key)}
            style={[styles.tab, tab === key && styles.tabOn]}
          >
            <Text style={[styles.tabText, tab === key && styles.tabTextOn]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {tab === 'signup' && !codeSent && <Text style={styles.sub}>New to Pawfolio? Verify your email to create your account.</Text>}

      {codeSent ? (
        <>
          <Text style={[styles.note, { color: colors.sageDark }]}>
            {tab === 'signup' ? 'We sent a verification code' : 'We sent a sign-in code'} to {email.trim()}. {Platform.OS === 'web' ? "Type it below, or open the email's link on this device." : 'Type it below.'}
          </Text>
          <Input label="Code from the email" value={code} onChangeText={setCode} placeholder="e.g. 12345678" keyboardType="number-pad" onSubmit={verify} />
          <Button label={tab === 'signup' ? 'Verify and create my account' : 'Log in with code'} onPress={verify} busy={busy} />
          <Pressable onPress={sendCode} disabled={busy || wait > 0} accessibilityRole="button">
            <Text style={[styles.link, wait > 0 && { color: colors.muted }]}>{wait > 0 ? `Send again in ${wait} s` : 'Send the email again'}</Text>
          </Pressable>
          <Pressable onPress={() => { setCodeSent(false); setCode(''); reset(); }} accessibilityRole="button">
            <Text style={styles.link}>Use a different email</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Input label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" onSubmit={byCode ? sendCode : undefined} />
          {!byCode && <Input label="Password" value={password} onChangeText={setPassword} placeholder="Your password" secure onSubmit={logIn} />}
          <Button
            label={!byCode ? 'Log in' : `${tab === 'signup' ? 'Send verification code' : 'Email me a sign-in code'}${wait > 0 ? ` (${wait} s)` : ''}`}
            onPress={byCode ? sendCode : logIn}
            busy={busy}
            disabled={byCode && wait > 0}
          />
          {tab === 'login' && (
            <Pressable onPress={() => switchTab('login', !loginByCode)} accessibilityRole="button">
              <Text style={styles.link}>{loginByCode ? 'Use my password instead' : "Don't have a password yet? Log in with an email code"}</Text>
            </Pressable>
          )}
          {byCode && (
            <Pressable onPress={enterCode} accessibilityRole="button">
              <Text style={styles.link}>Already got a code? Enter it here</Text>
            </Pressable>
          )}
        </>
      )}

      {!!error && <Text style={[styles.note, { color: colors.terracottaDark }]} accessibilityRole="alert">{error}</Text>}
      {emailLimited && !codeSent && (
        <Pressable onPress={() => switchTab('login')} accessibilityRole="button">
          <Text style={styles.link}>Log in with a password instead</Text>
        </Pressable>
      )}

      {demoLoginEnabled && (
        <>
          <View style={[styles.divider, { borderColor: colors.line }]} />
          <Text style={styles.sub}>Just looking? Try Pawfolio with a sample pet owner.</Text>
          <Button
            label="Try the demo"
            variant="secondary"
            busy={busy}
            onPress={() => {
              setError('');
              setBusy(true);
              signInAsDemoOwner().catch((e) => {
                setError(e instanceof Error ? e.message : 'Demo sign-in failed.');
                setBusy(false);
              });
            }}
          />
        </>
      )}
    </Wrap>
  );
}

const SPECIES: Pet['species'][] = ['Dog', 'Cat', 'Other'];
const EMOJI: Record<Pet['species'], string> = { Dog: '🐶', Cat: '🐱', Other: '🐾' };

/** A real account with no pet: add one, or claim the record the clinic already made. */
export function WelcomeScreen({
  addPet,
  claimCode,
}: {
  addPet: (p: Omit<Pet, 'id' | 'doses'>) => string;
  claimCode: (code: string) => Promise<void>;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const [name, setName] = useState('');
  const [species, setSpecies] = useState<Pet['species']>('Dog');
  // Nothing pre-picked: an unanswered field is saved as "not recorded", not as a guess.
  const [sex, setSex] = useState<Pet['sex']>('');
  const [breed, setBreed] = useState('');
  const [codeText, setCodeText] = useState('');
  const [busy, setBusy] = useState<'pet' | 'code' | null>(null);
  const [error, setError] = useState('');

  const save = () => {
    setError('');
    if (!name.trim()) return setError("Enter your pet's name.");
    setBusy('pet');
    addPet({
      name: name.trim(), emoji: EMOJI[species], species, breed: breed.trim(), sex,
      birthISO: '', weightKg: 0, neutered: null, microchip: '', photoUri: null, allergies: [], notes: '',
    });
  };
  const claim = async () => {
    setError('');
    // Accept the bare code or the whole link the clinic sent (…/share/<code> or …?claim=<code>).
    const raw = codeText.trim();
    const token = /[?&]claim=([^&#]+)/.exec(raw)?.[1] ?? raw.split(/[/?#]/).filter(Boolean).pop() ?? '';
    if (!token) return setError('Paste the code or link the clinic sent you.');
    setBusy('code');
    try {
      await claimCode(decodeURIComponent(token));
    } catch {
      setError('That code has expired or was already used. Ask the clinic for a new one.');
      setBusy(null);
    }
  };

  return (
    <Wrap>
      <Image source={BRAND_MARK} style={styles.logo} accessible={false} />
      <Text style={styles.title}>Welcome to Pawfolio</Text>
      <Text style={styles.sub}>Add your pet to get started. Everything is saved to your account, so you and your clinic see the same record.</Text>

      <Text style={styles.section}>Add your pet</Text>
      <Input label="Pet's name" value={name} onChangeText={setName} placeholder="e.g. Bruno" />
      <Chips options={SPECIES} value={species} onChange={setSpecies} />
      <Chips options={['Male', 'Female'] as Pet['sex'][]} value={sex} onChange={setSex} />
      <Input label="Breed (optional)" value={breed} onChangeText={setBreed} placeholder="e.g. Labrador" />
      <Button label="Save my pet" onPress={save} busy={busy === 'pet'} disabled={!!busy} />

      <View style={[styles.divider, { borderColor: colors.line }]} />

      <Text style={styles.section}>Already seen at a clinic?</Text>
      <Text style={styles.sub}>If your clinic sent you a link or code for your pet, paste it here to keep that record.</Text>
      <Input label="Clinic code or link" value={codeText} onChangeText={setCodeText} placeholder="Paste the code or link" />
      <Button label="Claim my pet" onPress={claim} busy={busy === 'code'} disabled={!!busy} variant="secondary" />

      {!!error && <Text style={[styles.note, { color: colors.terracottaDark }]}>{error}</Text>}
      <Pressable onPress={() => void signOut()}>
        <Text style={styles.link}>Sign out</Text>
      </Pressable>
    </Wrap>
  );
}

/**
 * First step after sign-in: the owner's own contact details. The clinic sees the name and phone on every pet this
 * account owns, so they can call or WhatsApp about a visit. Saved to the account and copied onto the pets by the server.
 */
export function ContactScreen({
  initial,
  onSave,
}: {
  initial: (OwnerContactInput & { confirmed: boolean }) | null;
  onSave: (c: OwnerContactInput) => Promise<void>;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const [name, setName] = useState(initial?.name && initial.name.includes(' ') ? initial.name : '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [whatsapp, setWhatsapp] = useState(initial?.whatsapp ?? '');
  const [address, setAddress] = useState(initial?.address ?? '');
  const [errors, setErrors] = useState<OwnerContactErrors>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    const input = { name, phone, whatsapp, address };
    const e = validateOwnerContact(input);
    setErrors(e);
    setError('');
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await onSave(input);
    } catch (err) {
      setError((err as Error)?.message || 'Could not save. Check your connection and try again.');
      setBusy(false);
    }
  };

  return (
    <Wrap>
      <Image source={BRAND_MARK} style={styles.logo} accessible={false} />
      <Text style={styles.title}>Your contact details</Text>
      <Text style={styles.sub}>Your clinic sees these on your pets' records, so they can reach you about visits and results.</Text>
      <Input label="Full name" value={name} onChangeText={setName} placeholder="e.g. Ayesha Khan" autoCapitalize="words" error={errors.name} />
      <Input label="Phone number" value={phone} onChangeText={setPhone} placeholder="e.g. 0300 1234567" keyboardType="phone-pad" error={errors.phone} />
      <Input label="WhatsApp (optional)" value={whatsapp} onChangeText={setWhatsapp} placeholder="Leave empty if it is the same number" keyboardType="phone-pad" error={errors.whatsapp} />
      <Input label="Address (optional)" value={address} onChangeText={setAddress} placeholder="Area, city" autoCapitalize="sentences" error={errors.address} />
      <Button label="Save and continue" onPress={() => void save()} busy={busy} disabled={busy} />
      {!!error && <Text style={[styles.note, { color: colors.terracottaDark }]}>{error}</Text>}
      <Pressable onPress={() => void signOut()}>
        <Text style={styles.link}>Sign out</Text>
      </Pressable>
    </Wrap>
  );
}

// ------------------------------------------------------------ small parts
function Wrap({ children }: { children: React.ReactNode }) {
  const styles = useStyles(makeStyles);
  return (
    <KeyboardAvoidingView style={styles.outer} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Input({
  label, value, onChangeText, placeholder, secure, keyboardType, onSubmit, autoCapitalize = 'none', error,
}: {
  label: string; value: string; onChangeText: (t: string) => void; placeholder?: string; secure?: boolean; onSubmit?: () => void;
  keyboardType?: 'email-address' | 'number-pad' | 'phone-pad';
  autoCapitalize?: 'none' | 'words' | 'sentences';
  error?: string;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        secureTextEntry={secure}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        style={styles.input}
        accessibilityLabel={label}
        onSubmitEditing={onSubmit}
        returnKeyType={onSubmit ? 'go' : undefined}
      />
      {!!error && <Text style={[styles.note, { color: colors.terracottaDark, textAlign: 'left' }]}>{error}</Text>}
    </View>
  );
}

function Button({ label, onPress, busy, disabled, variant = 'primary' }: { label: string; onPress: () => void; busy?: boolean; disabled?: boolean; variant?: 'primary' | 'secondary' }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const primary = variant === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={busy || disabled}
      style={({ pressed }) => [styles.btn, primary ? styles.btnPrimary : styles.btnSecondary, (pressed || disabled) && { opacity: 0.7 }]}
    >
      {busy ? <ActivityIndicator color={primary ? colors.onPrimary : colors.text} /> : <Text style={[styles.btnText, { color: primary ? colors.onPrimary : colors.text }]}>{label}</Text>}
    </Pressable>
  );
}

function Chips<T extends string>({ options, value, onChange }: { options: T[]; value: T; onChange: (v: T) => void }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.chips}>
      {options.map((o) => (
        <Pressable key={o} onPress={() => onChange(o)} style={[styles.chip, value === o && styles.chipOn]}>
          <Text style={[styles.chipText, value === o && styles.chipTextOn]}>{o}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    outer: { flex: 1, backgroundColor: c.bg },
    scroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
    card: { width: '100%', maxWidth: 440, alignSelf: 'center', backgroundColor: c.card, borderRadius: 22, padding: 22, gap: 12, borderWidth: 1, borderColor: c.line },
    logo: { width: 72, height: 72, alignSelf: 'center', transform: [{ rotate: '-3deg' }] },
    title: { fontSize: 24, fontWeight: '800', color: c.text, textAlign: 'center' },
    sub: { fontSize: 14, color: c.muted, textAlign: 'center', lineHeight: 20 },
    section: { fontSize: 16, fontWeight: '800', color: c.text, marginTop: 4 },
    tabs: { flexDirection: 'row', backgroundColor: c.bgSoft, borderRadius: 14, padding: 4, gap: 4 },
    tab: { flex: 1, paddingVertical: 10, borderRadius: 11, alignItems: 'center' },
    tabOn: { backgroundColor: c.card },
    tabText: { fontWeight: '700', color: c.muted },
    tabTextOn: { color: c.text },
    field: { gap: 6 },
    label: { fontSize: 13, fontWeight: '700', color: c.text },
    input: { borderWidth: 1, borderColor: c.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: c.text, backgroundColor: c.bgSoft },
    btn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', minHeight: 50 },
    btnPrimary: { backgroundColor: c.primary },
    btnSecondary: { backgroundColor: c.bgSoft, borderWidth: 1, borderColor: c.line },
    btnText: { fontSize: 15, fontWeight: '800' },
    link: { textAlign: 'center', color: c.muted, fontWeight: '700', fontSize: 13, paddingVertical: 6 },
    note: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
    chips: { flexDirection: 'row', gap: 8 },
    chip: { flex: 1, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: c.line, alignItems: 'center', backgroundColor: c.bgSoft },
    chipOn: { backgroundColor: c.primary, borderColor: c.primary },
    chipText: { fontWeight: '700', color: c.text },
    chipTextOn: { color: c.onPrimary },
    divider: { borderTopWidth: 1, marginVertical: 6 },
  });
