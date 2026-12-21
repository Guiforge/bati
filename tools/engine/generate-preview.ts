// The loading preview (SPEC.md, Village loading): each village level's map in each light, drawn once by the engine's own
// png renderer as the app opens it, cut down to PREVIEW_SCALE and stored as a small lossy webp. The app blurs it
// under the real map while that decodes, so a few KB of colour is all it needs. Served by content/village/generated/preview.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { formatWithBiome, ROOT } from "./format";
import { GENERATED_HEADER } from "./generate";
import { previewRaster } from "./run";

export const PREVIEW_DIR = "content/village/generated/preview";
/** 412 dp wide at 0.15 is 62 px: the app upscales it with a blur, detail would be wasted. */
export const PREVIEW_SCALE = 0.15;
export const PREVIEW_QUALITY = 60;
const LIGHTS = ["day", "night"] as const;

export type Preview = { name: string; hash: string; bytes: Buffer };

/** The pictures `jobs` name, drawn and encoded at `quality` (one codec child for all). */
function bakeRasters(
  jobs: readonly { name: string; level: number; light: "day" | "night"; scale: number }[],
  quality: number,
  overlays = true,
): Preview[] {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bati-preview-"));
  try {
    for (const { name, level, light, scale } of jobs) {
      const r = previewRaster(level, light, scale, overlays);
      const head = Buffer.alloc(8);
      head.writeUInt32BE(r.w, 0);
      head.writeUInt32BE(r.h, 4);
      fs.writeFileSync(path.join(tmp, `${name}.rgba`), Buffer.concat([head, r.data]));
    }
    execFileSync(
      process.execPath,
      [
        path.join(ROOT, "tools/render/codec.mjs"),
        "webp-lossy",
        String(quality),
        tmp,
        ...jobs.map((j) => path.join(tmp, `${j.name}.rgba`)),
      ],
      { maxBuffer: 1 << 30 },
    );
    return jobs.map(({ name }) => {
      const bytes = fs.readFileSync(path.join(tmp, `${name}.webp`));
      return { name, hash: createHash("sha256").update(bytes).digest("hex").slice(0, 16), bytes };
    });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

const levelsUpTo = (levels: number) => Array.from({ length: levels }, (_, i) => i + 1);

/** Every level's preview in both lights, drawn and encoded. */
export function bakePreviews(levels: number): Preview[] {
  return bakeRasters(
    levelsUpTo(levels).flatMap((level) =>
      LIGHTS.map((light) => ({
        name: `${String(level).padStart(2, "0")}-${light}`,
        level,
        light,
        scale: PREVIEW_SCALE,
      })),
    ),
    PREVIEW_QUALITY,
  );
}

/**
 * The big feast's painting: the typical village of each level in day light, as the app opens it, at 1.3 times the
 * map's dp (the frame is 270 to 670 dp wide, so 350 to 870 px: the screen's height covers it, about 1.4 times
 * enlarged on a 1080 px phone, under a veil). 1.5 times at quality 45 came to 1.74 MB, over the budget below.
 */
export const FEAST_SCALE = 1.3;
export const FEAST_QUALITY = 50;
/** All twelve together, in bytes: they ship in the APK. */
export const FEAST_BUDGET = 1_500_000;

/** Throws when the images weigh more than FEAST_BUDGET together. */
export function checkFeastBudget(images: readonly Preview[]): void {
  const bytes = images.reduce((n, v) => n + v.bytes.length, 0);
  if (bytes > FEAST_BUDGET)
    throw new Error(`feast images weigh ${bytes} bytes, over ${FEAST_BUDGET}`);
}

export function bakeFeastImages(levels: number): Preview[] {
  return bakeRasters(
    levelsUpTo(levels).map((level) => ({
      name: `${String(level).padStart(2, "0")}-feast`,
      level,
      light: "day" as const,
      scale: FEAST_SCALE,
    })),
    FEAST_QUALITY,
    false,
  );
}

/** The app accessor by repo path: a require per image (Metro needs them literal), null for a level with none. */
export function generatePreviewModule(previews: readonly Preview[]): Record<string, string> {
  const p = `${PREVIEW_DIR}/index.ts`;
  const cases = previews.map(
    (v) =>
      `    case "${Number(v.name.slice(0, 2))}-${v.name.slice(3)}":\n      return require("./${v.hash}.webp");`,
  );
  const text = [
    GENERATED_HEADER,
    "/** The blurred stand-in for a village level's map in a light while the real one decodes, the image to hand to Image; null when there is none. */",
    'export function previewAt(level: number, light: "day" | "night"): number | null {',
    '  switch ([level, light].join("-")) {',
    ...cases,
    "    default:",
    "      return null;",
    "  }",
    "}",
    "",
  ].join("\n");
  return { [p]: formatWithBiome(p, text) };
}

/** The feast accessor by repo path, beside the preview's: a require per level, null for a level with none. */
export function generateFeastModule(images: readonly Preview[]): Record<string, string> {
  const p = `${PREVIEW_DIR}/feast.ts`;
  const cases = images.map(
    (v) => `    case ${Number(v.name.slice(0, 2))}:\n      return require("./${v.hash}.webp");`,
  );
  const text = [
    GENERATED_HEADER,
    "/** The village of a level as the big feast paints it (the typical one, not the hero's), the image to hand to Image; null when there is none. */",
    "export function feastAt(level: number): number | null {",
    "  switch (level) {",
    ...cases,
    "    default:",
    "      return null;",
    "  }",
    "}",
    "",
  ].join("\n");
  return { [p]: formatWithBiome(p, text) };
}
