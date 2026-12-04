/** @jest-environment node */
// ritual-film.ts blends the ritual's painted art over two frames; the frames are blank here (png's own are another
// suite's business), the scene, the plan, the poses and the art are the real ones film --ritual reads.

import * as content from "@/content/village/generated/index.node";
import { maskOf } from "@/content/village/generated/masks";
import {
  levelPlan,
  maskTop,
  rankShots,
  ritualBoxes,
  windowsOf,
} from "@/src/engine/behaviour/ritual";
import { frameScene, openingBox } from "@/src/engine/core/camera";
import type { Raster } from "@/tools/engine/png/draw";
import { renderInstalled } from "@/tools/engine/png/index";
import { APP_BAND, PHONE_AREA } from "@/tools/engine/png/resolve";
import { ritualFrames } from "@/tools/engine/ritual-film";
import { maxBases, sceneOf } from "@/tools/engine/scene-cmd";

jest.setTimeout(120_000);
const withRender = renderInstalled() ? test : test.skip;

const SCALE = 0.15;
const TS = Array.from({ length: 30 }, (_, i) => i * 250);
const sceneAt = (n: number, light: "day" | "night") =>
  sceneOf({ n, light, quality: "standard", day: 1, bases: maxBases(n) });
const blank = (w: number, h: number, v: number): Raster => ({
  w,
  h,
  data: new Uint8Array(w * h * 4).fill(v),
});
const frames = (scene: ReturnType<typeof sceneAt>, v: number) =>
  TS.map(() => blank(Math.ceil(scene.bounds.w * SCALE), Math.ceil(scene.bounds.h * SCALE), v));
const opening = (scene: ReturnType<typeof sceneAt>) =>
  frameScene(openingBox(scene), PHONE_AREA, content.mapMeta.zoom, APP_BAND);
const sum = (r: Raster) => r.data.reduce((a, b) => a + b, 0);

describe("ritualFrames", () => {
  withRender.each(["day", "night"] as const)(
    "a rank ritual by %s: cut at the reveal, scaffold and light laid over, the camera moves",
    (light) => {
      const scene = sceneAt(12, light);
      const e = scene.layers.objects.find((o) => o.id === "building:forge");
      if (!e) throw new Error("no forge at level 12");
      const mask = maskTop(
        e.pose,
        maskOf("forge")[e.slot.find((p) => p.part === "body")?.visual ?? ""],
      );
      const top = Number.isFinite(mask) ? mask : undefined;
      const starts = new Map([
        [
          "building:forge",
          { delay: 0, kind: "rank" as const, top, windows: windowsOf(e, content, 5) },
        ],
      ]);
      const out = ritualFrames({
        scene,
        starts,
        shots: rankShots(ritualBoxes(e, top).focus, PHONE_AREA, opening(scene)),
        opening: opening(scene),
        light,
        scale: SCALE,
        ts: TS,
        before: frames(scene, 40),
        after: frames(scene, 200),
      });
      expect(out).toHaveLength(TS.length);
      // before the reveal the old frame, after it the new one: a dark first frame, a brighter last
      expect(sum(out[0] as Raster)).toBeLessThan(sum(out[out.length - 1] as Raster));
      // the ritual's art changes the frames beyond the plain cut
      expect(new Set(out.map(sum)).size).toBeGreaterThan(4);
    },
  );

  withRender(
    "a level ritual: pieces fade in from the new frame, the caption line is laid on top",
    () => {
      const [oldS, newS] = [sceneAt(11, "night"), sceneAt(12, "night")];
      const plan = levelPlan(oldS, newS, opening(newS), PHONE_AREA);
      expect(plan.starts.size).toBeGreaterThan(0);
      const caption = {
        art: blank(40, 12, 255),
        at: (t: number) => (t > 1000 && t < 3000 ? 1 : 0),
        area: PHONE_AREA.w,
      };
      const before = frames(newS, 40);
      const after = frames(newS, 220);
      const run = (withCaption: boolean) =>
        ritualFrames({
          scene: newS,
          starts: plan.starts,
          shots: plan.shots,
          opening: opening(newS),
          light: "night",
          scale: SCALE,
          ts: TS,
          before,
          after,
          ...(withCaption && { caption }),
        });
      const [bare, titled] = [run(false), run(true)];
      expect(sum(bare[12] as Raster)).toBeGreaterThan(sum(before[12] as Raster));
      expect(sum(titled[8] as Raster)).toBeGreaterThan(sum(bare[8] as Raster));
      expect(sum(titled[0] as Raster)).toBe(sum(bare[0] as Raster));
    },
  );
});
