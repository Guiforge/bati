/** @jest-environment node */
import { buildingCeiling } from "@/constants/buildingLevels";
import { type BuildingCode, buildingDefinitions } from "@/db/schema";
import { TITLE_BLOCK } from "@/src/village/cameoAnchor";
import {
  appUi,
  buildingPanel,
  COMPACT_TITLE,
  svgPolys,
  titleBlockOf,
  WALK_SCRIM,
} from "@/tools/engine/png/app-ui";
import type { Raster } from "@/tools/engine/png/draw";
import { APP_SCREEN } from "@/tools/engine/png/resolve";

// the mock paints with the app's TTF files, glyph by glyph: a phone-wide canvas at one pixel per dp
jest.setTimeout(60_000);

const blank = (): Raster => {
  const w = APP_SCREEN.w;
  const h = 700;
  return { w, h, data: new Uint8Array(w * h * 4) };
};
const lit = (r: Raster, y0: number, y1: number) => {
  let n = 0;
  for (let y = y0; y < y1; y++)
    for (let x = 0; x < r.w; x++) if ((r.data[(y * r.w + x) * 4 + 3] ?? 0) > 0) n++;
  return n;
};

describe("svgPolys", () => {
  test("every command kind reads to polygons, curves flattened", () => {
    const polys = svgPolys(
      "M0 0H10V10H0Z m5 5 l5 0 h-5 v5 z M0 0C0 5 5 5 5 0S10 -5 10 0Q12 4 14 0T18 0A5 5 0 0 1 24 0z",
    );
    expect(polys.length).toBeGreaterThanOrEqual(2);
    const first = polys[0] ?? [];
    expect(first).toEqual(expect.arrayContaining([[10, 0]]));
    expect(polys.some((p) => p.length > 8)).toBe(true);
  });
});

describe("appUi", () => {
  test("the compact title is the sketch's 96 dp, the app's is TITLE_BLOCK", () => {
    expect([titleBlockOf(true), titleBlockOf(false)]).toEqual([COMPACT_TITLE, TITLE_BLOCK]);
    expect(WALK_SCRIM).toBe(80);
  });

  test("the bands under the map are drawn in every mode, the title only when asked", () => {
    const mapH = 500;
    const plain = blank();
    appUi(plain, 1, mapH, 5, false, null, false);
    expect(lit(plain, mapH - 140, mapH)).toBe(0);
    expect(lit(plain, mapH, mapH + 120)).toBeGreaterThan(0);

    const full = blank();
    appUi(full, 1, mapH, 5, false, { animal: "stag", stage: "adult" });
    expect(lit(full, mapH - 140, mapH)).toBeGreaterThan(0);

    const compact = blank();
    appUi(compact, 1, mapH, 12, true, { animal: "bear", stage: "legendary" });
    expect(lit(compact, mapH - 140, mapH)).toBeGreaterThan(0);

    const none = blank();
    appUi(none, 1, mapH, 1, false, null);
    for (const animal of ["boar", "ermine", "horse"])
      appUi(blank(), 1, mapH, 2, false, { animal, stage: "young" });
    const venerable = blank();
    appUi(venerable, 1, mapH, 3, false, { animal: "salmon", stage: "venerable" });
    expect(lit(venerable, mapH - 140, mapH)).toBeGreaterThan(0);

    const walk = blank();
    appUi(walk, 1, mapH, 5, false, null, true, true);
    // one folded line: less ink above the map than the full block
    expect(lit(walk, mapH - 140, mapH)).toBeGreaterThan(0);
    expect(lit(walk, mapH - 140, mapH)).toBeLessThan(lit(none, mapH - 140, mapH));
  });
});

describe("buildingPanel", () => {
  const codes = Object.keys(buildingDefinitions) as BuildingCode[];

  test("every building's panel paints a parchment sheet ending at the bottom edge, at rank 1, mid and top", () => {
    const bottom = 600;
    for (const code of codes) {
      const ceiling = buildingCeiling({ tier: buildingDefinitions[code].tier, code });
      for (const rank of new Set([1, Math.ceil(ceiling / 2), ceiling, ceiling + 3])) {
        const r = blank();
        buildingPanel(r, 1, bottom, { code, rank, level: 6 }, null);
        // the sheet is opaque from its top edge down to `bottom`
        expect(lit(r, bottom - 40, bottom)).toBe(40 * r.w);
        expect(lit(r, 0, 100)).toBe(0);
      }
    }
  });

  test("a painting is drawn at the top right, the stage names the legend line", () => {
    const image: Raster = {
      w: 8,
      h: 8,
      data: new Uint8Array(8 * 8 * 4).fill(255),
    };
    const without = blank();
    const withArt = blank();
    const sample = { code: "forge" as BuildingCode, rank: 2, level: 6 };
    buildingPanel(without, 1, 600, sample, null);
    buildingPanel(withArt, 1, 600, sample, { stage: "solid", image });
    expect(Buffer.compare(Buffer.from(without.data), Buffer.from(withArt.data))).not.toBe(0);
    const noImage = blank();
    buildingPanel(noImage, 1, 600, sample, { stage: "grand", image: null });
    expect(lit(noImage, 500, 600)).toBeGreaterThan(0);
  });
});
