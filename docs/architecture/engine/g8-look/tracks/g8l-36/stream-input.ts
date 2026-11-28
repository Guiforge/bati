// G8L-36: the ground around the stream as the bake draws it (code fills and painted layers, calm pass), at 2 px per dp,
// for Klein to paint the water over; and the box it covers, for ground-paint.json.
//   npx tsx stream-input.ts <out.png> [level]      (from the repo root, ENGINE_CACHE set)
import fs from "node:fs";
import { groundAt } from "@/content/village/generated/ground";
import { groundRaster } from "@/tools/engine/generate-ground-raster";
import { encodeRaster } from "@/tools/engine/png/index";

const out = process.argv[2] ?? "stream-input.png";
const level = Number(process.argv[3] ?? 1);
const paints = groundAt(level).stream.paints.day;
const nums = (paints[0]?.d ?? "").match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
const xs = nums.filter((_, i) => i % 2 === 0);
const ys = nums.filter((_, i) => i % 2 === 1);
const pad = 24;
const x = Math.floor(Math.min(...xs) - pad);
const y = Math.floor(Math.min(...ys) - pad);
const box = {
  x,
  y,
  w: Math.ceil(Math.max(...xs) + pad) - x,
  h: Math.ceil(Math.max(...ys) + pad) - y,
};
const r = groundRaster(level, "day", box);
fs.writeFileSync(out, encodeRaster(r));
process.stdout.write(`${JSON.stringify({ box, px: [r.w, r.h] })}\n`);
