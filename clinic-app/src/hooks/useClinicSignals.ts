import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { useData } from "@/app/providers";
import { useClinic } from "@/app/clinic-context";
import { env } from "@/lib/env";
import { daysUntil, formatDay } from "@/lib/dates";
import { livePoll, realtimeStore } from "./useVisitsRealtime";

export type Connection = "online" | "connecting" | "offline" | "sample";

const browserOnline = {
  subscribe: (l: () => void) => {
    window.addEventListener("online", l);
    window.addEventListener("offline", l);
    return () => {
      window.removeEventListener("online", l);
      window.removeEventListener("offline", l);
    };
  },
  get: () => (typeof navigator === "undefined" ? true : navigator.onLine),
};

/** Live sync state for the Online pill: the browser's network and the Supabase Realtime channel. */
export function useConnection(): Connection {
  const live = useSyncExternalStore(realtimeStore.subscribe, realtimeStore.get, () => false);
  const net = useSyncExternalStore(browserOnline.subscribe, browserOnline.get, () => true);
  if (env.dataMode !== "supabase") return "sample";
  if (!net) return "offline";
  return live ? "online" : "connecting";
}

/** Shared queries (the same keys the pages use, so the cache and live updates are shared). */
export function useClinicQueue() {
  const data = useData();
  return useQuery({ queryKey: ["clinic-queue"], queryFn: () => data.clinicQueue(), refetchInterval: livePoll });
}
export function useFollowUps() {
  const data = useData();
  return useQuery({ queryKey: ["follow-ups"], queryFn: () => data.followUps() });
}
export function useScribeSessions() {
  const data = useData();
  return useQuery({ queryKey: ["scribe-sessions"], queryFn: () => data.listScribeSessions() });
}

export interface ClinicAlert {
  id: string;
  tone: "amber" | "rose" | "sage" | "sky";
  title: string;
  detail?: string;
  to: string;
}

const SEEN_KEY = "pawfolio.clinic.alertsSeen.v1";
const readSeen = (clinicId: string): Set<string> => {
  try {
    return new Set<string>(JSON.parse(localStorage.getItem(`${SEEN_KEY}.${clinicId}`) ?? "[]"));
  } catch {
    return new Set();
  }
};
/** One seen-list per clinic, shared by every bell on screen (desktop bar and mobile header) and kept in step. */
const seenCache = new Map<string, Set<string>>();
const seenListeners = new Set<() => void>();
const seenFor = (clinicId: string) => {
  let set = seenCache.get(clinicId);
  if (!set) seenCache.set(clinicId, (set = readSeen(clinicId)));
  return set;
};
const subscribeSeen = (fn: () => void) => {
  seenListeners.add(fn);
  return () => {
    seenListeners.delete(fn);
  };
};
const writeSeen = (clinicId: string, next: Set<string>) => {
  seenCache.set(clinicId, next);
  try {
    localStorage.setItem(`${SEEN_KEY}.${clinicId}`, JSON.stringify([...next]));
  } catch {
    // private mode: the count resets on reload
  }
  seenListeners.forEach((fn) => fn());
};

/**
 * What needs the clinic's attention, from saved records only: booking requests waiting for an answer, recordings
 * ready to review, vaccines and rechecks due within a week (or overdue). Each alert links to where it is handled.
 */
export function useClinicAlerts() {
  const { clinicId } = useClinic();
  const queue = useClinicQueue();
  const follow = useFollowUps();
  const scribe = useScribeSessions();
  const seen = useSyncExternalStore(subscribeSeen, () => seenFor(clinicId), () => seenFor(clinicId));

  const alerts = useMemo<ClinicAlert[]>(() => {
    const out: ClinicAlert[] = [];
    for (const { visit, pet } of queue.data ?? []) {
      if (visit.status !== "requested") continue;
      out.push({
        id: `req:${visit.id}:${visit.suggestedFor ?? ""}`,
        tone: "amber",
        title: `${pet.name}: booking request`,
        detail: [visit.reason, pet.ownerName].filter(Boolean).join(" · ") || undefined,
        to: "/clinic/queue",
      });
    }
    for (const s of scribe.data ?? []) {
      if (s.status !== "ready" && s.status !== "failed") continue;
      const what = s.draft?.patient_detection.pet_name || s.draft?.visit_summary.purpose_one_liner || "A consultation";
      out.push({
        id: `scribe:${s.id}:${s.status}`,
        tone: s.status === "failed" ? "rose" : "sage",
        title: s.status === "failed" ? `${what}: notes could not be written` : `${what}: notes ready to review`,
        detail: formatDay(s.visitDate),
        to: `/clinic/scribe/${s.id}`,
      });
    }
    for (const v of follow.data?.vaccinesDue ?? []) {
      const left = daysUntil(v.dueOn);
      if (left > 7) continue;
      out.push({
        id: `vax:${v.petId}:${v.vaccine}:${v.dueOn}`,
        tone: left < 0 ? "rose" : "amber",
        title: `${v.petName}: ${v.vaccine} ${left < 0 ? `overdue ${-left}d` : left === 0 ? "due today" : `due in ${left}d`}`,
        detail: formatDay(v.dueOn),
        to: `/clinic/patients/${v.petId}`,
      });
    }
    for (const r of follow.data?.rechecks ?? []) {
      const left = daysUntil(r.date);
      if (left > 2) continue;
      out.push({
        id: `recheck:${r.petId}:${r.date}`,
        tone: left < 0 ? "rose" : "sky",
        title: `${r.petName}: recheck ${left < 0 ? `overdue ${-left}d` : left === 0 ? "today" : `in ${left}d`}`,
        detail: r.reason,
        to: `/clinic/patients/${r.petId}`,
      });
    }
    return out;
  }, [queue.data, follow.data, scribe.data]);

  const unread = alerts.filter((a) => !seen.has(a.id)).length;
  const markSeen = useCallback(() => writeSeen(clinicId, new Set(alerts.map((a) => a.id))), [alerts, clinicId]);

  return {
    alerts,
    unread,
    markSeen,
    isLoading: queue.isLoading || follow.isLoading || scribe.isLoading,
    isError: queue.isError || follow.isError || scribe.isError,
    retry: () => {
      void queue.refetch();
      void follow.refetch();
      void scribe.refetch();
    },
    pendingRequests: (queue.data ?? []).filter((r) => r.visit.status === "requested").length,
  };
}
