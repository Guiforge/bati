/** @jest-environment node */
// What a player sees across a wave: nobody freezes, blinks, flips or trips between two segments or two waves (2026-12-27).

import * as content from "@/content/village/generated/index.node";
import { gestureOf, gestureTransform, REST, STEP_MS } from "@/src/engine/behaviour/gestures";
import {
  activeSegment,
  faceOf,
  planWave,
  pointAt,
  replanWave,
  sideAt,
  strides,
  TURN_MS,
  veilAlpha,
  type WaveActor,
  type WavePlan,
  type WaveSegment,
  waveInputFor,
} from "@/src/engine/behaviour/plan";
import type { TradeSegment } from "@/src/engine/behaviour/trade";
import { type Cell, getCell } from "@/src/engine/core/grid";
import { CELL_DP, tileAt } from "@/src/engine/core/projection";
import { waveTarget } from "@/src/engine/core/time";
import { FIGURE_HEIGHT } from "@/src/engine/scene/art";
import type { QualityLevel, Scene } from "@/src/engine/scene/types";
import { actorsAt } from "@/tools/engine/png/actors";
import type { Box } from "@/tools/engine/png/resolve";
import { sceneOf, villageInput } from "@/tools/engine/scene-cmd";

type Next = { startMs: number; day?: number; party?: boolean; quality?: QualityLevel };
const LEVELS = [3, 6, 9, 12];
const scenes = new Map<string, Scene>();
const sceneAt = (n: number, day: number, quality: QualityLevel, light: "day" | "night") => {
  const key = `${n}/${day}/${quality}/${light}`;
  const held = scenes.get(key) ?? sceneOf({ n, light, quality, day });
  scenes.set(key, held);
  return held;
};
const inputAt = (n: number, prev: WavePlan | null, o: Next, light: "day" | "night" = "day") => {
  const { day = 1, quality = "standard" } = o;
  return waveInputFor({
    content,
    input: villageInput(n, light, null, quality, day),
    scene: sceneAt(n, day, quality, light),
    startMs: o.startMs,
    waveSinceMount: 0,
    start: prev?.ends ?? {},
    party: o.party ?? false,
    favoured: null,
    last: prev?.wave,
  });
};
/** Waves chained as useWave chains them: the first starts at a clock read off any grid. */
const chain = (n: number, waves: number, o: Omit<Next, "startMs"> = {}, partyAt = -1) => {
  const out: WavePlan[] = [];
  for (let k = 0; k < waves; k++) {
    const prev = out.at(-1) ?? null;
    const startMs = prev ? waveTarget(prev.startMs) : 1234.5;
    out.push(planWave(inputAt(n, prev, { ...o, startMs, party: k === partyAt })));
  }
  return out;
};
const traders = (p: WavePlan) => p.actors.filter((a) => a.kind === "trader");
const veiled = (n: number, a: WaveActor, t: number) => {
  const { veil } = sceneAt(n, 1, "standard", "day");
  return veil !== undefined && getCell(veil, tileAt(pointAt(a, t))) === 1;
};
const replanned = () =>
  LEVELS.flatMap((n) =>
    chain(n, 4).flatMap((prev) =>
      [5010, 9990].map((ms) => ({
        n,
        plan: replanWave(inputAt(n, prev, { startMs: prev.startMs + ms }), prev),
      })),
    ),
  );

test("a trader's last act lasts until the next wave takes over, hidden all along under a roof", () => {
  let hidden = 0;
  for (const n of LEVELS)
    for (const p of [...chain(n, 6), ...chain(n, 2, {}, 1)]) {
      const end = waveTarget(p.startMs) - p.startMs;
      for (const a of traders(p)) {
        expect(activeSegment(a.segments, end)).toBe(a.segments.at(-1));
        if (!veiled(n, a, end)) continue;
        hidden++;
        expect([n, a.id, veilAlpha(a.veils, end)]).toEqual([n, a.id, 0]);
      }
    }
  expect(hidden).toBeGreaterThan(0);
});

test("after a mid-wave replan no trader shows on a veiled cell", () => {
  const bad: unknown[] = [];
  let hidden = 0;
  for (const { n, plan } of replanned())
    for (const a of traders(plan))
      for (let t = 0; t <= 15000; t += 40) {
        if (!veiled(n, a, t)) continue;
        hidden++;
        if (veilAlpha(a.veils, t) > 0) bad.push([n, a.id, t]);
      }
  expect(bad).toEqual([]);
  expect(hidden).toBeGreaterThan(0);
});

test("a bird mid-sky at a replan finishes its flight, whether the new wave sends one or not", () => {
  const seen = { sent: 0, none: 0 };
  for (let day = 1; day <= 120 && !(seen.sent && seen.none); day++) {
    const prev = planWave(inputAt(6, null, { startMs: 0, day, quality: "rich" }));
    const bird = prev.actors.find((a) => a.kind === "air");
    if (!bird) continue;
    const next = inputAt(6, prev, { startMs: 5000, day, quality: "rich" });
    seen[planWave(next).actors.some((a) => a.id === bird.id) ? "sent" : "none"]++;
    const after = replanWave(next, prev).actors.filter((a) => a.id === bird.id);
    expect(after).toHaveLength(1);
    for (const t of [0, 3000, 8999, 12000])
      for (const axis of [0, 1] as const)
        expect(pointAt(after[0] as WaveActor, t)[axis]).toBeCloseTo(
          pointAt(bird, 5000 + t)[axis],
          6,
        );
    expect(after[0]?.steps[0]?.t0).toBe(-5000);
    // night has no painting of a day bird: it does not fly on
    const night = replanWave(
      inputAt(6, prev, { startMs: 5000, day, quality: "rich" }, "night"),
      prev,
    );
    expect(night.actors.filter((a) => a.id === bird.id)).toEqual([]);
  }
  expect(seen).toEqual({ sent: expect.any(Number), none: expect.any(Number) });
  expect(Math.min(seen.sent, seen.none)).toBeGreaterThan(0);
}, 120000);

const route = (cells: Cell[], ms: number[], t0 = 0): TradeSegment[] => {
  let t = t0;
  return ms.map((durationMs, i) => {
    const [from, to] = [cells[i] as Cell, cells[i + 1] as Cell];
    const s: TradeSegment = {
      state: from[0] === to[0] && from[1] === to[1] ? "act" : "walk",
      from,
      to,
      t0: t,
      durationMs,
    };
    t += durationMs;
    return s;
  });
};
// right, left, right (each one cell), then a long left, a stop, a short left
const STAIRS: Cell[] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [2, 1],
  [2, 3],
  [2, 3],
  [2, 4],
];

test("a staircase of short runs keeps one side until a run of 1700 ms, and a stop frees it", () => {
  const got = strides(route(STAIRS, [1200, 1200, 1200, 2400, 2500, 1200]));
  // right is where the third run goes by itself, left where the last two do
  expect(got.map((g) => g.face)).toEqual([
    undefined,
    1,
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
  expect(strides(route(STAIRS, [1200, 1700, 1200, 2400, 2500, 1200])).map((g) => g.face)).toEqual([
    undefined,
    undefined,
    -1,
    undefined,
    undefined,
    undefined,
  ]);
});

/** How long the straight run `segments[i]` opens lasts: its pieces share its direction. */
const runMs = (segments: readonly WaveSegment[], i: number) => {
  const dir = (x: WaveSegment) =>
    `${x.state}${Math.sign(x.to[0] - x.from[0])}${Math.sign(x.to[1] - x.from[1])}`;
  const rest = segments.slice(i);
  const stop = rest.findIndex((x) => dir(x) !== dir(rest[0] as WaveSegment));
  return (stop < 0 ? rest : rest.slice(0, stop)).reduce((n, x) => n + x.durationMs, 0);
};

test("on the planned routes a side never flips at a short run", () => {
  const all = LEVELS.flatMap((n) => chain(n, 6))
    .flatMap(traders)
    .map((a) => a.segments);
  const flips = all.flatMap((segments) =>
    segments.flatMap((s, i) => {
      const was = segments[i - 1];
      const walks = was?.state === "walk" && s.state === "walk";
      return walks && faceOf(was) !== faceOf(s) ? [runMs(segments, i)] : [];
    }),
  );
  expect(flips.filter((ms) => ms < 1700 - 1e-6)).toEqual([]);
  expect(flips.length).toBeGreaterThan(0);
  expect(all.flat().some((s) => s.state === "walk" && s.face !== undefined)).toBe(true);
});

test("a walk's steps run on through its turns and rank changes, and rest at both ends of the leg", () => {
  const plans = [...LEVELS.flatMap((n) => chain(n, 4)), ...replanned().map((r) => r.plan)];
  const ends: number[] = [];
  const borders: number[] = [];
  for (const a of plans.flatMap(traders)) {
    const at = (s: WaveSegment, t: number) =>
      gestureTransform(gestureOf(content, a.configId), s, t);
    a.segments.forEach((s, i) => {
      if (s.state !== "walk") return;
      const next = a.segments[i + 1];
      const p = at(s, s.t0 + s.durationMs - 1e-3);
      const inner = next?.state === "walk" && next.legT0 === s.legT0;
      const q = inner ? at(next, next.t0) : REST;
      (inner ? borders : ends).push(
        Math.max(Math.abs(p.rotate - q.rotate), Math.abs(p.translateY - q.translateY)),
      );
    });
  }
  expect(Math.max(...ends)).toBeLessThan(0.01);
  expect(Math.max(...borders)).toBeLessThan(0.01);
  // a border in the middle of a step: a rest there would blink
  const leg = { legT0: 0, legMs: 4 * STEP_MS };
  const piece = { ...(route(STAIRS, [STEP_MS / 2], STEP_MS / 2)[0] as TradeSegment), ...leg };
  expect(gestureTransform("dig", piece, piece.t0).rotate).toBe(4.5);
});

type Style = { speed: number };
const styles = Object.values(content.stylesConfig().styles as Record<string, Style>);
/** A cell of road on screen, in body heights (scene/art.ts FIGURE_HEIGHT). */
const CELL_BODIES = Math.hypot(CELL_DP / 2, CELL_DP / 4) / FIGURE_HEIGHT;

test("nobody walks faster than 1.6 of its body height a second, and a step is a step: a third to 0.6 of it", () => {
  const fastest = 1 + content.tradeConfig().speedJitter;
  for (const { speed } of styles) {
    expect(speed * CELL_BODIES * fastest).toBeLessThanOrEqual(1.6);
    const step = (speed * CELL_BODIES * STEP_MS) / 1000;
    expect(step).toBeGreaterThan(0.33);
    expect(step).toBeLessThan(0.6);
  }
  // four walks, each at least 12 % brisker than the one before
  const speeds = styles.map((s) => s.speed).sort((a, b) => a - b);
  for (const [i, v] of speeds.slice(1).entries())
    expect(v / (speeds[i] as number)).toBeGreaterThan(1.12);
});

test("one cell keeps the side, two turn, at every style's pace", () => {
  const { speedJitter } = content.tradeConfig();
  for (const { speed } of styles) {
    const [slow, quick] = [1000 / (speed * (1 - speedJitter)), 1000 / (speed * (1 + speedJitter))];
    expect(strides(route(STAIRS, [slow, slow])).map((g) => g.face)).toEqual([undefined, 1]);
    const two = route(
      [
        [0, 0],
        [1, 0],
        [1, 2],
      ],
      [quick, 2 * quick],
    );
    expect(strides(two).map((g) => g.face)).toEqual([undefined, undefined]);
  }
});

test("a figure swings to its other side over TURN_MS, never in one frame", () => {
  const seg = (t0: number, face: -1 | 1): WaveSegment => ({
    state: "act",
    from: [0, 0],
    to: [0, 0],
    t0,
    durationMs: 1000,
    rank: 0,
    rankFrom: t0,
    face,
  });
  const turned = [seg(0, 1), seg(1000, 1), seg(2000, -1)];
  const at = (t: number) => sideAt(turned, t);
  expect([0, 999, 1000, 1999].map(at)).toEqual([1, 1, 1, 1]);
  expect([2000, 2000 + TURN_MS / 2, 2000 + TURN_MS, 2999].map(at)).toEqual([1, 0, -1, -1]);
  for (let t = 0; t < 2990; t += 16) expect(Math.abs(at(t + 16) - at(t))).toBeLessThan(0.2);
});

/** The cells of a walk that nothing covers in the window, and the hidden stops, of a chain. */
const lifeAt = (n: number, day: number) => {
  const plans = chain(n, 4, { day });
  const { veil } = sceneAt(n, day, "standard", "day");
  const over = (a: WaveActor, t: number) => (veil ? getCell(veil, tileAt(pointAt(a, t))) : 0) ?? 0;
  const first = plans[0]?.startMs ?? 0;
  const walkers = plans.flatMap((p) =>
    traders(p)
      .filter((a) => p.walkers.includes(a.id))
      .map((a) => ({ p, a })),
  );
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one sweep over every walked step of a window
  const seen = (from: number) => {
    const cells = new Map<string, number>();
    for (const { p, a } of walkers)
      for (const s of a.segments.filter((x) => x.state === "walk"))
        for (let t = s.t0; t < s.t0 + s.durationMs; t += 100) {
          const now = p.startMs - first + t;
          if (now < from || now >= from + 12000 || ![0, 4].includes(over(a, t))) continue;
          const step =
            Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]) / (CELL_BODIES * FIGURE_HEIGHT);
          cells.set(a.id, (cells.get(a.id) ?? 0) + (step * 100) / s.durationMs);
        }
    return [...cells.values()].filter((c) => c >= 2).length;
  };
  const windows = Array.from({ length: 14 }, (_, i) => seen(i * 3000));
  const stops = walkers.flatMap(({ a }) =>
    a.segments.filter((s) => s.state === "act" && s.t0 > 0).map((s) => over(a, s.t0)),
  );
  return { windows, hidden: stops.filter((v) => v > 0 && v < 4).length, stops: stops.length };
};

test("at levels 9 to 12 two traders at least are seen walking in most 12 s windows, and none stops behind a roof", () => {
  const all = [9, 10, 11, 12].flatMap((n) => [1, 2, 3, 4, 5].map((day) => lifeAt(n, day)));
  const windows = all.flatMap((x) => x.windows);
  // measured 2026-12-27: 0.92; 0.68 before the walks were slowed and their trips chosen in sight
  expect(windows.filter((k) => k >= 2).length / windows.length).toBeGreaterThan(0.85);
  expect(all.reduce((k, x) => k + x.stops, 0)).toBeGreaterThan(200);
  expect(all.reduce((k, x) => k + x.hidden, 0)).toBe(0);
});

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
/** When the wave's flock is drawn over the campfire or the cook; null when none flies. */
const flockHits = (n: number, day: number): { bird: string; hits: unknown[] } | null => {
  const input = inputAt(n, null, { startMs: 0, day });
  const plan = planWave(input);
  const bird = plan.actors.find((a) => a.kind === "air");
  const fire = input.scene.layers.objects.find((e) => e.configId === "campfire")?.pose;
  if (!bird || !fire) return null;
  const actors = plan.actors.filter((a) => a === bird || a.configId === "cook");
  const hits: unknown[] = [];
  for (let t = 0; t < 14000; t += 100) {
    const drawn = actorsAt({ ...plan, actors }, "day", t);
    const flock = drawn.filter((d) => d.id === bird.id).map((d) => d.box);
    const below = [fire, ...drawn.filter((d) => d.id !== bird.id).map((d) => d.box)];
    if (flock.some((f) => below.some((b) => overlap(f, b)))) hits.push([n, day, bird.id, t]);
  }
  return { bird: `${n}/${bird.id}`, hits };
};

test("the flock crosses the sky over the campfire and its cook, never through them", () => {
  const flights = [1, 2, 3].flatMap((n) =>
    Array.from({ length: 60 }, (_, i) => flockHits(n, i + 1) ?? []).flat(),
  );
  expect(flights.flatMap((f) => f.hits)).toEqual([]);
  expect(new Set(flights.map((f) => f.bird)).size).toBeGreaterThan(5);
}, 240000);
