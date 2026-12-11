import { useCallback, useEffect, useRef, useState } from "react";

/** Errors that fix themselves: Google overloaded, rate-limited or briefly unreachable. */
export const isTransientError = (msg?: string) =>
  !!msg && /\b(503|500|502|504|429)\b|high demand|overload|busy right now|try again later|temporar|timed? ?out|unavailable/i.test(msg) && !/key was rejected|api key|quota/i.test(msg);

const DELAYS = [30, 60, 120]; // seconds before attempt 1, 2, 3

/**
 * Retries a failed scribe session by itself when the failure is temporary.
 * The attempt count survives page reloads (sessionStorage), so it can never loop forever.
 */
export function useAutoRetry(sessionId: string, error: string | undefined, active: boolean, retry: () => void) {
  const key = `pawfolio.autoRetry.${sessionId}`;
  const read = () => {
    try {
      return Number(sessionStorage.getItem(key) ?? 0);
    } catch {
      return 0;
    }
  };
  const [attempt, setAttempt] = useState(read);
  const [left, setLeft] = useState<number | null>(null);
  const [stopped, setStopped] = useState(false);
  const retryRef = useRef(retry);
  retryRef.current = retry;

  const eligible = active && !stopped && isTransientError(error) && attempt < DELAYS.length;

  useEffect(() => {
    if (!eligible) {
      setLeft(null);
      return;
    }
    let remaining = DELAYS[attempt];
    setLeft(remaining);
    const t = window.setInterval(() => {
      remaining -= 1;
      setLeft(remaining);
      if (remaining <= 0) {
        window.clearInterval(t);
        const next = attempt + 1;
        try {
          sessionStorage.setItem(key, String(next));
        } catch {
          /* storage blocked: the in-memory count still caps retries for this page */
        }
        setAttempt(next);
        retryRef.current();
      }
    }, 1000);
    return () => window.clearInterval(t);
  }, [eligible, attempt, key]);

  const stop = useCallback(() => setStopped(true), []);
  return { waiting: eligible, secondsLeft: left, attempt: attempt + 1, maxAttempts: DELAYS.length, stop, exhausted: attempt >= DELAYS.length };
}
