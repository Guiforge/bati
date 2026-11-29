/** @jest-environment node */
import assert from "node:assert/strict";
import * as content from "@/content/village/generated/index.node";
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

describe("building effects in the scene", () => {
  // G8L-19c: the mythic forge's fire fields sit at its hearth sign and its tower; the sparks are parked since G8L-33
  // (vector presets wait for the end pass), the painted smoke and the tower's brazier stay
  test("level 12 night: the forge entity lists its hearth's smoke and its tower's fields at their points, and no sparks", () => {
    const forge = forgeAt("night");
    expect(forge.traits.effects?.filter((c) => c.use === "sparks")).toEqual([]);
    const at = (id: string) =>
      forge.traits.effects?.find((c) => c.id === `building:forge/${id}`)?.at;
    // the hearth's chimney and the tower's top, in map dp
    expect(at("fx_sign_smoke_chimney_mythic_smoke_forge_0")).toEqual([150.781, 191.157]);
    expect(at("fx_g8l19c_tower_mythic_brazier_0")).toEqual([118.906, 142.876]);
  });

  test("the scene gates a building's effects by its drawn base", () => {
    const input = villageInput(12, "night", null, "standard", 1);
    const at = (base: number) =>
      composeScene(input, content, { bases: { observatory: base } })
        .layers.objects.find((e) => e.id === "building:observatory")
        ?.traits.effects?.map((c) => c.id);
    // G8L-19: its lit windows, one light group, at every base by night; the star effects are parked (G8L-33)
    expect([at(0), at(7)]).toEqual([
      ["building:observatory/fx_lights_window"],
      ["building:observatory/fx_lights_window"],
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
          e.kind === "building" &&
          content.buildingOf(e.configId as never).effects.length === 0 &&
          // the monument has crowns only (G8L-48): its braziers and fire light come from them
          content.buildingOf(e.configId as never).crowns.length === 0,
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
