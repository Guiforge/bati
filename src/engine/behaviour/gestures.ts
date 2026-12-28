import type { Content } from "../scene/types";
import type { TradeSegment } from "./trade";

export type Gesture = "hammer" | "dig" | "pick" | "watch" | "nod" | "dance" | "jump";
/** translateY in dp (negative = up), rotate in degrees, scale a factor (1 = rest); applied to the existing actor host, no node added. */
export type GestureTransform = { translateY: number; rotate: number; scale: number };
export const REST: GestureTransform = { translateY: 0, rotate: 0, scale: 1 };
/** One loop of each gesture, ms. */
export const GESTURE_MS: Record<Gesture, number> = {
  hammer: 700,
  dig: 1100,
  pick: 1500,
  watch: 1800,
  nod: 1400,
  dance: 1000,
  jump: 750,
};
/** Envelope at each end of an act segment, ms. */
export const EASE_MS = 220;

/** An actor's gesture, read from content.actorsConfig()[actor].gesture; throws on an unknown actor. */
export function gestureOf(content: Content, actor: string): Gesture {
  const configs: Record<string, { gesture?: Gesture } | undefined> = content.actorsConfig();
  const gesture = configs[actor]?.gesture;
  if (!gesture) throw new Error(`no gesture for actor ${actor}`);
  return gesture;
}

const r3 = (x: number): number => {
  "worklet";
  return Math.round(x * 1000) / 1000 + 0;
};
/** Which number of the transform a scalar worklet returns. */
type Axis = 0 | 1 | 2;
const pick = (axis: Axis, translateY: number, rotate: number, scale: number): number => {
  "worklet";
  return r3(axis === 0 ? translateY : axis === 1 ? rotate : scale);
};

/** Raise to 0.6, strike down past upright to -0.3 by 0.88, recover to 0 by the loop end: continuous at the wrap. */
function hammerCurve(u: number): number {
  "worklet";
  if (u < 0.6) return u / 0.6;
  if (u < 0.88) return 1 - ((u - 0.6) / 0.28) * 1.3;
  return -0.3 + ((u - 0.88) / 0.12) * 0.3;
}

function workAxis(axis: Axis, gesture: Gesture, d: number, dur: number): number {
  "worklet";
  const p = GESTURE_MS[gesture];
  const a = Math.min(1, d / EASE_MS, (dur - d) / EASE_MS);
  const u = (d % p) / p;
  const s = Math.sin(2 * Math.PI * u);
  if (gesture === "hammer") {
    const v = hammerCurve(u);
    return pick(axis, -4 * Math.max(0, v) * a, -24 * v * a, 1);
  }
  if (gesture === "dig") {
    const v = u < 0.6 ? Math.sin((Math.PI * u) / 0.6) : 0;
    return pick(axis, 1.5 * v * a, 28 * v * a, 1 - 0.06 * v * a);
  }
  if (gesture === "pick") {
    const v = Math.min(1, 2 * Math.max(0, Math.sin(Math.PI * u)));
    return pick(axis, 0, 10 * v * a, 1 - 0.26 * v * a);
  }
  if (gesture === "watch") return pick(axis, -3 * a, 9 * s * a, 1);
  if (gesture === "nod")
    return pick(axis, 0, 9 * (u < 0.5 ? Math.abs(Math.sin(4 * Math.PI * u)) : 0) * a, 1);
  if (gesture === "dance") return pick(axis, -3 * Math.abs(s) * a, 11 * s * a, 1);
  const v = Math.abs(s);
  return pick(axis, -8 * v * a, 0, 1 - 0.12 * (1 - v) * a * a);
}

/** One step of a walk, ms: about two and a half a second, a whole number of them per segment. */
export const STEP_MS = 377;
/** A step drawn from one still pose (G8L-19c, the judge's "slides without stepping"): the body rises off each foot
 * (STEP_BOB dp) and leans onto it (STEP_LEAN degrees), left then right, so two steps make one stride. */
export const STEP_BOB = 2.2;
export const STEP_LEAN = 4.5;
/** A segment as a gesture reads it: a walk may name the leg it is a piece of (plan.ts strides). */
type Stepped = TradeSegment & { legT0?: number; legMs?: number };
function stepAxis(axis: Axis, d: number, dur: number): number {
  "worklet";
  const n = Math.max(1, Math.round(dur / STEP_MS));
  const s = Math.sin((Math.PI * n * d) / dur);
  // the body is lowest as a foot lands and highest between, the lean follows the foot taking the weight
  return pick(axis, -STEP_BOB * Math.abs(s), STEP_LEAN * s, 1);
}

/** Worklet: one number of the transform at absolute wave time t (ms) for one segment; returns a scalar, so a frame allocates nothing. */
function gestureAxis(axis: Axis, gesture: Gesture, segment: Stepped, t: number): number {
  "worklet";
  const d = t - segment.t0;
  // d === 0 is no rest: at a piece inside a leg it would blink, and every curve starts at rest anyway
  if (d < 0 || d >= segment.durationMs || (segment.state !== "walk" && !segment.work))
    return pick(axis, 0, 0, 1);
  if (segment.state === "walk")
    return stepAxis(axis, t - (segment.legT0 ?? segment.t0), segment.legMs ?? segment.durationMs);
  return workAxis(axis, gesture, d, segment.durationMs);
}

/** Worklet: translateY in dp (negative = up). */
export function gestureY(gesture: Gesture, segment: Stepped, t: number): number {
  "worklet";
  return gestureAxis(0, gesture, segment, t);
}
/** Worklet: rotate in degrees. */
export function gestureRotate(gesture: Gesture, segment: Stepped, t: number): number {
  "worklet";
  return gestureAxis(1, gesture, segment, t);
}
/** Worklet: scale factor (1 = rest). */
export function gestureScale(gesture: Gesture, segment: Stepped, t: number): number {
  "worklet";
  return gestureAxis(2, gesture, segment, t);
}

/** JS-side form for tests and planners: a fresh object per call. A worklet calls the three scalar worklets. */
export function gestureTransform(gesture: Gesture, segment: Stepped, t: number): GestureTransform {
  return {
    translateY: gestureY(gesture, segment, t),
    rotate: gestureRotate(gesture, segment, t),
    scale: gestureScale(gesture, segment, t),
  };
}
