import { useEffect } from "react";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { env } from "@/lib/env";
import { getSupabase } from "@/lib/supabase";

/** Refetch the given queries whenever a visit changes. RLS limits which rows each user is told about. */
export function useVisitsRealtime(keys: QueryKey[]) {
  const qc = useQueryClient();
  const serialized = JSON.stringify(keys);

  useEffect(() => {
    const sb = env.dataMode === "supabase" ? getSupabase() : null;
    if (!sb) return;
    const refetch = () => (JSON.parse(serialized) as QueryKey[]).forEach((queryKey) => qc.invalidateQueries({ queryKey }));
    let settle: number | undefined;
    const channel = sb
      .channel(`visits-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "visits" }, refetch)
      // SUBSCRIBED arrives a moment before the server is really listening: refetch once so nothing in that gap is missed.
      .subscribe((status) => {
        if (status === "SUBSCRIBED" && settle === undefined) settle = window.setTimeout(refetch, 2500);
      });
    return () => {
      if (settle) window.clearTimeout(settle);
      void sb.removeChannel(channel);
    };
  }, [qc, serialized]);
}

// Live connection state, set by useLiveSync. While it is up, changes arrive by Realtime and polling is only a slow
// safety net; while it is down, screens poll every 30 s.
let realtimeUp = false;
const listeners = new Set<() => void>();
export const setRealtimeUp = (up: boolean) => {
  if (up === realtimeUp) return;
  realtimeUp = up;
  listeners.forEach((l) => l());
};
/** For useSyncExternalStore: whether the live connection is up right now. */
export const realtimeStore = {
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  get: () => realtimeUp,
};

/** react-query refetchInterval for live screens. */
export const livePoll: number | false | (() => number) =
  env.dataMode === "supabase" ? () => (realtimeUp ? 5 * 60_000 : 30_000) : false;
