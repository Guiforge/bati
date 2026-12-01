/** @jest-environment node */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as realContent from "@/content/village/generated/index.node";
import { CELL_DP, project, unproject } from "@/src/engine/core/projection";
import { composeScene } from "@/src/engine/scene/compose";
import { PROP_CELL_SHARE } from "@/src/engine/scene/decor";
import { standingAt } from "@/src/engine/scene/ground";
import { islandAt } from "@/src/engine/scene/island";
import type { Entity, SceneInput } from "@/src/engine/scene/types";
import { allProduction } from "./fixtures/engine/production";

// placement logic is the subject: run it on the content once every decor, camp and forest art is production: true (composeScene drops the rest)
const content = allProduction(realContent);

const maxed: SceneInput = JSON.parse(
  readFileSync(join(__dirname, "fixtures/engine/scene/every-building-max.json"), "utf8"),
);

type Edge = { name: string; cell: [number, number]; building: string | null; id: string };
type Prop = Edge & {
  from: number;
  until: number | null;
  offIsland: true | null;
  onTop: string | null;
  foot: [number, number] | null;
};
const EDGE = content.mapAt(12).decor.edge as unknown as Edge[];
const PROPS = content.mapAt(12).decor.props as unknown as Prop[];
const CAMP = Object.keys(content.campConfig());

const inputAt = (
  level: number,
  over: Partial<SceneInput> = {},
  base: SceneInput = maxed,
): SceneInput => ({
  ...base,
  ...over,
  village: { ...base.village, villageLevel: level },
});
const sceneAt = (input: SceneInput) => composeScene(input, content);
const objects = (input: SceneInput) => sceneAt(input).layers.objects;
const find = (list: readonly Entity[], id: string) => list.find((e) => e.id === id);
const islandOn = (level: number) => {
  const grid = islandAt(content, level, standingAt(content, level));
  return (x: number, y: number) => {
    const { origin, size } = content.mapAt(12).layout;
    if (x < origin || y < origin || x >= origin + size || y >= origin + size) return false;
    return grid.data[(y - origin) * size + (x - origin)] === 1;
  };
};
const decorIds = (list: readonly Entity[]) =>
  list.filter((e) => e.kind === "decor").map((e) => e.id);

describe("decor identity", () => {
  test("a forest-edge piece carries its content id, configId, body slot and unit footprint", () => {
    const on = islandOn(12);
    const e = EDGE.find(
      (p) =>
        p.building === null &&
        [-1, 0, 1].every((dx) => [-1, 0, 1].every((dy) => on(p.cell[0] + dx, p.cell[1] + dy))),
    );
    assert(e);
    const got = find(objects(inputAt(12)), e.id);
    assert(got);
    expect(got.kind).toBe("decor");
    expect(got.layer).toBe("objects");
    expect(got.configId).toBe(e.name);
    expect(got.slot.find((s) => s.part === "body")).toEqual({ part: "body", visual: e.name });
    expect(got.footprint).toEqual({ corner: e.cell, size: [1, 1] });
  });
});

describe("forest-edge pieces", () => {
  test("with no building, a piece shows iff its 3x3 neighbourhood is on the island", () => {
    for (const level of [1, 4, 8, 12]) {
      const on = islandOn(level);
      const want = EDGE.filter(
        (p) =>
          p.building === null &&
          [-1, 0, 1].every((dx) => [-1, 0, 1].every((dy) => on(p.cell[0] + dx, p.cell[1] + dy))),
      )
        .map((p) => p.id)
        .sort();
      expect({
        level,
        got: decorIds(objects(inputAt(level)))
          .filter((id) => EDGE.some((p) => p.id === id))
          .sort(),
      }).toEqual({
        level,
        got: want,
      });
    }
  });

  test("a piece tied to a building never shows at any level", () => {
    const tied = new Set(EDGE.filter((p) => p.building !== null).map((p) => p.id));
    expect(tied.size).toBeGreaterThan(0);
    // the quiet village parks most props (G8L-33): the guard against a pass on nothing is the level 12 scene
    expect(decorIds(objects(inputAt(12))).length).toBeGreaterThan(0);
    for (let level = 1; level <= 12; level++) {
      const ids = decorIds(objects(inputAt(level)));
      expect(ids.filter((id) => tied.has(id))).toEqual([]);
    }
  });

  test("its pose is 64 x 96 with the foot at the front corner of its cell", () => {
    const on = islandOn(12);
    const e = EDGE.find(
      (p) =>
        p.building === null &&
        [-1, 0, 1].every((dx) => [-1, 0, 1].every((dy) => on(p.cell[0] + dx, p.cell[1] + dy))),
    );
    assert(e);
    const got = find(objects(inputAt(12)), e.id);
    assert(got);
    const [fx, fy] = project([e.cell[0] + 1, e.cell[1] + 1]);
    expect(got.pose).toEqual({ x: fx - 32, y: fy - 88, w: 64, h: 96 });
  });
});

describe("props", () => {
  const presentAt = (id: string, level: number, over: Partial<SceneInput> = {}) =>
    find(objects(inputAt(level, over)), id) !== undefined;

  // G8L-33, wave 18: the camp props, the stalls, the cart and the GROWTH pieces are parked (parked.ts), their rows stay in
  // decor.json; what is drawn at 12 is the standing stones, the forge, armory and archery crates, the lamps of 11 and the banners
  test("a prop shows from its level and never goes", () => {
    const id = "decor:lanterne_2@5,11";
    expect([10, 11, 12].map((l) => presentAt(id, l))).toEqual([false, true, true]);
  });

  test("a building prop is absent while its building is not drawn", () => {
    const id = "decor:ratelier_2@14,14";
    const drawn = { ...maxed.drawn };
    delete (drawn as Record<string, number>).archery_range;
    expect(presentAt(id, 12, { drawn })).toBe(false);
    expect(presentAt(id, 12, { drawn: { ...drawn, archery_range: 1 } })).toBe(true);
  });

  test("a prop is 21.6 wide with its foot on the art's foot line", () => {
    const got = find(objects(inputAt(12)), "decor:ratelier_2@14,14");
    assert(got);
    const w = CELL_DP * PROP_CELL_SHARE;
    expect(got.pose.w).toBeCloseTo(21.6, 3);
    expect(got.pose.h).toBeCloseTo((w * 220) / 240, 3);
    const foot = unproject([got.pose.x + got.pose.w / 2, got.pose.y + (got.pose.h * 212) / 220]);
    expect(foot[0]).toBeGreaterThanOrEqual(14.38 - 1e-2);
    expect(foot[0]).toBeLessThanOrEqual(14.62 + 1e-2);
    expect(foot[1]).toBeGreaterThanOrEqual(14.38 - 1e-2);
    expect(foot[1]).toBeLessThanOrEqual(14.62 + 1e-2);
  });

  test("a banner or beacon stands on its building's roof, from level 11 and 12", () => {
    const fanal = "decor:fanal_1@19,9";
    const fanion = "decor:fanion_or_1@19,9";
    expect([10, 11, 12].map((l) => find(objects(inputAt(l)), fanal)?.onTop)).toEqual([
      undefined,
      "building:watchtower",
      "building:watchtower",
    ]);
    expect([11, 12].map((l) => find(objects(inputAt(l)), fanion)?.onTop)).toEqual([
      undefined,
      "building:watchtower",
    ]);
  });

  test("the parked props and the camp are not drawn at any level", () => {
    const camp = PROPS.filter((p) => CAMP.includes(p.name)).map((p) => p.id);
    expect(camp.length).toBeGreaterThan(0);
    for (let level = 1; level <= 12; level++) {
      const ids = decorIds(objects(inputAt(level)));
      expect(ids.filter((id) => camp.includes(id))).toEqual([]);
    }
  });
});

describe("painted forest", () => {
  // FOREST_FROM is 13: the forest waits for the levels past the twelve, so no mass stands through 12 even with the layer on
  test("it is empty at every level 1 to 12, layer on or off", () => {
    for (let level = 1; level <= 12; level++)
      for (const on of [false, true])
        expect(
          sceneAt(inputAt(level, { layers: { ...maxed.layers, paintedForest: on } })).layers
            .paintedForest,
        ).toEqual([]);
  });
});

describe("cyclic entities", () => {
  test("no drawn prop is cyclic: none of the unparked ones ends", () => {
    const shown = objects(inputAt(12));
    const open = PROPS.filter((p) => p.until === null).map((p) => find(shown, p.id));
    expect(open.filter((e) => e !== undefined).length).toBeGreaterThan(0);
    expect(open.filter((e) => e && "cyclic" in e)).toEqual([]);
  });
});

describe("determinism", () => {
  test("every pose number is rounded to 1e-3 and never -0, and a rerun is identical", () => {
    const input = inputAt(12, { layers: { ...maxed.layers, paintedForest: true } });
    const scene = sceneAt(input);
    const decor = [...scene.layers.objects, ...scene.layers.paintedForest].filter(
      (e) => e.kind === "decor" || e.kind === "forest",
    );
    expect(decor.length).toBeGreaterThan(0);
    for (const e of decor)
      for (const n of Object.values(e.pose)) {
        expect(Math.round(n * 1e3) / 1e3).toBe(n);
        expect(Object.is(n, -0)).toBe(false);
      }
    expect(JSON.stringify(sceneAt(input))).toBe(JSON.stringify(scene));
  });
});
