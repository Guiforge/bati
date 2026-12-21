/** @jest-environment node */
import { rawColors } from "@/constants/rawColors";
import * as content from "@/content/village/generated/index.node";
import { ambiance } from "@/src/engine/lighting/ambiance";
import { LAYERS } from "@/src/engine/scene/kinds";
import type { Scene } from "@/src/engine/scene/types";
import type { PngInput, Raster } from "@/tools/engine/png/draw";
import { pngFrames } from "@/tools/engine/png/index";

// Dawn and dusk are the day's light with another wash (PR5): the same view, no new layer, in both renderers.
const amb = content.mapAt(6).ambiances;
const colours = rawColors as Record<string, string>;
const SIZE = 200;
const BASE = 128;

describe("ambiance at dawn and dusk", () => {
  test("dawn and dusk keep the day's light and veil but wash with their own token", () => {
    const day = ambiance(amb, "day", "default", "day");
    const dawn = ambiance(amb, "day", "default", "dawn");
    const dusk = ambiance(amb, "day", "default", "dusk");
    expect(dawn).toEqual({ ...day, wash: { colour: "isoAubeLavis", opacity: 0.12 } });
    expect(dusk).toEqual({ ...day, wash: { colour: "isoSoirLavis", opacity: 0.2 } });
  });

  test("the day band and the night keep the washes they had", () => {
    expect(ambiance(amb, "day", "default", "day").wash).toEqual({
      colour: "isoJourLavis",
      opacity: 0.04,
    });
    expect(ambiance(amb, "day", "default", "day").wash?.colour).toBe("isoJourLavis");
    expect(ambiance(amb, "night", "default", "night").wash).toBeNull();
  });

  test("dawn is a salmon rose haze, dusk a dark burnt amber, both under the 0.22 cap (fire stays warmest)", () => {
    expect(colours.isoAubeLavis).toBe("#E8A18C");
    expect(colours.isoSoirLavis).toBe("#8A4A2A");
    for (const b of ["dawn", "dusk"] as const)
      expect(ambiance(amb, "day", "default", b).wash?.opacity).toBeLessThanOrEqual(0.22);
  });

  test("both washes are rawColors tokens, hex, and none is the day's", () => {
    const names = ["isoAubeLavis", "isoSoirLavis", "isoJourLavis"];
    for (const n of names) expect(colours[n]).toMatch(/^#[0-9A-F]{6}$/);
    expect(new Set(names.map((n) => colours[n])).size).toBe(3);
  });
});

const wash = (band: "day" | "dawn" | "dusk") => {
  const scene = {
    bounds: { x: 0, y: 0, w: SIZE, h: SIZE },
    layers: Object.fromEntries(LAYERS.map((l) => [l, []])),
  } as unknown as Scene;
  const input: PngInput = {
    light: "day",
    band,
    ground: [],
    floor: {
      area: { x: 0, y: 0, w: SIZE, h: SIZE },
      colour: `#${BASE.toString(16).repeat(3)}`,
    },
    scene,
  };
  const [r] = pngFrames(input, [0]) as [Raster];
  const i = (100 * r.w + 100) * 4;
  return Array.from(r.data.subarray(i, i + 3));
};
const over = (token: string, k: number) => {
  const raw = colours[token] ?? "";
  return [1, 3, 5].map((s) =>
    Math.round(Number.parseInt(raw.slice(s, s + 2), 16) * k + BASE * (1 - k)),
  );
};

describe("png draws the twilight wash", () => {
  test("the canvas centre is the base under the band's wash", () => {
    expect(wash("dusk")).toEqual(over("isoSoirLavis", 0.2));
    expect(wash("dawn")).toEqual(over("isoAubeLavis", 0.12));
    expect(wash("day")).toEqual(over("isoJourLavis", 0.04));
  });
});
