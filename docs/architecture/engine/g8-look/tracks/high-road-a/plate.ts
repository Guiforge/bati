// A rectangle of the CLI's default village (png's max state) at a fixed map-dp frame, with chosen ranks, so the high
// road can be looked at at each of its stages inside the village of each level (a player can hold it at any rank).
//   npx tsx docs/architecture/engine/g8-look/tracks/high-road-a/plate.ts \
//     --level 12 --light day --rect -330,20,300,230 --scale 4 --out plate.png [--ranks high_road:3] [--grid]
// Derived from ../high-road-options/plate.ts (branch high-road-options); writes <out>.json with the frame.
import fs from "node:fs";
import { rawColors } from "@/constants/rawColors";
import * as content from "@/content/village/generated/index.node";
import type { Scene } from "@/src/engine/scene/types";
import { encodeRaster, pngFrames } from "../../../../../../tools/engine/png/index";
import { appWave } from "../../../../../../tools/engine/png/lights";
import { overlay } from "../../../../../../tools/engine/png/overlay";
import { maxBases, sceneOf } from "../../../../../../tools/engine/scene-cmd";

const arg = (n: string) => {
  const i = process.argv.indexOf(n);
  return i < 0 ? null : (process.argv[i + 1] ?? null);
};
const level = Number(arg("--level") ?? 12);
const light = arg("--light") === "night" ? "night" : "day";
const [x, y, w, h] = (arg("--rect") ?? "-330,20,300,230").split(",").map(Number) as [
  number,
  number,
  number,
  number,
];
const scale = Number(arg("--scale") ?? 4);
const out = arg("--out") ?? "plate.png";
const ranks = Object.fromEntries(
  (arg("--ranks") ?? "")
    .split(",")
    .filter(Boolean)
    .map((p) => {
      const [id = "", r = "0"] = p.split(":");
      return [id, Number(r)];
    }),
);
const scene0 = sceneOf({
  n: level,
  light,
  quality: "standard",
  day: 1,
  bases: maxBases(level),
  ranks,
});
const bounds = { x, y, w, h };
const ambiance = scene0.layers.ambiance.map((e) =>
  e.configId === "veil" ? { ...e, pose: bounds } : e,
);
const scene: Scene = { ...scene0, bounds, layers: { ...scene0.layers, ambiance } };
const plan = appWave(level, light, 1, 0);
const colour =
  (rawColors as Record<string, string>)[
    content.mapAt(level).ambiances.biomes.default.world.colours.forestGround
  ] ?? "";
const [raster] = pngFrames(
  {
    light,
    ground: [],
    stream: [],
    roads: [],
    floor: { area: bounds, colour },
    level,
    plan,
    scene,
    scale,
    t: plan.startMs,
  } as never,
  [plan.startMs],
  {
    after: process.argv.includes("--grid")
      ? (r) => overlay(r, scene, ["grid"], { scale, within: bounds })
      : undefined,
  },
);
if (!raster) throw new Error("no frame");
fs.writeFileSync(out, encodeRaster(raster));
fs.writeFileSync(
  `${out}.json`,
  `${JSON.stringify({ level, light, rect: bounds, scale, ranks })}\n`,
);
process.stdout.write(`${JSON.stringify({ out, w: raster.w, h: raster.h })}\n`);
