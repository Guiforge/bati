// Time as pure functions of a `now` the caller passes in (the shared clock, in ms): never Date.now.

const CYCLE_MS = 5000;

/** Cloud speed in px per ms: slow enough to read as weather, 2 px a second. */
const CLOUD_PX_PER_MS = 0.002;

/** The span a cloud drifts over and back, in px: bounded on a long-lived clock, never a jump. */
const CLOUD_SPAN_PX = 600;

/** How far ahead a wave plans, in ms: three gusts. */
const WAVE_WINDOW_MS = 15000;

/** The last stretch of a life in clock ms: the clock plays it out-quad in twice its length, slowing to a stop on the rest pose. */
export const LIFE_EASE_MS = 1000;

/** One gust of the sails in ms; a wave is a whole number of them, and a multiple of it is every element's rest pose (rigs aside: motion.ts rigPeriod). */
export function cycleMs(): number {
  "worklet";
  return CYCLE_MS;
}

/** The end of the planning window that starts at `now`: the first rest pose at least 15 s later. */
export function waveTarget(now: number): number {
  "worklet";
  return Math.ceil((now + WAVE_WINDOW_MS) / CYCLE_MS) * CYCLE_MS;
}

/** The first rest pose `lifeMs` after `now` (the caller's life window): the soonest a life may stop. */
export function lifeTarget(now: number, lifeMs: number): number {
  "worklet";
  return Math.ceil((now + lifeMs) / CYCLE_MS) * CYCLE_MS;
}

/** Where the clock stops if nothing touches the map from `now`, on a chain started at `first`: the first wave border at or after lifeTarget, so no wave is cut. */
export function lifeEnd(first: number, now: number, lifeMs: number): number {
  "worklet";
  const s1 = waveTarget(first);
  const waves = Math.max(0, Math.ceil((lifeTarget(now, lifeMs) - s1) / WAVE_WINDOW_MS));
  return s1 + waves * WAVE_WINDOW_MS;
}

/** The first rest pose at or after `now`: where a clock stopped by a mode comes to rest, never lower than it was. */
export function restPose(now: number): number {
  "worklet";
  return Math.ceil(now / CYCLE_MS) * CYCLE_MS;
}

/** Horizontal drift in px of a cloud shadow at clock `now`: 0 at 0, linear, then back and forth over a fixed span. */
export function cloudDrift(now: number): number {
  "worklet";
  return CLOUD_SPAN_PX - Math.abs(((now * CLOUD_PX_PER_MS) % (2 * CLOUD_SPAN_PX)) - CLOUD_SPAN_PX);
}

/**
 * The start of the wave running at clock `now`, in a chain whose first wave started at `first` and whose clock stops at `end`.
 * Each next wave starts at `waveTarget(lastStart)`, never at an absolute multiple of 15 s; no wave starts at or after `end`;
 * -1 when `now < first`. Assumes `end > first`, as `lifeEnd` always is.
 */
export function waveStartAt(first: number, end: number, now: number): number {
  "worklet";
  if (now < first) return -1;
  const s1 = waveTarget(first);
  if (now < s1 || s1 >= end) return first;
  // s1 is a rest pose, so every later wave starts exactly one window after the last.
  const k = Math.min(
    Math.floor((now - s1) / WAVE_WINDOW_MS),
    Math.ceil((end - s1) / WAVE_WINDOW_MS) - 1,
  );
  return s1 + k * WAVE_WINDOW_MS;
}
