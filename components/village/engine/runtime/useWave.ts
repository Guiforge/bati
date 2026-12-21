import { type RefObject, useEffect, useRef, useState } from "react";
import type { SharedValue } from "react-native-reanimated";
import { planWave, replanWave, type WavePlan, waveInputFor } from "@/src/engine/behaviour/plan";
import { favouredTrade } from "@/src/engine/behaviour/trade";
import { cycleMs, waveStartAt, waveTarget } from "@/src/engine/core/time";
import type { Scene, SceneInput } from "@/src/engine/scene/types";
import * as content from "../content";
import { installedBridge, onBridgeAdvance } from "../dev/bridge";
import { mark, markOpening } from "../dev/perfMarks";
import { atClock, type ClockModes } from "./useClock";
import { villageRuntime } from "./villageRuntime";

type Waves = { first: SharedValue<number>; end: SharedValue<number> };
type Held = Pick<SceneInput, "light" | "band" | "village" | "drawn" | "quality">;
/** Plans the wave starting at `at`; `swaps` when the boundary swaps the held input, so the plan reads the input it swaps to. */
type Boundary = (at: number, swaps: boolean) => void;

const PARTY_MS = 20000;
// The route's `grown` is "" for a session that raised nothing: no key, no party (legacy `feteDue`).
const keyOf = (session: string | undefined): string | undefined =>
  session === "" ? undefined : session;

const heldOf = (i: SceneInput): Held => ({
  light: i.light,
  band: i.band,
  village: i.village,
  drawn: i.drawn,
  quality: i.quality,
});
/** Whether two held inputs plan the same wave: a band change alone (dawn to day) swaps at the next boundary. */
export const same = (a: Held, b: Held) =>
  a.light === b.light &&
  a.band === b.band &&
  a.quality === b.quality &&
  JSON.stringify([a.village, a.drawn]) === JSON.stringify([b.village, b.drawn]);

/**
 * The input the map draws: light, level, drawn stages and quality are held until a wave boundary on a rest pose
 * (at once when the clock is stopped), the rest passes live. `through` is the drawn of the buildings a growth
 * claimed, which does not wait. `at` is the start of the running wave, -1 before the chain begins.
 */
export function useHeldInput(a: {
  input: SceneInput;
  through: Partial<SceneInput["drawn"]>;
  session: string | undefined;
  ready: boolean;
  modes: ClockModes;
  waves: Waves;
  t: SharedValue<number>;
}): {
  drawn: SceneInput;
  at: number;
  poll: () => void;
  base: SceneInput["drawn"];
  /** The input a boundary will swap to, while one is held back; null when the drawn input is the live one. */
  next: SceneInput | null;
  /** Set by useWave: plans the wave starting at `at` in the boundary timer's own task, so the start and its plan are one commit. */
  boundaryRef: RefObject<Boundary | null>;
} {
  const { input, modes, session, t, ready } = a;
  const { first, end } = a.waves;
  // The open's mount mark, taken before the first compose (useScenes, below) so the compose falls inside mount..ready.
  useState(markOpening);
  // Only a remount inside a stored wave still running restores the held input; a later mount draws the app's input
  // at once, so its first frame never decodes a stale light or level. It is drawn until the first plan after `ready`.
  const [restored] = useState(() => {
    const { drawnInput, plan, t } = villageRuntime;
    return drawnInput !== null && plan !== null && t < waveTarget(plan.startMs);
  });
  const [held, setHeld] = useState<Held>(() =>
    heldOf(restored && villageRuntime.drawnInput ? villageRuntime.drawnInput : input),
  );
  const [at, setAt] = useState(-1);
  const [seen, setSeen] = useState(-1);
  const [idle, setIdle] = useState(false);
  const [gathering, setGathering] = useState(false);
  // The atelier never chains the clock: the chain starts when the map is ready and nothing ends it.
  useEffect(() => {
    if (!ready || !installedBridge()) return;
    first.set(t.get());
    end.set(Number.POSITIVE_INFINITY);
  }, [ready, first, end, t]);
  // Not a Reanimated reaction: jest never runs one. The wave start is read from the clock after every render, when the atelier moves time by hand, and when the next boundary (or the end of the life) is due.
  const [, setTick] = useState(0);
  const poll = () => setTick((n) => n + 1);
  useEffect(() => onBridgeAdvance(() => setTick((n) => n + 1)), []);
  // The last boundary a timer reached: the clock's shared value can still be a frame short of it when the timer fires.
  const reached = useRef(0);
  const pending = heldOf(input);
  const boundaryRef = useRef<Boundary | null>(null);
  // The one rule for a boundary that swaps the held input: a rest pose after the mount's first plan. The timer plans by it, the render draws by it.
  const swapsAt = (x: number) => seen >= 0 && x % cycleMs() === 0;
  useEffect(() => {
    const now = Math.max(t.get(), reached.current);
    const cur = waveStartAt(first.get(), end.get(), now);
    const over = first.get() >= 0 && now >= end.get();
    // An unchanged value still renders (and commits) once when the fiber has work pending: set only what changed.
    if (cur >= 0 && cur !== at) setAt(cur);
    if (over !== idle) setIdle(over);
    if (cur < 0 || installedBridge() || now >= end.get()) return;
    const due = Math.min(waveTarget(cur), end.get());
    // The boundary sets the new start itself: one commit, never a tick that then reads the start.
    return atClock(t, end, due, () => {
      reached.current = due;
      const next = waveStartAt(first.get(), end.get(), due);
      setAt(next);
      setIdle(due >= end.get());
      // A boundary on a rest pose swaps a held input (the render below does): plan from it, so the swap is no second commit.
      boundaryRef.current?.(next, swapsAt(next) && !same(held, pending));
    });
  });
  // Nothing walks before the first plan (a restored mount keeps its stored input until the next boundary), and nothing is swapped under anyone while the clock is stopped.
  const stopped =
    installedBridge() !== undefined ||
    (ready && at < 0) ||
    (!ready && !restored) ||
    idle ||
    !modes.focused ||
    modes.reducedMotion ||
    modes.fige ||
    modes.e2e;
  // Applied during render, and drawn from at once: a held render would compose a scene nobody shows.
  let now = held;
  if (ready && at >= 0 && at !== seen) {
    setSeen(at);
    // The first plan of a mount is no boundary, restored or fresh: the held input stays until the next rest pose.
    if (swapsAt(at)) now = pending;
  } else if (stopped) now = pending;
  if (now !== held && !same(held, pending)) setHeld(pending);
  else now = held;

  // Reduced motion has no wave: a new session key gathers everyone for 20 s.
  useEffect(() => {
    const key = keyOf(session);
    if (!modes.reducedMotion || key === undefined) return;
    if (key === villageRuntime.lastCelebratedKey) return;
    villageRuntime.lastCelebratedKey = key;
    setGathering(true);
    const id = setTimeout(() => setGathering(false), PARTY_MS);
    return () => {
      clearTimeout(id);
      setGathering(false);
    };
  }, [session, modes.reducedMotion]);

  const drawnOf = (h: Held): SceneInput => ({
    ...input,
    ...h,
    drawn: { ...h.drawn, ...a.through } as SceneInput["drawn"],
    // shortcut: partyGathering is not read by composeScene yet, the inhabitants placement task (G6-20) gathers them on the square
    partyGathering: input.partyGathering || gathering,
  });
  const drawn = drawnOf(now);
  useEffect(() => {
    villageRuntime.drawnInput = drawn;
  });
  const next = same(now, pending) ? null : drawnOf(pending);
  return { drawn, at, poll, base: now.drawn, next, boundaryRef };
}

/** The trade the last session's practice favours, as the planner names an entity; none keeps the plain order. */
const favouredOf = (practice: string | null | undefined) => {
  const trade = favouredTrade(content, practice ?? null);
  return trade === null ? null : `trader:${trade}`;
};

/** The wave planner: plans once per wave boundary `at`, only after `ready`; the plan is chained from the last one's ends. */
export function useWave(a: {
  input: SceneInput;
  scene: Scene;
  at: number;
  ready: boolean;
  session: string | undefined;
  /** The held-back input and its scene, composed ahead (useScene), for a boundary that swaps to it. */
  next: { input: SceneInput; scene: Scene } | null;
  boundaryRef: RefObject<Boundary | null>;
}): WavePlan | null {
  const { ready, at, session, boundaryRef } = a;
  const [plan, setPlan] = useState<WavePlan | null>(null);
  // The guardian's spot and pose are drawn from the day and band the map opened at: neither changes while it stays on screen.
  const [opened] = useState(() => ({ day: a.input.day, band: a.input.band }));
  const planned = useRef(-1);

  const planAt = (at: number, swaps = false) => {
    if (!ready || at < 0 || planned.current === at) return;
    const { input, scene } = swaps && a.next ? a.next : a;
    const key = keyOf(session);
    const party = key !== undefined && key !== villageRuntime.lastCelebratedKey;
    if (party) villageRuntime.lastCelebratedKey = key;
    const wave = waveInputFor({
      content,
      input,
      scene,
      startMs: at,
      waveSinceMount: villageRuntime.waveSinceMount,
      start: villageRuntime.ends,
      party,
      favoured: favouredOf(input.practice),
      last: villageRuntime.plan?.wave,
      opened,
    });
    const prev = villageRuntime.plan;
    // A chain restarted while the last wave still runs (a mode stopped the clock, a touch resumed it): walkers leave from where they stand.
    // shortcut: a remount's first plan chains from `ends` (a teleport mid-wave); upgrade when a remount keeps the running plan's poses.
    const next =
      prev && planned.current >= 0 && at < waveTarget(prev.startMs)
        ? replanWave(wave, prev)
        : planWave(wave);
    mark("plan");
    planned.current = at;
    villageRuntime.plan = next;
    villageRuntime.ends = next.ends;
    villageRuntime.waveSinceMount += 1;
    setPlan(next);
  };
  useEffect(() => {
    boundaryRef.current = planAt;
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a boundary or `ready` plans; the input is read when it runs
  useEffect(() => planAt(at), [ready, at]);
  return plan;
}
