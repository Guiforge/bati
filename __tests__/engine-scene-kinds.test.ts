/** @jest-environment node */

import { buildings, effectsConfig } from "@/content/village/generated/index.node";
import type { EffectsContent } from "@/content/village/generated/types";
import { EFFECT_KINDS } from "@/src/engine/effects/registry";
import { buildOccupancy } from "@/src/engine/nav/occupancy";
import {
  NIGHT_FIGURE_BRIGHTNESS,
  NIGHT_FLAG_BRIGHTNESS,
  NIGHT_REST_BRIGHTNESS,
  nightBrightness,
} from "@/src/engine/scene/art";
import {
  CONTACT_COST,
  EFFECT_RENDER_COSTS,
  effectCost,
  KIND_COSTS,
  type RenderCost,
  SLOT_PART_COSTS,
} from "@/src/engine/scene/costs";
import { KINDS, kindDef, LAYERS, MIN_HIT_DP, SLOT_PARTS } from "@/src/engine/scene/kinds";
import type { Entity, Scene, SceneInput } from "@/src/engine/scene/types";

const ROWS = [
  ["world", "world", "static", "none"],
  ["ground", "ground", "static", "none"],
  ["forest", "paintedForest", "static", "none"],
  ["ambiance", "ambiance", "static", "none"],
  ["building", "objects", "static", "cross", "list", 48],
  ["wall", "objects", "static", "cross", "list", 48],
  ["decor", "objects", "static", "stop"],
  ["water", "objects", "static", "cross"],
  ["bridge", "objects", "static", "none"],
  ["statue", "objects", "static", "cross", "control", 48],
  ["prop", "objects", "static", "stop"],
  ["inhabitant", "objects", "perSegment", "none", "decorative", 48],
  ["trader", "objects", "perSegment", "none", "decorative", 48],
  ["animal", "objects", "fixedSlot", "none", "decorative", 48],
  ["trophy", "objects", "static", "cross", "list", 48, true],
  ["monument", "objects", "static", "cross", "list", 48, true],
  ["air", "air", "static", "none"],
  ["cloudShadow", "cloudShadows", "static", "none"],
  ["overlay", "overlay", "static", "none"],
  ["field", "ground", "static", "none"],
  ["hedge", "objects", "static", "none"],
  ["road", "ground", "static", "none"],
  ["skirt", "ground", "static", "none"],
  ["skirtPiece", "objects", "static", "none"],
  ["terrain", "world", "static", "none"],
] as const;

const entries = () => Object.entries(KINDS);

test("MIN_HIT_DP, LAYERS and SLOT_PARTS lists", () => {
  expect(MIN_HIT_DP).toBe(48);
  expect([...LAYERS]).toEqual([
    "world",
    "ground",
    "paintedForest",
    "ambiance",
    "objects",
    "air",
    "cloudShadows",
    "overlay",
  ]);
  expect([...SLOT_PARTS]).toEqual([
    "behind",
    "shadowSocle",
    "body",
    "seasonDecor",
    "underParts",
    "parts",
    "site",
    "effects",
    "front",
    "ui",
  ]);
});

test("KINDS lists the 25 kinds in order", () => {
  expect(Object.keys(KINDS)).toEqual(ROWS.map((r) => r[0]));
});

test.each(ROWS.map((r, i) => [r[0], i, r] as const))("KINDS.%s row %i", (kind, i, r) => {
  const [, layer, rankRule, blocks, a11yDoor, minHitDp, reserved] = r as readonly [
    string,
    string,
    string,
    string,
    string?,
    number?,
    true?,
  ];
  const expected: Record<string, unknown> = { layer, kindOrder: i, rankRule, blocks };
  if (a11yDoor) expected.a11yDoor = a11yDoor;
  if (minHitDp) expected.minHitDp = minHitDp;
  if (reserved) expected.reserved = true;
  expect((KINDS as Record<string, unknown>)[kind]).toStrictEqual(expected);
});

test("kindOrder is unique and equals the index", () => {
  expect(entries()).toHaveLength(25);
  expect(entries().map(([, d]) => d.kindOrder)).toEqual(entries().map((_, i) => i));
});

test("every layer has at least one kind", () => {
  expect([...new Set(entries().map(([, d]) => d.layer))].sort()).toEqual([...LAYERS].sort());
});

test("only objects-layer kinds have a non-static rankRule or blocks other than none", () => {
  const odd = entries()
    .filter(([, d]) => d.rankRule !== "static" || d.blocks !== "none")
    .map(([, d]) => d.layer);
  expect(odd.length).toBeGreaterThan(0);
  expect(odd.every((l) => l === "objects")).toBe(true);
});

test("a11yDoor kinds have minHitDp >= MIN_HIT_DP, the others none", () => {
  const withDoor = entries().filter(([, d]) => d.a11yDoor);
  expect(withDoor.map(([k]) => k)).toEqual([
    "building",
    "wall",
    "statue",
    "inhabitant",
    "trader",
    "animal",
    "trophy",
    "monument",
  ]);
  for (const [, d] of withDoor) expect(d.minHitDp ?? 0).toBeGreaterThanOrEqual(MIN_HIT_DP);
  for (const [, d] of entries().filter(([, d]) => !d.a11yDoor)) expect(d.minHitDp).toBeUndefined();
});

test("trophy and monument are the only reserved kinds", () => {
  expect(
    entries()
      .filter(([, d]) => d.reserved)
      .map(([k]) => k),
  ).toEqual(["trophy", "monument"]);
});

test("kindDef returns the row and throws on an unknown kind", () => {
  expect(kindDef("statue")).toEqual({
    layer: "objects",
    kindOrder: 9,
    rankRule: "static",
    blocks: "cross",
    a11yDoor: "control",
    minHitDp: 48,
  });
  expect(() => kindDef("nope")).toThrow("unknown entity kind: nope");
});

test("a literal Entity and Scene agree with the kind registry", () => {
  const entity: Entity = {
    id: "building:forge",
    kind: "building",
    layer: "objects",
    footprint: { corner: [1, 2], size: [2, 2] },
    slot: [{ part: "body", visual: "v" }],
    rankRule: "static",
    blocks: "cross",
    pose: { x: 0, y: 0, w: 10, h: 10 },
    configId: "forge",
    traits: { a11yDoor: "list", minHitDp: 48 },
  };
  const layers = Object.fromEntries(
    LAYERS.map((l) => [l, [] as Entity[]]),
  ) as unknown as Scene["layers"];
  const scene: Scene = {
    layers: { ...layers, objects: [entity] },
    occupancy: buildOccupancy([0, 0], [4, 4], [entity]),
    bounds: entity.pose,
  };
  expect(scene.layers.objects[0]?.layer).toBe(KINDS[entity.kind].layer);
  expect(entity.rankRule).toBe(kindDef(entity.kind).rankRule);
  expect(entity.blocks).toBe(kindDef(entity.kind).blocks);
  expect(Array.from(scene.occupancy.data)).toEqual([
    0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 2, 0, 0, 2, 2, 0,
  ]);
});

test("a literal SceneInput carries its mode and quality", () => {
  const input: SceneInput = {
    village: {
      schemaVersion: 1,
      villageLevel: 1,
      buildings: Object.fromEntries(
        Object.keys(buildings).map((k) => [k, 0]),
      ) as SceneInput["village"]["buildings"],
      crest: null,
      vocation: null,
      seed: 7,
      earned: [],
      residents: [],
    },
    drawn: {} as SceneInput["drawn"],
    growth: null,
    light: "day",
    band: "day",
    season: null,
    event: null,
    biome: "plain",
    layers: { paintedGround: true, paintedForest: true, paintedDecor: false },
    mode: "map",
    quality: "standard",
    day: 0,
    partyGathering: false,
  };
  expect(input.mode).toBe("map");
  expect(input.quality).toBe("standard");
  expect(Object.values(input.village.buildings).every((n) => n === 0)).toBe(true);
});

const tables: [string, Record<string, RenderCost>][] = [
  ["KIND_COSTS", KIND_COSTS],
  ["SLOT_PART_COSTS", SLOT_PART_COSTS],
  ["EFFECT_RENDER_COSTS", EFFECT_RENDER_COSTS],
];
const cost = (
  hostViews = 1,
  animatedHosts = 0,
  svgs: RenderCost["svgs"] = [],
  images = 0,
): RenderCost => ({
  hostViews,
  animatedHosts,
  fabricProps: 0,
  svgs,
  images,
  paths: 0,
  groups: svgs.length,
});

test("cost tables have exactly the keys of their registries", () => {
  expect(Object.keys(KIND_COSTS).sort()).toEqual(Object.keys(KINDS).sort());
  expect(Object.keys(SLOT_PART_COSTS).sort()).toEqual([...SLOT_PARTS].sort());
  expect(Object.keys(EFFECT_RENDER_COSTS).sort()).toEqual([...EFFECT_KINDS].sort());
});

test("exact cost rows", () => {
  expect(KIND_COSTS.building).toStrictEqual(cost());
  expect(KIND_COSTS.inhabitant).toStrictEqual(cost(1, 1));
  expect(KIND_COSTS.cloudShadow).toStrictEqual(cost(1, 0, ["pose"]));
  expect(KIND_COSTS.world).toStrictEqual(cost(0));
  expect(SLOT_PART_COSTS.body).toStrictEqual(cost(0, 0, [], 1));
  expect(SLOT_PART_COSTS.shadowSocle).toStrictEqual(cost(0, 0, [], 1));
  expect(SLOT_PART_COSTS.effects).toStrictEqual(cost(0));
  expect(EFFECT_RENDER_COSTS.sheet).toStrictEqual(cost(1, 1, [], 1));
  expect(EFFECT_RENDER_COSTS.magic).toStrictEqual(cost(2, 2, ["pose"]));
});

test.each(tables)(
  "%s: non-negative integers, animated <= hosts and images, no fabric props",
  (_n, table) => {
    const rows = Object.values(table);
    expect(rows.length).toBeGreaterThan(0);
    for (const c of rows) {
      for (const n of [c.hostViews, c.animatedHosts, c.fabricProps, c.images]) {
        expect(Number.isInteger(n) && n >= 0).toBe(true);
      }
      // a07f508cb: an animated host is a View or an Image (the air actor's sheet image slides to its wing beat)
      expect(c.animatedHosts).toBeLessThanOrEqual(c.hostViews + c.images);
      expect(c.fabricProps).toBe(0);
    }
  },
);

// G8L-28: a seat as BuildingEffects mounts it (kinds/Effects.tsx), what budget() sums and the render audit checks
test("effectCost counts a seat as the app mounts it", () => {
  const fx = effectsConfig() as Record<string, EffectsContent>;
  const at = { kind: "particles" as const, count: 2 };
  // a torch: the flame's clip, the sliding host and the sheet image, and its post's painting
  expect(effectCost({ ...at, count: 1 }, fx["torch.post"], "night", true)).toStrictEqual(
    cost(2, 1, [], 2),
  );
  // painted smoke: the layer host and a clip View and image per puff; unpainted, soft discs
  expect(effectCost(at, fx["smoke.small"], "day", true)).toStrictEqual(cost(3, 1, [], 2));
  expect(effectCost(at, fx["smoke.small"], "day", false)).toStrictEqual(cost(3, 1));
  // a light group: its host and a glow per point; a glow of no known light draws nothing
  const points = [[0, 0] as const, [1, 1] as const];
  expect(effectCost({ kind: "glow", points }, fx["light.fire"], "night", false)).toStrictEqual(
    cost(3, 1),
  );
  // a window holds still: its host is a plain View
  expect(effectCost({ kind: "glow", points }, fx["light.window"], "night", false)).toStrictEqual(
    cost(3, 0),
  );
  expect(
    effectCost({ kind: "glow", points }, { kind: "glow", family: "fire" }, "night", false),
  ).toStrictEqual(cost(0));
  // a rig: its own View and the `count` views, `hosts` animated, `images` images resolve gave it
  expect(
    effectCost({ kind: "rig", count: 5, hosts: 2, images: 3 }, undefined, "day", false),
  ).toStrictEqual(cost(6, 2, [], 3));
  // any other kind is its row
  expect(effectCost({ kind: "sway" }, undefined, "day", false)).toBe(EFFECT_RENDER_COSTS.sway);
});

// R-24: a rest figure's contact shadow is one View per traits.contact (a pair draws one); an animal always draws its shadow beside its host, as a trader does, outside the wrapper that clips its sheet.
test("a contact shadow costs one host view, an animal three (host, shadow, sheet clip) with its two animated hosts and image", () => {
  expect(KIND_COSTS.inhabitant).toStrictEqual(cost(1, 1));
  expect(CONTACT_COST).toStrictEqual(cost(1));
  expect(KIND_COSTS.animal).toStrictEqual(cost(3, 2, [], 1));
});

test("a red standard dims by night, a figure keeps its own factor, anything else is untouched", () => {
  const e = (kind: string, configId: string) => ({ kind, configId }) as unknown as Entity;
  expect(nightBrightness(e("decor", "etendard_1"), "night")).toBe(NIGHT_FLAG_BRIGHTNESS);
  expect(nightBrightness(e("decor", "etendard_1"), "day")).toBe(1);
  expect(nightBrightness(e("decor", "etendard_or_1"), "night")).toBe(1);
  expect(nightBrightness(e("trader", "smith"), "night")).toBe(NIGHT_FIGURE_BRIGHTNESS);
  // the push-ups, painted in lighter colours than the walkers, glowed orange and red at the walkers' factor
  const figure = (visual: string) =>
    ({ ...e("inhabitant", "smith"), slot: [{ part: "body", visual }] }) as unknown as Entity;
  expect(nightBrightness(figure("smith.pushups"), "night")).toBe(NIGHT_REST_BRIGHTNESS);
  expect(nightBrightness(figure("smith.idle"), "night")).toBe(NIGHT_FIGURE_BRIGHTNESS);
  expect(nightBrightness(figure("smith.pushups"), "day")).toBe(1);
});
