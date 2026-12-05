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

/** Every level's preview in both lights, drawn and encoded (one codec child for all). */
export function bakePreviews(levels: number): Preview[] {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bati-preview-"));
  try {
    const names: string[] = [];
    for (let level = 1; level <= levels; level++)
      for (const light of LIGHTS) {
        const r = previewRaster(level, light, PREVIEW_SCALE);
        const head = Buffer.alloc(8);
        head.writeUInt32BE(r.w, 0);
        head.writeUInt32BE(r.h, 4);
        const name = `${String(level).padStart(2, "0")}-${light}`;
        fs.writeFileSync(path.join(tmp, `${name}.rgba`), Buffer.concat([head, r.data]));
        names.push(name);
      }
    execFileSync(
      process.execPath,
      [
        path.join(ROOT, "tools/render/codec.mjs"),
        "webp-lossy",
        String(PREVIEW_QUALITY),
        tmp,
        ...names.map((n) => path.join(tmp, `${n}.rgba`)),
      ],
      { maxBuffer: 1 << 30 },
    );
    return names.map((name) => {
      const bytes = fs.readFileSync(path.join(tmp, `${name}.webp`));
      return { name, hash: createHash("sha256").update(bytes).digest("hex").slice(0, 16), bytes };
    });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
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
