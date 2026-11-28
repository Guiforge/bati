// G8L-36: a box of a level's baked ground (code fills, painted layers, calm pass), as the bake draws it at 4 px per dp.
//   npx tsx ground-input.ts <out.png> <level> <x> <y> <w> <h>      (map dp; from the repo root, ENGINE_CACHE set)
import fs from "node:fs";
import { groundRaster } from "@/tools/engine/generate-ground-raster";
import { encodeRaster } from "@/tools/engine/png/index";

const [out = "ground.png", level, x, y, w, h] = process.argv.slice(2);
const box = { x: Number(x), y: Number(y), w: Number(w), h: Number(h) };
const r = groundRaster(Number(level), "day", box);
fs.writeFileSync(out, encodeRaster(r));
process.stdout.write(`${JSON.stringify({ box, px: [r.w, r.h] })}\n`);
