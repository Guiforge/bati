/** @jest-environment node */
import assert from "node:assert/strict";
import * as content from "@/content/village/generated/index.node";
import places from "@/content/village/map/places.json";
import { project } from "@/src/engine/core/projection";
import { composeScene } from "@/src/engine/scene/compose";
import type { SceneInput } from "@/src/engine/scene/types";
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
    // a085f6efc: the forge drawn at 1.15 (1.25 before) brings both points toward its anchor
    expect(at("fx_sign_smoke_chimney_mythic_smoke_forge_0")).toEqual([148.319, 197.944]);
    expect(at("fx_g8l19c_tower_mythic_brazier_0")).toEqual([118.994, 153.526]);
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
  // Since the living-village lots every shipped building has effects, so the two cases are made on a copy of the
  // content: the forge with neither effects nor lights, and the forge with its lights alone.
  test("a building with no effects and no lights still carries an empty list; one with lights only, its light groups", () => {
    const forge = (keep: "none" | "lights") =>
      ({
        ...content,
        buildingOf: (id: string) => {
          const b = content.buildingOf(id as never);
          return id === "forge"
            ? { ...b, effects: [], lights: keep === "none" ? [] : b.lights }
            : b;
        },
      }) as unknown as typeof content;
    const at = (keep: "none" | "lights") =>
      Object.values(
        composeScene(villageInput(12, "night", null, "standard", 1), forge(keep), {}).layers,
      )
        .flat()
        .find((e) => e.id === "building:forge");
    expect(content.buildingOf("forge").lights.length).toBeGreaterThan(0);
    expect(at("none")?.traits.effects).toEqual([]);
    const lit = at("lights")?.traits.effects ?? [];
    expect(lit.length).toBeGreaterThan(0);
    expect(new Set(lit.map((c) => c.use.split(".")[0]))).toEqual(new Set(["light"]));
  });
});

// A building lit at night keeps a light at every later rank: rank to rank no building loses all its night lights
// (a light is a `light.*` effect candidate; the village at level 9, before the crowns, which carry their own).
describe("night lights across the ranks", () => {
  const UPGRADES = ["armory", "barn", "castle_wall", "fountain", "observatory", "watchtower"];
  // Nothing is painted there that could burn, and a light is never placed where the painting has none (checked on the
  // night images, village repair PR2): dragon_lair's grand stage (bones and a cave, no torch, flame or window) and
  // watchtower's solid stage (an open frame with one unlit lantern, no flame, no window). training_dummy's legendary
  // stage has one ember over a dummy's belt: it is painted lit, and too small to throw a light on the ground.
  const EXEMPT = ["dragon_lair@4", "watchtower@2", "training_dummy@7", "training_dummy@8"];
  const lights = (id: string, step: number) => {
    const rank = UPGRADES.includes(id) ? Math.min(step, 3) : step;
    const input = {
      ...villageInput(9, "night", null, "standard", 1),
      drawn: { [id]: rank },
    } as SceneInput;
    return composeScene(input, content, { bases: { [id]: step } })
      .layers.objects.find((e) => e.id === `building:${id}`)
      ?.traits.effects?.filter((c) => c.use.startsWith("light.")).length;
  };

  test("no building goes dark after it was lit, at any rank or base", () => {
    const dark = content.buildingIds.flatMap((id) => {
      let lit = false;
      return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((step) => {
        const n = lights(id, step);
        if (n === undefined) return [];
        const out = lit && n === 0 && !EXEMPT.includes(`${id}@${step}`) ? [`${id}@${step}`] : [];
        lit ||= n > 0;
        return out;
      });
    });
    expect(dark).toEqual([]);
  });
});

// A figure standing on one of the hall's own cells hid the yard torch behind its head at ranks 1 and 2: it read as on fire.
test("no standing cell of the heroes' hall has a torch's flame behind the figure", () => {
  const HALF = 6; // half a standing figure's width, map dp, and its height below
  const TALL = 27;
  const FLAME = 8;
  const hidden = [1, 2, 3, 4, 5].flatMap((rank) => {
    const input = {
      ...villageInput(9, "day", null, "standard", 1),
      drawn: { heroes_hall: rank },
    } as SceneInput;
    const hall = composeScene(input, content, {}).layers.objects.find(
      (e) => e.id === "building:heroes_hall",
    );
    const torches = (hall?.traits.effects ?? []).filter((c) => c.use.startsWith("torch"));
    expect(torches.length).toBeGreaterThan(0);
    return torches.flatMap(({ at: [x, y], use }) =>
      places.cells.heroes_hall.cells
        .filter(([gx = 0, gy = 0]) => {
          // a figure in front of the hall is past its footprint's south corner
          if (gx < 10 && gy < 7) return false;
          const [fx, fy] = project([gx + 0.5, gy + 0.5]);
          return Math.abs(fx - x) < HALF + FLAME / 2 && y > fy - TALL && y - FLAME < fy;
        })
        .map((cell) => `${use}@${rank} behind ${cell}`),
    );
  });
  expect(hidden).toEqual([]);
});
