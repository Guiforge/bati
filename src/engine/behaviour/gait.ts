import { FIGURE_HEIGHT } from "../scene/art";
import type { WaveSegment } from "./plan";

/** The cells of a drawn walk's strip, one painting per role: the figure at rest, then the eight poses of a stride seen
 * from the front, then from behind (contact, flat, passing, swing, then the same on the other foot). */
export const WALK = { frames: 17, rest: 0, front: 1, back: 9, poses: 8 } as const;
/** The ground one step covers, dp: a stride of two is 0.85 of a figure's height, what the painted feet open to. */
export const STEP_DP = (0.85 * FIGURE_HEIGHT) / 2;
/** The poses of a step, and the passing pose, where a walk starts and ends: the feet are under the body, as at rest. */
const STEP_POSES = WALK.poses / 2;
const PASSING = 2;

/** The sheet a trader stands on in a segment, "" for any other actor. A drawn walk's strip holds every pose, the rest
 * too, so it never changes; a still one turns its back going away from the viewer (screen y decreasing). */
export function sheetOf(kind: string, s: WaveSegment | undefined, drawn: boolean): string {
  if (kind !== "trader") return "";
  if (drawn) return ".walk";
  if (s?.state !== "walk") return ".idle";
  return s.to[1] < s.from[1] ? ".walkBack" : ".walk";
}

/** The cell of a drawn walk's strip at `local`: a pose per ground covered, a whole number of steps over the leg
 * (plan.ts strides), so a turn or a rank change inside it cuts none; the rest cell outside a walk. */
export function walkCell(s: WaveSegment | undefined, local: number): number {
  "worklet";
  if (s?.state !== "walk") return WALK.rest;
  const legMs = s.legMs ?? s.durationMs;
  const dp = (Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]) * legMs) / s.durationMs;
  const steps = Math.max(1, Math.round(dp / STEP_DP));
  const pose = Math.round((STEP_POSES * steps * (local - (s.legT0 ?? s.t0))) / legMs);
  return (s.to[1] < s.from[1] ? WALK.back : WALK.front) + ((PASSING + pose) % WALK.poses);
}

/** A trader the wave neither walks nor works stands still all along: its host needs no animated style. */
export function standsStill(segments: readonly WaveSegment[]): boolean {
  const only = segments[0];
  return segments.length === 1 && only?.state === "act" && !only.work;
}
