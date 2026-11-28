/** @jest-environment node */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fieldsAt } from "@/content/village/generated/fields";
import * as content from "@/content/village/generated/index.node";
import { project } from "@/src/engine/core/projection";
import { composeScene } from "@/src/engine/scene/compose";
import { KIND_COSTS } from "@/src/engine/scene/costs";
import { type FieldRect, fieldsShownAt, hedgeSides } from "@/src/engine/scene/fields";
import { standingAt } from "@/src/engine/scene/ground";
import { islandAt } from "@/src/engine/scene/island";
import { kindDef } from "@/src/engine/scene/kinds";
import type { Entity, SceneInput } from "@/src/engine/scene/types";
import { fieldPaths } from "@/tools/engine/generate-fields";

const maxed: SceneInput = JSON.parse(
  readFileSync(join(__dirname, "fixtures/engine/scene/every-building-max.json"), "utf8"),
);
const LEVELS = Array.from({ length: 12 }, (_, i) => i + 1);
const FIELDS = content.mapAt(12).layout.fields as unknown as FieldRect[];
const inputAt = (level: number): SceneInput => ({
  ...maxed,
  village: { ...maxed.village, villageLevel: level },
});
const shownBy = (level: number): FieldRect[] => {
  const grid = islandAt(content, level, standingAt(content, level));
  const { origin, size } = content.mapAt(12).layout;
  const on = (x: number, y: number) =>
    x >= origin &&
    y >= origin &&
    x < origin + size &&
    y < origin + size &&
    grid.data[(y - origin) * size + (x - origin)] === 1;
  return FIELDS.filter(([gx, gy, w, h]) =>
    Array.from({ length: w * h }, (_, i) => on(gx + (i % w), gy + Math.floor(i / w))).every(
      Boolean,
    ),
  );
};
const find = (list: readonly Entity[], id: string) => list.find((e) => e.id === id);
const key = ([gx, gy]: FieldRect) => `${gx},${gy}`;
const entitiesAt = (level: number) => {
  const layers = composeScene(inputAt(level), content).layers;
  return {
    fields: layers.ground.filter((e) => (e.kind as string) === "field"),
    hedges: layers.objects.filter((e) => (e.kind as string) === "hedge"),
  };
};
const read = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");

describe("fields shown", () => {
  test("fieldsShownAt keeps the layout fields whose every cell is on the island", () => {
    expect(shownBy(12).length).toBeGreaterThan(0);
    for (const level of LEVELS)
      expect({ level, got: fieldsShownAt(content, level) }).toEqual({
        level,
        got: shownBy(level),
      });
  });
});

describe("field entities", () => {
  test("each shown field has a ground entity and a hedge entity, a hidden one has none", () => {
    expect(shownBy(12).length).toBeGreaterThan(0);
    expect(shownBy(1).length).toBeLessThan(FIELDS.length);
    for (const level of [1, 6, 12]) {
      const { fields, hedges } = entitiesAt(level);
      const shown = shownBy(level);
      const ids = (kind: string) => shown.map(([gx, gy]) => `${kind}:layout.fields@${gx},${gy}`);
      for (const [kind, layer, list] of [
        ["field", "ground", fields],
        ["hedge", "objects", hedges],
      ] as const) {
        expect(list.map((e) => e.id).sort()).toEqual(ids(kind).sort());
        for (const [gx, gy, w, h] of shown) {
          const e = find(list, `${kind}:layout.fields@${gx},${gy}`);
          assert(e);
          expect(e.kind).toBe(kind);
          expect(e.layer).toBe(layer);
          expect(e.configId).toBe("layout.fields");
          expect(e.slot.find((s) => s.part === "body")?.visual).toBe(`${gx},${gy}`);
        }
      }
      // The hedge's footprint is the cells along its sides (hedge entities test below).
      for (const [gx, gy, w, h] of shown)
        expect(find(fields, `field:layout.fields@${gx},${gy}`)?.footprint).toEqual({
          corner: [gx, gy],
          size: [w, h],
        });
    }
  });

  test("both poses contain the four projected corners of the rectangle", () => {
    const { fields, hedges } = entitiesAt(12);
    expect(fields.length).toBeGreaterThan(0);
    for (const [gx, gy, w, h] of shownBy(12)) {
      const pts = [
        project([gx, gy]),
        project([gx + w, gy]),
        project([gx + w, gy + h]),
        project([gx, gy + h]),
      ];
      for (const list of [fields, hedges]) {
        const e = list.find((x) => x.id.endsWith(`@${gx},${gy}`));
        assert(e);
        for (const [px, py] of pts) {
          expect(px).toBeGreaterThanOrEqual(e.pose.x);
          expect(px).toBeLessThanOrEqual(e.pose.x + e.pose.w);
          expect(py).toBeGreaterThanOrEqual(e.pose.y);
          expect(py).toBeLessThanOrEqual(e.pose.y + e.pose.h);
        }
      }
    }
  });
});

describe("hedge entities", () => {
  const cellsOf = ([gx, gy, w, h]: FieldRect, side: number): [number, number, number, number] =>
    [
      [gx, gy, w, 1],
      [gx + w - 1, gy, 1, h],
      [gx, gy + h - 1, w, 1],
      [gx, gy, 1, h],
    ][side] as [number, number, number, number];

  test("a hedge's footprint is the cell rectangle bounding its sides, smaller for one side", () => {
    const { hedges } = entitiesAt(12);
    const smaller: boolean[] = [];
    for (const rect of shownBy(12)) {
      const [gx, gy, w, h] = rect;
      const sides = hedgeSides(rect);
      expect(sides.length).toBeGreaterThan(0);
      const rects = sides.map((s) => cellsOf(rect, s));
      const x0 = Math.min(...rects.map((r) => r[0]));
      const y0 = Math.min(...rects.map((r) => r[1]));
      const x1 = Math.max(...rects.map((r) => r[0] + r[2]));
      const y1 = Math.max(...rects.map((r) => r[1] + r[3]));
      const e = find(hedges, `hedge:layout.fields@${gx},${gy}`);
      assert(e);
      expect(e.footprint).toEqual({ corner: [x0, y0], size: [x1 - x0, y1 - y0] });
      if (sides.length === 1) smaller.push((x1 - x0) * (y1 - y0) < w * h);
    }
    // At level 12 every field has a single hedge side, so the test bites.
    expect(smaller.length).toBeGreaterThan(0);
    expect(smaller).not.toContain(false);
  });
});

describe("generated field paths", () => {
  const PATH = /^(M-?\d+(\.\d+)?,-?\d+(\.\d+)?(L-?\d+(\.\d+)?,-?\d+(\.\d+)?)*Z?)+$/;

  test("fieldsAt(L) is keyed by the shown fields and equals fieldPaths of each", () => {
    for (const level of LEVELS) {
      const at = fieldsAt(level);
      const visuals = entitiesAt(level)
        .fields.map((e) => e.slot.find((s) => s.part === "body")?.visual)
        .sort();
      expect({ level, keys: Object.keys(at).sort() }).toEqual({ level, keys: visuals });
      for (const rect of shownBy(level)) {
        const got = at[key(rect)];
        assert(got);
        for (const f of [got.fill, got.furrows, got.paleFurrows, got.hedges])
          expect(f).toMatch(PATH);
        expect([0, 1, 2]).toContain(got.tint);
        expect(got).toEqual(fieldPaths(rect));
      }
    }
  });
});

describe("field entity paths", () => {
  const nums = (path: string) => (path.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

  const outside = (e: Entity, path: string) => {
    const { x, y, w, h } = e.pose;
    // Path numbers alternate x, y.
    return nums(path).filter((v, i) => (i % 2 === 0 ? v < x || v > x + w : v < y || v > y + h));
  };

  test("every number of an entity's paths lies inside its pose", () => {
    for (const level of [4, 12]) {
      const at = fieldsAt(level);
      const { fields, hedges } = entitiesAt(level);
      expect(fields.length).toBeGreaterThan(0);
      const bodyOf = (e: Entity) => at[e.slot.find((s) => s.part === "body")?.visual ?? ""];
      const out = [
        ...fields.flatMap((e) => {
          const p = bodyOf(e);
          assert(p?.fill);
          return [p.fill, p.furrows, p.paleFurrows].map((t) => ({ id: e.id, out: outside(e, t) }));
        }),
        ...hedges.map((e) => {
          const p = bodyOf(e);
          assert(p?.hedges);
          return { id: e.id, out: outside(e, p.hedges) };
        }),
      ];
      expect(out.filter((o) => o.out.length > 0)).toEqual([]);
    }
  });
});

describe("composition stays lazy", () => {
  test("fields, decor and compose neither name the generated module nor require", () => {
    expect(entitiesAt(12).fields.length).toBeGreaterThan(0);
    for (const f of ["fields", "decor", "compose"]) {
      const text = read(`src/engine/scene/${f}.ts`);
      expect(text).not.toContain("generated/fields");
      expect(text).not.toContain("require(");
    }
  });
});

describe("kind rows", () => {
  test("field is ground, hedge is objects, decor costs no image of its own, hedge mounts no svg yet", () => {
    expect(kindDef("field").layer).toBe("ground");
    expect(kindDef("hedge").layer).toBe("objects");
    expect(KIND_COSTS.decor.images).toBe(0);
    expect((KIND_COSTS as Record<string, { svgs: readonly string[] }>).hedge?.svgs).toEqual([]);
  });
});
