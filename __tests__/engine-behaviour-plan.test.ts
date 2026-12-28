/** @jest-environment node */
// G8L-28: the walker mechanism, on the walking fixture (the shipped content walks nobody, engine-shipped-walkers)
jest.mock("@/content/village/generated/index.node", () =>
  require("./helpers/walkingContent").walkingContent(),
);

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "@/content/village/generated/index.node";
import { maskOf } from "@/content/village/generated/masks";
import { staticOrder as staticOrderOf } from "@/content/village/generated/order";
import { isGuardian, type VisualStage } from "@/src/engine/behaviour/life";
import {
  activeSegment,
  coordAt,
  doorStops,
  planWave,
  pointAt,
  type WaveActor,
  type WaveInput,
  type WavePlan,
  type WaveSegment,
  waveInputFor,
} from "@/src/engine/behaviour/plan";
import { placeCells } from "@/src/engine/behaviour/trade";
import { behind, type Footprint } from "@/src/engine/core/footprint";
import { type Cell, cellKey } from "@/src/engine/core/grid";
import { type Point, tileAt } from "@/src/engine/core/projection";
import { rngFromKey } from "@/src/engine/core/rng";
import { cycleMs } from "@/src/engine/core/time";
import { hearthBack } from "@/src/engine/roads/costs";
import { composeScene } from "@/src/engine/scene/compose";
import { slotFits } from "@/src/engine/scene/merge";
import type { BuildingId, Entity, QualityLevel, Scene, SceneInput } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

const maxed: SceneInput = JSON.parse(
  readFileSync(join(__dirname, "fixtures/engine/scene/every-building-max.json"), "utf8"),
);
const steps = content.mapAt(12).layout.steps as Record<string, number>;
const ranksAt = (level: number) =>
  Object.fromEntries(
    Object.keys(maxed.drawn).map((id) => [
      id,
      (steps[id] ?? 99) <= level ? Math.min(10, level) : 0,
    ]),
  ) as SceneInput["drawn"];
const inputAt = (level: number, light: "day" | "night", quality: QualityLevel): SceneInput => ({
  ...maxed,
  drawn: ranksAt(level),
  light,
  quality,
  village: { ...maxed.village, villageLevel: level, buildings: ranksAt(level) },
});

const LEVELS = [1, 3, 6, 9, 12];
const SEEDS = 1000;
const HORIZON = content.tradeConfig().horizonMs;
const scenes = new Map<string, Scene>();
const sceneAt = (level: number, light: "day" | "night", quality: QualityLevel): Scene => {
  const k = `${level}:${light}:${quality}`;
  let s = scenes.get(k);
  if (!s) {
    s = composeScene(inputAt(level, light, quality), content);
    scenes.set(k, s);
  }
  return s;
};
const standingOf = (scene: Scene): BuildingId[] =>
  scene.layers.objects.filter((e) => e.kind === "building").map((e) => e.configId as BuildingId);
const stagesOf = (scene: Scene): Record<string, VisualStage> =>
  Object.fromEntries(standingOf(scene).map((id) => [id, "solid" as const]));
const orders = new Map<Scene, Entity[]>();
const staticOrder = (scene: Scene) => {
  let o = orders.get(scene);
  if (!o) {
    o = scene.layers.objects.filter((e) => e.rankRule === "static");
    orders.set(scene, o);
  }
  return o;
};

type Trial = { scene: Scene; input: WaveInput };
const trial = (
  seed: number,
  over: Partial<WaveInput> = {},
  quality: QualityLevel = "rich",
): Trial => {
  const rng = rngFromKey(`plan-${seed}`);
  const level = LEVELS[Math.floor(rng() * LEVELS.length)] as number;
  const light = rng() < 0.5 ? "day" : "night";
  const scene = sceneAt(level, light, quality);
  const input: WaveInput = {
    scene,
    content,
    day: Math.floor(rng() * 400),
    waveNumber: Math.floor(rng() * 20),
    waveSinceMount: Math.floor(rng() * 20),
    start: {},
    party: false,
    favoured: null,
    startMs: 0,
    villageLevel: level,
    light,
    band: light,
    quality,
    stages: stagesOf(scene),
    ...over,
  };
  return { scene, input };
};

// One pass over the seeds, shared by the property tests; each test calls it inside its own body.
let cache: { t: Trial; plan: WavePlan }[] | null = null;
const plans = () => {
  cache ??= Array.from({ length: SEEDS }, (_, i) => {
    const t = trial(i);
    return { t, plan: planWave(t.input) };
  });
  return cache;
};
// The same seeds with party true, and wave 2 chained from wave 1's ends; built once each.
let partyCache: { t: Trial; plan: WavePlan }[] | null = null;
const partyPlans = () => {
  partyCache ??= Array.from({ length: SEEDS }, (_, i) => {
    const t = trial(i, { party: true });
    return { t, plan: planWave(t.input) };
  });
  return partyCache;
};
let chainCache: WavePlan[] | null = null;
const chained = () => {
  chainCache ??= plans().map(({ t, plan }) =>
    planWave({
      ...t.input,
      waveNumber: t.input.waveNumber + 1,
      start: plan.ends,
      startMs: plan.startMs + HORIZON,
    }),
  );
  return chainCache;
};
const traders = (p: WavePlan) => p.actors.filter((a) => a.kind === "trader");
const cellOf = (p: Point): Cell => tileAt(p);
// G8L-29: a walk's point is read a hair inside it. A cut between two cells lies on their border, which tileAt gives to
// the tile behind (its corner rule): a walk that starts there going +x or +y is in that tile for no time at all, and
// read there it was "drawn over the hay" it had already left (3 samples of the 1000 seeds, all on a border at t0).
const HAIR = 1e-4;
const lerp = (s: WaveSegment, k: number): Point => [
  s.from[0] + (s.to[0] - s.from[0]) * k,
  s.from[1] + (s.to[1] - s.from[1]) * k,
];
const posAt = (segs: readonly WaveSegment[], t: number, fallback: Point): Point => {
  const s = segs.find((x) => x.t0 <= t && t < x.t0 + x.durationMs);
  if (!s) return segs.at(-1)?.to ?? fallback;
  return lerp(s, Math.max((t - s.t0) / s.durationMs, s.state === "walk" ? HAIR : 0));
};
const boxOf = (a: Point, b: Point): Footprint => {
  const [ca, cb] = [cellOf(a), cellOf(b)];
  const x = Math.min(ca[0], cb[0]);
  const y = Math.min(ca[1], cb[1]);
  return {
    corner: [x, y],
    size: [Math.abs(ca[0] - cb[0]) + 1, Math.abs(ca[1] - cb[1]) + 1],
  };
};

describe("planWave, determinism", () => {
  test("the same input over 1000 seeds gives a byte-identical plan", () => {
    // the shared pass plans each seed once; planning it again here is the second plan of the pair
    for (const { t, plan } of plans())
      expect(JSON.stringify(planWave(t.input))).toBe(JSON.stringify(plan));
  });
});

describe("planWave, no teleport at a wave boundary", () => {
  test("every actor's first segment starts at the previous wave's end cell", () => {
    const second2 = chained();
    const missing: string[] = [];
    let shown = 0;
    for (let i = 0; i < SEEDS; i++) {
      const first = (plans()[i] as { plan: WavePlan }).plan;
      const second = second2[i] as WavePlan;
      const ids = Object.keys(first.ends);
      expect(ids.length).toBeGreaterThan(0);
      for (const id of ids) {
        const a = second.actors.find((x) => x.id === id);
        // G8L-33: a trader who rests keeps out of a building another figure rests by, so one wave's resting trader may
        // not be shown in the next (walkers and animals always are)
        if (!a) {
          missing.push(id);
          continue;
        }
        shown++;
        // G8L-19c: a bird is only its shadow crossing from past one side of the island to past the other: off the
        // island at both ends, its jump back between two waves is never seen
        if (a.kind === "air") continue;
        const from = a.segments[0]?.from;
        assert(from);
        // G8-09: a raised actor's points carry its offset (wall top, roof point); its cell is the point less the offset
        const [ox, oy] = a.offset ?? [0, 0];
        expect(cellOf([from[0] - ox, from[1] - oy])).toEqual(first.ends[id]);
      }
    }
    expect(shown).toBeGreaterThan(missing.length * 10);
    // a flier with `flights` (the flock) crosses only some waves (mood.ts crossesThisWave): absent from most by design
    expect(missing.filter((id) => !id.startsWith("trader:") && !id.startsWith("air:"))).toEqual([]);
  });
});

describe("planWave, depth", () => {
  // The static entities a walker's cell box lies behind while it uses `rank`, per STEP ms sample.
  const STEP = 100;
  // order.slice(0, rank).find(behind), without copying the order 150 times per actor
  const firstBehind = (order: readonly Entity[], rank: number | null, box: Footprint) => {
    const end = rank === null ? 0 : rank < 0 ? order.length + rank : Math.min(rank, order.length);
    for (let i = 0; i < end; i++) {
      const e = order[i] as Entity;
      if (behind(box, e.footprint)) return e;
    }
    return undefined;
  };
  const overdrawn = (a: WaveActor, order: readonly Entity[]): string[] => {
    const out: string[] = [];
    const origin = a.segments[0]?.from as Point;
    for (let t = 0; t <= HORIZON; t += STEP) {
      const rank = [...a.segments].reverse().find((s) => s.rankFrom <= t)?.rank ?? null;
      const [ox, oy] = a.offset ?? [0, 0];
      const at = posAt(a.segments, t, origin);
      // G8-09: a raised actor's points carry its offset; its cell is the point less the offset
      const box: Footprint = { corner: cellOf([at[0] - ox, at[1] - oy]), size: [1, 1] };
      const hit = firstBehind(order, rank, box);
      if (hit) out.push(`${a.id}@${t} behind ${hit.id}`);
    }
    return out;
  };

  test("a walker never lies behind a static entity drawn before its rank", () => {
    const hits = plans().flatMap(({ t, plan }) =>
      plan.actors
        .filter((a) => a.kind !== "air" && a.segments.length > 0)
        .flatMap((a) => overdrawn(a, staticOrder(t.scene))),
    );
    expect(hits).toEqual([]);
  });

  test("every walk segment's box fits its rank in the static order", () => {
    let walks = 0;
    for (const { t, plan } of plans()) {
      const order = staticOrder(t.scene);
      for (const a of plan.actors) {
        for (const s of a.segments) {
          if (s.state !== "walk" || s.rank === null) continue;
          walks++;
          expect(slotFits(order, s.rank, boxOf(lerp(s, HAIR), lerp(s, 1 - HAIR)))).toBe(true);
        }
      }
    }
    expect(walks).toBeGreaterThan(0);
  });

  test("a walk segment's rank applies 120 ms ahead of it, clamped at 0, unless the cell before is behind a static it would draw over; air has no rank", () => {
    const lead = content.tradeConfig().rankLeadMs;
    expect(lead).toBe(120);
    const segs = plans().flatMap(({ plan }) =>
      plan.actors.flatMap((a) => a.segments.map((s) => ({ a, s }))),
    );
    const air = segs.filter(({ a }) => a.kind === "air").map(({ s }) => s.rank);
    expect(air.every((r) => r === null)).toBe(true);
    const walks = segs.filter(({ a, s }) => a.kind === "trader" && s.state === "walk");
    expect(walks.length).toBeGreaterThan(0);
    // G8L-10: no lead when it would draw the walker over a static it is still behind (the depth test above holds the rule)
    const early = walks.filter(({ s }) => s.rankFrom === Math.max(0, s.t0 - lead));
    expect(
      walks.filter(({ s }) => s.rankFrom !== Math.max(0, s.t0 - lead) && s.rankFrom !== s.t0),
    ).toEqual([]);
    // measured: 651 of the 13695 walks of the 1000 seeds keep their rank until they start (G8L-10c: 465 of 13366 before walkers left the undrawn paths)
    // wave 5: 1192 of 14505 on G8L-18b's portrait layout (the arena's long route north, the north street's four buildings)
    // G8L-28: 4464 of 36162 on the walking fixture (G8L-19b's counts, 8 walkers at rich where wave 5 had 4)
    // G8L-26: 4773 of 34556 on the final layout
    // 2026-11-29: 4069 of 34357 since G8L-33 (a resting trader keeps out of a building another rests by) and the observatory's cell (3a89578cc)
    // 2026-11-30: 4069 of 34408 since traders keep off the fire's veiled cells (1513312e3): more walk segments, the early count unchanged
    // 2026-12-01/02, bisected on the seeds: the Dec 1 layout moves (34217/3996 at f46409f5d, 33764/3641 by 6fc0d3640),
    // then 846e8aab1, the bake of the armory, watchtower, dragon lair, observatory and arena moves (39825/7431: longer
    // routes behind the moved buildings), af7e4aead (the high road's old corner closed, 39832/7411) and 1d1020845 (lot S)
    // 2026-12-27 (39847/7611 before): planTrades keeps a goal shut while an earlier mover still works on it and sends
    // movers and chats to cells no painting covers (trade.ts), so other routes; with the old trade.ts the old pin holds
    // 2026-12-27 (39924/7380 before): villagers walk at half the pace (styles.json) and go round a trader who stands, so
    // fewer and longer legs in a wave; the rule above holds on every one of them
    expect([walks.length, walks.length - early.length]).toEqual([28869, 3039]);
  });
});

/** Every square cell holds an actor's end or an inhabitant, or is the heart's back (plan.ts party: nobody's goal,
 * roads/costs.ts hearthBack): the party can bring nobody more. */
const squareFull = (t: Trial, plan: WavePlan, square: ReadonlySet<string>) => {
  const held = new Set([
    ...hearthBack(content.mapAt(t.input.villageLevel).places.roadRank).map(cellKey),
    ...plan.actors.map((a) => cellKey(plan.ends[a.id] as Cell)),
    ...t.scene.layers.objects
      .filter((e) => e.kind === "inhabitant")
      .map((e) => cellKey(e.footprint.corner)),
  ]);
  return [...square].every((k) => held.has(k));
};

describe("planWave, the party", () => {
  const squareOf = (t: Trial) =>
    new Set(
      placeCells(content, t.input.villageLevel, standingOf(t.scene), "place:square").map(cellKey),
    );
  // G8L-19c: since G8L-19b's nine trades a village shows up to 16 traders and the square holds 10 walkable cells (some
  // taken by animals): the party fills the square, and only a trader who finds no free square cell keeps its post
  test("on party every trader ends on a square cell, or the square is full", () => {
    const seen = partyPlans().flatMap(({ t, plan }) => {
      const square = squareOf(t);
      const full = squareFull(t, plan, square);
      return square.size === 0
        ? []
        : traders(plan).map((a) => ({
            id: `${plan.wave}:${a.id}`,
            on: square.has(cellKey(plan.ends[a.id] as Cell)),
            full,
          }));
    });
    expect(partyPlans().every(({ plan }) => plan.party)).toBe(true);
    expect(seen.filter((x) => !x.on && !x.full).map((x) => x.id)).toEqual([]);
    // the party gathers: every plan with a square brings traders onto it (the "more than half of all traders" witness
    // went under half once the heart's back left the party's goals, roads/costs.ts hearthBack)
    const gathered = partyPlans()
      .filter(({ t, plan }) => squareOf(t).size > 0 && traders(plan).length > 0)
      .map(({ t, plan }) =>
        traders(plan).some((a) => squareOf(t).has(cellKey(plan.ends[a.id] as Cell))),
      );
    expect(gathered.length).toBeGreaterThan(0);
    expect(gathered.filter((g) => !g)).toEqual([]);
  });

  test("without party the plan is not a party and some trader ends off the square", () => {
    let off = 0;
    for (const { t, plan } of plans()) {
      expect(plan.party).toBe(false);
      const square = squareOf(t);
      off += traders(plan).filter((a) => !square.has(cellKey(plan.ends[a.id] as Cell))).length;
    }
    expect(off).toBeGreaterThan(0);
  });
});

describe("planWave, reservations", () => {
  test("no two actors share an end cell", () => {
    for (const { plan } of plans()) {
      const cells = plan.actors.map((a) => cellKey(plan.ends[a.id] as Cell));
      expect(new Set(cells).size).toBe(plan.actors.length);
    }
  });

  test("a trader's rest stands on no animal cell and no inhabitant cell", () => {
    for (const { t, plan } of plans()) {
      const animalCells = new Set(
        plan.actors.filter((a) => a.kind === "animal").map((a) => cellKey(plan.ends[a.id] as Cell)),
      );
      const inhabitants = new Set(
        t.scene.layers.objects
          .filter((e) => e.kind === "inhabitant")
          .map((e) => cellKey(e.footprint.corner)),
      );
      for (const a of traders(plan)) {
        for (const s of a.segments) {
          if (s.state !== "act" || s.work) continue;
          const k = cellKey(cellOf(s.from));
          expect(animalCells.has(k)).toBe(false);
          expect(inhabitants.has(k)).toBe(false);
        }
      }
    }
  });
});

describe("planWave, caps and quality", () => {
  // G8L-19: effectsOn seats the scene's building effects within the quality's families, each a candidate of the scene
  test("effectsOn seats the scene's effects within the families cap, and walkers stay within the quality's cap outside the party", () => {
    for (const q of ["rich", "standard", "lite"] as const) {
      const cap = content.mapMeta.quality[q].walkersPerWave;
      const families = content.mapMeta.quality[q].familiesAtOnce;
      for (let i = 0; i < 40; i++) {
        const { input } = trial(i, {}, q);
        const plan = planWave(input);
        const ids = new Set(
          input.scene.layers.objects.flatMap((e) => (e.traits.effects ?? []).map((c) => c.id)),
        );
        expect(plan.effectsOn.filter((f) => !f.id || !ids.has(f.id))).toEqual([]);
        expect(new Set(plan.effectsOn.map((f) => f.family)).size).toBeLessThanOrEqual(families);
        expect(plan.walkers.length).toBeLessThanOrEqual(cap);
        const traderIds = new Set(traders(plan).map((a) => a.id));
        for (const w of plan.walkers) expect(traderIds.has(w)).toBe(true);
      }
    }
  });

  // plan.ts `still`: a quality without animals and birds keeps the guardian alone, on its first frame, with no breath
  test("at lite the plan has no animal and no air actor but a guardian held still on one frame", () => {
    const life = content.lifeConfig() as unknown as Record<string, object>;
    const guardian = (a: WaveActor) => isGuardian(life[a.configId] ?? {});
    let withTraders = 0;
    let guardians = 0;
    for (let i = 0; i < 40; i++) {
      const plan = planWave(trial(i, {}, "lite").input);
      const others = plan.actors.filter((a: WaveActor) => a.kind !== "trader");
      expect(others.filter((a) => !guardian(a)).map((a) => a.id)).toEqual([]);
      for (const g of others) {
        guardians++;
        expect({ id: g.id, still: g.still, frames: g.steps.map((s) => s.frames.length) }).toEqual({
          id: g.id,
          still: true,
          frames: g.steps.map(() => 1),
        });
      }
      if (traders(plan).length > 0) withTraders++;
    }
    expect(withTraders).toBeGreaterThan(0);
    expect(guardians).toBeGreaterThan(0);
  });

  test("at rich an animal and an air actor appear, ids follow the naming scheme", () => {
    const all = plans().flatMap((p) => p.plan.actors);
    expect(all.some((a) => a.kind === "animal")).toBe(true);
    expect(all.some((a) => a.kind === "air")).toBe(true);
    const bad = all.filter(
      (a) =>
        !(a.kind === "trader"
          ? a.id === `trader:${a.configId}`
          : new RegExp(`^${a.kind}:${a.configId}@-?\\d+,-?\\d+$`).test(a.id)),
    );
    expect(bad).toEqual([]);
  });
});

describe("planWave, party only on party true", () => {
  test("party false: plan.party is false and walkers stay within the quality cap", () => {
    const cap = content.mapMeta.quality.rich.walkersPerWave;
    const bad = plans().filter(({ plan }) => plan.party || plan.walkers.length > cap);
    expect(bad.map(({ plan }) => plan.wave)).toEqual([]);
  });

  test("party true: plan.party is true and every trader ends on a square cell", () => {
    const bad = partyPlans().flatMap(({ t, plan }) => {
      const square = new Set(
        placeCells(content, t.input.villageLevel, standingOf(t.scene), "place:square").map(cellKey),
      );
      const off = traders(plan).filter((a) => !square.has(cellKey(plan.ends[a.id] as Cell)));
      // the square full (G8L-19c, above): every one of its cells holds someone
      const full = squareFull(t, plan, square);
      return plan.party && (square.size === 0 || off.length === 0 || full) ? [] : [plan.wave];
    });
    expect(bad).toEqual([]);
  });
});

describe("planWave, animals kept from start", () => {
  test("a start cell that is not a hen home cell yields no animal:hen@0,0 actor", () => {
    const scene = sceneAt(12, "day", "rich");
    const input: WaveInput = {
      ...trial(0).input,
      scene,
      villageLevel: 12,
      light: "day",
      stages: stagesOf(scene),
    };
    expect(planWave(input).actors.some((a) => a.kind === "animal")).toBe(true);
    const plan = planWave({ ...input, start: { "animal:hen@0,0": [0, 0] } });
    expect(plan.actors.map((a) => a.id)).not.toContain("animal:hen@0,0");
    expect(plan.actors.filter((a) => a.kind === "animal").length).toBeGreaterThan(0);
  });
});

describe("planWave, a party with no free square cell", () => {
  test("traders stay where they started when inhabitants hold every square cell", () => {
    const level = 12;
    const scene = sceneAt(level, "day", "rich");
    const square = placeCells(content, level, standingOf(scene), "place:square");
    expect(square.length).toBeGreaterThan(0);
    const template = scene.layers.objects.find((e) => e.kind === "building");
    assert(template);
    const blockers: Entity[] = square.map((c, i) => ({
      ...template,
      id: `block-${i}`,
      kind: "inhabitant",
      configId: "block",
      slot: [],
      traits: {},
      footprint: { corner: c, size: [1, 1] },
    }));
    const crowded: Scene = {
      ...scene,
      layers: { ...scene.layers, objects: [...scene.layers.objects, ...blockers] },
    };
    const input: WaveInput = {
      ...trial(0).input,
      scene: crowded,
      villageLevel: level,
      light: "day",
      party: true,
      stages: stagesOf(scene),
    };
    const first = planWave({ ...input, party: false });
    const plan = planWave({ ...input, start: first.ends });
    const taken = new Set(square.map(cellKey));
    const moved = traders(plan).filter((a) => taken.has(cellKey(plan.ends[a.id] as Cell)));
    expect(moved).toEqual([]);
    // G8L-33: the party keeps every trader, the plain wave one resting trader less by a building another rests by:
    // the traders both plans show stand where they stood
    const both = traders(plan).filter((a) => first.ends[a.id] !== undefined);
    expect(both.length).toBeGreaterThan(0);
    expect(both.map((a) => plan.ends[a.id])).toEqual(both.map((a) => first.ends[a.id]));
  });
});

describe("inhabitants and the wave", () => {
  test("no trader rests and no animal ends on any cell of an inhabitant's footprint, a pair's second cell included", () => {
    const scene = composeScene(villageInput(12, "day", null, "rich", 1), content, {
      masks: maskOf,
      order: staticOrderOf(),
    });
    const figures = scene.layers.objects.filter((e) => e.kind === "inhabitant");
    expect(figures.some((e) => e.footprint.size[0] * e.footprint.size[1] === 2)).toBe(true);
    const cells = new Set(
      figures.flatMap((e) =>
        Array.from({ length: e.footprint.size[0] * e.footprint.size[1] }, (_, i) =>
          cellKey([
            e.footprint.corner[0] + (i % e.footprint.size[0]),
            e.footprint.corner[1] + Math.floor(i / e.footprint.size[0]),
          ]),
        ),
      ),
    );
    let ends = 0;
    for (let wave = 0; wave < 60; wave++) {
      const plan = planWave({
        ...trial(1).input,
        scene,
        villageLevel: 12,
        light: "day",
        stages: stagesOf(scene),
        day: 1,
        waveNumber: wave,
        waveSinceMount: wave,
        start: {},
        party: wave % 2 === 1,
      });
      const on = Object.entries(plan.ends).filter(([, c]) => cells.has(cellKey(c)));
      expect(on).toEqual([]);
      ends += Object.keys(plan.ends).length;
    }
    expect(ends).toBeGreaterThan(0);
  });
});

describe("planWave, door stops", () => {
  const WAVES = 40;
  const planned = new Map<string, { scene: Scene; plans: WavePlan[] }>();
  const level12 = (light: "day" | "night"): { scene: Scene; plans: WavePlan[] } => {
    const done = planned.get(light);
    if (done) return done;
    const scene = sceneAt(12, light, "rich");
    const base = trial(0).input;
    const plans = Array.from({ length: WAVES }, (_, i) =>
      planWave({
        ...base,
        scene,
        light,
        villageLevel: 12,
        stages: stagesOf(scene),
        waveNumber: i,
        day: 3 * i,
        waveSinceMount: i,
      }),
    );
    planned.set(light, { scene, plans });
    return { scene, plans };
  };
  const doors = (plans: WavePlan[]) =>
    plans.flatMap((p) =>
      traders(p).flatMap((a) =>
        a.segments.flatMap((segment) => (segment.door ? [{ a, segment }] : [])),
      ),
    );

  test("at level 12 night some wave has a door stop", () => {
    expect(doors(level12("night").plans).length).toBeGreaterThan(0);
  });

  test("each door stop is a trader act on a place cell of its building, drawn in front of it", () => {
    const { scene, plans } = level12("night");
    const found = doors(plans);
    expect(found.length).toBeGreaterThan(0);
    const order = staticOrder(scene);
    for (const { a, segment } of found) {
      const door = segment.door as BuildingId;
      expect(a.kind).toBe("trader");
      expect(segment.state).toBe("act");
      const cells = placeCells(content, 12, standingOf(scene), `building:${door}`).map(cellKey);
      expect(cells).toContain(cellKey(cellOf(segment.from)));
      const at = order.findIndex((e) => e.kind === "building" && e.configId === door);
      expect(at).toBeGreaterThanOrEqual(0);
      expect(segment.rank).toBeGreaterThan(at);
    }
  });

  test("at level 12 day no segment carries a door", () => {
    expect(doors(level12("day").plans)).toEqual([]);
  });
});

describe("coordAt and activeSegment (the one walk rule)", () => {
  const seg = (t0: number, from: Point, to: Point): WaveSegment => ({
    state: "walk",
    from,
    to,
    t0,
    durationMs: 100,
    rank: 0,
    rankFrom: t0,
  });
  const s1 = seg(100, [0, 0], [10, 20]);
  const s2 = seg(300, [30, 40], [50, 60]);
  const actor: WaveActor = {
    id: "a" as WaveActor["id"],
    kind: "trader",
    configId: "x",
    segments: [s1, s2],
    steps: [],
  };

  test("coordAt equals pointAt before, inside, in the gap and after, and activeSegment finds the segment", () => {
    const at = { before: 50, in1: 150, gap: 200, in2: 350, after: 500 };
    const want = { before: [0, 0], in1: [5, 10], gap: [30, 40], in2: [40, 50], after: [50, 60] };
    for (const k of Object.keys(at) as (keyof typeof at)[]) {
      const t = at[k];
      expect([coordAt(actor.segments, t, 0), coordAt(actor.segments, t, 1)]).toEqual(
        pointAt(actor, t),
      );
      expect(pointAt(actor, t)).toEqual(want[k]);
    }
    expect(activeSegment(actor.segments, at.in1)).toBe(s1);
    expect(activeSegment(actor.segments, at.gap)).toBeUndefined();
    expect(activeSegment(actor.segments, at.after)).toBeUndefined();
  });
});

describe("doorStops (R-31)", () => {
  const seg = (door: string | undefined, t0: number): WaveSegment => ({
    state: "act",
    from: [t0, 0],
    to: [t0, 0],
    t0,
    durationMs: 10,
    rank: 1,
    rankFrom: t0,
    ...(door ? { door: door as BuildingId } : {}),
  });
  const actorOf = (id: string, segments: WaveSegment[]) =>
    ({ id, kind: "trader", configId: id, segments, steps: [] }) as unknown as WaveActor;

  test("a null plan has no door stops", () => {
    expect(doorStops(null)).toEqual({});
  });

  test("door segments are grouped by building in plan order, segments without a door are left out", () => {
    const a = seg("forge", 0);
    const b = seg(undefined, 10);
    const c = seg("mill", 20);
    const d = seg("forge", 30);
    const plan = { actors: [actorOf("x", [a, b, c]), actorOf("y", [d])] } as unknown as WavePlan;
    expect(doorStops(plan)).toEqual({ forge: [a, d], mill: [c] });
  });
});

describe("waveInputFor (R-31)", () => {
  const input6 = inputAt(6, "night", "lite");
  const scene6 = () => sceneAt(6, "night", "lite");
  const args = (over: Partial<Parameters<typeof waveInputFor>[0]> = {}) => ({
    content,
    input: input6,
    scene: scene6(),
    startMs: 15000,
    waveSinceMount: 4,
    start: {},
    party: true,
    favoured: null,
    ...over,
  });

  test("carries the input's day, level, quality and the parts it was given", () => {
    const got = waveInputFor(args());
    expect(got).toMatchObject({
      scene: scene6(),
      content,
      day: input6.day,
      waveNumber: Math.floor(15000 / cycleMs()),
      waveSinceMount: 4,
      start: {},
      party: true,
      favoured: null,
      startMs: 15000,
      villageLevel: 6,
      light: "night",
      quality: "lite",
    });
  });

  test("stages are the drawn stage of each building standing in input.drawn", () => {
    const got = waveInputFor(args());
    const standing = Object.entries(input6.drawn)
      .filter(([, rank]) => rank >= 1)
      .map(([id]) => id)
      .sort();
    expect(Object.keys(got.stages).sort()).toEqual(standing);
    // level 6: every building grand, the hall mythic; a value per building, not a name from the list
    expect(Object.entries(got.stages).filter(([, st]) => st !== "grand")).toEqual([
      ["heroes_hall", "mythic"],
    ]);
  });

  test("light is night only for night: any other light plans as day", () => {
    const dusk = { ...input6, light: "dusk" } as unknown as SceneInput;
    expect(waveInputFor(args({ input: dusk })).light).toBe("day");
    expect(waveInputFor(args()).light).toBe("night");
  });

  test("the wave number is never below the last planned wave plus one", () => {
    const base = Math.floor(15000 / cycleMs());
    expect(waveInputFor(args({ last: base + 5 })).waveNumber).toBe(base + 6);
    expect(waveInputFor(args({ last: base - 3 })).waveNumber).toBe(base);
  });
});
