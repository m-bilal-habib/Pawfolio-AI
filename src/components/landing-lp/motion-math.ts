// Pure maths behind the homepage motion (tilt, hero depth, scroll parallax). No DOM or React here, so it is unit-tested.

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export type Rect = { left: number; top: number; width: number; height: number };

/** Pointer position inside a box as -0.5..0.5 on each axis (0 is the centre). Null for an empty box. */
export function pointerRatio(clientX: number, clientY: number, rect: Rect): { x: number; y: number } | null {
  if (!(rect.width > 0) || !(rect.height > 0) || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
  return {
    x: clamp((clientX - rect.left) / rect.width - 0.5, -0.5, 0.5),
    y: clamp((clientY - rect.top) / rect.height - 0.5, -0.5, 0.5),
  };
}

/** Card tilt in degrees for a pointer ratio: at most maxX around the x axis and maxY around the y axis. */
export function tiltAngles(ratio: { x: number; y: number } | null, maxX = 3.5, maxY = 4): { rx: number; ry: number } {
  if (!ratio) return { rx: 0, ry: 0 };
  const rx = round2(clamp(-ratio.y * 2 * maxX, -maxX, maxX));
  const ry = round2(clamp(ratio.x * 2 * maxY, -maxY, maxY));
  return { rx: rx || 0, ry: ry || 0 };
}

/** Hero depth: the pointer ratio scaled to -1..1 for the layered stage. */
export function depthOffset(ratio: { x: number; y: number } | null): { mx: number; my: number } {
  if (!ratio) return { mx: 0, my: 0 };
  return { mx: round2(ratio.x * 2) || 0, my: round2(ratio.y * 2) || 0 };
}

/**
 * Scroll position of a section for parallax: framer-motion's progress (0 when the section's top meets the bottom of the
 * window, 1 when its bottom leaves the top) becomes 1..-1, with 0 when the section is centred.
 */
export function sectionShift(progress: number): number {
  if (!Number.isFinite(progress)) return 0;
  return round3(clamp(1 - progress * 2, -1, 1)) || 0;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const round3 = (n: number) => Math.round(n * 1000) / 1000;
