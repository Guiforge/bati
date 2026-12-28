import { type ReactNode, useContext, useEffect, useState } from "react";
import type { SharedValue } from "react-native-reanimated";
import { sheetOf } from "@/src/engine/behaviour/gait";
import type { WaveActor, WavePlan } from "@/src/engine/behaviour/plan";
import type { Scene } from "@/src/engine/scene/types";
import * as content from "../content";
import { onBridgeAdvance } from "../dev/bridge";
import { KIND_VIEWS } from "../kinds";
import { PlanActor } from "../kinds/Actor";
import { drawsWalk, segmentAt } from "../kinds/art";
import { CrossFadeContext, RitualContext } from "../kinds/momentContext";
import { CrossFade, RitualPiece } from "../kinds/Ritual";
import { atClock } from "../runtime/useClock";
import { useHeldEntities } from "../runtime/useHeldEntities";

// shortcut: the plan's rank per segment, ties by screen y read at a trader's commit only (an animal or a y-only reorder waits for the next one); mergeRanks needs footprints the layer would have to project, ceiling is two walkers crossing boxes at the same rank.
/** Where each actor stands at wave time `local`: its segment, its rank, drawn by rank then nearer last (a walk at its nearest end). */
function placementAt(drawn: readonly WaveActor[], local: number) {
  const placed = drawn.map((a) => {
    const seg = segmentAt(a.segments, local);
    const rankAt = a.segments.filter((s) => s.rankFrom <= local).at(-1) ?? a.segments[0];
    const s = a.segments[seg];
    const y = s ? Math.max(s.from[1], s.to[1]) : 0;
    return { a, seg, rank: rankAt?.rank ?? 0, y };
  });
  placed.sort((p, q) => p.rank - q.rank || p.y - q.y || (p.a.id < q.a.id ? -1 : 1));
  return placed;
}

/**
 * What makes a commit: each trader's sheet and rank, in id order (SPEC Hidden work 1, a leg). An animal never commits, and
 * neither does a segment change that keeps them (an animal's next loop, a straight run on, a reorder by y alone).
 */
const drawnAt = (drawn: readonly WaveActor[], local: number) =>
  placementAt(drawn, local)
    .filter((p) => p.a.kind === "trader")
    .map(
      (p) =>
        `${p.a.id}${sheetOf(p.a.kind, p.a.segments[p.seg], drawsWalk(p.a.configId))}@${p.rank}`,
    )
    .sort()
    .join("|");

/**
 * The wave times where what is drawn changes, as `[at, local]`: read at `at`, drawn as of `local`. Changes less than the rank lead
 * apart are one commit, taken early as the rank already is (SPEC Hidden work: at most 1 + legs commits a wave).
 * shortcut: a sheet merged into an earlier change shows up to the rank lead (120 ms) before its segment starts; split the step if a frame trace shows the slide.
 */
function stepsOf(drawn: readonly WaveActor[]): [number, number][] {
  const lead = content.tradeConfig().rankLeadMs;
  const bounds = [...new Set(drawn.flatMap((a) => a.segments.flatMap((s) => [s.t0, s.rankFrom])))]
    .filter((x) => x > 0)
    .sort((x, y) => x - y);
  const steps: [number, number][] = [];
  let was = drawnAt(drawn, 0);
  for (const x of bounds) {
    const now = drawnAt(drawn, x);
    if (now === was) continue;
    was = now;
    const last = steps.at(-1);
    if (last && x - last[0] <= lead) last[1] = x;
    else steps.push([x, x]);
  }
  return steps;
}

/**
 * The objects layer; an entity once seen stays mounted, hidden, when a lower input drops it.
 * The plan's trader and animal actors sit among the static hosts by the rank of their current segment, read again at a segment change only.
 */
export function Objects({
  scene,
  light,
  plan,
  t,
  running,
  end,
}: {
  scene: Scene;
  light: "day" | "night";
  plan: WavePlan | null;
  t: SharedValue<number>;
  /** The clock may run: no segment timer is armed otherwise. */
  running: boolean;
  /** The clock's life end: the last timer fires there, not past it. */
  end: SharedValue<number>;
}) {
  const { shown, isCurrent } = useHeldEntities(scene.layers.objects);
  const ritual = useContext(RitualContext);
  const crossFade = useContext(CrossFadeContext);
  // Not a Reanimated reaction (jest runs none): the wave's local time is read from the clock when a timer reaches the next segment boundary, or the atelier moves time by hand; a new plan starts at 0.
  const [held, setHeld] = useState<{ plan: WavePlan | null; local: number }>({
    plan: null,
    local: 0,
  });
  // The first render of a new plan carries the last read over to its frame (never before its start), so the next read finds the same segment.
  const local =
    held.plan === plan || !plan || !held.plan
      ? held.local
      : Math.max(0, held.local + held.plan.startMs - plan.startMs);
  const read = () => setHeld({ plan, local: plan ? t.get() - plan.startMs : 0 });
  useEffect(() => onBridgeAdvance(read));
  const drawn = plan?.actors.filter((a) => a.kind !== "air") ?? [];
  const steps = stepsOf(drawn);
  useEffect(() => {
    if (!plan) return;
    // A new plan draws from the carried `local` (its start): it needs no read of its own, the plan's commit is the wave's one.
    // The next change not drawn yet; renders are batched, so one the clock already passed is drawn at once.
    const step = steps.find(([, to]) => to > local);
    if (!step) return;
    const now = t.get() - plan.startMs;
    const draw = () => setHeld({ plan, local: Math.max(step[1], t.get() - plan.startMs) });
    if (step[0] <= now) {
      draw();
      return;
    }
    if (!running || t.get() >= end.get() || plan.startMs + step[0] > end.get()) return;
    return atClock(t, end, plan.startMs + step[0], draw);
  });
  const placed = placementAt(drawn, local);
  const done = new Set<string>();
  const nodes: ReactNode[] = [];
  const place = (upTo: number) => {
    for (const { a, seg, rank } of placed) {
      if (rank > upTo || done.has(a.id)) continue;
      done.add(a.id);
      nodes.push(
        <PlanActor
          key={a.id}
          actor={a}
          seg={seg}
          startMs={plan?.startMs ?? 0}
          t={t}
          end={running ? end : undefined}
          light={light}
        />,
      );
    }
  };
  let statics = 0;
  for (const e of shown) {
    if (e.rankRule === "static") place(statics++);
    const View = KIND_VIEWS[e.kind];
    const node = <View key={e.id} entity={e} light={light} hidden={!isCurrent(e.id)} />;
    // the change ritual (G8L-24): its entities drawn inside it, and under reduced motion a changed building cross-fades
    const start = ritual?.starts.get(e.id);
    nodes.push(
      start && ritual ? (
        <RitualPiece key={e.id} entity={e} light={light} start={start} t={ritual.t}>
          {node}
        </RitualPiece>
      ) : crossFade && e.kind === "building" ? (
        <CrossFade key={e.id} entity={e} light={light} View={View} reducedMotion={crossFade}>
          {node}
        </CrossFade>
      ) : (
        node
      ),
    );
  }
  place(Number.POSITIVE_INFINITY);
  return nodes;
}
