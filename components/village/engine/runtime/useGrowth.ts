import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo } from "react-native";
import {
  cancelAnimation,
  Easing,
  type SharedValue,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { type BuildingCode, buildingDefinitions } from "@/db/schema";
import { i18n } from "@/i18n";
import { RANK } from "@/src/engine/behaviour/ritual";
import { cycleMs, restPose } from "@/src/engine/core/time";
import type { BuildingId, GrowthView, SceneInput } from "@/src/engine/scene/types";
import { reportError } from "@/src/reportError";
import { playHit } from "@/src/sounds";
import type { VillageEvent } from "@/src/village/events";
import {
  type Growth,
  type GrowthContext,
  type GrowthEffect,
  type GrowthItem,
  step,
} from "@/src/village/growth";
import { type MomentDraw, type MomentKind, momentMs, swapAt } from "./moment";
import { type PulseStop, pulseEnd } from "./pulse";

export type GrowthArgs = {
  /** Buildings with a claim waiting. */
  claimable?: readonly BuildingId[];
  /** With the scene's `drawn` and the clock, the new rank is held, under the scaffold, until a rest pose. */
  drawn?: SceneInput["drawn"];
  t?: SharedValue<number>;
  /** The moment plays only when true. */
  moment?: boolean;
  /** The rank each played building rises to. */
  levels?: SceneInput["village"]["buildings"];
  ctx: GrowthContext;
  onClaim: (items: readonly GrowthItem[]) => void;
  focus: (ids: readonly BuildingId[], ms: number) => void;
  shake: () => void;
  /** Called once on entering the pulse step: the buildings the pulse crosses, nearest first. */
  plan?: (items: readonly GrowthItem[]) => readonly PulseStop[];
  /** Called once on entering the moment step: the moment's buildings, placed (`placeMoment`). */
  place?: (items: readonly { id: BuildingId; kind: MomentKind }[]) => readonly MomentDraw[];
  /** Called when the camera effect plays, before `focus`: the view to give back. */
  remember?: () => void;
  /** Called on entering the pulse step, and when a playing growth ends any other way. */
  giveBack?: () => void;
};
export type GrowthCaption = {
  key: string;
  durationMs: number;
  /** The copy's interpolation (the ritual's "The forge, rank 6"). */
  params?: Record<string, string | number>;
  /** The ritual's second line: the copy key of the effort that raised the building (PR3). */
  why?: string;
};
export type GrowthApi = {
  view: GrowthView | null;
  playing: boolean;
  /** The hold's line, for as long as the reducer holds it. */
  caption: GrowthCaption | null;
  /** `SceneInput.drawn` with the played buildings still at their old rank until the swap's rest pose. */
  drawn: SceneInput["drawn"] | undefined;
  /** Non-null only while the reducer is in the moment step. */
  moment: {
    items: readonly { id: BuildingId; kind: MomentKind }[];
    /** What `place` returned on entering the step: `[]` without `place`. */
    draws: readonly MomentDraw[];
    t: SharedValue<number>;
  } | null;
  /** The village is quiet until this reader-clock instant: null at rest, infinity from the tap to the pulse. */
  quietUntil: number | null;
  /** The change ritual (ctx.ritual): its buildings and its one clock from the growth's start, while it plays. */
  ritual: { ids: readonly BuildingId[]; t: SharedValue<number> } | null;
  /** Non-null only during the pulse step while quiet. */
  pulse: { stops: ReadonlyMap<BuildingId, number>; t: SharedValue<number> } | null;
  dispatch: (e: VillageEvent) => void;
  /** A finger landed: it skips the growth, and the camera return waits to know the touch is a tap. */
  touch: () => void;
  /** The finger left: a return the touch deferred happens now (a pan or pinch has cancelled it by then). */
  release: () => void;
};

type Hold = {
  old: Partial<Record<BuildingId, number>>;
  /** The played ones: they get the scaffold, the others only a swap at a rest pose. */
  sites: readonly BuildingId[];
  /** The ids whose new rank is already drawn, still under the scaffold. */
  swapped: readonly BuildingId[];
};
/** The village's quiet and the pulse inside it. */
type Calm = {
  quietUntil: number | null;
  stops: ReadonlyMap<BuildingId, number> | null;
};
const CALM: Calm = { quietUntil: null, stops: null };
const inPulse = (g: Growth) => g.phase === "playing" && g.step === "pulse";
const union = (a: readonly BuildingId[], b: readonly BuildingId[]) => [...new Set([...a, ...b])];

const TICK_MS = 50;
const IDLE: Growth = { phase: "idle" };

const impact = () => {
  Promise.resolve(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)).catch((error) => {
    reportError("haptics.village", error);
  });
};

function play(fx: GrowthEffect, a: GrowthArgs) {
  if (fx.type === "writeClaims") a.onClaim(fx.items);
  else if (fx.type === "camera") {
    a.remember?.();
    a.focus(fx.ids, fx.ms);
  } else if (fx.type === "cue") {
    // the ritual's build beat strikes once more, on the scaffold
    if (fx.name === "moment" || (fx.name === "site" && a.ctx.ritual)) playHit();
  } else if (fx.type === "haptic") {
    impact();
  } else if (fx.type === "announce") {
    const name = i18n.t(`village.buildings.${fx.ids[0]}`);
    AccessibilityInfo.announceForAccessibility(i18n.t(fx.copyKey, { name }));
  }
}

type MomentItem = { id: BuildingId; kind: MomentKind };
const inMoment = (g: Growth): g is Extract<Growth, { phase: "playing" }> =>
  g.phase === "playing" && g.step === "moment";
const earlyStep = (g: Growth) =>
  g.phase === "playing" && (g.step === "camera" || g.step === "site");
const momentItems = (items: readonly GrowthItem[]): MomentItem[] =>
  items.flatMap((i) => (i.moment === "swap" ? [] : [{ id: i.id, kind: i.moment }]));

/** The ids drawn at their new level: the level, or the scene's own rank when that is already higher. */
function liftedRanks(
  up: readonly BuildingId[],
  args: Pick<GrowthArgs, "levels" | "drawn">,
): (readonly [BuildingId, number])[] {
  return up.flatMap((id) => {
    const level = args.levels?.[id];
    return level === undefined ? [] : [[id, Math.max(level, args.drawn?.[id] ?? 0)] as const];
  });
}

/** `drawn` with the held ids at their old rank and the lifted ones at their new. */
function heldDrawn(
  drawn: SceneInput["drawn"] | undefined,
  hold: Hold | null,
  lifted: readonly (readonly [BuildingId, number])[],
): SceneInput["drawn"] | undefined {
  const unswapped = Object.entries(hold?.old ?? {}).filter(
    ([id]) => !hold?.swapped.includes(id as BuildingId),
  );
  return drawn && (unswapped.length > 0 || lifted.length > 0)
    ? { ...drawn, ...Object.fromEntries(unswapped), ...Object.fromEntries(lifted) }
    : drawn;
}

/** The claim write raised `drawn`: each id's swap lands at the clock's next rest pose, its scaffold leaves at the one after. */
function useSwapTimers(
  hold: Hold | null,
  setHold: (h: (h: Hold | null) => Hold | null) => void,
  playing: boolean,
  args: Pick<GrowthArgs, "drawn" | "t">,
) {
  const risen = hold
    ? Object.entries(hold.old)
        .filter(
          ([id, n]) =>
            !playing &&
            !hold.swapped.includes(id as BuildingId) &&
            (args.drawn?.[id as BuildingId] ?? 0) !== n,
        )
        .map(([id]) => id as BuildingId)
    : [];
  const risenKey = risen.join();
  const swappedKey = hold?.swapped.join() ?? "";
  // shortcut: a claim write that fails, or one that leaves `drawn` as it was (an upgrade), never raises `drawn`, so the scaffold stays until the next growth or a remount; upgrade when the screen reports a claim done or failed (G6-11).
  useEffect(() => {
    if (!risenKey) return;
    const now = args.t?.get() ?? 0;
    const ids = risenKey.split(",") as BuildingId[];
    const id = setTimeout(
      () => setHold((h) => h && { ...h, swapped: union(h.swapped, ids) }),
      restPose(now) - now,
    );
    return () => clearTimeout(id);
  }, [risenKey, args.t, setHold]);
  useEffect(() => {
    if (!swappedKey) return;
    const ids = swappedKey.split(",");
    const id = setTimeout(
      () =>
        setHold((h) => {
          const old = Object.fromEntries(
            Object.entries(h?.old ?? {}).filter(([i]) => !ids.includes(i)),
          );
          const sites = (h?.sites ?? []).filter((i) => !ids.includes(i));
          return Object.keys(old).length > 0 ? { old, sites, swapped: [] } : null;
        }),
      // The swap landed on a rest pose: one whole cycle later is the next, whatever the shared value lagged at.
      cycleMs(),
    );
    return () => clearTimeout(id);
  }, [swappedKey, setHold]);
}

/** The items a growth starts holding at this step, and whether they get a site; null when none start. */
function claimStart(
  before: Growth,
  next: Growth,
  effects: readonly GrowthEffect[],
): { items: readonly GrowthItem[]; sites: boolean } | null {
  if (before.phase === "playing") return null;
  if (next.phase === "playing") return { items: next.items, sites: true };
  // A growth with no moment (reduced motion, screen reader, `moment: false`) goes straight to its claim: it holds too, with no site.
  const claimed = effects.find((fx) => fx.type === "writeClaims");
  return claimed?.type === "writeClaims" ? { items: claimed.items, sites: false } : null;
}

/** The hold once these items start: their old rank, and a site for the played ones. */
function holdFor(
  h: Hold | null,
  items: readonly GrowthItem[],
  sites: boolean,
  drawn: NonNullable<SceneInput["drawn"]>,
): Hold {
  const fresh = Object.fromEntries(items.map((i) => [i.id, drawn[i.id] ?? 0]));
  // a first growth's site and old rank stay as they were, a swapped id starts again
  const live = Object.entries(h?.old ?? {}).filter(([i]) => !h?.swapped.includes(i as BuildingId));
  return {
    old: { ...fresh, ...Object.fromEntries(live) },
    sites: union(
      h?.sites ?? [],
      sites ? items.filter((i) => i.moment !== "swap").map((i) => i.id) : [],
    ),
    swapped: (h?.swapped ?? []).filter((i) => !(i in fresh)),
  };
}

/** What the scene draws of the growth: the sites, the masked bodies, the ready ones. */
function viewOf(
  growth: Growth,
  items: readonly GrowthItem[],
  o: {
    waiting: readonly BuildingId[];
    ready: readonly BuildingId[];
    up: readonly BuildingId[];
    ritual: boolean;
  },
): GrowthView | null {
  const { waiting, ready } = o;
  if (growth.phase !== "playing")
    return waiting.length > 0 || ready.length > 0 || o.up.length > 0
      ? { masked: [], sites: waiting, phase: "idle", ready }
      : null;
  if (growth.step !== "camera" && growth.step !== "site")
    return { masked: [], sites: waiting, phase: "reveal", ready };
  const ids = items.filter((i) => i.moment !== "swap").map((i) => i.id);
  // the ritual keeps the old body standing under its painted scaffold
  return o.ritual
    ? { masked: [], sites: waiting, phase: "site", ready }
    : { masked: ids, sites: union(waiting, ids), phase: "site", ready };
}

/**
 * A building's caption at the ritual's peak: "The forge, rank 5", in the existing reward copy, and why: the building's
 * own muscle or practice (PR3, the building's and not the session's). A building with neither, or no building, says none.
 */
export function peakCaption(id: string, rank: number, durationMs: number): GrowthCaption {
  const def = buildingDefinitions[id as BuildingCode] as
    | (typeof buildingDefinitions)[BuildingCode]
    | undefined;
  const effort = def?.relatedMuscle ?? def?.relatedStyle;
  return {
    key: "village.reward_title",
    durationMs,
    params: { building: i18n.t(`village.buildings.${id}`), level: rank },
    ...(effort && { why: `village.ritual_why_${effort}` }),
  };
}

/** The ritual's hold line: the building's name and its new rank. */
function ritualCaption(g: Growth, levels: GrowthArgs["levels"]): GrowthCaption | null {
  const first = g.phase === "playing" && g.step === "hold" ? g.items[0] : undefined;
  if (!first || g.phase !== "playing") return null;
  return peakCaption(first.id, levels?.[first.id] ?? 0, RANK.back - RANK.hold);
}

function captionOf(g: Growth): GrowthCaption | null {
  return g.phase === "playing" && g.step === "hold" && g.caption
    ? { key: g.caption.copyKey, durationMs: g.caption.ms }
    : null;
}

/** What the pulse needs of the growth: its clock, from 0 to `end` ms or stopped on null, and the dispatch to tick it. */
type CalmIo = {
  clock: (end: number | null, from?: number) => void;
  dispatch: (e: VillageEvent) => void;
  /** The reducer's clock for this dispatch. */
  now: number;
  /** The camera's return, deferred while a touch is down. */
  back: (a: GrowthArgs) => void;
};

/** The quiet and the pulse: starts with the growth, plans on entering the pulse step, ends on the reducer's clock. */
function useCalm() {
  const [calm, setCalmState] = useState<Calm>(CALM);
  const calmRef = useRef<Calm>(CALM);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const setCalm = (c: Calm) => {
    calmRef.current = c;
    setCalmState(c);
  };
  const endCalm = (io: CalmIo) => {
    clearTimeout(timer.current);
    io.clock(null);
    setCalm(CALM);
  };
  const enterPulse = (g: Extract<Growth, { phase: "playing" }>, a: GrowthArgs, io: CalmIo) => {
    const stops = a.plan?.(g.items) ?? [];
    const end = pulseEnd(stops);
    const quietUntil = g.t0 + end;
    setCalm({ quietUntil, stops: new Map(stops.map((s) => [s.id, s.delay])) });
    // the clock starts where the step already is: the tick that enters it is late by `now - t0`
    io.clock(end, io.now - g.t0);
    // the reducer's clock ends the quiet at the pulse's end, between two ticks too
    timer.current = setTimeout(
      () => io.dispatch({ type: "tick", now: quietUntil }),
      Math.max(0, quietUntil - io.now),
    );
    io.back(a);
  };
  const followCalm = (before: Growth, next: Growth, e: VillageEvent, a: GrowthArgs, io: CalmIo) => {
    if (before.phase !== "playing" && next.phase === "playing")
      setCalm({ quietUntil: Number.POSITIVE_INFINITY, stops: null });
    else if (before.phase === "playing" && next.phase !== "playing") {
      endCalm(io);
      if (!inPulse(before)) io.back(a);
    }
    if (next.phase === "playing" && inPulse(next) && !inPulse(before)) enterPulse(next, a, io);
    const until = calmRef.current.quietUntil;
    if (e.type === "tick" && until !== null && e.now >= until) endCalm(io);
  };
  return { calm, followCalm };
}

/** Runs the growth reducer: holds its state, ticks while playing, and plays its effects. */
export function useGrowth(args: GrowthArgs): GrowthApi {
  const [growth, setGrowth] = useState<Growth>(IDLE);
  const state = useRef<Growth>(IDLE);
  // The ids of the last growth played: a done growth keeps no items, and they stay out of `ready` until the screen drops them.
  const [lastPlayed, setLastPlayed] = useState<readonly BuildingId[]>([]);
  const [hold, setHold] = useState<Hold | null>(null);
  const latest = useRef(args);
  const clock = useSharedValue(0);
  const ritualClock = useSharedValue(0);
  // The played ids drawn at their new level, and the swaps still waiting for their instant.
  const [up, setUp] = useState<readonly BuildingId[]>([]);
  const pending = useRef<{ ids: readonly BuildingId[]; kind: MomentKind }[]>([]);
  const [placed, setPlaced] = useState<readonly MomentDraw[]>([]);
  const reader = useRef(false);
  const runClock = (end: number | null, from = 0) => {
    if (end === null) cancelAnimation(clock);
    else {
      clock.set(from);
      clock.set(withTiming(end, { duration: Math.max(0, end - from), easing: Easing.linear }));
    }
  };
  const { calm, followCalm } = useCalm();
  // A touch that skips may be the start of a drag: the return waits for its end, and a grab clears it.
  const touching = useRef<"down" | "due" | null>(null);
  const back = (a: GrowthArgs) => {
    if (touching.current === "down") touching.current = "due";
    else a.giveBack?.();
  };

  const swap = (all: readonly BuildingId[]) => {
    // A claim writes the building's whole level (VillageScene onGrown), so the swap draws that level; an upgrade that raises nothing keeps its hold.
    const { levels, drawn } = latest.current;
    const ids = all.filter((id) => (levels?.[id] ?? 0) > (drawn?.[id] ?? 0));
    if (ids.length === 0) return;
    setUp((p) => union(p, ids));
    setHold((h) => {
      if (!h) return h;
      const old = Object.fromEntries(
        Object.entries(h.old).filter(([i]) => !ids.includes(i as BuildingId)),
      );
      const sites = h.sites.filter((i) => !ids.includes(i));
      return Object.keys(old).length > 0 ? { ...h, old, sites } : null;
    });
  };
  const followMoment = (before: Growth, next: Growth, enabled: boolean) => {
    if (!inMoment(before) && inMoment(next)) startMoment(momentItems(next.items));
    else if (inMoment(before) && !inMoment(next)) endMoment();
    else if (enabled && before.phase === "playing" && earlyStep(before) && !inMoment(next)) {
      // one dispatch took the growth past the moment (a skip, a late tick): no moment plays, the new body shows at once
      if (!earlyStep(next)) swap(momentItems(before.items).map((i) => i.id));
    }
  };
  const startMoment = (items: readonly MomentItem[]) => {
    const ms = Math.max(...items.map((i) => momentMs(i.kind)));
    clock.set(0);
    clock.set(withTiming(ms, { duration: ms, easing: Easing.linear }));
    setPlaced(latest.current.place?.(items) ?? []);
    for (const kind of new Set(items.map((i) => i.kind))) {
      const ids = items.filter((i) => i.kind === kind).map((i) => i.id);
      // the ritual reveals every kind at the moment's start, under its dust
      if (swapAt(kind) === 0 || latest.current.ctx.ritual) swap(ids);
      else pending.current.push({ ids, kind });
    }
  };
  // A stage's swap is the moment clock's, read on each 50 ms tick after the moment's start (a rank swaps in startMoment).
  const swapDue = (started: boolean) => {
    if (!started || pending.current.length === 0) return;
    const now = clock.get();
    const due = pending.current.filter((w) => now >= swapAt(w.kind));
    pending.current = pending.current.filter((w) => !due.includes(w));
    for (const w of due) swap(w.ids);
  };
  const endMoment = () => {
    cancelAnimation(clock);
    for (const w of pending.current) swap(w.ids);
    pending.current = [];
    setPlaced([]);
  };

  const dispatch = (e: VillageEvent) => {
    const a = latest.current;
    const ctx = {
      ...a.ctx,
      moment: a.moment === true && a.ctx.moment !== false,
      screenReader: a.ctx.screenReader || reader.current,
    };
    const before = state.current;
    const now = e.type === "tick" ? e.now : Date.now();
    const { next, effects } = step(before, e, now, ctx);
    state.current = next;
    // The shake is the moment's, whatever the haptics setting says.
    // Crossing into the moment, even when one late tick jumps past it.
    if (earlyStep(before) && next.phase === "playing" && !earlyStep(next)) a.shake();
    followMoment(before, next, ctx.moment);
    // Only on a dispatch after the one that started the moment: its clock.set(0) lands on the UI thread later, so get() still holds the old value.
    // shortcut: jest's reanimated sets values synchronously, so no test sees this guard; upgrade when a test can defer a shared value's set.
    swapDue(inMoment(before));
    setGrowth(next);
    followCalm(before, next, e, a, {
      clock: runClock,
      dispatch: (t) => live.current(t),
      now,
      back,
    });
    const began = claimStart(before, next, effects);
    if (began) begin(began, a.drawn, ctx.ritual === true);
    for (const fx of effects) play(fx, a);
  };
  /** A growth starts holding its items; the ritual's clock starts with it. */
  const begin = (
    began: { items: readonly GrowthItem[]; sites: boolean },
    drawn: SceneInput["drawn"] | undefined,
    ritual: boolean,
  ) => {
    setLastPlayed((p) =>
      union(
        p,
        began.items.map((i) => i.id),
      ),
    );
    // the ritual draws its own painted scaffold: no vector site is held after it
    if (drawn) setHold((h) => holdFor(h, began.items, began.sites && !ritual, drawn));
    if (began.sites && ritual) {
      ritualClock.set(0);
      ritualClock.set(withTiming(RANK.end, { duration: RANK.end, easing: Easing.linear }));
    }
  };
  const live = useRef(dispatch);
  useEffect(() => {
    latest.current = args;
    live.current = dispatch;
  });

  useEffect(() => {
    let heard = false;
    AccessibilityInfo.isScreenReaderEnabled().then(
      (on) => {
        if (!heard) reader.current = on;
      },
      () => {
        if (!heard) reader.current = true; // as useClock: unknown reads as a reader on
      },
    );
    const sub = AccessibilityInfo.addEventListener("screenReaderChanged", (on) => {
      heard = true;
      reader.current = on;
      live.current({ type: "screenReaderChanged", on });
    });
    return () => sub.remove();
  }, []);

  useEffect(() => () => live.current({ type: "unmounted" }), []);

  const reduced = args.ctx.reducedMotion;
  useEffect(() => {
    if (reduced) live.current({ type: "motionReduced" });
  }, [reduced]);

  const playing = growth.phase === "playing";
  useEffect(() => {
    if (!playing) return;
    // shortcut: ticks are quantised to 50 ms, one timeout per step once growth.ts exports the step duration.
    const id = setInterval(() => live.current({ type: "tick", now: Date.now() }), TICK_MS);
    return () => clearInterval(id);
  }, [playing]);

  useSwapTimers(hold, setHold, growth.phase === "playing", args);

  const items = growth.phase === "playing" ? growth.items : [];
  const claimable = args.claimable ?? [];
  // Once the screen drops a played id, it may come back ready later (next rank, an upgrade's base).
  const kept = lastPlayed.filter((id) => claimable.includes(id));
  const dropped = kept.length !== lastPlayed.length;
  useEffect(() => {
    if (dropped) setLastPlayed((p) => p.filter((id) => claimable.includes(id)));
  }, [dropped, claimable]);
  const played = growth.phase === "idle" ? [] : kept;
  // A building being played is no longer waiting for its claim (legacy sansChantier).
  const ready = claimable.filter((id) => !played.includes(id));
  const waiting = hold?.sites ?? [];
  const view = viewOf(growth, items, { waiting, ready, up, ritual: args.ctx.ritual === true });
  // shortcut: a lifted id stays drawn at its level until the claim raises `drawn` to it, a lower input in between stays hidden; upgrade when the screen reports a claim failed (G6-11).
  const lifted = liftedRanks(up, args);
  const landed = up.length > 0 && lifted.every(([id, n]) => (args.drawn?.[id] ?? 0) >= n);
  useEffect(() => {
    if (landed && growth.phase !== "playing") setUp([]);
  }, [landed, growth.phase]);
  const drawn = heldDrawn(args.drawn, hold, lifted);
  const rite = args.ctx.ritual === true;
  const moment =
    inMoment(growth) && !rite
      ? { items: momentItems(growth.items), draws: placed, t: clock }
      : null;
  const ritual =
    rite && playing ? { ids: momentItems(items).map((i) => i.id), t: ritualClock } : null;
  return {
    view,
    playing,
    caption: rite ? ritualCaption(growth, args.levels) : captionOf(growth),
    drawn,
    moment,
    ritual,
    quietUntil: calm.quietUntil,
    pulse: calm.stops ? { stops: calm.stops, t: clock } : null,
    dispatch,
    touch: () => {
      touching.current = "down";
      dispatch({ type: "skip" });
    },
    release: () => {
      const due = touching.current === "due";
      touching.current = null;
      if (due) latest.current.giveBack?.();
    },
  };
}
