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
    const channel = sb
      .channel(`visits-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "visits" }, () => {
        (JSON.parse(serialized) as QueryKey[]).forEach((queryKey) => qc.invalidateQueries({ queryKey }));
      })
      .subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  }, [qc, serialized]);
}

// Live connection state, set by useLiveSync. While it is up, changes arrive by Realtime and polling is only a slow
// safety net; while it is down, screens poll every 30 s.
let realtimeUp = false;
export const setRealtimeUp = (up: boolean) => {
  realtimeUp = up;
};

/** react-query refetchInterval for live screens. */
export const livePoll: number | false | (() => number) =
  env.dataMode === "supabase" ? () => (realtimeUp ? 5 * 60_000 : 30_000) : false;
