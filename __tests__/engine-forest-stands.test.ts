/** @jest-environment node */
// decor.ts forestEntities: woods stamped round the island from the level where the painted world stops carrying them
// (13, past the shipped content's twelve levels). The shipped level 12 stands in for a level 13 here, through the
// content's own mapAt, so the rule is read on real maps: stands of one species, off the island, never over the stream.
import * as shipped from "@/content/village/generated/index.node";
import { FOREST_REACH, forestEntities } from "@/src/engine/scene/decor";
import { islandOn } from "@/src/engine/scene/fields";
import { groundArea } from "@/src/engine/scene/ground";
import type { Content, SceneInput } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

const content = { ...shipped, mapAt: () => shipped.mapAt(12) } as unknown as Content;
const at = (level: number, layers: Partial<SceneInput["layers"]> = {}): SceneInput => {
  const input = villageInput(12, "day", null, "standard", 1);
  return {
    ...input,
    village: { ...input.village, villageLevel: level },
    layers: { ...input.layers, ...layers },
  };
};
const chebyshev = (on: (x: number, y: number) => boolean, gx: number, gy: number) => {
  let d = Number.POSITIVE_INFINITY;
  for (let x = gx - FOREST_REACH; x <= gx + FOREST_REACH; x++)
    for (let y = gy - FOREST_REACH; y <= gy + FOREST_REACH; y++)
      if (on(x, y)) d = Math.min(d, Math.max(Math.abs(x - gx), Math.abs(y - gy)));
  return d;
};

describe("forestEntities", () => {
  test("none below level 13, none when the painted forest is off", () => {
    expect(forestEntities(at(12), content)).toEqual([]);
    expect(forestEntities(at(13, { paintedForest: false }), content)).toEqual([]);
  });

  test("from level 13, stands ring the island: off it, two to FOREST_REACH cells away, inside the ground, off the stream", () => {
    const input = at(13);
    const on = islandOn(content, 13);
    const forest = forestEntities(input, content, on);
    expect(forest.length).toBeGreaterThan(10);
    const masses = new Set(content.mapAt(13).decor.forestMasses);
    const water = content.waterConfig();
    const stream = new Set(
      [...water.water, ...water.bridges, ...water.waterfalls].map(([x, y]) => `${x},${y}`),
    );
    const area = groundArea(content, 13);
    for (const e of forest) {
      const [gx = 0, gy = 0] = e.footprint.corner;
      expect(e.kind).toBe("forest");
      expect(masses.has(e.configId ?? "")).toBe(true);
      expect(on(gx, gy)).toBe(false);
      expect(stream.has(`${gx},${gy}`)).toBe(false);
      const d = chebyshev(on, gx, gy);
      expect(d).toBeGreaterThanOrEqual(2);
      expect(d).toBeLessThanOrEqual(FOREST_REACH);
      expect(e.pose.x).toBeGreaterThanOrEqual(area.x);
      expect(e.pose.y).toBeGreaterThanOrEqual(area.y);
      expect(e.pose.x + e.pose.w).toBeLessThanOrEqual(area.x + area.w);
      expect(e.pose.y + e.pose.h).toBeLessThanOrEqual(area.y + area.h);
    }
  });

  test("the same level gives the same woods, in a stable back to front order, each id once", () => {
    const [a, b] = [forestEntities(at(13), content), forestEntities(at(13), content)];
    expect(a).toEqual(b);
    expect(new Set(a.map((e) => e.id)).size).toBe(a.length);
    const sums = a.map((e) => e.footprint.corner[0] + e.footprint.corner[1]);
    expect(sums).toEqual([...sums].sort((x, y) => x - y));
  });

  test("a wood is made of stands: its neighbours in one stand share a species far more than chance", () => {
    const forest = forestEntities(at(13), content);
    const kinds = new Set(forest.map((e) => e.configId));
    expect(kinds.size).toBeGreaterThan(1);
    const stand = (e: (typeof forest)[number]) =>
      `${Math.floor(e.footprint.corner[0] / 6)},${Math.floor(e.footprint.corner[1] / 6)}`;
    const byStand = new Map<string, Set<string | undefined>>();
    for (const e of forest)
      byStand.set(stand(e), (byStand.get(stand(e)) ?? new Set()).add(e.configId));
    const mixed = [...byStand.values()].filter((s) => s.size > 1).length;
    expect(mixed).toBeLessThan(byStand.size);
  });
});
