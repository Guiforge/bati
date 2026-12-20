/** @jest-environment node */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { rawColors } from "@/constants/rawColors";
import { TITLE_BLOCK } from "@/src/village/cameoAnchor";
import { HAUTEUR_BANDEAU, HAUTEUR_BARRE } from "@/src/village/tabLayout";
import { decodePng } from "@/tools/engine/diff";
import { renderInstalled } from "@/tools/engine/png/index";
import { APP_SCREEN } from "@/tools/engine/png/resolve";
import { run } from "@/tools/engine/run";

// The title's level line and crest line sit straight on the bottom scrim (the name has its own opaque cartouche).
// `--ui scrims` draws the map, its band's wash and the scrim with no text: the text's contrast is read off those pixels.
jest.setTimeout(120_000);
const withRender = renderInstalled() ? test : test.skip;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "engine-png-twilight-title-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

const lum = (rgb: number[]) => {
  const [r = 0, g = 0, b = 0] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const hex = (raw: string) => [1, 3, 5].map((i) => Number.parseInt(raw.slice(i, i + 2), 16));
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** Worst contrast of `ink` over the rows of the level line and the crest line, at the 99th percentile of brightness. */
function worst(band: string, ink: string): number {
  const out = path.join(tmp, `${band}.png`);
  const r = run([
    "png",
    "--level",
    "6",
    "--light",
    "day",
    "--band",
    band,
    "--view",
    "app",
    "--ui",
    "scrims",
    "--out",
    out,
    "--json",
  ]);
  expect(r.code).toBe(0);
  const img = decodePng(fs.readFileSync(out));
  const px = img.w / APP_SCREEN.w;
  const mapH = img.h - (HAUTEUR_BANDEAU + HAUTEUR_BARRE + APP_SCREEN.insetBottom) * px;
  // the crest plate is 75 dp, then the two lines (17 + 6 each) and a chip row that may wrap under the name (28)
  const top = mapH / px - TITLE_BLOCK + 75 + 6;
  const lums: number[] = [];
  for (let y = Math.round(top * px); y < Math.round((top + 29 + 28) * px); y++)
    for (let x = 0; x < img.w; x++) {
      const i = (y * img.w + x) * 4;
      lums.push(lum([img.data[i] ?? 0, img.data[i + 1] ?? 0, img.data[i + 2] ?? 0]));
    }
  lums.sort((a, b) => a - b);
  return contrast(lum(hex(ink)), lums[Math.floor(lums.length * 0.99)] ?? 0);
}

describe("the title over the twilight washes", () => {
  withRender.each(["day", "dawn", "dusk"])(
    "%s: the level line and the crest line clear AA",
    (band) => {
      expect(worst(band, rawColors.textSecondary)).toBeGreaterThanOrEqual(4.5);
      expect(worst(band, rawColors.text)).toBeGreaterThanOrEqual(4.5);
    },
  );
});
