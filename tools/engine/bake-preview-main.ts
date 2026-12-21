// The last stage of `npm run content`, started by content-main.ts after the bake: it imports the finished modules fresh
// and draws each level's loading preview (generate-preview.ts). Writes only content/village/generated/preview.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import * as content from "../../content/village/generated/index.node";
import { maxLevel } from "../../src/engine/scene/square";
import { lap } from "./bake-cache";
import {
  bakeFeastImages,
  bakePreviews,
  FEAST_BUDGET,
  generateFeastModule,
  generatePreviewModule,
  PREVIEW_DIR,
} from "./generate-preview";

const t = performance.now();
const dir = join(__dirname, "../..", PREVIEW_DIR);
mkdirSync(dir, { recursive: true });
const levels = maxLevel(content);
const previews = bakePreviews(levels);
const feasts = bakeFeastImages(Array.from({ length: levels }, (_, i) => i + 1));
const feastBytes = feasts.reduce((n, v) => n + v.bytes.length, 0);
if (feastBytes > FEAST_BUDGET)
  throw new Error(`feast images weigh ${feastBytes} bytes, over ${FEAST_BUDGET}`);
const kept = new Set<string>();
for (const v of [...previews, ...feasts]) {
  writeFileSync(join(dir, `${v.hash}.webp`), v.bytes);
  kept.add(`${v.hash}.webp`);
}
const modules = {
  ...generatePreviewModule(previews),
  ...generateFeastModule(feasts),
};
for (const [path, text] of Object.entries(modules)) {
  writeFileSync(join(__dirname, "../..", path), text);
  kept.add(basename(path));
}
for (const f of readdirSync(dir)) if (!kept.has(f)) rmSync(join(dir, f));
lap("preview", t);
