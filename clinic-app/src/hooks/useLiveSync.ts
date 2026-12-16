import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { env } from "@/lib/env";
import { getSupabase } from "@/lib/supabase";
import { setRealtimeUp } from "./useVisitsRealtime";

/**
 * Which cached screens go stale when a table changes. Mounted once per layout, so the vet dashboard and the
 * owner app both update the moment the other side saves, logs a dose, or confirms a visit.
 * The AI summary ("previsit") is deliberately not refetched on every change: it is slow and costs usage.
 */
const WATCH: Record<string, string[]> = {
  visits: ["queue", "visits", "visit", "clinic-queue", "awaiting-vet", "follow-ups", "snapshot", "pre-visit", "events", "clinic-activity"],
  health_entries: ["timeline", "snapshot", "pre-visit", "events", "follow-ups", "clinic-activity"],
  care_items: ["care", "doses", "snapshot", "events", "follow-ups"],
  dose_logs: ["doses", "follow-ups"],
  weights: ["weights", "snapshot"],
  pets: ["pets", "pet", "snapshot", "patients"],
  test_orders: ["snapshot"],
  scribe_sessions: ["scribe", "scribe-sessions"],
  documents: ["timeline", "snapshot"],
  pet_clinic_access: ["patients", "pets", "picker", "snapshot", "clinic-activity"],
  clinic_doctors: ["doctors"],
};

export function useLiveSync() {
  const qc = useQueryClient();

  useEffect(() => {
    const sb = env.dataMode === "supabase" ? getSupabase() : null;
    if (!sb) return;

    const pending = new Set<string>();
    let timer: number | undefined;
    const flush = () => {
      timer = undefined;
      pending.forEach((k) => void qc.invalidateQueries({ queryKey: [k] }));
      pending.clear();
    };
    // Several rows change together on a save; refresh once, not once per row.
    const schedule = (table: string) => {
      WATCH[table].forEach((k) => pending.add(k));
      timer ??= window.setTimeout(flush, 300);
    };

    let channel = sb.channel(`live-${Math.random().toString(36).slice(2)}`);
    for (const table of Object.keys(WATCH)) {
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table }, () => schedule(table));
    }
    let connected = false;
    let everConnected = false;
    let settle: number | undefined;
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        // Reconnected after a drop: refetch what may have changed meanwhile.
        if (everConnected && !connected) Object.keys(WATCH).forEach(schedule);
        // First connect: Realtime says SUBSCRIBED a moment before the server is really listening, so a change made
        // in that gap would be missed (seen in testing). Refetch once when the listener is surely up.
        else if (!everConnected) settle = window.setTimeout(() => Object.keys(WATCH).forEach(schedule), 2500);
        connected = everConnected = true;
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        connected = false;
      }
      setRealtimeUp(connected);
    });

    // A refreshed login token goes to Realtime straight away, so the channel never runs on an expired JWT.
    const auth = sb.auth.onAuthStateChange((event, session) => {
      if (session && (event === "TOKEN_REFRESHED" || event === "SIGNED_IN")) void sb.realtime.setAuth(session.access_token);
    });

    // Safety net if the connection dropped while the tab was in the background.
    const onVisible = () => {
      if (document.visibilityState === "visible") Object.keys(WATCH).forEach(schedule);
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      auth.data.subscription.unsubscribe();
      setRealtimeUp(false);
      if (timer) window.clearTimeout(timer);
      if (settle) window.clearTimeout(settle);
      void sb.removeChannel(channel);
    };
  }, [qc]);
}
