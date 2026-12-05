// Generator entry, the logic lives in generate.ts so jest can reach it in-process.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { lap } from "./bake-cache";
import {
  BUILDINGS_DIR,
  CAST_PATH,
  CONFIG_PATH,
  generateBuildingModules,
  generateCast,
  generateConfigModule,
  generateKindModules,
  generateMapModules,
  generateNodeIndex,
  INDEX_PATH,
  KINDS_DIR,
  MAP_DIR,
} from "./generate";
import { FIELDS_DIR, generateFieldModules } from "./generate-fields";
import { GROUND_DIR, generateGroundModules } from "./generate-ground";
import { renderMissing } from "./generate-ground-raster";
import { generateMaskModules, MASKS_DIR } from "./generate-masks";
import { generateOrderModules, ORDER_DIR } from "./generate-order";
import { generateRoadModules, ROADS_DIR } from "./generate-roads";
import { generateShadowModules, SHADOWS_DIR } from "./generate-shadows";
import { bakeOneLight } from "./trophy-light";

// the ground raster is baked by the renderer: refuse before anything is written when it is not installed
const missing = renderMissing();
if (missing) {
  console.error(missing);
  process.exit(1);
}
// /tmp is a tmpfs with a per-user quota statfs does not show: shared task caches there killed bakes mid-run (27/11)
if (process.env.ENGINE_CACHE?.startsWith("/tmp/"))
  console.warn(
    `ENGINE_CACHE=${process.env.ENGINE_CACHE} is on /tmp: a bake caches 1 to 6 GB; prefer ~/.cache/bati-engine/<task> and delete it when done.`,
  );

// G8L-40: the trophies' one-light copies first, so the building modules below point at them
let t = performance.now();
bakeOneLight();
t = lap("relight", t);

const target = join(__dirname, "../..", INDEX_PATH);
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, generateNodeIndex());
writeFileSync(join(__dirname, "../..", CONFIG_PATH), generateConfigModule());
writeFileSync(join(__dirname, "../..", CAST_PATH), generateCast());

mkdirSync(join(__dirname, "../..", MAP_DIR), { recursive: true });
for (const [path, text] of Object.entries(generateMapModules()))
  writeFileSync(join(__dirname, "../..", path), text);

mkdirSync(join(__dirname, "../..", KINDS_DIR), { recursive: true });
for (const [path, text] of Object.entries(generateKindModules()))
  writeFileSync(join(__dirname, "../..", path), text);

mkdirSync(join(__dirname, "../..", GROUND_DIR), { recursive: true });
for (const [path, text] of Object.entries(generateGroundModules()))
  writeFileSync(join(__dirname, "../..", path), text);

mkdirSync(join(__dirname, "../..", FIELDS_DIR), { recursive: true });
for (const [path, text] of Object.entries(generateFieldModules()))
  writeFileSync(join(__dirname, "../..", path), text);

mkdirSync(join(__dirname, "../..", SHADOWS_DIR), { recursive: true });
for (const [path, text] of Object.entries(generateShadowModules()))
  writeFileSync(join(__dirname, "../..", path), text);

mkdirSync(join(__dirname, "../..", ROADS_DIR), { recursive: true });
for (const [path, text] of Object.entries(generateRoadModules()))
  writeFileSync(join(__dirname, "../..", path), text);

mkdirSync(join(__dirname, "../..", MASKS_DIR), { recursive: true });
for (const [path, text] of Object.entries(generateMaskModules()))
  writeFileSync(join(__dirname, "../..", path), text);

mkdirSync(join(__dirname, "../..", BUILDINGS_DIR), { recursive: true });
for (const [path, text] of Object.entries(generateBuildingModules()))
  writeFileSync(join(__dirname, "../..", path), text);

mkdirSync(join(__dirname, "../..", ORDER_DIR), { recursive: true });
for (const [path, text] of Object.entries(generateOrderModules()))
  writeFileSync(join(__dirname, "../..", path), text);
t = lap("modules", t);

// The bake reads the modules written above, which this process imported before it wrote them: a second
// process, started now, imports them fresh and only bakes (the raster, the skirts, the app indexes, the ledger).
execFileSync(process.execPath, [...process.execArgv, join(__dirname, "bake-ground-main.ts")], {
  stdio: "inherit",
});
lap("bake child", t);
// the loading previews draw the finished map, so they come after the bake, in a process of their own
execFileSync(process.execPath, [...process.execArgv, join(__dirname, "bake-preview-main.ts")], {
  stdio: "inherit",
});
