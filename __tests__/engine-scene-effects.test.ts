/** @jest-environment node */
import assert from "node:assert/strict";
import * as content from "@/content/village/generated/index.node";
import { ART_CELL_PX, CELL_DP } from "@/src/engine/core/projection";
import { composeScene } from "@/src/engine/scene/compose";
import { villageInput } from "@/tools/engine/scene-cmd";

const forgeAt = (light: "night" | "day") => {
  const scene = composeScene(villageInput(12, light, null, "standard", 1), content, {});
  const forge = Object.values(scene.layers)
    .flat()
    .find((e) => e.id === "building:forge");
  assert(forge);
  return forge;
};

const r3 = (n: number) => Math.round(n * 1e3) / 1e3;

describe("building effects in the scene", () => {
  // G8L-19c: the mythic forge's sparks are a fire field of two layer hosts at its hearth sign (still 338, 808, light0's point
  // before), and one at the tower's top; one signal candidate before
  test("level 12 night: the forge entity lists its hearth's and its tower's sparks fields at their points", () => {
    const forge = forgeAt("night");
    const kf = (content.buildingOf("forge").scale * CELL_DP) / ART_CELL_PX;
    const field = (id: string, x: number, y: number, count: number) => ({
      id: `building:forge/${id}`,
      use: "sparks",
      kind: "particles",
      family: "fire",
      at: [r3(forge.pose.x + x * kf), r3(forge.pose.y + y * kf)],
      count,
    });
    expect(forge.traits.effects?.filter((c) => c.use === "sparks")).toEqual([
      field("fx_sign_sparks_mythic_sparks_0", 338, 808, 3),
      field("fx_sign_sparks_mythic_sparks_1", 338, 808, 3),
      field("fx_g8l19c_tower_sparks_mythic_sparks_0", 441, 190, 1),
      field("fx_g8l19c_tower_sparks_mythic_sparks_1", 441, 190, 1),
    ]);
  });

  test("the scene gates a building's effects by its drawn base", () => {
    const input = villageInput(12, "night", null, "standard", 1);
    const at = (base: number) =>
      composeScene(input, content, { bases: { observatory: base } })
        .layers.objects.find((e) => e.id === "building:observatory")
        ?.traits.effects?.map((c) => c.id);
    // G8L-19: and its lit windows, one light group, at every base by night
    expect([at(0), at(7)]).toEqual([
      ["building:observatory/fx_effect_grand_star_0", "building:observatory/fx_lights_window"],
      ["building:observatory/fx_effect_legendary_star_0", "building:observatory/fx_lights_window"],
    ]);
  });

  // G8L-19: a building's night lights are candidates too (one light group per kind), so "no effects" means no effect entry
  // and no light
  test("a building with no effects and no lights still carries an empty list; one with lights only, its light groups", () => {
    const scene = composeScene(villageInput(12, "night", null, "standard", 1), content, {});
    const plain = Object.values(scene.layers)
      .flat()
      .filter(
        (e) =>
          e.kind === "building" && content.buildingOf(e.configId as never).effects.length === 0,
      );
    const unlit = plain.filter((e) => content.buildingOf(e.configId as never).lights.length === 0);
    expect(unlit.length).toBeGreaterThan(0);
    for (const e of unlit) expect(e.traits.effects).toEqual([]);
    // a lit one carries its light groups by night, nothing else (none while its lights wait for a later rank)
    const lit = plain.filter((e) => !unlit.includes(e) && (e.traits.effects?.length ?? 0) > 0);
    expect(lit.length).toBeGreaterThan(0);
    for (const e of lit)
      expect(new Set(e.traits.effects?.map((c) => c.use.split(".")[0]))).toEqual(
        new Set(["light"]),
      );
  });
});
