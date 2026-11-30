import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { env } from "@/lib/env";
import { getSupabase } from "@/lib/supabase";

/**
 * Which cached screens go stale when a table changes. Mounted once per layout, so the vet dashboard and the
 * owner app both update the moment the other side saves, logs a dose, or confirms a visit.
 * The AI summary ("previsit") is deliberately not refetched on every change: it is slow and costs usage.
 */
const WATCH: Record<string, string[]> = {
  visits: ["queue", "visits", "visit", "clinic-queue", "awaiting-vet", "follow-ups", "snapshot", "pre-visit", "events"],
  health_entries: ["timeline", "snapshot", "pre-visit", "events", "follow-ups"],
  care_items: ["care", "doses", "snapshot", "events", "follow-ups"],
  dose_logs: ["doses", "follow-ups"],
  weights: ["weights", "snapshot"],
  pets: ["pets", "pet", "snapshot", "patients"],
  test_orders: ["snapshot"],
  scribe_sessions: ["scribe", "scribe-sessions"],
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
    channel.subscribe();

    // Safety net if the connection dropped while the tab was in the background.
    const onVisible = () => {
      if (document.visibilityState === "visible") Object.keys(WATCH).forEach(schedule);
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      if (timer) window.clearTimeout(timer);
      void sb.removeChannel(channel);
    };
  }, [qc]);
}
