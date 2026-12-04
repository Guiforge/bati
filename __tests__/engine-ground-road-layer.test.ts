/** @jest-environment node */
// generate-ground-raster.ts calms a road paint layer before it is laid (G8L-33, ROAD_BEFORE_GRASS). The shipped paint
// declares no road layer today, so one is added to a copy of it here, on the path the bake calls (groundRaster).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mapMeta } from "@/content/village/generated/config";
import { groundAt } from "@/content/village/generated/ground";
import { bled } from "@/src/engine/scene/ground";
import { groundRaster, groundTilePlan } from "@/tools/engine/generate-ground-raster";
import { GROUND_PAINT_DIR, GROUND_PAINT_PATH, loadGroundPaint } from "@/tools/engine/ground-paint";
import { renderInstalled } from "@/tools/engine/png/index";

jest.setTimeout(300_000);
const withRender = renderInstalled() ? test : test.skip;
const ROOT = path.join(__dirname, "..");

describe("a road paint layer", () => {
  withRender("is calmed and laid over the tile, which keeps its size and its alpha", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ground-road-"));
    try {
      for (const f of fs.readdirSync(path.join(ROOT, GROUND_PAINT_DIR)))
        fs.copyFileSync(path.join(ROOT, GROUND_PAINT_DIR, f), path.join(dir, f));
      const committed = JSON.parse(fs.readFileSync(path.join(ROOT, GROUND_PAINT_PATH), "utf8"));
      const source = committed.day.find((e: { kind: string }) => e.kind === "dressing").source;
      const road = {
        kind: "road",
        source,
        box: { x: 0, y: 0, w: 1, h: 1 },
        looks: ["road_earth"],
        from: 1,
        until: 1,
      };
      const file = path.join(dir, "ground-paint.json");
      fs.writeFileSync(file, JSON.stringify({ ...committed, day: [...committed.day, road] }));
      const [rect] = groundTilePlan(groundAt(1).area, mapMeta.zoom.groundPxPerDp);
      if (!rect) throw new Error("no tile");
      const plain = groundRaster(1, "day", bled(rect), { paint: loadGroundPaint() });
      const withRoad = groundRaster(1, "day", bled(rect), { paint: loadGroundPaint(file, dir) });
      expect([withRoad.w, withRoad.h]).toEqual([plain.w, plain.h]);
      const alpha = (r: { data: Uint8Array }) => r.data.filter((_, i) => i % 4 === 3);
      expect(Buffer.from(alpha(withRoad)).equals(Buffer.from(alpha(plain)))).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
