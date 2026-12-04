/** @jest-environment node */
// LM: the campfire's lights follow the hero's flame tier (resolveEffects), and nothing else reads the flame.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "@/content/village/generated/index.node";
import { HIGH_FLAME, resolveEffects } from "@/src/engine/effects/resolve";
import { buildingEntities } from "@/src/engine/scene/buildings";
import type { Entity, SceneInput } from "@/src/engine/scene/types";

const camp = content.buildingOf("campfire");
const entity = { configId: "campfire", pose: { x: 0, y: 0, w: 1, h: 1 } } as unknown as Entity;
/** The light kinds a campfire shows at `rank` by night when the flame is `flame`. */
const kinds = (rank: number, flame?: number) =>
  resolveEffects(
    entity,
    camp,
    { rank, base: 0, ...(flame !== undefined && { flame }) },
    content.effectsConfig(),
    "night",
  )
    .filter((c) => c.id.includes("fx_lights_") && !/pool|blaze/.test(c.use)) // the baked ones never move
    .map((c) => c.use);

describe("the campfire's lights follow the flame", () => {
  test.each([1, 3, 5, 7, 9])("rank %i: a low warm glow at tier 0, never no light", (rank) => {
    expect(kinds(rank, 0)).toEqual(["light.window"]);
  });

  test.each([1, 2])("tier %i is the fire as authored", (flame) => {
    for (const rank of [1, 3, 5, 7, 9]) expect(kinds(rank, flame)).toEqual(kinds(rank));
    expect(kinds(3, flame)).toEqual(["light.fire"]);
  });

  test.each([3, 4, 5])("tier %i adds the hearth's light over the fire", (flame) => {
    expect(flame).toBeGreaterThanOrEqual(HIGH_FLAME);
    for (const rank of [1, 3, 5, 7, 9])
      expect(kinds(rank, flame)).toEqual(["light.fire", "light.hearth"]);
  });

  test("no flame given: the lights stand as authored", () => {
    expect(kinds(3)).toEqual(["light.fire"]);
  });

  test("only the fire lights carry a flame rule; the baked pool and blaze never do", () => {
    const all = [...camp.lights, ...(camp.crowns ?? []).flatMap((c) => c.lights)];
    for (const l of all) expect(Boolean(l.flame)).toBe(l.kind === "fire");
  });
});

// every hearth source of a stage: its `light.hearth` effects and the hearth light a flame rule adds
const run = (def: typeof camp, rank: number, flame: number) =>
  resolveEffects(entity, def, { rank, base: 0, flame }, content.effectsConfig(), "night");
const hearthEffects = (l: ReturnType<typeof run>) =>
  l.filter((c) => c.use === "light.hearth" && !c.id.includes("fx_lights_")).length;
const addedHearthPoints = (l: ReturnType<typeof run>) =>
  l.find((c) => c.id.endsWith("fx_lights_hearth"))?.points?.length ?? 0;
const crownDefs = (camp.crowns ?? []).map((c) => ({
  ...camp,
  lights: c.lights,
  effects: c.effects,
}));
const stages = [
  ...[1, 3, 5, 7, 9].map((rank) => ({ def: camp, rank })),
  ...crownDefs.map((def) => ({ def, rank: 9 })),
];

describe("the hearth's light is never stacked by the flame", () => {
  test.each([3, 4, 5])(
    "tier %i adds one hearth point per stage, the authored hearth effects stay",
    (flame) => {
      for (const { def, rank } of stages) {
        expect(addedHearthPoints(run(def, rank, flame))).toBe(1);
        expect(hearthEffects(run(def, rank, flame))).toBe(hearthEffects(run(def, rank, 1)));
      }
    },
  );

  test.each([0, 1, 2])("tier %i adds none", (flame) => {
    for (const { def, rank } of stages) expect(addedHearthPoints(run(def, rank, flame))).toBe(0);
  });

  test("tier 0 has no hearth at all, a low fire has no wide light on the paving", () => {
    for (const { def, rank } of stages) {
      const l = run(def, rank, 0);
      expect(hearthEffects(l)).toBe(0);
      expect(addedHearthPoints(l)).toBe(0);
    }
  });

  test("tier 1 keeps every authored hearth effect", () => {
    for (const { def, rank } of stages) expect(hearthEffects(run(def, rank, 1))).toBeGreaterThan(0);
  });
});

describe("the tier-0 glow is firelight", () => {
  test("it lies under the painted flames, like the fire's own light", () => {
    for (const { def, rank } of stages) {
      const l = run(def, rank, 0).map((c) => c.id);
      const glow = l.findIndex((id) => id.endsWith("fx_lights_window"));
      expect(glow).toBeGreaterThanOrEqual(0);
      // everything drawn before the glow is a light: no painted effect is under it
      expect(l.slice(0, glow).every((id) => id.includes("fx_lights_"))).toBe(true);
    }
  });
});

describe("nothing else reads the flame", () => {
  test("no other building's lights carry a flame rule", () => {
    for (const id of content.buildingIds) {
      if (id === "campfire") continue;
      const b = content.buildingOf(id);
      const all = [...b.lights, ...(b.crowns ?? []).flatMap((c) => c.lights)];
      expect(all.filter((l) => l.flame)).toEqual([]);
    }
  });

  test("another building's candidates are the same whatever the flame", () => {
    const e = { configId: "forge", pose: { x: 0, y: 0, w: 1, h: 1 } } as unknown as Entity;
    const forge = content.buildingOf("forge");
    const at = (flame?: number) =>
      resolveEffects(
        e,
        forge,
        { rank: 9, base: 1, ...(flame !== undefined && { flame }) },
        content.effectsConfig(),
        "night",
      );
    expect(at(0)).toEqual(at(5));
    expect(at(0)).toEqual(at());
  });
});

describe("the scene hands the flame to the campfire", () => {
  const input: SceneInput = JSON.parse(
    readFileSync(join(__dirname, "fixtures/engine/scene/level-6.json"), "utf8"),
  );
  const lights = (flame?: number) =>
    buildingEntities(
      { ...input, light: "night", ...(flame !== undefined && { flame }) },
      content as never,
      {},
    )
      .filter((e) => e.configId === "campfire")
      .flatMap((e) => e.traits?.effects ?? [])
      .filter((c) => c.id.includes("fx_lights_"))
      .map((c) => c.use);

  test("SceneInput.flame reaches the lights", () => {
    expect(lights(0)).toContain("light.window");
    expect(lights(0)).not.toContain("light.fire");
    expect(lights(3)).toContain("light.hearth");
    expect(lights()).toEqual(lights(1));
  });
});
