// The bake half of `npm run content`, started by content-main.ts once the modules are written, so that it
// imports them fresh: the ground raster and the skirts, then the app indexes that require their images, then
// the provenance ledger. It writes nothing content-main writes. Each stage goes through the bake cache (G8L-73,
// bake-cache.ts) and prints its seconds.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import * as content from "../../content/village/generated/index.node";
import { maxLevel } from "../../src/engine/scene/square";
import { bakeJobs, inChildren, isKept, lap } from "./bake-cache";
import { recedeDecorArt } from "./decor-recede";
import { APP_PATH, DEV_PATH, generateAppIndex, generateDevIndex } from "./generate-app";
import {
  type BakedTile,
  bakeGroundCached,
  GROUND_RASTER_DIR,
  generateGroundRasterModules,
  groundKey,
} from "./generate-ground-raster";
import {
  type BakedSkirt,
  bakeSkirts,
  generateSkirtModules,
  SKIRTS_DIR,
  skirtsConfigOf,
  skirtsToBake,
  withSkirtProvenance,
} from "./generate-skirts";
import { regradeNightArt } from "./ground-night";
import { lightPlates } from "./plate-light";
import { groundPlinths } from "./plinth";
import { mergeProvenance, provenanceText, readFolders } from "./provenance";

// plain loops and statements: this script is not imported by any test, so a callback here is an uncovered function
let t = performance.now();
// the night terrain tiles and forest masses, graded as the night ground's wild (G8L-06), first: the app indexes
// below fingerprint every legacy image, these included; it rewrites their ledger rows, which the merge below reads
// decor pushed back (G8L-15) first: the regrade grades a receded day file into its night
recedeDecorArt();
t = lap("recede decor", t);
regradeNightArt();
t = lap("regrade night", t);
// G8L-79: the ground plates painted into the buildings' night paintings take the ground's firelight
// G8L-83: each plate cached on the lit files the relight just rewrote (unplated) and its lights
lightPlates();
t = lap("plate light", t);

const rasterDir = join(__dirname, "../..", GROUND_RASTER_DIR);
mkdirSync(rasterDir, { recursive: true });
const baked: Record<string, BakedTile[]> = {};
const kept = new Set<string>();
// the level count comes from the content, as generate-roads reads it: a new level gets its raster
const levels = maxLevel(content);
const LIGHTS = ["day", "night"] as const;
// G8L-73: the levels with an output not kept are baked by BATI_BAKE_JOBS children, which keep them; read back in order
const missing: string[] = [];
for (let level = 1; level <= levels; level++)
  for (const light of LIGHTS)
    if (!isKept(groundKey(level, light))) {
      missing.push(String(level));
      break;
    }
const jobs = bakeJobs();
const inChild = jobs > 1 && missing.length > 1;
if (inChild)
  inChildren(
    [process.execPath, ...process.execArgv, join(__dirname, "bake-ground-worker.ts")],
    missing,
    jobs,
  );
for (let level = 1; level <= levels; level++)
  for (const light of LIGHTS) {
    const tiles: BakedTile[] = [];
    for (const { bytes, ...tile } of bakeGroundCached(level, light, inChild)) {
      writeFileSync(join(rasterDir, `${tile.hash}.webp`), bytes);
      kept.add(`${tile.hash}.webp`);
      tiles.push(tile);
    }
    baked[`${String(level).padStart(2, "0")}-${light}`] = tiles;
  }
t = lap(
  `ground raster (${missing.length} of ${levels} levels baked, ${inChild ? jobs : 1} jobs)`,
  t,
);
for (const [path, text] of Object.entries(generateGroundRasterModules(baked))) {
  writeFileSync(join(__dirname, "../..", path), text);
  kept.add(basename(path));
}
// no orphan: the directory holds what this run produced and nothing else
for (const f of readdirSync(rasterDir)) if (!kept.has(f)) rmSync(join(rasterDir, f));
t = lap("ground modules", t);

// each building's earth patch, then the app indexes that require the images
const skirtDir = join(__dirname, "../..", SKIRTS_DIR);
mkdirSync(skirtDir, { recursive: true });
const skirts: BakedSkirt[] = bakeSkirts(skirtsToBake());
t = lap("skirts", t);
// Lot E: the plinths of the buildings PLINTH names take their skirt's shadow and yard, on the lit files, now that the
// skirts and their shadows are baked from the unplinthed ones
groundPlinths(skirts.map((s) => s.entity));
t = lap("plinths", t);
const keptSkirts = new Set<string>();
for (const s of skirts)
  for (const b of [s.day, s.night]) {
    writeFileSync(join(skirtDir, `${b.hash}.webp`), b.bytes);
    keptSkirts.add(`${b.hash}.webp`);
  }
for (const [path, text] of Object.entries(generateSkirtModules(skirts))) {
  writeFileSync(join(__dirname, "../..", path), text);
  keptSkirts.add(basename(path));
}
for (const f of readdirSync(skirtDir)) if (!keptSkirts.has(f)) rmSync(join(skirtDir, f));
t = lap("skirt modules", t);
const fresh = skirtsConfigOf(skirts);
writeFileSync(join(__dirname, "../..", APP_PATH), generateAppIndex(fresh));
writeFileSync(join(__dirname, "../..", DEV_PATH), generateDevIndex(fresh));

const ledger = join(__dirname, "../..", "scripts/provenance.json");
const merged = mergeProvenance(
  JSON.parse(readFileSync(ledger, "utf8")) as Record<string, unknown>,
  readFolders(),
);
writeFileSync(ledger, provenanceText(withSkirtProvenance(merged, skirts)));
lap("indexes and ledger", t);
