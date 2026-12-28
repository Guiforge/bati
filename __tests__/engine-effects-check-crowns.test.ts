/** @jest-environment node */
// effects-check.ts checkBuildingEffects: a preset or a glow light a building names must exist, a crown's included,
// and a crown's error is named under its own index.
import { checkBuildingEffects } from "@/tools/engine/effects-check";

const presets = {
  "light.window": { kind: "glow" },
  "light.fire": { kind: "flame" },
  smoke: { kind: "smoke" },
};

describe("checkBuildingEffects", () => {
  test("a building whose presets and glow lights exist has no error", () => {
    expect(
      checkBuildingEffects({ effects: [{ use: "smoke" }], lights: [{ kind: "window" }] }, presets),
    ).toEqual([]);
  });

  test("a post, the preset's or the entry's own, is a sheet preset", () => {
    const torches = { flame: { kind: "particles", post: "smoke" }, stake: { kind: "sheet" } };
    const at = (post?: string) =>
      checkBuildingEffects(
        { effects: [{ use: "flame", ...(post && { post }) }], lights: [] },
        { ...presets, ...torches },
      ).map((e) => e.path);
    expect(at("stake")).toEqual([]);
    expect(at("nope")).toEqual(["building.effects.0.post"]);
    expect(at()).toEqual(["building.effects.0.post"]);
  });

  test("an unknown preset, and a light whose preset is not a glow, are named", () => {
    const errors = checkBuildingEffects(
      {
        effects: [{ use: "smoke" }, { use: "nope" }],
        lights: [{ kind: "fire" }, { kind: "none" }],
      },
      presets,
    );
    expect(errors.map((e) => e.path)).toEqual([
      "building.effects.1.use",
      "building.lights.0.kind",
      "building.lights.1.kind",
    ]);
  });

  test("a crown's errors carry the crown's own index", () => {
    const errors = checkBuildingEffects(
      {
        effects: [],
        lights: [],
        crowns: [
          { effects: [], lights: [] },
          { effects: [{ use: "ghost" }], lights: [{ kind: "none" }] },
        ],
      },
      presets,
    );
    expect(errors.map((e) => e.path)).toEqual([
      "building.crowns.1.effects.0.use",
      "building.crowns.1.lights.0.kind",
    ]);
  });

  test("when a preset file is unreadable there is nothing to check against", () => {
    expect(checkBuildingEffects({ effects: [{ use: "x" }], lights: [] }, null)).toEqual([]);
  });
});
