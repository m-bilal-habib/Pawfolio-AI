"use client";

import { useMotionValueEvent, useReducedMotion, useScroll } from "framer-motion";
import { useEffect, useRef, type HTMLAttributes, type PointerEvent } from "react";
import { depthOffset, pointerRatio, sectionShift, tiltAngles } from "./motion-math";

// The homepage motion is CSS driven (see landing-lp.css). These helpers only set CSS variables:
//   --sp     a section's scroll position (-1..1), moves its .lp-par layers
//   --mx/my  the pointer over the hero stage (-1..1), shifts the hero layers
//   --rx/ry  card tilt in degrees
//   --p      progress through the consultation story (0..1)
// Without JavaScript, or with reduced motion, the variables keep their resting values and nothing is hidden.

/** A <section> whose --sp follows the scroll, for the parallax layers inside it. */
export function ScrollSection(props: HTMLAttributes<HTMLElement>) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  useMotionValueEvent(scrollYProgress, "change", (v) => {
    if (!reduce) ref.current?.style.setProperty("--sp", String(sectionShift(v)));
  });
  useEffect(() => {
    if (reduce) ref.current?.style.removeProperty("--sp");
  }, [reduce]);
  return <section ref={ref} {...props} />;
}

/** Wrapper for the consultation story: --p runs 0..1 as the story crosses the window (1 when motion is off). */
export function StoryProgress({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.6"] });
  useMotionValueEvent(scrollYProgress, "change", (v) => {
    if (!reduce) ref.current?.style.setProperty("--p", v.toFixed(3));
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) el.style.removeProperty("--p");
    else el.style.setProperty("--p", scrollYProgress.get().toFixed(3));
  }, [reduce, scrollYProgress]);
  return <div ref={ref} className={`lp-story ${className}`} {...props} />;
}

/** Pointer handlers for a gently tilting card (mouse only; touch and reduced motion stay flat). */
export function useTilt() {
  const reduce = useReducedMotion();
  return {
    onPointerMove(e: PointerEvent<HTMLElement>) {
      if (reduce || e.pointerType !== "mouse") return;
      const el = e.currentTarget;
      const { rx, ry } = tiltAngles(pointerRatio(e.clientX, e.clientY, el.getBoundingClientRect()));
      el.style.setProperty("--rx", `${rx}deg`);
      el.style.setProperty("--ry", `${ry}deg`);
    },
    onPointerLeave(e: PointerEvent<HTMLElement>) {
      e.currentTarget.style.setProperty("--rx", "0deg");
      e.currentTarget.style.setProperty("--ry", "0deg");
    },
  };
}

/** Pointer handlers for the hero stage: its layers drift by depth as the mouse moves. */
export function useHeroDepth() {
  const reduce = useReducedMotion();
  return {
    onPointerMove(e: PointerEvent<HTMLElement>) {
      if (reduce || e.pointerType !== "mouse") return;
      const el = e.currentTarget;
      const { mx, my } = depthOffset(pointerRatio(e.clientX, e.clientY, el.getBoundingClientRect()));
      el.style.setProperty("--mx", String(mx));
      el.style.setProperty("--my", String(my));
    },
    onPointerLeave(e: PointerEvent<HTMLElement>) {
      e.currentTarget.style.setProperty("--mx", "0");
      e.currentTarget.style.setProperty("--my", "0");
    },
  };
}
