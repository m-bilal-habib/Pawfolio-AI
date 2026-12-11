// =====================================================================
//  LIVE UPDATES for the owner app (web and Expo Go).
//  One Realtime channel per signed-in owner, listening only to the tables the owner app reads. Every change is a
//  signal to refetch (Row Level Security has already decided who gets the signal); bursts are grouped into one refresh.
//  Also refreshes when the app comes back to the foreground, after a reconnect, and (only while the live connection
//  is down) once a minute as a fallback.
// =====================================================================
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { supabase } from './supabase';

/** Tables the owner app shows. Clinic-only tables (scribe_sessions, test_orders, weights, pet_clinic_access) are left out. */
export const OWNER_TABLES = [
  'pets',
  'pet_members',
  'visits',
  'care_items',
  'dose_logs',
  'health_entries',
  'documents',
  'notifications',
  'share_links',
] as const;

const GROUP_MS = 400;
const FALLBACK_MS = 60_000;

/**
 * @param refresh   refetch clinic-side data (any change to OWNER_TABLES, reconnects, foreground, fallback)
 * @param onOwnerData refetch the owner's own synced lists (owner_data, this account's rows only)
 */
export function useOwnerRealtime(userId: string | null, refresh: () => void, onOwnerData?: () => void) {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const ownerRef = useRef(onOwnerData);
  ownerRef.current = onOwnerData;

  useEffect(() => {
    const sb = supabase;
    if (!sb || !userId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let fallback: ReturnType<typeof setInterval> | null = null;
    let connected = false;
    let everConnected = false;
    let ownerTimer: ReturnType<typeof setTimeout> | null = null;
    let settle: ReturnType<typeof setTimeout> | null = null;
    const soon = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => refreshRef.current(), GROUP_MS);
    };
    const ownerSoon = () => {
      if (ownerTimer) clearTimeout(ownerTimer);
      ownerTimer = setTimeout(() => ownerRef.current?.(), GROUP_MS);
    };
    /** Everything: clinic data and the owner's own lists. */
    const all = () => {
      soon();
      ownerSoon();
    };
    const setFallback = (on: boolean) => {
      if (on && !fallback) fallback = setInterval(all, FALLBACK_MS);
      if (!on && fallback) {
        clearInterval(fallback);
        fallback = null;
      }
    };

    // Keep the live connection authorised: a refreshed token is handed to Realtime straight away, so the
    // channel never keeps an expired JWT (which would silently stop updates after about an hour).
    const auth = sb.auth.onAuthStateChange((event, session) => {
      if (session && (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN')) void sb.realtime.setAuth(session.access_token);
    });

    let channel: ReturnType<typeof sb.channel> | null = null;
    let cancelled = false;
    void (async () => {
      const { data } = await sb.auth.getSession();
      if (cancelled) return;
      if (data.session) await sb.realtime.setAuth(data.session.access_token);
      channel = sb.channel(`owner-${userId}-${Math.random().toString(36).slice(2)}`);
      for (const table of OWNER_TABLES) {
        channel.on('postgres_changes', { event: '*', schema: 'public', table }, soon);
      }
      // Routine, notes, schedule... saved on another device (web <-> Expo Go). Only this account's rows.
      channel.on('postgres_changes', { event: '*', schema: 'public', table: 'owner_data', filter: `user_id=eq.${userId}` }, ownerSoon);
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          // Back online after a drop: catch up on what was missed while disconnected.
          if (everConnected && !connected) all();
          // First connect: Realtime says SUBSCRIBED a moment before the server is really listening, so a change
          // made in that gap would be missed (seen in testing). Refetch once when the listener is surely up.
          else if (!everConnected) settle = setTimeout(all, 2500);
          connected = everConnected = true;
          setFallback(false);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          connected = false;
          setFallback(true);
        }
      });
    })();

    // Foreground: phone (AppState) and web (tab visibility). Make sure the token is fresh first, then refetch.
    const wake = async () => {
      const { data } = await sb.auth.getSession(); // refreshes an expired token
      if (data.session) await sb.realtime.setAuth(data.session.access_token);
      all();
    };
    const web = Platform.OS === 'web' && typeof document !== 'undefined';
    const appState = web
      ? null
      : AppState.addEventListener('change', (s) => {
          if (s === 'active') void wake();
        });
    const onVisible = () => {
      if (document.visibilityState === 'visible') void wake();
    };
    if (web) document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      if (ownerTimer) clearTimeout(ownerTimer);
      if (settle) clearTimeout(settle);
      setFallback(false);
      auth.data.subscription.unsubscribe();
      appState?.remove();
      if (web) document.removeEventListener('visibilitychange', onVisible);
      if (channel) void sb.removeChannel(channel);
    };
  }, [userId]);
}
