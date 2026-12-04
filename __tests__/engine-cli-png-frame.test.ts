/** @jest-environment node */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mapMeta } from "@/content/village/generated/config";
import { coverOf, frameScene, openingBox } from "@/src/engine/core/camera";
import { LAYERS } from "@/src/engine/scene/kinds";
import { renderInstalled } from "@/tools/engine/png/index";
import { APP_BAND, PHONE_AREA } from "@/tools/engine/png/resolve";
import { run } from "@/tools/engine/run";
import { sceneOf } from "@/tools/engine/scene-cmd";

// Bakes and decodes PNGs, which CI runs once the render libraries are installed.
jest.setTimeout(60_000);

// the app's map box and the band its scrims cover, in dp (G8L-09)
const AREA = PHONE_AREA;
const withRender = renderInstalled() ? test : test.skip;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "engine-cli-png-frame-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

const coverAt = (n: number) => {
  const scene = sceneOf({ n, light: "day", quality: "standard", day: 1 });
  return {
    scene,
    cover: coverOf(frameScene(openingBox(scene), AREA, mapMeta.zoom, APP_BAND), AREA, scene.bounds),
  };
};
const draw = (n: number, scale: number, extra: string[] = []) => {
  const out = path.join(tmp, `l${n}-${scale}.png`);
  const r = run([
    "png",
    "--level",
    String(n),
    "--light",
    "day",
    "--scale",
    String(scale),
    "--out",
    out,
    ...extra,
    "--json",
  ]);
  expect(r.code).toBe(0);
  const b = fs.readFileSync(out);
  return { out, w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};

describe("png --level draws the framed cover of the app's map box", () => {
  withRender.each([
    [1, 1],
    [1, 2],
    [6, 1],
  ])(
    "level %i at scale %i spans the cover's whole pixels, wide and high, the phone's aspect",
    (n, scale) => {
      const { cover } = coverAt(n);
      const { w, h } = draw(n, scale);
      // the cover is snapped outward to whole pixels, so it spans the pixels it touches
      const span = (o: number, l: number) =>
        Math.ceil((o + l) * scale - 1e-6) - Math.floor(o * scale);
      expect({ w, h }).toEqual({ w: span(cover.x, cover.w), h: span(cover.y, cover.h) });
      expect(w / h).toBeCloseTo(AREA.w / AREA.h, 2);
    },
  );

  withRender("the level-1 canvas is smaller than the island's", () => {
    const { scene } = coverAt(1);
    const { w } = draw(1, 1);
    expect(w).toBeLessThan(Math.ceil(scene.bounds.w));
  });

  withRender(
    "the overlay legend lists the entities meeting the framed cover, not the island",
    () => {
      const { scene, cover } = coverAt(1);
      const { out } = draw(1, 1, ["--overlay", "ids"]);
      const legend = JSON.parse(fs.readFileSync(`${out}.json`, "utf8")) as Record<
        string,
        { id: string }
      >;
      const meets = (p: { x: number; y: number; w: number; h: number }) =>
        p.x < cover.x + cover.w &&
        p.x + p.w > cover.x &&
        p.y < cover.y + cover.h &&
        p.y + p.h > cover.y;
      const expected = LAYERS.flatMap((l) => scene.layers[l])
        .filter((e) => e.kind !== "world" && e.kind !== "ground" && meets(e.pose))
        .map((e) => e.id);
      expect(Object.values(legend).map((e) => e.id)).toEqual(expected);
    },
  );
});
