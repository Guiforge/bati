/** @jest-environment node */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "@/content/village/generated/index.node";
import { overlaps } from "@/src/engine/core/footprint";
import { composeScene } from "@/src/engine/scene/compose";
import { diffScenes } from "@/src/engine/scene/diff";
import type { Entity, LayerId, Scene, SceneInput } from "@/src/engine/scene/types";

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
const real = (level: number, light: "day" | "night" = "day"): Scene =>
  composeScene(
    {
      ...maxed,
      light,
      quality: "rich",
      drawn: ranksAt(level),
      village: { ...maxed.village, villageLevel: level, buildings: ranksAt(level) },
    },
    content,
  );
const all = (scene: Scene): Entity[] => Object.values(scene.layers).flat();
const body = (e: Entity) => e.slot.find((p) => p.part === "body")?.visual;
const sorted = (ids: string[]) => [...ids].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

// Hand-made scenes: the real occupancy and bounds, entities of our own.
const template = all(real(12)).find((e) => e.id === "building:forge");
assert(template);
const ent = (id: string, layer: LayerId, visual: string, over: Partial<Entity> = {}): Entity => ({
  ...template,
  id,
  layer,
  slot: [{ part: "body", visual }],
  ...over,
});
const scene = (...list: Entity[]): Scene => {
  const base = real(1);
  const layers = Object.fromEntries(
    Object.keys(base.layers).map((l) => [l, list.filter((e) => e.layer === l)]),
  ) as unknown as Scene["layers"];
  return { ...base, layers };
};

describe("diffScenes on hand-made scenes", () => {
  const a = scene(
    ent("building:forge", "objects", "solid"),
    ent("decor:oak@3,4", "objects", "oak"),
    ent("ambiance:rays", "ambiance", "x", { cyclic: true }),
    ent("wall:w@1,1", "ground", "wall"),
  );
  const b = scene(
    ent("building:forge", "objects", "grand"),
    ent("decor:oak@3,4", "objects", "oak"),
    ent("building:armory", "objects", "rough"),
    ent("ambiance:veil", "ambiance", "v"),
    ent("wall:w@1,1", "ground", "wall"),
  );

  test("added are ids only in b, removed only in a, restaged in both with another slot", () => {
    expect(diffScenes(a, b)).toEqual({
      added: ["ambiance:veil", "building:armory"],
      removed: ["ambiance:rays"],
      restaged: ["building:forge"],
    });
  });

  test("diffScenes(b, a) swaps added and removed and keeps restaged", () => {
    expect(diffScenes(b, a)).toEqual({
      added: ["ambiance:rays"],
      removed: ["ambiance:veil", "building:armory"],
      restaged: ["building:forge"],
    });
  });

  test("two equal scenes differ in nothing", () => {
    expect(diffScenes(a, a)).toEqual({ added: [], removed: [], restaged: [] });
  });

  test("a pose-only or traits-only change is in none of the lists", () => {
    const moved = scene(
      ent("building:forge", "objects", "solid", {
        pose: { x: 1.5, y: 2.5, w: 3, h: 4 },
        traits: { tap: "other", minHitDp: 99 },
      }),
    );
    const still = scene(ent("building:forge", "objects", "solid"));
    expect(diffScenes(still, moved)).toEqual({ added: [], removed: [], restaged: [] });
  });

  test("ids are compared across every layer, and the lists come out sorted by id", () => {
    const x = scene(ent("z:1", "air", "s"), ent("a:1", "overlay", "s"), ent("m:1", "world", "s"));
    const y = scene(
      ent("q:1", "ground", "s"),
      ent("b:1", "cloudShadows", "s"),
      ent("a:1", "overlay", "t"),
    );
    expect(diffScenes(x, y)).toEqual({
      added: ["b:1", "q:1"],
      removed: ["m:1", "z:1"],
      restaged: ["a:1"],
    });
  });

  test("same inputs give byte-identical output", () => {
    expect(JSON.stringify(diffScenes(a, b))).toBe(JSON.stringify(diffScenes(a, b)));
  });
});

describe("diffScenes on composed scenes", () => {
  test.each([5, 7, 9] as const)(
    "level %s to the next: added is not empty, outputs are sorted",
    (l) => {
      const d = diffScenes(real(l), real(l + 1));
      expect(d.added.length).toBeGreaterThan(0);
      for (const list of [d.added, d.removed, d.restaged]) expect(list).toEqual(sorted(list));
      expect(new Set([...d.added, ...d.removed, ...d.restaged]).size).toBe(
        d.added.length + d.removed.length + d.restaged.length,
      );
    },
  );

  test("level 5 to 6 adds the buildings that come at step 6", () => {
    const d = diffScenes(real(5), real(6));
    expect(d.added).toContain("building:castle_wall");
    expect(d.added).toContain("building:watchtower");
  });

  test.each(["day", "night"] as const)(
    "%s: across every rising level only cyclic entities are removed, and risen stages are restaged",
    (light) => {
      for (let l = 1; l < 12; l++) {
        const [from, to] = [real(l, light), real(l + 1, light)];
        const d = diffScenes(from, to);
        const before = new Map(all(from).map((e) => [e.id, e]));
        // 681bf23a2: a bridge piece gives way to a building that carries the road over its cell (the high road at 8)
        const carried = (id: string) => {
          const e = before.get(id);
          return (
            e?.kind === "bridge" &&
            all(to).some((b) => b.kind === "building" && overlaps(b.footprint, e.footprint))
          );
        };
        const gone = d.removed.filter((id) => !before.get(id)?.cyclic && !carried(id));
        expect({ l, notCyclic: gone }).toEqual({
          l,
          notCyclic: [],
        });
        const stageOf = new Map(all(to).map((e) => [e.id, body(e)]));
        const changed = all(from)
          .filter(
            (e) => e.kind === "building" && stageOf.has(e.id) && stageOf.get(e.id) !== body(e),
          )
          .map((e) => e.id);
        expect({ l, missing: changed.filter((id) => !d.restaged.includes(id)) }).toEqual({
          l,
          missing: [],
        });
      }
    },
  );

  test("some building's stage rises between levels 1 and 12 and is restaged on the way", () => {
    const risen = new Set<string>();
    for (let l = 1; l < 12; l++)
      for (const id of diffScenes(real(l), real(l + 1)).restaged) risen.add(id);
    expect([...risen].some((id) => id.startsWith("building:"))).toBe(true);
  });

  test("a lower input is a plain swap: 6 to 5 is the reverse of 5 to 6", () => {
    const [five, six] = [real(5), real(6)];
    const up = diffScenes(five, six);
    const down = diffScenes(six, five);
    expect(down).toEqual({ added: up.removed, removed: up.added, restaged: up.restaged });
    const cyclicIn5 = new Set(
      all(five)
        .filter((e) => e.cyclic)
        .map((e) => e.id),
    );
    expect(down.added.filter((id) => !cyclicIn5.has(id))).toEqual([]);
    expect(down.removed).toContain("building:castle_wall");
  });

  test("a light change is cyclic additions and removals: the veil and clouds leave with the day", () => {
    const [day, night] = [real(12, "day"), real(12, "night")];
    const d = diffScenes(day, night);
    // the rays went (DECISIONS 2026-11-17, ruling 3); the night has no veil and no code pool (G8L-06)
    expect(d.removed).toEqual(["ambiance:veil", "cloudShadow:cloud_0", "cloudShadow:cloud_1"]);
    expect(d.added.filter((id) => id.startsWith("ambiance:"))).toEqual([]);
    expect(diffScenes(night, day).restaged).toEqual(d.restaged);
  });

  test("the same scenes give byte-identical output", () => {
    const [a, b] = [real(5), real(6)];
    expect(JSON.stringify(diffScenes(a, b))).toBe(JSON.stringify(diffScenes(real(5), real(6))));
  });
});
