/** @jest-environment node */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mapMeta } from "@/content/village/generated/config";
import { coverOf, frameScene, openingBox } from "@/src/engine/core/camera";
import { decodePng } from "@/tools/engine/diff";
import { renderInstalled } from "@/tools/engine/png/index";
import { APP_BAND, PHONE_AREA } from "@/tools/engine/png/resolve";
import { run } from "@/tools/engine/run";
import { maxBases, sceneOf } from "@/tools/engine/scene-cmd";

// Bakes and decodes PNGs, which CI runs once the render libraries are installed.
jest.setTimeout(60_000);

const withRender = renderInstalled() ? test : test.skip;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "engine-cli-png-view-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

const draw = (n: number, extra: string[], name: string, light: "day" | "night" = "day") => {
  const out = path.join(tmp, `${name}.png`);
  const r = run(["png", "--level", String(n), "--light", light, "--out", out, ...extra, "--json"]);
  expect(r.code).toBe(0);
  return decodePng(fs.readFileSync(out));
};

describe("png --view app", () => {
  test("every map png is framed for the 412 x 915 phone's map box: less tab bar, gesture inset and drawer strip, under the scrims' band", () => {
    expect(PHONE_AREA).toEqual({ w: 412, h: 775 });
    expect(APP_BAND).toEqual({ top: 72, bottom: 184 });
  });

  // G8L-09: the default render is the app's view, so --view app only names it
  withRender.each([
    [1, "day"],
    [12, "night"],
  ] as const)("level %i %s: --view app draws the default render, pixel for pixel", (n, light) => {
    const [full, app] = [
      draw(n, [], `l${n}-${light}-full`, light),
      draw(n, ["--view", "app"], `l${n}-${light}-app`, light),
    ];
    expect([app.w, app.h]).toEqual([full.w, full.h]);
    expect(Buffer.from(app.data).equals(Buffer.from(full.data))).toBe(true);
  });

  withRender.each([1, 6, 12])("level %i: the canvas is the cover of the banded frame", (n) => {
    // the png CLI draws a max hero's claimed bases (run.ts claimedBases, 50b1e1f2d), so the frame is that scene's
    const scene = sceneOf({ n, light: "day", quality: "standard", day: 1, bases: maxBases(n) });
    const frame = frameScene(openingBox(scene), PHONE_AREA, mapMeta.zoom, APP_BAND);
    const cover = coverOf(frame, PHONE_AREA, scene.bounds);
    const r = run([
      "png",
      "--level",
      String(n),
      "--light",
      "day",
      "--out",
      path.join(tmp, "c.png"),
      "--json",
    ]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout)).toMatchObject({
      w: Math.ceil(cover.x + cover.w - 1e-6) - Math.floor(cover.x),
      h: Math.ceil(cover.y + cover.h - 1e-6) - Math.floor(cover.y),
    });
  });

  withRender(
    "--ui scrims adds the strip and the tab bar below, darkens the foot and leaves the middle",
    () => {
      const [plain, ui] = [
        draw(1, ["--view", "app"], "p"),
        draw(1, ["--view", "app", "--ui", "scrims"], "u"),
      ];
      expect(ui.w).toBe(plain.w);
      expect(ui.h).toBeGreaterThan(plain.h);
      const px = (r: typeof plain, x: number, y: number) => r.data[(y * r.w + x) * 4] ?? 0;
      const mid = Math.floor(plain.h / 2);
      expect(px(ui, 10, mid)).toBe(px(plain, 10, mid));
      expect(px(ui, 10, plain.h - 1)).toBeLessThan(20);
    },
  );

  test.each([
    [["--view", "full"], "view"],
    [["--ui", "scrims"], "ui"],
    [["--view", "app", "--ui", "bars"], "ui"],
    [["--view", "app", "--crop", "x"], "view"],
  ])("%j is refused on %s", (extra, path_) => {
    const r = run([
      "png",
      "--level",
      "1",
      "--light",
      "day",
      "--out",
      path.join(tmp, "x.png"),
      ...extra,
      "--json",
    ]);
    expect(r.code).toBe(2);
    expect(r.stdout).toContain(path_);
  });
});
