/** @jest-environment node */

import * as content from "@/content/village/generated/index.node";
import { ambiance } from "@/src/engine/lighting/ambiance";
import * as lights from "@/src/engine/lighting/lights";
import {
  CLOUDS,
  DOOR_GLOW,
  FIREFLY_DOT,
  isFirefly,
  LIGHT_TOKEN,
  MOMENT_LIGHT,
  NIGHT_POOL,
} from "@/src/engine/lighting/lights";
import { AMBIANCE_COSTS, KIND_COSTS, LIT_WINDOWS_COST } from "@/src/engine/scene/costs";

const amb = content.mapAt(12).ambiances;
const ground = amb.biomes.default.ground;

describe("ambiance", () => {
  // DECISIONS 2026-11-17, the style bible's §13 ruling 3: the light rays go, the view has no rays flag
  test("day reads the day tokens, lights out, cloud shadows on", () => {
    expect(ambiance(amb, "day", "default", "day")).toEqual({
      light: "day",
      ground,
      veil: amb.day.veil,
      vignette: { edge: amb.day.vignette, none: amb.day.vignetteNone },
      wash: { colour: amb.day.wash, opacity: amb.day.washOpacity },
      lightsBurn: amb.life.day.fireGlow,
      cloudShadows: true,
    });
    expect(ambiance(amb, "day", "default", "day").veil).toBe("isoJourVoile");
    expect(ambiance(amb, "day", "default", "day").lightsBurn).toBe(false);
  });

  test("night resolves the biome veil path and lights burn: its pools are baked, the view names none", () => {
    const world = amb.biomes.default.world.colours;
    expect(ambiance(amb, "night", "default", "night")).toEqual({
      light: "night",
      ground,
      veil: world.veil,
      vignette: { edge: world.veil, none: world.veilNone },
      wash: null,
      lightsBurn: amb.life.night.fireGlow,
      cloudShadows: false,
    });
    expect(ambiance(amb, "night", "default", "night").veil).toBe("isoNuitVignette");
    expect(ambiance(amb, "night", "default", "night").lightsBurn).toBe(true);
  });

  test("the day vignette, wash and night vignette are the literal tokens", () => {
    const day = ambiance(amb, "day", "default", "day");
    expect(day.vignette).toEqual({ edge: "isoJourVignette", none: "isoJourVignetteNul" });
    // the day wash is 0.04 since the golden look (LIGHT-KNOBS.md "day wash"), 0.14 before it
    expect(day.wash).toEqual({ colour: "isoJourLavis", opacity: 0.04 });
    const night = ambiance(amb, "night", "default", "night");
    // G8L-06: no veil over the night map, only a near-black edge
    expect(night.vignette).toEqual({ edge: "isoNuitVignette", none: "isoNuitVignetteNul" });
    expect(night.wash).toBeNull();
  });

  test("a light outside the allowed list throws", () => {
    expect(() => ambiance(amb, "dusk", "default", "day")).toThrow("unknown light: dusk");
  });

  test("a light that is allowed but is neither day nor night throws too", () => {
    const withDusk = { ...amb, allowed: ["night", "day", "dusk"] } as unknown as typeof amb;
    expect(() => ambiance(withDusk, "dusk", "default", "day")).toThrow("unknown light: dusk");
  });

  test("a night veil path that resolves to nothing throws and names the path", () => {
    const bad = { ...amb, night: { ...amb.night, veil: "biome:world.colours.nope" } };
    expect(() => ambiance(bad, "night", "default", "night")).toThrow("biome:world.colours.nope");
  });

  test("a plain token as the night veil passes through as is", () => {
    const plain = { ...amb, night: { ...amb.night, veil: "isoSomeVeil" } };
    expect(ambiance(plain, "night", "default", "night").veil).toBe("isoSomeVeil");
  });

  test("a missing biome throws", () => {
    expect(() => ambiance(amb, "day", "swamp", "day")).toThrow("unknown biome: swamp");
  });
});

describe("lights constants", () => {
  test("clouds are the legacy figures, the pool shape of G8L-15", () => {
    expect(CLOUDS).toEqual([
      { y: 0.36, rx: 300, ry: 120, offset: 0.15 },
      { y: 0.62, rx: 230, ry: 95, offset: 0.65 },
    ]);
    expect(NIGHT_POOL).toEqual({ margin: 0.7, front: 0.25, round: 3, wobble: 0.14, plateau: 0.1 });
  });

  test("the rays and their slant are gone (DECISIONS 2026-11-17, ruling 3)", () => {
    expect(Object.keys(lights).filter((k) => k.startsWith("RAYS"))).toEqual([]);
  });
});

describe("ambiance costs", () => {
  const row = (svgs: readonly ("pose" | "tile")[]) => ({
    hostViews: 1,
    animatedHosts: 0,
    fabricProps: 0,
    svgs,
    images: 0,
    paths: 0,
    groups: svgs.length,
  });

  test("a view each, pools and hearths with a pose-sized Svg, no rays row, lit windows cost nothing", () => {
    expect(AMBIANCE_COSTS).toStrictEqual({
      veil: row([]),
      pool: row(["pose"]),
      hearth: row(["pose"]),
    });
    // the body paints the windows: no view and no Svg
    expect(LIT_WINDOWS_COST).toEqual({ ...row([]), hostViews: 0 });
  });

  test("the kind registry costs stay as they were", () => {
    expect(KIND_COSTS.ambiance).toEqual(row([]));
    expect(KIND_COSTS.cloudShadow).toEqual(row(["pose"]));
  });
});

test("a light the content no longer allows throws", () => {
  const dayOnly = { ...amb, allowed: ["day"] } as unknown as typeof amb;
  expect(() => ambiance(dayOnly, "night", "default", "night")).toThrow("unknown light: night");
});

describe("night light constants and the firefly rule (R-31)", () => {
  test("a door glow, a firefly dot and the light token have their one value", () => {
    // G8L-19 (A6): a lantern at hand height beside the feet
    expect(DOOR_GLOW).toEqual({ size: 4, blur: 8, spread: 2, at: [5, -11] });
    // G8L-06: a speck, not the orange orbs the judges saw over the grove
    expect(FIREFLY_DOT).toEqual({ size: 3, blur: 4, spread: 1 });
    expect(MOMENT_LIGHT).toEqual({ size: 14, blur: 8, spread: 4 });
    expect(LIGHT_TOKEN).toBe("isoLueur");
  });

  test("an air actor with no art in this light is a firefly; art, or any other kind, is not", () => {
    const art = (id: string, light: "day" | "night") => id === "bird" && light === "night";
    const at = (kind: "air" | "trader" | "animal", configId: string) => ({ kind, configId });
    expect([
      isFirefly(at("air", "moth"), "night", art),
      isFirefly(at("air", "bird"), "night", art),
      isFirefly(at("air", "bird"), "day", art),
      isFirefly(at("trader", "moth"), "night", art),
      isFirefly(at("animal", "moth"), "night", art),
    ]).toEqual([true, false, true, false, false]);
  });
});
