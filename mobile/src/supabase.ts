// =====================================================================
//  ONE Supabase client for the owner app, on the web and in Expo Go.
//  The session is stored under the same key everywhere:
//    web    -> localStorage (shared with the website's /owner-login page)
//    phone  -> AsyncStorage
//  Not configured (no EXPO_PUBLIC_SUPABASE_URL / _ANON_KEY) = null, and the app runs on sample data for development.
// =====================================================================
// Full URL / URLSearchParams for supabase-js on phones (React Native's built-in URL is partial). Harmless on the web.
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { AuthCallError } from './authRules';

export const SUPABASE_URL = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '');
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
/** Keep in sync with src/app/owner-login/page.tsx (the website writes the session here after a link sign-in). */
export const SESSION_KEY = 'pawfolio.owner.session';

export const backendConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/** Demo sign-in button (scripts/seed-demo.mjs accounts). Off unless EXPO_PUBLIC_ENABLE_DEMO_LOGIN=true and a password is set. */
export const DEMO_OWNER_EMAIL = 'ayesha.kamran@pawfolio-owner.example';
const DEMO_PASSWORD = process.env.EXPO_PUBLIC_DEMO_PASSWORD ?? '';
export const demoLoginEnabled = backendConfigured && process.env.EXPO_PUBLIC_ENABLE_DEMO_LOGIN === 'true' && DEMO_PASSWORD.length > 0;

const webStorage = {
  getItem: (k: string) => (typeof localStorage === 'undefined' ? null : localStorage.getItem(k)),
  setItem: (k: string, v: string) => {
    if (typeof localStorage !== 'undefined') localStorage.setItem(k, v);
  },
  removeItem: (k: string) => {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(k);
  },
};

export const supabase: SupabaseClient | null = backendConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage: Platform.OS === 'web' ? webStorage : AsyncStorage,
        storageKey: SESSION_KEY,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        // Email links carry the session itself (not a code to swap), so the website's /owner-login page can finish a
        // sign-in that was asked for in the app or on another device.
        flowType: 'implicit',
      },
    })
  : null;

// On a phone, only refresh tokens while the app is in the foreground (Supabase's recommended setup for React Native).
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

// ----------------------------------------------------------------- auth
const need = () => {
  if (!supabase) throw new Error('Pawfolio is not connected to its server.');
  return supabase;
};

/**
 * Where the links in Supabase's default emails open (EMAIL_SIGN_IN = "link" in otp.ts): the website's /owner-login page,
 * which signs in and opens the owner app at /owner. In Expo Go the link opens in the phone's browser.
 */
const SITE_URL = (process.env.EXPO_PUBLIC_SITE_URL ?? '').replace(/\/+$/, '') || 'https://pawfolio-ai.vercel.app';
export const linkTarget = () =>
  `${Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : SITE_URL}/owner-login`;

export async function signInWithPassword(email: string, password: string) {
  const { error } = await need().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new AuthCallError(error, 'Could not sign in.');
}

/**
 * Emails a 6-digit code (the email has no link; the owner types or pastes the code). createAccount: Sign up may create
 * the account; Log in never does, so a mistyped address gets "no account" instead of a new empty account.
 */
export async function sendEmailCode(email: string, createAccount: boolean) {
  const { error } = await need().auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: createAccount } });
  if (error) throw new AuthCallError(error, 'Could not send the code.');
}

/** Checks the 6-digit code; on success the session is saved on this device and the store opens the app. */
export async function verifyEmailCode(email: string, code: string) {
  const { error } = await need().auth.verifyOtp({ email: email.trim(), token: code, type: 'email' });
  if (error) throw new AuthCallError(error, 'That code did not work. Check it and try again.');
}

/**
 * Sign up with an email and a new password. "check-email": Supabase emailed a confirm link; "signed-in": email
 * confirmation is off and the session is saved; "exists": the address already has an account (Log in instead).
 */
export async function signUpWithPassword(email: string, password: string): Promise<'check-email' | 'signed-in' | 'exists'> {
  const { data, error } = await need().auth.signUp({ email: email.trim().toLowerCase(), password, options: { emailRedirectTo: linkTarget() } });
  if (error) throw new AuthCallError(error, 'Could not create the account.');
  if (data.session) return 'signed-in';
  // Supabase answers an address that already has an account with a user that has no identities.
  if (data.user && data.user.identities?.length === 0) return 'exists';
  return 'check-email';
}

/** Emails the confirm link again for an account that signed up but has not confirmed yet. */
export async function resendSignUpLink(email: string) {
  const { error } = await need().auth.resend({ type: 'signup', email: email.trim().toLowerCase(), options: { emailRedirectTo: linkTarget() } });
  if (error) throw new AuthCallError(error, 'Could not send the email again.');
}

/** Emails a sign-in link to an account without a password. It never creates an account. */
export async function sendSignInLink(email: string) {
  const { error } = await need().auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: false, emailRedirectTo: linkTarget() } });
  if (error) throw new AuthCallError(error, 'Could not send the sign-in link.');
}

export async function signInAsDemoOwner() {
  if (!demoLoginEnabled) throw new Error('Demo sign-in is off.');
  await signInWithPassword(DEMO_OWNER_EMAIL, DEMO_PASSWORD);
}

/** True while a seeded demo account is signed in (app_metadata.demo is set by the server; users cannot change it). */
export function useIsDemo(): boolean {
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    const read = (s: { user?: { app_metadata?: Record<string, unknown> } } | null) => setDemo(s?.user?.app_metadata?.demo === true);
    void supabase.auth.getSession().then(({ data }) => read(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => read(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return demo;
}

export async function signOut() {
  if (supabase) await supabase.auth.signOut();
}
