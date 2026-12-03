// The plan's traders, animals and birds as the app draws them at time t: position from plan.ts's worklets, sheet from kinds/art.ts, depth from the segments' ranks.
import * as content from "@/content/village/generated/index.node";
import { gestureOf, gestureRotate, gestureY } from "@/src/engine/behaviour/gestures";
import { frameAt } from "@/src/engine/behaviour/life";
import {
  activeSegment,
  pointAt,
  veilAlpha,
  type WaveActor,
  type WavePlan,
  type WaveSegment,
} from "@/src/engine/behaviour/plan";
import { figureScale, footShadow } from "@/src/engine/scene/art";
import { artPose } from "@/src/engine/scene/poses";
import type { SheetInfo } from "./draw";
import { nodeHasArt } from "./lights";
import type { Box } from "./resolve";

export type ActorDraw = {
  id: string;
  kind: "trader" | "animal" | "air";
  configId: string;
  /** The sheet drawn: a trader's `.idle`, `.walk` or `.walkBack` (kinds/art.ts sheetOf), "" for an animal or a bird. */
  sheet: string;
  /** The art key of the visual: `${configId}${sheet}` for a trader, configId for an animal or a bird. */
  visual: string;
  /** The foot, in map dp: pointAt(actor, t - plan.startMs). */
  foot: readonly [number, number];
  /** The host's box in map dp (one frame of a multi-frame sheet). */
  box: Box;
  /** The contact shadow's box in map dp (footShadow at the foot), null for an air actor. */
  shadow: Box | null;
  /** The rank the actor sits at among the static entities, null for air (its own layer). */
  rank: number | null;
  /** The painting and sheet the visual draws, found once for png() to decode. */
  found: { art: Art; sheet: Sheet };
  /** The figure's opacity, veilAlpha at the frame: below 1 near and behind a building it would seem to stand on. */
  alpha: number;
  /** The figure turned about its box's centre, degrees clockwise: PlanActor's rotate (a step's lean, a work swing). */
  deg: number;
  /** The sheet cell drawn: a bird's wing beat (frameAt, as Body's SheetImage), 0 for the rest. */
  // shortcut: an animal's png draws cell 0 while the app slides it too; give it frameAt when a capture needs its pose
  frame: number;
};

export type Art = { key: string; w: number; h: number };
export type Sheet = SheetInfo & { anchor: [number, number]; scale?: number } & Record<
    "day" | "night",
    Art | null
  >;

// shortcut: copy of kinds/art.ts segmentAt because tools may not import components and src/engine is outside G7-23's writes; engine-png-wave-app checks it against the real Objects render; upgrade by moving it to src/engine/behaviour/plan.ts as a worklet both import
const segmentAt = (segments: readonly WaveSegment[], local: number): number => {
  let k = 0;
  for (let i = 0; i < segments.length; i++) if ((segments[i]?.t0 ?? 0) <= local) k = i;
  return k;
};

// shortcut: copy of kinds/art.ts sheetOf, same reason and upgrade as segmentAt
const sheetOf = (kind: string, s: WaveSegment | undefined): string => {
  if (kind !== "trader") return "";
  if (s?.state !== "walk") return ".idle";
  return s.to[1] < s.from[1] ? ".walkBack" : ".walk";
};

// shortcut: copy of kinds/art.ts paintingOf (a trader: a one-frame sheet) and animalFrameOf (the light's own painting), same reason and upgrade as segmentAt
export function actorArt(
  a: Pick<ActorDraw, "kind" | "configId" | "sheet">,
  light: "day" | "night",
): { art: Art; sheet: Sheet } | undefined {
  if (a.kind === "trader") {
    const sheets = (
      content.actorSheetsConfig() as unknown as Record<string, Record<string, Sheet>>
    )[a.configId];
    const name = a.sheet.slice(1);
    // a role without a walkBack sheet walks backward on its walk sheet
    const sheet = sheets?.[name] ?? (name === "walkBack" ? sheets?.walk : undefined);
    const art = sheet?.frames === 1 ? (sheet[light] ?? sheet.day) : null;
    return sheet && art ? { art, sheet } : undefined;
  }
  const sheet = (content.animalSheetsConfig() as unknown as Record<string, Sheet | undefined>)[
    a.configId
  ];
  const art = sheet?.[light];
  return sheet && art ? { art, sheet } : undefined;
}

/** A bird's wing beat on the clock, as Body's SheetImage slides it; cell 0 for the rest. */
const beatOf = (a: WaveActor, local: number, fps: number) =>
  a.kind === "air" ? frameAt(a.steps, local, fps) : 0;

/** A trader stands on its painting as the app does (no sheet scale), an animal at its sheet's (Actor.tsx figureOf). */
const sheetScale = (kind: string, s: Sheet) => (kind === "trader" ? 1 : (s.scale ?? 1));

const drawOf = (a: WaveActor, local: number, light: "day" | "night"): ActorDraw | null => {
  if (a.kind === "air" && !nodeHasArt(a.configId, light)) return null; // a firefly: lights.ts draws it
  const sheet = sheetOf(a.kind, a.segments[segmentAt(a.segments, local)]);
  const found = actorArt({ kind: a.kind, configId: a.configId, sheet }, light);
  if (!found) return null;
  const { art, sheet: info } = found;
  const [fw, fh] = a.kind === "trader" ? [art.w, art.h] : info.frame;
  const foot = pointAt(a, local);
  const layer = { w: fw, h: fh, key: "" };
  const rest = artPose(
    { anchor: info.anchor, day: layer, night: layer },
    foot,
    light,
    figureScale(a.kind) * sheetScale(a.kind, info),
  );
  // PlanActor adds gestureY to translateY, the shadow and the figure with it
  // shortcut: the gesture's scale is not drawn (the pick's crouch), so png is off by it inside a pick; add it to drawTurned when a capture shows it
  // as PlanActor: only a step moves a figure (G8L-19c), a work segment stands still
  const act = activeSegment(a.segments, local);
  const seg = act?.state === "walk" ? act : undefined;
  const gesture = a.kind === "trader" && seg ? gestureOf(content, a.configId) : null;
  const bob = gesture && seg ? gestureY(gesture, seg, local) : 0;
  const box = { ...rest, y: rest.y + bob };
  return {
    id: a.id,
    kind: a.kind,
    configId: a.configId,
    sheet,
    visual: `${a.configId}${sheet}`,
    foot,
    box,
    shadow: a.kind === "air" ? null : footShadow([foot[0], foot[1] + bob], box.w),
    found,
    alpha: veilAlpha(a.veils, local),
    deg: gesture && seg ? gestureRotate(gesture, seg, local) : 0,
    frame: beatOf(a, local, info.fps),
    rank:
      a.kind === "air"
        ? null
        : ((a.segments.filter((s) => s.rankFrom <= local).at(-1) ?? a.segments[0])?.rank ?? 0),
  };
};

/** Every actor drawn at `t` (ms on the plan's clock), in draw order: rank, then nearer last, then id; air last. An actor with no art in this light (the dragon, fireflies) is left out. */
export function actorsAt(plan: WavePlan, light: "day" | "night", t: number): ActorDraw[] {
  const local = t - plan.startMs;
  const drawn = plan.actors.flatMap((a) => {
    const d = drawOf(a, local, light);
    return d ? [{ d, a }] : [];
  });
  // shortcut: copy of Objects.tsx placementAt's order (and drawOf's rank lookup), same reason and upgrade as segmentAt
  // shortcut: sheet and rank are read at t, while the app commits them at its step times (up to rankLeadMs early, an animal's rank at the next trader commit); png is off inside that window
  const nearest = ({ a }: { a: WaveActor }) => {
    const s = a.segments[segmentAt(a.segments, local)];
    return s ? Math.max(s.from[1], s.to[1]) : 0;
  };
  const ground = drawn
    .filter(({ d }) => d.kind !== "air")
    .sort(
      (p, q) =>
        (p.d.rank ?? 0) - (q.d.rank ?? 0) || nearest(p) - nearest(q) || (p.a.id < q.a.id ? -1 : 1),
    );
  return [...ground, ...drawn.filter(({ d }) => d.kind === "air")].map(({ d }) => d);
}

/** The boxes `agree` compares, by actor id (day only: fireflies are dots with no box on png's side): what the bridge's `boxes()` reads from the app. */
export function actorBoxes(plan: WavePlan, light: "day" | "night", t: number): Record<string, Box> {
  return Object.fromEntries(actorsAt(plan, light, t).map((d) => [d.id, d.box]));
}
