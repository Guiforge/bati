/** @jest-environment node */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "@/content/village/generated/index.node";
import { staticOrder } from "@/content/village/generated/order";
import { behind } from "@/src/engine/core/footprint";
import { blocksAt } from "@/src/engine/nav/occupancy";
import { type ComposeOptions, composeScene } from "@/src/engine/scene/compose";
import { groundArea } from "@/src/engine/scene/ground";
import { round3 } from "@/src/engine/scene/round";
import type { Entity, SceneInput } from "@/src/engine/scene/types";

const read = (f: string): SceneInput =>
  JSON.parse(readFileSync(join(__dirname, "fixtures/engine/scene", f), "utf8"));
const maxed = read("every-building-max.json");
const level6 = read("level-6.json");
const at = (input: SceneInput, level: number, light = input.light): SceneInput => ({
  ...input,
  light,
  village: { ...input.village, villageLevel: level },
});
const LEVELS = Array.from({ length: 12 }, (_, i) => i + 1);
// ComposeOptions gains `order` with this task.
const withOrder = (order: readonly string[]) => ({ order }) as ComposeOptions;
const objectsOf = (input: SceneInput, order?: readonly string[]): readonly Entity[] =>
  composeScene(input, content, order ? withOrder(order) : {}).layers.objects;

/** Every pair out of back-to-front order, and every onTop entity drawn before its target. */
function violations(objects: readonly Entity[]): string[] {
  const out: string[] = [];
  objects.forEach((a, j) => {
    for (let i = 0; i < j; i++) {
      const b = objects[i];
      assert(b);
      if (behind(a.footprint, b.footprint)) out.push(`${a.id} is behind ${b.id} but drawn after`);
    }
    if (a.onTop !== undefined) {
      const target = objects.findIndex((o) => o.id === a.onTop);
      if (target >= j) out.push(`${a.id} drawn before its target ${a.onTop}`);
    }
  });
  return out;
}

/** Violations of each case composed with and without the static order. */
function allViolations(cases: readonly (readonly [string, SceneInput])[]): string[] {
  const order = staticOrder();
  return cases.flatMap(([label, input]) =>
    [order, undefined].flatMap((o) =>
      violations(objectsOf(input, o)).map((v) => `${label} order=${o !== undefined}: ${v}`),
    ),
  );
}

const VOCATIONS = Object.keys(content.vocationConfig().practices);

describe("objects layer depth order", () => {
  test("every behind and onTop pair is valid at levels 1 to 12, day and night, with and without the order", () => {
    const cases = LEVELS.flatMap((level) =>
      ["day", "night"].map((light) => [`L${level} ${light}`, at(maxed, level, light)] as const),
    );
    expect(allViolations(cases)).toEqual([]);
  });

  test("the level-6 fixture is valid with and without the order", () => {
    const order = staticOrder();
    expect(violations(objectsOf(level6, order))).toEqual([]);
    expect(violations(objectsOf(level6))).toEqual([]);
  });

  test("each vocation set, banners with onTop included, is valid at level 12 with and without the order", () => {
    expect(VOCATIONS.length).toBeGreaterThan(1);
    const cases = VOCATIONS.map(
      (vocation) =>
        [vocation, at({ ...maxed, village: { ...maxed.village, vocation } }, 12)] as const,
    );
    const banners = cases.filter(
      ([, input]) => !objectsOf(input).some((e) => e.configId === "vocation.banner" && e.onTop),
    );
    expect(banners.map(([v]) => v)).toEqual([]);
    expect(allViolations(cases)).toEqual([]);
  });

  test("with the order at level 12, objects ids are the order filtered to the shown ids", () => {
    const input = at(maxed, 12);
    const shown = new Set(objectsOf(input).map((e) => e.id));
    // the real scene draws its painted decor, camp and forest since G8-04: 158 shown (95 before); + 10 growth pieces; G8L-10c: + 3 skirt pieces of the moved buildings (168 before)
    // G8L-18b: 171 before the portrait layout
    // G8L-21: + 7 at level 12, two stalls, four lanterns and the monument (169 before)
    // G8L-26: 176 -> 173, final layout
    expect(shown.size).toBe(173);
    expect(objectsOf(input, staticOrder()).map((e) => e.id)).toEqual(
      staticOrder().filter((id) => shown.has(id)),
    );
  });

  test("an order missing one shown decor id still lists it exactly once, in a valid place", () => {
    const input = at(maxed, 12);
    const full = objectsOf(input, staticOrder());
    const dropped = full[Math.floor(full.length / 2)];
    assert(dropped);
    const order = staticOrder().filter((id) => id !== dropped.id);
    const ids = objectsOf(input, order).map((e) => e.id);
    expect(ids.filter((id) => id === dropped.id)).toHaveLength(1);
    expect(ids).toHaveLength(full.length);
    expect(violations(objectsOf(input, order))).toEqual([]);
  });

  test("composeScene is deterministic with the order", () => {
    const input = at(maxed, 12, "night");
    const order = staticOrder();
    const run = () => JSON.stringify(composeScene(input, content, withOrder(order)));
    expect(run()).toBe(run());
    expect(run()).toBe(JSON.stringify(composeScene(input, content, withOrder([...order]))));
  });

  test("the order does not change which entities are in objects", () => {
    const order = staticOrder();
    for (const level of [1, 6, 12]) {
      const input = at(maxed, level);
      const sorted = (list: readonly Entity[]) => list.map((e) => e.id).sort();
      expect(sorted(objectsOf(input, order))).toEqual(sorted(objectsOf(input)));
    }
  });
});

/** For a skirt piece at `j`, the first entity between it and its building that is neither a sibling piece nor in a depth relation with it. */
function looseBeside(objects: readonly Entity[], j: number): string | undefined {
  const e = objects[j];
  if (e?.kind !== "skirtPiece" || e.owner === undefined) return undefined;
  const body = objects.findIndex((b) => b.id === e.owner);
  if (body < 0) return undefined;
  return objects
    .slice(Math.min(j, body) + 1, Math.max(j, body))
    .find(
      (b) =>
        b.owner !== e.owner &&
        !behind(b.footprint, e.footprint) &&
        !behind(e.footprint, b.footprint),
    )?.id;
}

describe("skirt pieces beside their building", () => {
  // G8-04: a back piece sorted by the building's corner went ahead of district.wall@6,14, which a farmer crosses
  test("between a piece and its building stand only its sibling pieces and entities it has a depth relation with, at every level, with and without the order", () => {
    const order = staticOrder();
    const apart: string[] = [];
    for (const level of LEVELS)
      for (const o of [order, undefined]) {
        const objects = objectsOf(at(maxed, level), o);
        objects.forEach((e, j) => {
          const loose = looseBeside(objects, j);
          if (loose) apart.push(`${level} ${o !== undefined} ${e.id} ${loose}`);
        });
      }
    expect(apart).toEqual([]);
  });

  // G8L-26: the well (8,9) has no skirt piece now and no district wall stands behind any piece; the windmill's p1 and the fence cloture_1@-8,-3 stand for them
  // G8L-10c: (6,14) is a well place cell, which districts leave free since G8L-10, so the wall there is gone; the nearest wall behind the piece is (5,15)
  test("the windmill's back piece is drawn after decor:cloture_1@-8,-3 at level 12, with and without the order", () => {
    for (const o of [staticOrder(), undefined]) {
      const ids = objectsOf(at(maxed, 12), o).map((e) => e.id);
      expect(ids.indexOf("decor:cloture_1@-8,-3")).toBeGreaterThan(-1);
      expect(ids.indexOf("skirtPiece:windmill@-8,-1/p1")).toBeGreaterThan(
        ids.indexOf("decor:cloture_1@-8,-3"),
      );
    }
  });
});

describe("occupancy and bounds", () => {
  const RANK = ["none", "stop", "cross"];

  test("every cell of every objects entity blocks at least what the entity blocks", () => {
    const scene = composeScene(at(maxed, 12), content);
    const bad: string[] = [];
    for (const e of scene.layers.objects) {
      const { corner, size } = e.footprint;
      for (let y = 0; y < size[1]; y++)
        for (let x = 0; x < size[0]; x++) {
          const got = blocksAt(scene.occupancy, [corner[0] + x, corner[1] + y]);
          if (RANK.indexOf(got) < RANK.indexOf(e.blocks))
            bad.push(`${e.id} ${corner[0] + x},${corner[1] + y}: ${got} < ${e.blocks}`);
        }
    }
    expect(bad).toEqual([]);
  });

  test("a decor entity that blocks stop makes its cell stop in the occupancy", () => {
    const scene = composeScene(at(maxed, 12), content);
    const wall = scene.layers.objects.find((e) => e.id === "decor:district.wall@7,14");
    assert(wall);
    expect(wall.blocks).toBe("stop");
    // G8L-26: district.wall@5,15 -> @7,14, the walls follow the new district
    expect(wall.footprint).toEqual({ corner: [7, 14], size: [1, 1] });
    expect(blocksAt(scene.occupancy, [7, 14])).toBe("stop");
  });

  test("bounds is the island in map dp, rounded to 1e-3, at levels 1, 6 and 12", () => {
    const order = staticOrder();
    for (const level of [1, 6, 12]) {
      const { bounds } = composeScene(at(maxed, level), content, withOrder(order));
      expect(bounds).toEqual(groundArea(content, 12));
      for (const k of ["x", "y", "w", "h"] as const) expect(bounds[k]).toBe(round3(bounds[k]));
    }
  });
});
