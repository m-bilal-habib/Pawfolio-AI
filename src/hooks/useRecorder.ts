import { useCallback, useEffect, useRef, useState } from "react";
import { startCapture, type Capture } from "@/lib/audio";

export const MAX_RECORD_SECONDS = 20 * 60;

export type RecorderState = "idle" | "starting" | "recording" | "paused";

/** Microphone recorder for long consultations. Produces a 16 kHz mono WAV. */
export function useRecorder() {
  const [state, setState] = useState<RecorderState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState("");
  const capture = useRef<Capture | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef(0);
  const stateRef = useRef<RecorderState>("idle");
  stateRef.current = state;

  const release = useCallback(() => {
    window.clearInterval(timer.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    capture.current = null;
    setLevel(0);
  }, []);

  useEffect(
    () => () => {
      capture.current?.cancel();
      release();
    },
    [release],
  );

  const start = useCallback(async () => {
    setError("");
    setSeconds(0);
    setState("starting");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser cannot record audio.");
      const s = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      });
      stream.current = s;
      capture.current = await startCapture(s, (rms) => setLevel(Math.min(1, rms * 6)));
      timer.current = window.setInterval(() => {
        if (stateRef.current === "recording") setSeconds((n) => n + 1);
      }, 1000);
      setState("recording");
    } catch (e) {
      release();
      setState("idle");
      const name = (e as DOMException).name;
      setError(name === "NotAllowedError" ? "Microphone access was blocked. Allow it in the browser address bar." : (e as Error).message);
    }
  }, [release]);

  const togglePause = useCallback(() => {
    const next = stateRef.current === "recording" ? "paused" : "recording";
    capture.current?.setPaused(next === "paused");
    setState(next);
  }, []);

  /** Stops and returns the WAV. */
  const stop = useCallback(async () => {
    const c = capture.current;
    if (!c) throw new Error("Not recording.");
    try {
      return await c.stop();
    } finally {
      release();
      setState("idle");
    }
  }, [release]);

  const cancel = useCallback(() => {
    capture.current?.cancel();
    release();
    setState("idle");
    setSeconds(0);
  }, [release]);

  // Pause at the limit so memory stays bounded.
  useEffect(() => {
    if (seconds >= MAX_RECORD_SECONDS && state === "recording") togglePause();
  }, [seconds, state, togglePause]);

  return { state, seconds, level, error, start, togglePause, stop, cancel };
}
