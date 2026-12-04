import { RANK } from "@/src/engine/behaviour/ritual";
import type { BuildingId } from "@/src/engine/scene/types";
import type { VillageEvent } from "@/src/village/events";

export type GrowthStep = "camera" | "site" | "moment" | "hold" | "pulse";
export type GrowthItem = { id: BuildingId; moment: "stage" | "rank" | "swap" };
export type Growth =
  | { phase: "idle" }
  | { phase: "ready"; ids: readonly BuildingId[] }
  | {
      phase: "playing";
      key: string;
      items: readonly GrowthItem[];
      step: GrowthStep;
      t0: number;
      /** Worked out once on entering the hold. */
      caption?: { copyKey: string; ms: number };
    }
  | { phase: "done"; key: string };
export type GrowthEffect =
  | { type: "writeClaims"; items: readonly GrowthItem[] }
  | { type: "camera"; ids: readonly BuildingId[]; ms: number }
  | { type: "cue"; name: Exclude<GrowthStep, "camera"> }
  | { type: "haptic" }
  | {
      type: "announce";
      copyKey: "village.evolve_done" | "village.evolve_done_all";
      ids: readonly BuildingId[];
    }
  | { type: "caption"; copyKey: string; ms: number }
  | { type: "prime"; key: string; items: readonly { id: BuildingId; level: number }[] };

export type VisualStage = "rough" | "solid" | "grand" | "legendary" | "mythic";
/** Every field optional: omitted is every mode off, moment on, haptics and sound on, scale 1. */
export type GrowthContext = {
  reducedMotion?: boolean;
  screenReader?: boolean;
  fige?: boolean;
  e2e?: boolean;
  moment?: boolean;
  /** The change ritual's longer beats (G8L-24): scaffold, dust and reveal over the old body, src/engine/behaviour/ritual.ts. */
  ritual?: boolean;
  hapticsEnabled?: boolean;
  soundEnabled?: boolean;
  fontScale?: number;
  visualStages?: ReadonlyMap<BuildingId, VisualStage>;
  /** Existing caption key -> its length in characters. */
  captions?: ReadonlyMap<string, number>;
  prime?: {
    buildings: readonly { id: BuildingId; level: number }[];
    grown: readonly { id: BuildingId; oldLevel: number }[];
    claimed: Partial<Record<BuildingId, number>>;
  };
};

export function captionMs(characters: number, fontScale: number): number {
  return Math.round(Math.max(1500, 70 * characters) * Math.max(1, fontScale));
}

const GLIDE_MS = 700;
const SCAFFOLD_AFTER_MS = 120;
const STAGE_MOMENT_MS = 1000;
const RANK_BEAT_MS = 450;
const HOLD_MS = 1000;
const PULSE_MS = 1000;
const PLAYED = 2;

type Playing = Extract<Growth, { phase: "playing" }>;
type Result = { next: Growth; effects: GrowthEffect[] };

const NEXT: Record<GrowthStep, Exclude<GrowthStep, "camera"> | undefined> = {
  camera: "site",
  site: "moment",
  moment: "hold",
  hold: "pulse",
  pulse: undefined,
};

/** The ritual's steps on its one clock: the camera and scaffold, the build beat, the reveal, the hold, the way back. */
const R = RANK;
const RITUAL_MS: Record<GrowthStep, number> = {
  camera: R.before,
  site: R.reveal - R.before,
  moment: R.hold - R.reveal,
  hold: R.back - R.hold,
  pulse: R.end - R.back,
};

function duration(g: Playing, ctx?: GrowthContext): number {
  if (ctx?.ritual)
    return g.step === "hold" ? Math.max(RITUAL_MS.hold, g.caption?.ms ?? 0) : RITUAL_MS[g.step];
  if (g.step === "camera") return SCAFFOLD_AFTER_MS;
  if (g.step === "site") return GLIDE_MS - SCAFFOLD_AFTER_MS;
  if (g.step === "moment") {
    return g.items.some((i) => i.moment === "stage") ? STAGE_MOMENT_MS : RANK_BEAT_MS;
  }
  return g.step === "hold" ? (g.caption?.ms ?? HOLD_MS) : PULSE_MS;
}

function announce(ids: readonly BuildingId[]): GrowthEffect[] {
  if (ids.length === 0) return [];
  const copyKey = ids.length === 1 ? "village.evolve_done" : "village.evolve_done_all";
  return [{ type: "announce", copyKey, ids }];
}

/** The single exit of a growth: the one write of the claim, and the announce of what no moment showed. */
function finish(g: Playing, all: boolean): Result {
  const unseen = all ? g.items : g.items.filter((i) => i.moment === "swap");
  return {
    next: { phase: "done", key: g.key },
    effects: [{ type: "writeClaims", items: g.items }, ...announce(unseen.map((i) => i.id))],
  };
}

function noMoment(ctx?: GrowthContext): boolean {
  return !!(
    ctx?.reducedMotion ||
    ctx?.screenReader ||
    ctx?.fige ||
    ctx?.e2e ||
    ctx?.moment === false
  );
}

function captionFor(g: Playing, ctx?: GrowthContext): Playing["caption"] {
  const first = g.items[0];
  if (first?.moment !== "stage") return undefined;
  const stage = ctx?.visualStages?.get(first.id);
  if (!stage) return undefined;
  const copyKey = `village.iso.legende.${first.id}.${stage}`;
  const chars = ctx?.captions?.get(copyKey);
  return chars === undefined ? undefined : { copyKey, ms: captionMs(chars, ctx?.fontScale ?? 1) };
}

function advance(start: Playing, now: number, ctx?: GrowthContext): Result {
  let g = start;
  const effects: GrowthEffect[] = [];
  while (now >= g.t0 + duration(g, ctx)) {
    const nextStep = NEXT[g.step];
    if (nextStep === undefined) {
      const end = finish(g, false);
      return { next: end.next, effects: [...effects, ...end.effects] };
    }
    g = { ...g, step: nextStep, t0: g.t0 + duration(g, ctx) };
    if (ctx?.soundEnabled !== false) effects.push({ type: "cue", name: nextStep });
    if (nextStep === "moment" && ctx?.hapticsEnabled !== false) effects.push({ type: "haptic" });
    if (nextStep === "hold") {
      const caption = captionFor(g, ctx);
      if (caption) {
        g = { ...g, caption };
        effects.push({ type: "caption", ...caption });
      }
    }
  }
  return { next: g, effects };
}

function start(
  ids: readonly BuildingId[],
  stages: readonly BuildingId[],
  now: number,
  ritual: boolean,
): Result {
  const items = [...new Set(ids)].map((id, n): GrowthItem => {
    if (n >= PLAYED) return { id, moment: "swap" };
    return { id, moment: stages.includes(id) ? "stage" : "rank" };
  });
  return {
    next: { phase: "playing", key: `growth@${now}`, items, step: "camera", t0: now },
    effects: [
      { type: "camera", ids: items.slice(0, 1).map((i) => i.id), ms: ritual ? R.glide : GLIDE_MS },
    ],
  };
}

function prime(key: string, ctx?: GrowthContext): GrowthEffect[] {
  const p = ctx?.prime;
  if (!p) return [];
  const all = Object.keys(p.claimed).length === 0;
  // The pre-session level decides "built", as montee.ts amorce did.
  const items = p.buildings
    .map((b) => ({ b, old: p.grown.find((x) => x.id === b.id) }))
    .filter((x) => (all || x.old) && p.claimed[x.b.id] === undefined)
    .map((x) => ({ id: x.b.id, level: x.old?.oldLevel ?? x.b.level }))
    .filter((x) => x.level > 0);
  return items.length ? [{ type: "prime", key, items }] : [];
}

function claim(
  g: Growth,
  e: Extract<VillageEvent, { type: "claimRequested" }>,
  nowMs: number,
  ctx?: GrowthContext,
): Result {
  if (g.phase === "playing" || e.ids.length === 0) return { next: g, effects: [] };
  const r = start(e.ids, e.stages, nowMs, ctx?.ritual === true);
  return noMoment(ctx) && r.next.phase === "playing" ? finish(r.next, true) : r;
}

// nowMs is the clock; tick.now is the same frame time, carried for the runtime.
export function step(g: Growth, e: VillageEvent, nowMs: number, ctx?: GrowthContext): Result {
  if (e.type === "claimRequested") {
    return claim(g, e, nowMs, ctx);
  }
  if (e.type === "sessionCompleted") {
    return g.phase === "playing"
      ? { next: g, effects: [] }
      : { next: g, effects: prime(e.key, ctx) };
  }
  if (g.phase !== "playing") return { next: g, effects: [] };
  // A mode that takes the moment away before the hold announces the played ones too; a skip or an
  // unmount alone (the player tapped through) announces only the swapped ones.
  const early = g.step === "camera" || g.step === "site" || g.step === "moment";
  const reader = e.type === "screenReaderChanged" && e.on;
  const cut = (reader || noMoment(ctx)) && early;
  if (e.type === "tick" && !noMoment(ctx)) return advance(g, nowMs, ctx);
  const ends =
    e.type === "tick" ||
    e.type === "skip" ||
    e.type === "unmounted" ||
    e.type === "motionReduced" ||
    reader;
  return ends ? finish(g, cut) : { next: g, effects: [] };
}
