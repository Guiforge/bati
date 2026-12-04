/** @jest-environment node */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "@/content/village/generated/index.node";
import { maskOf } from "@/content/village/generated/masks";
import { composeScene } from "@/src/engine/scene/compose";
import { round3 } from "@/src/engine/scene/round";
import type {
  BuildingId,
  Content,
  Entity,
  QualityLevel,
  Scene,
  SceneInput,
} from "@/src/engine/scene/types";
import { allProduction } from "./fixtures/engine/production";

const maxed: SceneInput = JSON.parse(
  readFileSync(join(__dirname, "fixtures/engine/scene/every-building-max.json"), "utf8"),
);
const LEVELS = Array.from({ length: 12 }, (_, i) => i + 1);
const LIGHTS = ["day", "night"] as const;
const QUALITIES = ["rich", "standard", "lite"] as const;
const STAGES = ["rough", "solid", "grand", "legendary", "mythic"];
const earned = [
  { kind: "bossStatues", id: "b", count: 3, since: "2026-01-01" },
  { kind: "trophies", id: "t", count: 2, since: "2026-01-01" },
  { kind: "ages", id: "a", count: 3, since: "2026-01-01" },
  { kind: "rampartStones", id: "r", count: 3, since: "2026-01-01" },
  { kind: "seasonBanners", id: "s", count: 2, since: "2026-01-01" },
] as const;
const crest = { animal: "stag", stage: "adult" } as const;

// A hero at village level l: each building appears at its step, then every rank tracks the level.
const steps = content.mapAt(12).layout.steps as Record<string, number>;
const ranksAt = (level: number) =>
  Object.fromEntries(
    Object.keys(maxed.drawn).map((id) => [
      id,
      (steps[id] ?? 99) <= level ? Math.min(10, level) : 0,
    ]),
  ) as SceneInput["drawn"];
const inputAt = (level: number, over: Partial<SceneInput> = {}, v = {}): SceneInput => ({
  ...maxed,
  drawn: ranksAt(level),
  ...over,
  village: { ...maxed.village, villageLevel: level, buildings: ranksAt(level), ...v },
});
const standing: [string, (level: number) => SceneInput][] = [
  ["plain", (l) => inputAt(l)],
  ["vocation and crest", (l) => inputAt(l, {}, { vocation: "strength", crest, seed: 7 })],
  ["earned", (l) => inputAt(l, {}, { earned: [...earned], crest })],
  [
    "growth site",
    (l) => inputAt(l, { growth: { masked: [], sites: ["forge"], phase: "site", ready: [] } }),
  ],
];
// decor, camp and forest art all flagged production: true, the state the placement logic is built for
const CONTENTS: [string, Content][] = [
  ["the real content", content as Content],
  [
    "content with every decor, camp and forest art in production",
    allProduction(content as Content),
  ],
];
const all = (scene: Scene): Entity[] => Object.values(scene.layers).flat();
const stageOf = (e: Entity) => {
  const body = e.slot.find((p) => p.part === "body")?.visual ?? "";
  // e7d2cbf89: the campfire's crowns past mythic (great_fire_10 to 12) are a stage above it, never a fall
  return body.startsWith("great_fire_") ? STAGES.length : STAGES.indexOf(body);
};

describe("invariant 5, monotonic for a rising input", () => {
  const cases = standing
    .flatMap(([name, make]) =>
      LIGHTS.flatMap((light) => QUALITIES.map((quality) => [name, light, quality, make] as const)),
    )
    .flatMap((c) => CONTENTS.map(([label, data]) => [label, data, ...c] as const));

  const monotonic = (
    data: Content,
    light: "day" | "night",
    quality: QualityLevel,
    make: (level: number) => SceneInput,
  ) => {
    let before = all(composeScene({ ...make(1), light, quality }, data, { masks: maskOf }));
    for (const level of LEVELS.slice(1)) {
      const now = all(composeScene({ ...make(level), light, quality }, data, { masks: maskOf }));
      const ids = new Set(now.map((e) => e.id));
      // Inhabitants have daily ids: they are exempt here, and their count only grows instead.
      // A stream bridge piece gives way to a building that appears on its cell (af7e4aead: the high road stands on the
      // stream from level 8, one bridge piece fewer there)
      const arrived = now.filter(
        (e) => e.kind === "building" && !before.some((b) => b.id === e.id),
      );
      const under = (e: Entity, b: Entity) =>
        e.footprint.corner.every(
          (v, i) =>
            v >= (b.footprint.corner[i] ?? 0) &&
            v < (b.footprint.corner[i] ?? 0) + (b.footprint.size[i] ?? 0),
        );
      const lost = before
        .filter((e) => !e.cyclic && e.kind !== "inhabitant" && !ids.has(e.id))
        .filter((e) => !(e.kind === "bridge" && arrived.some((b) => under(e, b))))
        .map((e) => e.id);
      const crowd = (list: Entity[]) => list.filter((e) => e.kind === "inhabitant").length;
      // countByLevel is a ceiling since G8L-33 lever 1 (3a675ae95 on feat/village-engine, folded into f0be40279): the
      // owner found the village too dense, so at most one resting figure per building (3 of 4 at level 2, 8 of 12 at 12)
      expect(crowd(now)).toBeLessThanOrEqual(data.inhabitantsConfig().countByLevel[level - 1] ?? 0);
      expect(crowd(now)).toBeGreaterThan(0);
      expect(crowd(now)).toBeGreaterThanOrEqual(crowd(before));
      expect({ level, lost }).toEqual({ level, lost: [] });
      const stages = new Map(now.map((e) => [e.id, stageOf(e)]));
      const fell = before
        .filter((e) => e.kind === "building" && stageOf(e) >= 0)
        .filter((e) => (stages.get(e.id) ?? -1) < stageOf(e))
        .map((e) => e.id);
      expect({ level, fell }).toEqual({ level, fell: [] });
      before = now;
    }
    expect(before.filter((e) => e.kind === "building" && stageOf(e) >= 0).length).toBeGreaterThan(
      10,
    );
  };
  const day = cases.filter((c) => c[3] === "day");
  const night = cases.filter((c) => c[3] === "night");
  const title = "%s: %s, %s, %s: scene(l) non-cyclic ids are in scene(l + 1), stages never fall";

  test.each(day)(title, (_label, data, _name, light, quality, make) =>
    monotonic(data, light, quality, make),
  );
  // Night pools and hearths follow the lit buildings and leave while a rank rises: they need `cyclic`.
  test.each(night)(title, (_label, data, _name, light, quality, make) =>
    monotonic(data, light, quality, make),
  );

  test.each(CONTENTS.flatMap(([label, data]) => QUALITIES.map((q) => [label, data, q] as const)))(
    "a light change at a fixed level only adds or removes cyclic ids (%s, %s)",
    (_label, data, quality) => {
      for (const level of [6, 11, 12]) {
        const [day, night] = LIGHTS.map((light) =>
          all(composeScene({ ...inputAt(level), light, quality }, data)),
        );
        assert(day && night);
        const dayIds = new Set(day.map((e) => e.id));
        const nightIds = new Set(night.map((e) => e.id));
        const moved = [
          ...day.filter((e) => !nightIds.has(e.id)),
          ...night.filter((e) => !dayIds.has(e.id)),
        ];
        expect(moved.length).toBeGreaterThan(0);
        expect(moved.filter((e) => !e.cyclic).map((e) => e.id)).toEqual([]);
      }
    },
  );

  test.each(CONTENTS)(
    "cyclic marks only light, cloud, overlay, forest and decor entities, so the exemption cannot hide a building (%s)",
    (_label, data) => {
      const seen = new Set<string>();
      for (const level of LEVELS)
        for (const light of LIGHTS) {
          const kinds = all(composeScene({ ...inputAt(level), light, quality: "rich" }, data))
            .filter((e) => e.cyclic)
            .map((e) => e.kind);
          for (const k of kinds) seen.add(k);
          expect(
            [...new Set(kinds)].filter(
              (k) => !["ambiance", "cloudShadow", "forest", "decor", "overlay"].includes(k),
            ),
          ).toEqual([]);
        }
      // the run must really exercise cyclic marks, or the check is vacuous (G8L-93: the overlay is cyclic too; the forest
      // starts at 13 and no unparked prop ends, so neither shows through 12)
      expect(seen.has("ambiance") && seen.has("overlay")).toBe(true);
    },
  );

  test.each(LIGHTS)(
    "every ambiance and cloudShadows entity is cyclic by %s (clouds only on rich by day)",
    (light) => {
      for (const quality of QUALITIES) {
        const scene = composeScene({ ...inputAt(12), light, quality }, content);
        const list = [...scene.layers.ambiance, ...scene.layers.cloudShadows];
        // DECISIONS 2026-11-17 ruling 3: no rays, so a day non-rich scene holds the veil alone;
        // G8L-06: the night holds nothing, its palette and pools are baked
        const ids = list.map((e) => e.id);
        const day = light === "day";
        expect(ids).toEqual(
          !day
            ? []
            : quality === "rich"
              ? ["ambiance:veil", "cloudShadow:cloud_0", "cloudShadow:cloud_1"]
              : ["ambiance:veil"],
        );
        expect(list.filter((e) => e.cyclic !== true).map((e) => e.id)).toEqual([]);
        expect(scene.layers.cloudShadows.length > 0).toBe(light === "day" && quality === "rich");
      }
    },
  );
});

describe("invariant 1, byte-identical output", () => {
  test("the same input twice gives the same JSON, across inputs", () => {
    for (const level of [1, 6, 12])
      for (const light of LIGHTS) {
        const input = { ...inputAt(level, {}, { crest, vocation: "run" }), light };
        const a = JSON.stringify(composeScene(input, content));
        expect(a).toBe(JSON.stringify(composeScene(structuredClone(input), content)));
        expect(a.length).toBeGreaterThan(1000);
      }
  });
});

// DECISIONS 2026-11-17 ruling 3: the day rays entity left, so each day entry is one lower than before and each night entry is unchanged
// G8L-06: each night count lost its veil and its code pools, so each sits just under its day
const REAL_COUNTS = [
  // growth pieces: + 2, 6 and 10 tier 10-12 pieces at levels 10, 11 and 12
  // G8L-10c: the G8L-10/14 layout (moved hall, range, windmill, high road; pruned paths; reseated districts) moved them from
  // 185, 184, 199, 198, 222, 221, 230, 229, 244, 243, 265, 264, 278, 277, 283, 282, 294, 293, 296, 295, 305, 304, 313, 312, 333, 331, 331, 313, 5
  // G8L-18b: the portrait layout with G8L-11b's woods in stands moved them from
  // 184, 183, 200, 199, 224, 223, 230, 229, 244, 243, 265, 264, 279, 278, 286, 285, 297, 296, 299, 298, 308, 307, 316, 315, 336, 334, 334, 316, 5
  // G8L-21: its two market stalls (from 2 and 7), four lanterns and the monument (from 10) moved them from
  // 162, 161, 179, 178, 206, 205, 216, 215, 233, 232, 257, 256, 266, 265, 274, 273, 282, 281, 281, 280, 289, 288, 297, 296, 317, 315, 315, 297, 5
  // G8L-26: the final layout (moved buildings, decor, paths) moved them from
  // 162, 161, 180, 179, 207, 206, 217, 216, 234, 233, 258, 257, 268, 267, 276, 275, 284, 283, 288, 287, 296, 295, 304, 303, 324, 322, 322, 304, 5
  // G8L-33 and wave 18: the props, skirt pieces and districts are parked and the forest starts at 13; G8L-93: + the
  // rank plaques and medals of a map (a single portrait holds the building, its veil and nothing else)
  73, 72, 83, 82, 93, 92, 105, 104, 113, 112, 137, 136, 142, 141, 148, 147, 153, 152, 155, 154, 163,
  162, 169, 168, 189, 187, 187, 149, 3,
];

type Walked = { path: string; value: unknown };
const walk = (value: unknown, path: string, out: Walked[] = []): Walked[] => {
  out.push({ path, value });
  if (value !== null && typeof value === "object")
    for (const [k, v] of Object.entries(value)) walk(v, `${path}.${k}`, out);
  return out;
};
const inputsForRounding: SceneInput[] = [
  ...LEVELS.flatMap((l) => LIGHTS.map((light) => ({ ...inputAt(l), light }))),
  ...QUALITIES.map((quality) => ({
    ...inputAt(12, {}, { crest, vocation: "yoga", earned: [...earned] }),
    quality,
  })),
  { ...inputAt(12), mode: "still" },
  { ...inputAt(12), mode: { single: "forge" } },
];

describe("invariant 4 and the rounding rule, over every entity", () => {
  test.each(CONTENTS)(
    "every number is round3(n) and never -0, bounds and occupancy included, over %s",
    (_, c) => {
      for (const input of inputsForRounding) {
        const scene = composeScene(input, c);
        const bad = walk(scene, "scene").filter(
          ({ value }) =>
            typeof value === "number" &&
            !(Number.isFinite(value) && round3(value) === value && !Object.is(value, -0)),
        );
        expect(bad.map((b) => `${b.path}=${String(b.value)}`)).toEqual([]);
      }
    },
  );

  test.each(CONTENTS)(
    "no function and no non-plain object anywhere in a scene, over %s",
    (_, c) => {
      for (const input of inputsForRounding) {
        const scene = composeScene(input, c);
        const bad = walk(scene.layers, "layers")
          .concat(walk(scene.bounds, "bounds"))
          .filter(({ value }) => {
            if (typeof value === "function") return true;
            if (value === null || typeof value !== "object") return false;
            const proto = Object.getPrototypeOf(value);
            return !(Array.isArray(value) || proto === Object.prototype || proto === null);
          });
        expect(bad.map((b) => b.path)).toEqual([]);
      }
    },
  );

  test("with every decor, camp and forest art in production, a scene holds a whole map: over 50 entities, or the building and the veil for a single portrait", () => {
    for (const input of inputsForRounding)
      expect(all(composeScene(input, allProduction(content as Content))).length).toBeGreaterThan(
        // a single portrait is the building and the veil; every other mode is the whole map
        typeof input.mode === "object" ? 1 : 50,
      );
  });

  // the real content draws its painted decor, camp and forest since G8-04. Its exact sizes moved at every art lot (the
  // history above), so since 2026-12-04 the test holds their shape: a level never draws fewer than the one below, a night
  // never more than its day, rich >= standard >= lite, a still under the map, a single portrait its building and veil
  test("the real content's entity counts over the rounding inputs keep their shape", () => {
    const n = inputsForRounding.map((i) => all(composeScene(i, content)).length);
    expect(n).toHaveLength(REAL_COUNTS.length);
    const day = (l: number) => n[(l - 1) * 2] ?? 0;
    const night = (l: number) => n[(l - 1) * 2 + 1] ?? 0;
    expect(LEVELS.filter((l) => night(l) > day(l))).toEqual([]);
    expect(LEVELS.filter((l) => l > 1 && day(l) < day(l - 1))).toEqual([]);
    const [rich = 0, standard = 0, lite = 0, still = 0, single = 0] = n.slice(24);
    expect(rich).toBeGreaterThanOrEqual(standard);
    expect(standard).toBeGreaterThanOrEqual(lite);
    expect(still).toBeLessThan(day(12));
    expect(still).toBeGreaterThan(50);
    expect(single).toBe(REAL_COUNTS[REAL_COUNTS.length - 1]);
  });
});

describe("invariant 2, a bigger grid renumbers nothing", () => {
  const grow = (n: number): Content => {
    const l = content.mapAt(12).layout;
    const pad = <T>(rows: readonly (readonly T[])[], fill: T): T[][] => {
      const side = Array.from({ length: n }, () => fill);
      const blank = Array.from({ length: l.size + 2 * n }, () => fill);
      return [
        ...Array.from({ length: n }, () => [...blank]),
        ...rows.map((r) => [...side, ...r, ...side]),
        ...Array.from({ length: n }, () => [...blank]),
      ];
    };
    const layout = {
      ...l,
      origin: l.origin - n,
      size: l.size + 2 * n,
      ground: pad(l.ground, "grass"),
      levels: pad(l.levels as (number | null)[][], null),
    };
    return { ...content, mapAt: () => ({ ...content.mapAt(12), layout }) } as unknown as Content;
  };
  const bigger = grow(2);

  test("every id and its pose is unchanged, cyclic ones included, both lights, levels 1, 6 and 12", () => {
    for (const level of [1, 6, 12])
      for (const light of LIGHTS) {
        const input = { ...inputAt(level, {}, { crest, vocation: "ride" }), light };
        const keep = (c: Content) =>
          all(composeScene(input, c))
            .map((e) => ({ id: e.id, pose: e.pose }))
            .sort((a, b) => (a.id < b.id ? -1 : 1));
        const [small, large] = [keep(content), keep(bigger)];
        expect(small.length).toBeGreaterThan(20);
        expect(large).toEqual(small);
      }
  });
});

describe("modes", () => {
  const map = (light: "day" | "night" = "day") =>
    composeScene({ ...inputAt(12), light, quality: "rich" }, content);
  const ids = (s: Scene) => all(s).map((e) => e.id);

  test("still is map minus the cloud shadows and the rank plaques, which a map alone carries (G8L-93)", () => {
    const m = map("day");
    const still = composeScene({ ...inputAt(12), quality: "rich", mode: "still" }, content);
    expect(m.layers.cloudShadows.length).toBeGreaterThan(0);
    expect(still.layers.cloudShadows).toEqual([]);
    expect(ids(m).filter((id) => id.endsWith("/plaque")).length).toBeGreaterThan(0);
    expect(ids(still)).toEqual(
      ids(m).filter((id) => !id.startsWith("cloudShadow:") && !id.endsWith("/plaque")),
    );
    expect(still.bounds).toEqual(m.bounds);
  });

  test("single on forge has no ambiance at night: its pool is in its skirt (G8L-06)", () => {
    const s = composeScene(
      { ...inputAt(12), light: "night", quality: "rich", mode: { single: "forge" } },
      content,
    );
    expect(s.layers.ambiance).toEqual([]);
    expect(s.layers.ground.filter((e) => e.kind === "skirt").map((e) => e.owner)).toEqual([
      "building:forge",
    ]);
  });

  describe.each(LIGHTS)("single on forge (%s)", (light) => {
    const single = () =>
      composeScene({ ...inputAt(12), light, quality: "rich", mode: { single: "forge" } }, content);
    const mine = (e: Entity) =>
      e.id === "building:forge" ||
      e.owner === "building:forge" ||
      e.onTop === "building:forge" ||
      e.id === "ambiance:veil";

    test("holds the building, what it owns or carries, and the day's veil", () => {
      const list = all(single());
      expect(list.filter((e) => !mine(e)).map((e) => e.id)).toEqual([]);
      expect(list.map((e) => e.id)).toContain("building:forge");
      expect(list.map((e) => e.id).includes("ambiance:veil")).toBe(light === "day");
      expect(single().layers.cloudShadows).toEqual([]);
    });

    test("bounds are the building pose, occupancy stays the island's", () => {
      const s = single();
      const forge = map(light).layers.objects.find((e) => e.id === "building:forge");
      assert(forge);
      expect(s.bounds).toEqual(forge.pose);
      expect(s.occupancy).toEqual(map(light).occupancy);
    });
  });

  test("a single on a building that is not drawn keeps the island bounds", () => {
    const input = inputAt(1);
    const m = composeScene(input, content);
    const missing = Object.keys(content.buildings).find(
      (id) => !m.layers.objects.some((e) => e.id === `building:${id}`),
    );
    assert(missing);
    const s = composeScene({ ...input, mode: { single: missing as BuildingId } }, content);
    expect(s.bounds).toEqual(m.bounds);
    expect(s.layers.objects.filter((e) => e.kind === "building")).toEqual([]);
  });
});
