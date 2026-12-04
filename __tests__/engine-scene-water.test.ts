/** @jest-environment node */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "@/content/village/generated/index.node";
import { ART_CELL_PX, CELL_DP, project } from "@/src/engine/core/projection";
import { blocksAt } from "@/src/engine/nav/occupancy";
import { composeScene } from "@/src/engine/scene/compose";
import { streamCost } from "@/src/engine/scene/costs";
import { islandOn } from "@/src/engine/scene/fields";
import { waterChain } from "@/src/engine/scene/stream";
import type { Content, Entity, SceneInput } from "@/src/engine/scene/types";
import { bridgeAt, ribbonEntities, streamGlints } from "@/src/engine/scene/water";

const maxed: SceneInput = JSON.parse(
  readFileSync(join(__dirname, "fixtures/engine/scene/every-building-max.json"), "utf8"),
);
const WATER = content.waterConfig().water as unknown as [number, number][];
const BRIDGES = content.waterConfig().bridges as unknown as [number, number][];
const inputAt = (level: number): SceneInput => ({
  ...maxed,
  village: { ...maxed.village, villageLevel: level },
});
/** The same village with the high road not built: its bridge does not stand on the stream's (2, 10) piece. */
const unbuiltRoad = (level: number): SceneInput => ({
  ...inputAt(level),
  drawn: { ...maxed.drawn, high_road: 0 },
});
const LEVELS = Array.from({ length: 12 }, (_, i) => i + 1);
const key = ([x, y]: readonly number[]) => `${x},${y}`;
const find = (list: readonly Entity[], id: string) => list.find((e) => e.id === id);
const round3 = (n: number) => Math.round(n * 1e3) / 1e3;
const k = CELL_DP / ART_CELL_PX;

// A cell that joins the island after level 1, is not water or bridge: where a waterfall is tested. Since 77950a409
// the stream is one chain (waterChain throws on a branch or a gap), so the cell extends the chain at one of its ends.
const FALL = (() => {
  const [on1, on12] = [islandOn(content, 1), islandOn(content, 12)];
  const chain = waterChain(content.waterConfig());
  const taken = new Set(chain.map(key));
  const touching = (x: number, y: number) =>
    [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ].filter((c) => taken.has(key(c))).length;
  for (const [ex, ey] of [chain[0], chain.at(-1)].filter((c) => c !== undefined))
    for (const [x, y] of [
      [ex + 1, ey],
      [ex - 1, ey],
      [ex, ey + 1],
      [ex, ey - 1],
    ] as const)
      if (on12(x, y) && !on1(x, y) && !taken.has(key([x, y])) && touching(x, y) === 1)
        return [x, y] as const;
  return null;
})();
const withFalls = (cells: readonly (readonly [number, number])[]): Content =>
  ({
    ...content,
    waterConfig: () => ({ ...content.waterConfig(), waterfalls: cells }),
  }) as unknown as Content;

const ribbons = (level: number, c: Content = content) =>
  composeScene(inputAt(level), c).layers.ground.filter((e) =>
    e.id.startsWith("ground:water.ribbon"),
  );
// G8L-33: composeScene drops the vector shimmer presets (parked.ts); the candidates are the part's own output
const candidates = (level: number, c: Content = content) =>
  ribbonEntities(inputAt(level), c, islandOn(c, level));
const pieces = (level: number, c: Content = content, input = inputAt(level)) =>
  composeScene(input, c).layers.objects.filter((e) => e.kind === "bridge" || e.kind === "water");

describe("stream ribbon", () => {
  test("a ribbon segment lies on each cell of the whole chain at every level, in the ground layer", () => {
    const chain = [...WATER, ...BRIDGES].map(([x, y]) => `ground:water.ribbon@${x},${y}`).sort();
    expect(chain.length).toBeGreaterThan(0);
    for (const level of LEVELS)
      expect(
        ribbons(level)
          .map((e) => e.id)
          .sort(),
      ).toEqual(chain);
  });

  test("a segment is a 1 x 1 ground entity that blocks nothing", () => {
    const e = find(ribbons(12), "ground:water.ribbon@2,3");
    assert(e);
    expect(e.kind).toBe("ground");
    expect(e.layer).toBe("ground");
    expect(e.configId).toBe("water.ribbon");
    expect(e.footprint).toEqual({ corner: [2, 3], size: [1, 1] });
    expect(e.blocks).toBe("none");
    expect(e.slot).toEqual([{ part: "body", visual: "ribbon" }]);
  });
});

describe("reflections", () => {
  test("only the island's open water offers shimmer candidates, of the one family water, costed from content", () => {
    expect(candidates(12).length).toBeGreaterThan(0);
    expect(candidates(12).some((e) => (e.traits.effects ?? []).length > 0)).toBe(true);
    const on = islandOn(content, 12);
    const open = new Set(WATER.map(key));
    for (const e of candidates(12)) {
      const list = e.traits.effects ?? [];
      const [x, y] = e.footprint.corner;
      // Only the island's water reflects: a bridge cell and a cell off the island carry none.
      expect(list.length > 0).toBe(on(x, y) && open.has(key([x, y])));
      for (const c of list) {
        expect(["shimmer.basin", "shimmer.ford"]).toContain(c.use);
        // id and at are asserted by value in the ribbon candidate test below.
        expect(c).toEqual({
          id: c.id,
          at: c.at,
          use: c.use,
          kind: "shimmer",
          family: "water",
          points: c.points,
        });
        // a reflection glides from a start to an end down the stream
        expect(c.points).toHaveLength(2);
      }
    }
  });

  test("a ribbon candidate carries its id and the centre of the ribbon's pose", () => {
    const withFx = candidates(12).filter((e) => (e.traits.effects ?? []).length > 0);
    expect(withFx.length).toBeGreaterThan(0);
    for (const e of withFx) {
      const [x, y] = e.footprint.corner;
      const r3 = (n: number) => Math.round(n * 1e3) / 1e3;
      for (const c of e.traits.effects ?? []) {
        expect(c.id).toBe(`ground:water.ribbon@${x},${y}/fx0_0`);
        expect(c.at).toEqual([r3(e.pose.x + e.pose.w / 2), r3(e.pose.y + e.pose.h / 2)]);
      }
    }
  });

  test("a segment beside a bridge offers the ford shimmer, the others the basin", () => {
    const uses = (id: string) => (find(candidates(12), id)?.traits.effects ?? []).map((c) => c.use);
    expect(uses("ground:water.ribbon@2,3")).toEqual(["shimmer.ford"]);
    expect(uses("ground:water.ribbon@2,1")).toEqual(["shimmer.ford"]);
    expect(uses("ground:water.ribbon@2,6")).toEqual(["shimmer.basin"]);
  });
});

describe("bridges", () => {
  test("a bridge stands on each bridge cell of the island, in the objects layer", () => {
    const list = pieces(12, content, unbuiltRoad(12)).filter((e) => e.kind === "bridge");
    expect(list.map((e) => e.id).sort()).toEqual(
      BRIDGES.map(([x, y]) => `bridge:water.bridge@${x},${y}`).sort(),
    );
    const e = find(list, "bridge:water.bridge@2,2");
    assert(e);
    expect(e.layer).toBe("objects");
    expect(e.configId).toBe("water.bridge");
    expect(e.footprint).toEqual({ corner: [2, 2], size: [1, 1] });
    expect(e.blocks).toBe("none");
    expect(e.slot).toEqual([{ part: "body", visual: "bridge" }]);
  });

  // option A: the high road's bridge carries the grand route over the stream at (1, 10)-(2, 10)
  test("a drawn building standing on a bridge cell replaces its piece; unbuilt, the piece stays", () => {
    const ids = (input: SceneInput) =>
      pieces(12, content, input)
        .filter((e) => e.kind === "bridge")
        .map((e) => e.id)
        .sort();
    expect(ids(inputAt(12))).toEqual(["bridge:water.bridge@2,2"]);
    expect(ids(unbuiltRoad(12))).toEqual(["bridge:water.bridge@2,10", "bridge:water.bridge@2,2"]);
    const road = composeScene(inputAt(12), content).layers.objects.find(
      (e) => e.id === "building:high_road",
    );
    expect(road?.footprint).toEqual({ corner: [1, 10], size: [2, 1] });
  });

  test("a bridge lies on its cell's front corner, anchored like its painting", () => {
    const e = find(pieces(12, content, unbuiltRoad(12)), "bridge:water.bridge@2,10");
    assert(e);
    const art = content.waterConfig().pieces.bridge;
    const [fx, fy] = project([3, 11]);
    expect(e.pose).toEqual({
      x: round3(fx - art.anchor[0] * k),
      y: round3(fy - art.anchor[1] * k),
      w: round3(art.day.w * k),
      h: round3(art.day.h * k),
    });
  });

  test("bridgeAt names the bridge under a cell, for a walker to sort onTop of", () => {
    const scene = composeScene(unbuiltRoad(12), content);
    expect(bridgeAt(scene, [2, 2])).toBe("bridge:water.bridge@2,2");
    expect(bridgeAt(scene, [2, 10])).toBe("bridge:water.bridge@2,10");
    expect(bridgeAt(composeScene(inputAt(12), content), [2, 10])).toBeNull();
    expect(bridgeAt(scene, [3, 3])).toBeNull();
    expect(bridgeAt(scene, [2, 3])).toBeNull();
  });
});

describe("waterfall", () => {
  test("content has none today, so no water piece beyond the bridges", () => {
    expect(content.waterConfig().waterfalls).toEqual([]);
    expect(
      pieces(12, content, unbuiltRoad(12))
        .map((e) => e.id)
        .sort(),
    ).toEqual(BRIDGES.map(([x, y]) => `bridge:water.bridge@${x},${y}`).sort());
  });

  test("a waterfall cell on the island makes an edge piece and a fall piece", () => {
    assert(FALL);
    const list = pieces(12, withFalls([FALL])).filter((e) => e.kind === "water");
    const [gx, gy] = FALL;
    expect(list.map((e) => e.id).sort()).toEqual([
      `water:water.waterfall@${gx},${gy}/edge`,
      `water:water.waterfall@${gx},${gy}/fall`,
    ]);
    const [fx, fy] = project([gx + 1, gy + 1]);
    for (const part of ["edge", "fall"] as const) {
      const e = find(list, `water:water.waterfall@${gx},${gy}/${part}`);
      assert(e);
      const art = content.waterConfig().pieces.waterfall[part];
      expect(e.layer).toBe("objects");
      expect(e.configId).toBe("water.waterfall");
      expect(e.footprint).toEqual({ corner: [gx, gy], size: [1, 1] });
      expect(e.blocks).toBe("cross");
      expect(e.slot).toEqual([{ part: "body", visual: part }]);
      expect(e.pose).toEqual({
        x: round3(fx - art.anchor[0] * k),
        y: round3(fy - art.anchor[1] * k),
        w: round3(art.day.w * k),
        h: round3(art.day.h * k),
      });
    }
  });

  test("a waterfall cell closes the cell to walkers, and shows only once on the island", () => {
    assert(FALL);
    const c = withFalls([FALL]);
    expect(blocksAt(composeScene(inputAt(12), c).occupancy, FALL)).toBe("cross");
    expect(pieces(1, c).filter((e) => e.kind === "water")).toEqual([]);
  });
});

describe("monotonic water", () => {
  test("ribbon, bridges and waterfalls only appear as the village grows", () => {
    assert(FALL);
    const c = withFalls([FALL]);
    const ids = (level: number) =>
      new Set([...ribbons(level, c), ...pieces(level, c)].map((e) => e.id));
    let before = ids(1);
    for (const level of LEVELS.slice(1)) {
      const now = ids(level);
      for (const id of before)
        expect({ level, id, kept: now.has(id) }).toEqual({ level, id, kept: true });
      before = now;
    }
    expect(before.size).toBeGreaterThan(24);
  });

  test("every pose float is rounded to 1e-3", () => {
    assert(FALL);
    const all = [...ribbons(12, withFalls([FALL])), ...pieces(12, withFalls([FALL]))];
    expect(all.length).toBeGreaterThan(26);
    for (const e of all)
      for (const v of Object.values(e.pose))
        expect({
          id: e.id,
          ok: round3(v) === v && !Object.is(v, -0) && Number.isFinite(v),
        }).toEqual({
          id: e.id,
          ok: true,
        });
  });
});

describe("reflection presets come from content", () => {
  const swapped = {
    ...content,
    effectsConfig: () => ({
      ...content.effectsConfig(),
      "shimmer.basin": { ...content.effectsConfig()["shimmer.basin"], radius: 150 },
      "shimmer.ford": { ...content.effectsConfig()["shimmer.ford"], radius: 190 },
    }),
  } as unknown as Content;
  const uses = (c: Content, id: string) =>
    (find(candidates(12, c), id)?.traits.effects ?? []).map((e) => e.use);

  test("the smaller radius sits beside a bridge, the larger elsewhere", () => {
    expect(content.effectsConfig()["shimmer.ford"].radius).toBeLessThan(
      content.effectsConfig()["shimmer.basin"].radius,
    );
    expect(uses(content, "ground:water.ribbon@2,3")).toEqual(["shimmer.ford"]);
    expect(uses(content, "ground:water.ribbon@2,6")).toEqual(["shimmer.basin"]);
    expect(uses(swapped, "ground:water.ribbon@2,3")).toEqual(["shimmer.basin"]);
    expect(uses(swapped, "ground:water.ribbon@2,6")).toEqual(["shimmer.ford"]);
  });
});

// P1: StreamGlints mounts what streamGlints deals, and streamCost counts it (the render audit holds the tree to it)
describe("stream glints", () => {
  const water = content.waterConfig();
  const sceneAt = (level: number) =>
    ({ layers: { ground: candidates(level) } }) as unknown as Parameters<typeof streamGlints>[0];

  test("each reflection glints twice, dealt in stream order into `delays` groups; a ford under a bridge foams", () => {
    const shimmer = candidates(12).flatMap((e) =>
      (e.traits.effects ?? []).filter((c) => c.kind === "shimmer" && c.points),
    );
    const { groups, foam } = streamGlints(sceneAt(12), water);
    expect(groups.length).toBe(water.reflections.delays);
    const seats = groups.flat();
    expect(seats.length).toBe(2 * shimmer.length);
    expect(seats.filter((g) => g.id.endsWith("/echo")).length).toBe(shimmer.length);
    // a bridge has a ford below it: the wake foams there and nowhere else
    expect(foam.length).toBeGreaterThan(0);
    for (const f of foam) expect(f.id).toMatch(/\/foam$/);
    expect(streamGlints({ layers: { ground: [] } } as never, water)).toEqual({
      groups: [[], [], []],
      foam: [],
    });
  });

  test("streamCost: a host per non-empty group, one view per reflection, the foam host and its blobs", () => {
    const s = streamGlints(sceneAt(12), water);
    const seats = s.groups.flat().length;
    const blobs = 14 * s.foam.length; // FOAM_LOOK: rows of 9 and 5
    const day = streamCost(s, "day");
    expect(day.cost).toMatchObject({ hostViews: 3 + seats + 1 + blobs, animatedHosts: 3 });
    expect(day.dimmed).toEqual({ views: 3 + blobs, images: 0 });
    expect(streamCost(s, "night").dimmed).toEqual({ views: 3 + blobs, images: 0 });
    const one = { groups: [[{ id: "a", from: [0, 0], to: [1, 1] }], [], []], foam: [] } as never;
    expect(streamCost(one, "day")).toEqual({
      cost: expect.objectContaining({ hostViews: 2, animatedHosts: 1 }),
      dimmed: { views: 1, images: 0 },
    });
  });
});
