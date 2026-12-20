// The village's level ritual (G8L-24). The new level is drawn as the map draws any new level: at once on a fresh
// mount, or at a wave boundary on a rest pose, so no walker jumps. From the moment a change is known its new pieces
// are held hidden (the ritual's clock at 0); once the new level is drawn they come one after the other
// (levelSequence), or all fade in together under reduced motion. The screen holds the change until `onSeen` writes
// that it was seen, so a ritual the app was closed on plays again at the next opening.
import { useContext, useEffect, useRef, useState } from "react";
import { cancelAnimation, Easing, useSharedValue, withTiming } from "react-native-reanimated";
import { FADE_MS, levelPlan, maskTop, type Shot, windowsOf } from "@/src/engine/behaviour/ritual";
import type { Area, Camera } from "@/src/engine/core/camera";
import type { BuildingId, Entity, Scene, SceneInput } from "@/src/engine/scene/types";
import * as content from "../content";
import type { RitualStart } from "../kinds/momentContext";
import { type GrowthCaption, peakCaption } from "./useGrowth";
import { ClaimedBasesContext, compose } from "./useScene";

export type LevelChange = { from: number; to: number };

/** The top of an entity's painted body, map dp (its stage mask's first painted row). */
export function bodyTop(e: Entity): number | undefined {
  const body = e.slot.find((p) => p.part === "body")?.visual;
  return body && e.configId ? maskTop(e.pose, content.maskOf(e.configId)[body]) : undefined;
}

/**
 * A rank's starts, once per claim: the scaffold as tall as the taller of the old and the new body, and the new body's
 * windows for the peak. The new body is composed once at its new rank (the scene still draws the old one until the
 * reveal).
 */
export function useRankStarts(
  claim: { ids: readonly BuildingId[] } | null,
  input: SceneInput,
  scene: Scene,
): ReadonlyMap<string, RitualStart> | null {
  const bases = useContext(ClaimedBasesContext);
  const ids = claim?.ids;
  const key = ids ? ids.join(",") : null;
  const [held, setHeld] = useState<{
    key: string;
    starts: ReadonlyMap<string, RitualStart>;
  } | null>(null);
  if (key !== null && ids && held?.key !== key) {
    const drawn = { ...input.drawn };
    for (const id of ids) drawn[id] = input.village.buildings[id] ?? drawn[id] ?? 0;
    const next = compose({ ...input, drawn }, bases);
    const find = (s: Scene, id: string) => s.layers.objects.find((e) => e.id === id);
    const starts = new Map(
      ids.map((b) => {
        const id = `building:${b}`;
        const [old, now] = [find(scene, id), find(next, id)];
        const tops = [old, now].flatMap((e) => (e ? (bodyTop(e) ?? []) : []));
        const start: RitualStart = {
          delay: 0,
          kind: "rank",
          top: tops.length > 0 ? Math.min(...tops) : undefined,
          windows: now ? windowsOf(now, content, drawn[b] ?? 0) : [],
        };
        return [id, start] as const;
      }),
    );
    setHeld({ key, starts });
  }
  return key !== null && held?.key === key ? held.starts : null;
}

/** `input` at another village level: the buildings that level has no plot for are not drawn. */
export function atLevel(input: SceneInput, level: number): SceneInput {
  const plots = content.mapAt(level).layout.plots;
  const keep = <T extends object>(o: T) =>
    Object.fromEntries(Object.entries(o).filter(([id]) => id in plots)) as T;
  return {
    ...input,
    village: { ...input.village, villageLevel: level, buildings: keep(input.village.buildings) },
    drawn: keep(input.drawn),
  };
}

type Plan = {
  key: string;
  /** The area the shots were framed for: a plan made before the map was measured is made again. */
  framed: string;
  starts: ReadonlyMap<string, RitualStart>;
  shots: readonly Shot[];
  end: number;
  /** The main piece's caption: when, for how long, and its line. */
  caption: { at: number; line: GrowthCaption } | null;
};

/** The change's pieces and their starts, from the two levels composed once. */
function planOf(
  key: string,
  change: LevelChange,
  input: SceneInput,
  bases: object,
  view: { reduced: boolean; opening: Camera; area: Area },
): Plan {
  const before = compose(atLevel(input, change.from), bases);
  const after: Scene = compose(atLevel(input, change.to), bases);
  const { starts, shots, end, main } = levelPlan(before, after, view.opening, view.area);
  const framed = `${view.area.w}x${view.area.h}`;
  if (view.reduced) {
    const fades = new Map(
      [...starts.keys()].map((id) => [id, { delay: 0, kind: "fade" as const }]),
    );
    return { key, framed, starts: fades, shots: [], end: FADE_MS, caption: null };
  }
  // the main piece's peak: its windows, and its caption when it is a building with a name
  const head = main ? after.layers.objects.find((e) => e.id === main.id) : undefined;
  const rank = head?.configId ? (input.village.buildings[head.configId as BuildingId] ?? 0) : 0;
  const withWindows = new Map<string, RitualStart>(starts);
  if (head && main) {
    const s = starts.get(head.id);
    if (s) withWindows.set(head.id, { ...s, windows: windowsOf(head, content, rank) });
  }
  const caption =
    main && head?.kind === "building" && head.configId && rank > 0
      ? { at: main.at, line: peakCaption(head.configId, rank, main.ms) }
      : null;
  return { key, framed, starts: withWindows, shots, end, caption };
}

export function useLevelRitual(a: {
  change?: LevelChange | null;
  /** The input the map is asked to draw (the live level). */
  input: SceneInput;
  /** The level the map draws now: the ritual starts once it is the new one. */
  drawnLevel: number;
  /** The map is drawn and its art settled: the ritual starts then, never under the loading veil. */
  ready: boolean;
  reducedMotion: boolean;
  /** The tab is focused: the ritual plays only while it is, and losing focus stops it without marking it seen. */
  focused: boolean;
  /** The opening frame and the map box: the camera's shots are framed in them and end on the opening frame. */
  opening: Camera;
  area: Area;
  /** Plays one camera move; `first` opens a play of the ritual. */
  shoot: (shot: Shot, first: boolean) => void;
  onSeen?: (to: number) => void;
}) {
  const bases = useContext(ClaimedBasesContext);
  const t = useSharedValue(0);
  const key = a.change ? `${a.change.from}-${a.change.to}` : null;
  const [over, setOver] = useState<string | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const framed = `${a.area.w}x${a.area.h}`;
  const [playing, setPlaying] = useState<string | null>(null);
  const stale = plan?.key !== key || (playing !== key && plan?.framed !== framed);
  if (key !== null && a.change && stale && over !== key)
    setPlan(
      planOf(key, a.change, a.input, bases, {
        reduced: a.reducedMotion,
        opening: a.opening,
        area: a.area,
      }),
    );
  const shoot = useRef(a.shoot);
  const onSeen = useRef(a.onSeen);
  useEffect(() => {
    onSeen.current = a.onSeen;
    shoot.current = a.shoot;
  });
  const to = a.change?.to;
  const finish = () => {
    if (key === null || over === key || to === undefined) return;
    cancelAnimation(t);
    setOver(key);
    onSeen.current?.(to);
  };
  const live = useRef(finish);
  useEffect(() => {
    live.current = finish;
  });
  const holding = key !== null && over !== key && plan?.key === key;
  const started = holding && a.ready && a.focused && a.area.w > 0 && a.drawnLevel === to;
  const end = plan?.end ?? 0;
  const shots = plan?.shots;
  const line = plan?.caption;
  const [caption, setCaption] = useState<GrowthCaption | null>(null);
  useEffect(() => {
    if (!started || !shots || key === null) return;
    setPlaying(key);
    t.set(0);
    t.set(withTiming(end, { duration: end, easing: Easing.linear }));
    // the camera's moves and the caption: a few timers, the glides themselves on the UI thread
    const ids = [
      ...shots.map((s, i) => setTimeout(() => shoot.current(s, i === 0), s.at)),
      ...(line
        ? [
            setTimeout(() => setCaption(line.line), line.at),
            setTimeout(() => setCaption(null), line.at + line.line.durationMs),
          ]
        : []),
      setTimeout(() => live.current(), end),
    ];
    return () => {
      for (const id of ids) clearTimeout(id);
      // Off focus (or done): no timer ends it, and a refocus plays it again from the start.
      cancelAnimation(t);
      setCaption(null);
      // not playing any more: a map resized meanwhile has its plan made again
      setPlaying(null);
    };
  }, [started, end, t, shots, key, line]);
  return {
    /** The pieces held hidden, then played: null once the change is seen. */
    ritual: holding && plan ? { t, starts: plan.starts } : null,
    /** The main piece's caption at its peak, while it shows. */
    caption: holding ? caption : null,
    playing: started,
    /** Every piece shown, the change seen; nothing when it is not playing. */
    skip: () => {
      if (started) live.current();
    },
  };
}
