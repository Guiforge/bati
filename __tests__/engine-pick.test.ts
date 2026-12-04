/** @jest-environment node */

import assert from "node:assert/strict";
import * as content from "@/content/village/generated/index.node";
import { maskOf } from "@/content/village/generated/masks";
import type { WaveActor, WavePlan, WaveSegment } from "@/src/engine/behaviour/plan";
import { type Point, project } from "@/src/engine/core/projection";
import { rngFromKey } from "@/src/engine/core/rng";
import { type PickView, pick, type StageMask } from "@/src/engine/pick/pick";
import { composeScene } from "@/src/engine/scene/compose";
import { entityId } from "@/src/engine/scene/ids";
import { KINDS } from "@/src/engine/scene/kinds";
import type { Entity, Rect, Scene } from "@/src/engine/scene/types";
import { sceneOf as cliScene, villageInput } from "@/tools/engine/scene-cmd";

const none = {} as const;
const view = (zoom = 1, masks: Record<string, StageMask> = {}): PickView => ({
  zoom,
  masks: (id) => (id in masks ? { s: masks[id] as StageMask } : none),
});
const gridMask = (hit: (c: number, r: number) => boolean): StageMask => {
  const bits = new Uint8Array(144);
  for (let i = 0; i < 144; i++) bits[i] = hit(i % 12, Math.floor(i / 12)) ? 1 : 0;
  return { pas: 8, w: 12, h: 12, bits };
};
const solid = gridMask(() => true);

const entity = (
  kind: Entity["kind"],
  id: string,
  pose: Rect,
  over: Partial<Entity> = {},
): Entity => ({
  id,
  kind,
  layer: KINDS[kind].layer,
  footprint: { corner: [0, 0], size: [1, 1] },
  slot: [{ part: "body", visual: "s" }],
  rankRule: KINDS[kind].rankRule,
  blocks: KINDS[kind].blocks,
  pose,
  configId: id.split(":")[1] ?? id,
  traits: { a11yDoor: KINDS[kind].a11yDoor, minHitDp: KINDS[kind].minHitDp },
  ...over,
});
const building = (name: string, pose: Rect) => entity("building", `building:${name}`, pose);
const sceneOf = (objects: Entity[]): Scene => ({
  layers: { objects } as unknown as Scene["layers"],
  occupancy: undefined as unknown as Scene["occupancy"],
  bounds: { x: 0, y: 0, w: 0, h: 0 },
});
const seg = (from: Point, to: Point, t0 = 0, durationMs = 1000): WaveSegment => ({
  state: "walk",
  from,
  to,
  t0,
  durationMs,
  rank: 0,
  rankFrom: 0,
});
const planOf = (...actors: WaveActor[]): WavePlan => ({
  wave: 1,
  startMs: 1000,
  party: false,
  actors,
  walkers: [],
  ends: {},
  effectsOn: [],
});
const actor = (kind: WaveActor["kind"], id: string, segments: WaveSegment[]): WaveActor => ({
  id,
  kind,
  configId: "x",
  segments,
  steps: [],
});
const BIG: Rect = { x: 0, y: 0, w: 96, h: 96 };
const bld = (name = "a") => building(name, BIG);
const A = "building:a";

describe("pick, first pass", () => {
  test("a trader in front of a building takes the tap, the building takes the rest", () => {
    const plan = planOf(actor("trader", "trader:t", [seg([20, 80], [60, 80])]));
    const scene = sceneOf([bld()]);
    const v = view(1, { a: solid });
    expect(pick([40, 50], scene, plan, 1500, [], v)).toEqual({
      kind: "trader",
      ownerId: "trader:t",
    });
    expect(pick([80, 50], scene, plan, 1500, [], v)).toEqual({ kind: "building", ownerId: A });
  });

  // G8L-27: an extra (an actor with lines: null) is scenery, never a villager to tap
  test("an extra in front of a building never takes the tap, the building behind it does", () => {
    const extra = {
      ...actor("trader", "trader:t", [seg([20, 80], [60, 80])]),
      extra: true as const,
    };
    const scene = sceneOf([bld()]);
    const v = view(1, { a: solid });
    expect(pick([40, 50], scene, planOf(extra), 1500, [], v)).toEqual({
      kind: "building",
      ownerId: A,
    });
  });

  test("a trader is interpolated inside its segment and clamped before and after", () => {
    const plan = planOf(actor("trader", "trader:t", [seg([20, 80], [60, 80])]));
    const scene = sceneOf([bld()]);
    const v = view(1, { a: solid });
    const trader = { kind: "trader", ownerId: "trader:t" };
    const bldg = { kind: "building", ownerId: A };
    expect(pick([20, 60], scene, plan, 0, [], v)).toEqual(trader);
    expect(pick([60, 60], scene, plan, 0, [], v)).toEqual(bldg);
    expect(pick([40, 60], scene, plan, 1250, [], v)).toEqual(trader);
    // Feet at x 30 at 250 ms in: the box is 18..42, so x 10 is the building's.
    expect(pick([10, 60], scene, plan, 1250, [], v)).toEqual(bldg);
    expect(pick([60, 60], scene, plan, 6000, [], v)).toEqual(trader);
    expect(pick([20, 60], scene, plan, 6000, [], v)).toEqual(bldg);
  });

  test("the actor with the largest feet y, the front one, takes the tap", () => {
    const plan = planOf(
      actor("trader", "trader:back", [seg([40, 70], [40, 70])]),
      actor("trader", "trader:front", [seg([40, 90], [40, 90])]),
    );
    expect(pick([40, 60], sceneOf([]), plan, 1000, [], view())).toEqual({
      kind: "trader",
      ownerId: "trader:front",
    });
  });

  test("animals and air are never targets even when their box holds the point", () => {
    const plan = planOf(
      actor("animal", "animal:cat", [seg([40, 80], [40, 80])]),
      actor("air", "air:bird", [seg([40, 80], [40, 80])]),
    );
    expect(pick([40, 60], sceneOf([]), plan, 1000, [], view())).toBeNull();
    expect(pick([40, 60], sceneOf([bld()]), plan, 1000, [], view(1, { a: solid }))).toEqual({
      kind: "building",
      ownerId: A,
    });
  });

  test("an inhabitant entity is hit by its box at its footprint cell", () => {
    const [fx, fy] = project([3.5, 2.5]);
    const e = entity(
      "inhabitant",
      "inhabitant:smith",
      { x: fx - 10, y: fy - 40, w: 20, h: 40 },
      {
        footprint: { corner: [3, 2], size: [1, 1] },
      },
    );
    const scene = sceneOf([e]);
    expect(pick([fx, fy - 20], scene, null, 0, [], view())).toEqual({
      kind: "inhabitant",
      ownerId: "inhabitant:smith",
    });
    expect(pick([fx + 40, fy - 20], scene, null, 0, [], view())).toBeNull();
  });

  test("the far figure of a talking pair is hit at its own drawn feet, not at the footprint corner", () => {
    const footprint = { corner: [3, 2], size: [2, 1] } as const;
    const figure = (id: string, gx: number) => {
      const [fx, fy] = project([gx + 0.5, 2.5]);
      return {
        e: entity("inhabitant", id, { x: fx - 20, y: fy - 80, w: 40, h: 80 }, { footprint }),
        fx,
        fy,
      };
    };
    const near = figure("inhabitant:smith@3,2", 3);
    const far = figure("inhabitant:sage@4,2", 4);
    const scene = sceneOf([near.e, far.e]);
    expect(pick([far.fx, far.fy - 2], scene, null, 0, [], view())).toEqual({
      kind: "inhabitant",
      ownerId: "inhabitant:sage@4,2",
    });
    expect(pick([near.fx, near.fy - 2], scene, null, 0, [], view())).toEqual({
      kind: "inhabitant",
      ownerId: "inhabitant:smith@3,2",
    });
  });

  test("in a composed scene each figure of a talking pair is picked at its drawn feet", () => {
    let pair: Entity[] = [];
    let scene: Scene | undefined;
    for (let n = 6; n <= 12 && pair.length === 0; n++)
      for (let day = 1; day <= 10 && pair.length === 0; day++) {
        scene = cliScene({ n, light: "day", quality: "standard", day });
        const list = scene.layers.objects.filter((e) => e.kind === "inhabitant");
        pair = list.filter((e) => e.footprint.size[0] * e.footprint.size[1] === 2);
      }
    assert(scene);
    expect(pair).toHaveLength(2);
    for (const e of pair)
      expect(
        pick([e.pose.x + e.pose.w / 2, e.pose.y + e.pose.h - 2], scene, null, 0, [], {
          zoom: 1,
          masks: maskOf,
        }),
      ).toEqual({ kind: "inhabitant", ownerId: e.id });
  }, 120_000);

  test("a hammer beats the building mask under it and names the building with partId hammer", () => {
    const hammer = entity(
      "overlay",
      entityId("overlay", "a", undefined, "hammer"),
      {
        x: 30,
        y: 10,
        w: 30,
        h: 30,
      },
      { slot: [{ part: "ui", visual: "hammer" }], configId: "a" },
    );
    expect(pick([40, 20], sceneOf([bld()]), null, 0, [hammer], view(1, { a: solid }))).toEqual({
      kind: "building",
      ownerId: A,
      partId: "hammer",
    });
  });

  test("a glow is not a claim marker, the building under it takes the tap", () => {
    const glow = entity(
      "overlay",
      entityId("overlay", "a", undefined, "glow"),
      {
        x: 30,
        y: 10,
        w: 30,
        h: 30,
      },
      { slot: [{ part: "effects", visual: "glow" }], configId: "a" },
    );
    expect(pick([40, 20], sceneOf([bld()]), null, 0, [glow], view(1, { a: solid }))).toEqual({
      kind: "building",
      ownerId: A,
    });
  });
});

describe("pick, masks and walls", () => {
  const a = building("a", BIG);
  const b = building("b", { x: 48, y: 0, w: 96, h: 96 });
  const masks = { a: solid, b: gridMask((c) => c >= 3) };

  test("masks go front to back, a transparent point of the front one falls to the back one", () => {
    const scene = sceneOf([a, b]);
    const v = view(1, masks);
    expect(pick([80, 40], scene, null, 0, [], v)).toEqual({
      kind: "building",
      ownerId: "building:b",
    });
    expect(pick([60, 40], scene, null, 0, [], v)).toEqual({ kind: "building", ownerId: A });
    expect(pick([120, 40], scene, null, 0, [], v)).toEqual({
      kind: "building",
      ownerId: "building:b",
    });
  });

  test("a point on the transparent canvas outside a 48 dp wide opaque box is a miss", () => {
    const left = building("l", BIG);
    const v = view(1, { l: gridMask((c) => c >= 6) });
    expect(pick([10, 40], sceneOf([left]), null, 0, [], v)).toBeNull();
    expect(pick([-10, 40], sceneOf([left]), null, 0, [], v)).toBeNull();
    expect(pick([70, 40], sceneOf([left]), null, 0, [], v)).toEqual({
      kind: "building",
      ownerId: "building:l",
    });
  });

  test("a building narrower than 48 dp is padded around its opaque box, not its canvas", () => {
    // Opaque cells 5..6 of 12: the box is x 40..56 (16 dp), padded to 24..72 at zoom 1.
    const thin = building("t", BIG);
    const v = view(1, { t: gridMask((c) => c === 5 || c === 6) });
    const at = (x: number) => pick([x, 40], sceneOf([thin]), null, 0, [], v);
    expect(at(48)).toEqual({ kind: "building", ownerId: "building:t" });
    expect(at(25)).toEqual({ kind: "building", ownerId: "building:t" });
    expect(at(71)).toEqual({ kind: "building", ownerId: "building:t" });
    expect(at(23)).toBeNull();
    expect(at(73)).toBeNull();
  });

  test("two paddings overlap: the nearer centre wins, and painted pixels beat any padding", () => {
    // Two 16 dp wide boxes, centres at x 48 and x 88: their 48 dp reaches share x 64..72.
    const l = building("l", BIG);
    const r = building("r", { x: 40, y: 0, w: 96, h: 96 });
    const thin = gridMask((c) => c === 5 || c === 6);
    const v = view(1, { l: thin, r: thin });
    const scene = sceneOf([l, r]);
    expect(pick([67, 40], scene, null, 0, [], v)).toEqual({
      kind: "building",
      ownerId: "building:l",
    });
    expect(pick([69, 40], scene, null, 0, [], v)).toEqual({
      kind: "building",
      ownerId: "building:r",
    });
    // n paints x 60..92 (centre 76); at x 61 w's centre (48) is nearer, but the paint is n's.
    const w = building("w", BIG);
    const nb = building("n", { x: 60, y: 0, w: 96, h: 96 });
    const v2 = view(1, { w: thin, n: gridMask((c) => c <= 3) });
    for (const order of [
      [w, nb],
      [nb, w],
    ])
      expect(pick([61, 40], sceneOf(order), null, 0, [], v2)).toEqual({
        kind: "building",
        ownerId: "building:n",
      });
  });

  test("a wall piece resolves to its owner with the wall id as part", () => {
    const id = entityId("wall", "keep", [4, 4], "n");
    const wall = entity("wall", id, { x: 0, y: 0, w: 40, h: 20 }, { owner: "building:keep" });
    expect(pick([10, 10], sceneOf([wall]), null, 0, [], view())).toEqual({
      kind: "building",
      ownerId: "building:keep",
      partId: id,
    });
  });
  test("a building's mask beats a wall's box in front of it, the wall keeps the canvas around", () => {
    const id = entityId("wall", "keep", [4, 4], "n");
    const wall = entity("wall", id, { x: 0, y: 0, w: 40, h: 40 }, { owner: "building:keep" });
    const back = building("l", BIG);
    const v = view(1, { l: gridMask((c) => c >= 3) });
    const scene = sceneOf([back, wall]);
    expect(pick([30, 10], scene, null, 0, [], v)).toEqual({
      kind: "building",
      ownerId: "building:l",
    });
    expect(pick([10, 10], scene, null, 0, [], v)).toEqual({
      kind: "building",
      ownerId: "building:keep",
      partId: id,
    });
  });

  test("an animal entity in objects is never a target", () => {
    const cat = entity("animal", "animal:cat@1,1", { x: 0, y: 0, w: 40, h: 40 });
    expect(pick([10, 10], sceneOf([cat]), null, 0, [], view())).toBeNull();
    expect(pick([45, 10], sceneOf([cat]), null, 0, [], view())).toBeNull();
  });
});

const hammerAt = (name: string, pose: Rect): Entity =>
  entity("overlay", entityId("overlay", name, undefined, "hammer"), pose, {
    slot: [{ part: "ui", visual: "hammer" }],
    configId: name,
    traits: {},
  });

describe("pick, second pass", () => {
  // Trader feet at [100, 200]: box x 88..112, y 156.8..200.
  const t = actor("trader", "trader:t", [seg([100, 200], [100, 200])]);
  const plan = planOf(t);
  const go = (p: Point, zoom: number, scene = sceneOf([])) =>
    pick(p, scene, plan, 1000, [], view(zoom));
  const trader = { kind: "trader", ownerId: "trader:t" };

  test("a tap beside a trader's box, inside the minimum, picks the trader", () => {
    expect(go([122, 180], 1)).toEqual(trader);
    expect(go([78, 180], 1)).toEqual(trader);
  });

  test("a tap beyond the minimum is a miss", () => {
    expect(go([127, 180], 1)).toBeNull();
    expect(go([142, 180], 1)).toBeNull();
  });

  test("zoomed out the minimum grows in map dp", () => {
    // 48 screen dp at zoom 0.5 is 96 map dp: the 24 dp box grows 36 per side, to 52..148.
    expect(go([127, 180], 0.5)).toEqual(trader);
    expect(go([147, 180], 0.5)).toEqual(trader);
    expect(go([150, 180], 0.5)).toBeNull();
  });

  test("a tap on a building's mask next to a trader goes to the building", () => {
    const scene = sceneOf([building("a", { x: 112, y: 100, w: 96, h: 96 })]);
    expect(pick([122, 180], scene, plan, 1000, [], view(1, { a: solid }))).toEqual({
      kind: "building",
      ownerId: A,
    });
  });

  test("a tap beside a 22 dp hammer, inside the minimum, opens its building", () => {
    const h = hammerAt("a", { x: 200, y: 100, w: 22, h: 22 });
    const at = (x: number) => pick([x, 110], sceneOf([]), null, 0, [h], view());
    expect(at(230)).toEqual({ kind: "building", ownerId: A, partId: "hammer" });
    expect(at(240)).toBeNull();
  });

  test("of two overlapping hammers the front one takes the tap", () => {
    const back = hammerAt("a", { x: 0, y: 0, w: 30, h: 30 });
    const front = hammerAt("b", { x: 10, y: 10, w: 30, h: 30 });
    expect(pick([20, 20], sceneOf([]), null, 0, [back, front], view())).toEqual({
      kind: "building",
      ownerId: "building:b",
      partId: "hammer",
    });
  });

  test("a 20 dp wall box grows to 48 dp: 10 dp beside it hits, 15 dp misses", () => {
    const id = entityId("wall", "keep", [4, 4], "n");
    const wall = entity("wall", id, { x: 300, y: 300, w: 20, h: 20 }, { owner: "building:keep" });
    const at = (x: number) => pick([x, 310], sceneOf([wall]), null, 0, [], view());
    expect(at(330)).toEqual({ kind: "building", ownerId: "building:keep", partId: id });
    expect(at(335)).toBeNull();
  });

  test("a wall box and a trader both in reach: the nearer box wins", () => {
    const id = entityId("wall", "keep", [4, 4], "n");
    // Trader box x 88..112, y 156.8..200; the wall box x 132..152 at the same height.
    const wall = entity("wall", id, { x: 132, y: 170, w: 20, h: 20 }, { owner: "building:keep" });
    const at = (x: number) => pick([x, 180], sceneOf([wall]), plan, 1000, [], view());
    expect(at(119)).toEqual(trader);
    expect(at(125)).toEqual({ kind: "building", ownerId: "building:keep", partId: id });
  });

  test("a trader without segments is never a target", () => {
    const empty = planOf(actor("trader", "trader:e", []));
    expect(pick([0, 0], sceneOf([]), empty, 1000, [], view())).toBeNull();
  });

  test("of two candidates in reach the nearest to its original box wins", () => {
    const u = actor("trader", "trader:u", [seg([136, 200], [136, 200])]);
    const two = planOf(t, u);
    const at = (x: number) => pick([x, 180], sceneOf([]), two, 1000, [], view());
    expect(at(117)).toEqual(trader);
    expect(at(119)).toEqual({ kind: "trader", ownerId: "trader:u" });
  });
});

// A point a rect-only static (wall piece, statue) reaches, grown to 48 dp at zoom 1, is not mask-decided.
const reach = (e: Entity, [x, y]: Point) => {
  const gx = Math.max(48 - e.pose.w, 0) / 2;
  const gy = Math.max(48 - e.pose.h, 0) / 2;
  return (
    x >= e.pose.x - gx &&
    x <= e.pose.x + e.pose.w + gx &&
    y >= e.pose.y - gy &&
    y <= e.pose.y + e.pose.h + gy
  );
};

describe("pick, criterion 4", () => {
  test("100 % of 2 000 seeded points of the level-12 scene outside an 8 px band pick the front opaque building, walls and statue in the scene", () => {
    const input = villageInput(12, "day", null, "standard", 1);
    const scene = composeScene(input, content, { index: "dev" });
    // The whole scene: walls, statue and decor stay in. The expected value is read from the
    // masks alone; it shares pick's mask key and pose-to-art mapping, never its priority code.
    const blds = scene.layers.objects.filter((e) => e.kind === "building");
    const rects = scene.layers.objects.filter(
      (e) => e.traits.a11yDoor !== undefined && e.kind !== "building",
    );
    const keyOf = (e: Entity) =>
      e.traits.tap ?? e.slot.find((p) => p.part === "body")?.visual ?? "";
    const maskFor = (e: Entity) => maskOf(e.configId)[keyOf(e)];
    // The art-px sample of a point in a building's mask, 0 outside it.
    const bit = (m: StageMask, u: number, v: number) => {
      const c = Math.floor(u / m.pas);
      const r = Math.floor(v / m.pas);
      return c < 0 || r < 0 || c >= m.w || r >= m.h ? 0 : (m.bits[r * m.w + c] ?? 0);
    };
    const holds = (e: Entity, [x, y]: Point) =>
      x >= e.pose.x && x < e.pose.x + e.pose.w && y >= e.pose.y && y < e.pose.y + e.pose.h;
    const uv = (e: Entity, m: StageMask, [x, y]: Point) => {
      const s = (m.w * m.pas) / e.pose.w;
      return [(x - e.pose.x) * s, (y - e.pose.y) * s] as const;
    };
    const differsAround = (m: StageMask, u: number, v: number) => {
      const here = bit(m, u, v);
      const offsets = [-8, -4, 0, 4, 8];
      return offsets.some((du) => offsets.some((dv) => bit(m, u + du, v + dv) !== here));
    };
    const edgeOf = (e: Entity, p: Point) => {
      const m = maskFor(e);
      if (!m || !holds(e, p)) return false;
      const [u, v] = uv(e, m, p);
      return differsAround(m, u, v);
    };
    const nearEdge = (p: Point) => blds.some((e) => edgeOf(e, p));
    const opaqueAt = (e: Entity, p: Point) => {
      const m = maskFor(e);
      if (!m || !holds(e, p)) return false;
      const [u, v] = uv(e, m, p);
      return bit(m, u, v) === 1;
    };
    const expected = (p: Point) => {
      const last = blds.filter((e) => opaqueAt(e, p)).pop();
      return last ? { kind: "building", ownerId: last.id } : null;
    };

    expect(blds.every((e) => maskFor(e) !== undefined)).toBe(true);
    // G8L-13: a miss next to a building is padded by its opaque box, so those points are not misses.
    const boxes = blds.map((e) => {
      const m = maskFor(e);
      assert(m);
      const on = [...m.bits.keys()].filter((i) => m.bits[i] === 1);
      const cs = on.map((i) => i % m.w);
      const rs = on.map((i) => Math.floor(i / m.w));
      const u = e.pose.w / m.w;
      const [c0, r0] = [Math.min(...cs), Math.min(...rs)];
      const pose = {
        x: e.pose.x + c0 * u,
        y: e.pose.y + r0 * u,
        w: (Math.max(...cs) - c0 + 1) * u,
        h: (Math.max(...rs) - r0 + 1) * u,
      };
      return { ...e, pose };
    });
    const rng = rngFromKey("G6-09");
    const full: PickView = { zoom: 1, masks: maskOf };
    let tested = 0;
    let hits = 0;
    let wrong = 0;
    for (let tries = 0; tested < 2000 && tries < 400000; tries++) {
      const e = blds[Math.floor(rng() * blds.length)];
      assert(e);
      const p: Point = [e.pose.x + rng() * e.pose.w, e.pose.y + rng() * e.pose.h];
      const want = expected(p);
      if (nearEdge(p) || (!want && [...rects, ...boxes].some((r) => reach(r, p)))) continue;
      tested++;
      if (want) hits++;
      if (JSON.stringify(pick(p, scene, null, 0, [], full)) !== JSON.stringify(want)) wrong++;
    }
    expect(tested).toBe(2000);
    expect(wrong).toBe(0);
    expect(hits / tested).toBeGreaterThanOrEqual(0.25);
  });
});
