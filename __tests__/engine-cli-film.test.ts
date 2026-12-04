/** @jest-environment node */
// G8L-28: the walker mechanism, on the walking fixture (the shipped content walks nobody, engine-shipped-walkers)
jest.mock("@/content/village/generated/index.node", () =>
  require("./helpers/walkingContent").walkingContent(),
);

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mapMeta } from "@/content/village/generated/config";
import { coverOf, frameScene, openingBox } from "@/src/engine/core/camera";
import { decodePng } from "@/tools/engine/diff";
import { FILM_GAP, FILM_LABEL_AT, FILM_LABEL_SIZE, filmTimes } from "@/tools/engine/film";
import { actorsAt } from "@/tools/engine/png/actors";
import type { Raster } from "@/tools/engine/png/draw";
import { GLYPHS } from "@/tools/engine/png/font";
import { renderInstalled } from "@/tools/engine/png/index";
import { appWave } from "@/tools/engine/png/lights";
import { APP_BAND, PHONE_AREA } from "@/tools/engine/png/resolve";
import { run } from "@/tools/engine/run";
import { sceneOf } from "@/tools/engine/scene-cmd";
import { CI_TIMEOUT_FACTOR } from "./helpers/ciTimeout";

// the map box and the scrims' band every map png is framed for (G8L-09)
const AREA = PHONE_AREA;
const withRender = renderInstalled() ? test : test.skip;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "engine-cli-film-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

let n = 0;
const file = () => path.join(tmp, `f${n++}.png`);
const base = ["--level", "12", "--scale", "0.25"];

const film = (from: number, to: number, step: number, extra: string[] = []) => {
  const out = file();
  const r = run([
    "film",
    ...base,
    "--from",
    String(from),
    "--to",
    String(to),
    "--step",
    String(step),
    "--out",
    out,
    ...extra,
    "--json",
  ]);
  return { r, out };
};
const single = (t: number, extra: string[] = []) => {
  const out = file();
  const r = run([
    "png",
    ...base,
    "--light",
    "day",
    "--day",
    "1",
    "--wave",
    "0",
    "--t",
    String(t),
    "--out",
    out,
    ...extra,
    "--json",
  ]);
  expect(r.code).toBe(0);
  return decodePng(fs.readFileSync(out));
};
const px = (r: Raster, x: number, y: number) =>
  Array.from(r.data.slice((y * r.w + x) * 4, (y * r.w + x) * 4 + 4));
const columnsOf = (k: number) => Math.ceil(Math.sqrt(k));
/** The cell k of a sheet of `total` equal cells, as the origin of its pixels. */
const origin = (k: number, total: number, w: number, h: number) => ({
  x: (k % columnsOf(total)) * (w + FILM_GAP),
  y: Math.floor(k / columnsOf(total)) * (h + FILM_GAP),
});
/** Pixel (x, y) of cell k, or the cell's raster. */
const cellOf = (sheet: Raster, k: number, total: number, w: number, h: number): Raster => {
  const o = origin(k, total, w, h);
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    data.set(
      sheet.data.slice(((o.y + y) * sheet.w + o.x) * 4, ((o.y + y) * sheet.w + o.x + w) * 4),
      y * w * 4,
    );
  return { w, h, data };
};
/** Excludes the label's corner: the label and a 4 px margin of backing. */
const outsideLabel = (x: number, y: number, t: number) =>
  !(
    x < FILM_LABEL_AT[0] + String(t).length * 6 * FILM_LABEL_SIZE + 4 &&
    y < FILM_LABEL_AT[1] + 7 * FILM_LABEL_SIZE + 4
  );
const differs = (a: Raster, b: Raster, keep: (x: number, y: number) => boolean = () => true) => {
  const out: [number, number][] = [];
  for (let y = 0; y < a.h; y++)
    for (let x = 0; x < a.w; x++)
      if (keep(x, y) && px(a, x, y).join() !== px(b, x, y).join()) out.push([x, y]);
  return out;
};

describe("film times", () => {
  test("0 to 5000 by 250 is 21 instants", () => {
    const t = filmTimes(0, 5000, 250);
    expect({ n: t.length, first: t[0], last: t.at(-1) }).toEqual({ n: 21, first: 0, last: 5000 });
  });
  test("the last instant is the last multiple of the step not past to", () => {
    expect(filmTimes(0, 1000, 300)).toEqual([0, 300, 600, 900]);
  });
});

describe("film --level", () => {
  withRender("0 to 5000 by 250 lays 21 cells in a 5 by 5 grid", () => {
    const { r, out } = film(0, 5000, 250);
    expect(r.code).toBe(0);
    const one = single(0);
    const sheet = decodePng(fs.readFileSync(out));
    expect({ w: sheet.w, h: sheet.h }).toEqual({
      w: 5 * one.w + 4 * FILM_GAP,
      h: 5 * one.h + 4 * FILM_GAP,
    });
    const report = JSON.parse(r.stdout) as Record<string, unknown>;
    expect(report).toMatchObject({ ok: true, out, w: sheet.w, h: sheet.h, frames: 21 });
    // the empty trailing cell and the gaps are opaque black
    const last = origin(24, 25, one.w, one.h);
    expect(px(sheet, last.x + 1, last.y + 1)).toEqual([0, 0, 0, 255]);
    expect(px(sheet, one.w, 0)).toEqual([0, 0, 0, 255]);
  });

  withRender("each cell is the png at its t, outside the label", () => {
    const { r, out } = film(0, 1000, 250);
    expect(r.code).toBe(0);
    const sheet = decodePng(fs.readFileSync(out));
    for (const [k, t] of [
      [0, 0],
      [2, 500],
      [4, 1000],
    ] as const) {
      const one = single(t);
      const cell = cellOf(sheet, k, 5, one.w, one.h);
      expect(differs(cell, one, (x, y) => outsideLabel(x, y, t))).toEqual([]);
    }
  });

  withRender(
    "a later cell is the png at its t alone while a figure fades: a fade never writes into the painting",
    () => {
      // a decoded raster's data is a Buffer: a fade that copied it with `slice` wrote into the shared painting, so the
      // next frame drew the figure faded twice
      const plan = appWave(12, "night", 1, 0);
      const fading = (t: number) =>
        actorsAt(plan, "night", t).some((d) => d.alpha > 0 && d.alpha < 1);
      const t = Array.from({ length: 1200 }, (_, i) => i * 50).find(
        (x) => fading(x) && fading(x + 1),
      );
      assert(t !== undefined);
      const at = ["--light", "night", "--day", "1", "--wave", "0"];
      const out = file();
      const r = run([
        "film",
        ...base,
        ...at,
        "--from",
        `${t}`,
        "--to",
        `${t + 1}`,
        "--step",
        "1",
        "--out",
        out,
      ]);
      expect(r.code).toBe(0);
      const sheet = decodePng(fs.readFileSync(out));
      const alone = file();
      expect(run(["png", ...base, ...at, "--t", `${t + 1}`, "--out", alone]).code).toBe(0);
      const one = decodePng(fs.readFileSync(alone));
      const cell = cellOf(sheet, 1, 2, one.w, one.h);
      expect(differs(cell, one, (x, y) => outsideLabel(x, y, t + 1))).toEqual([]);
    },
  );

  withRender("two cells differ where a walker moves and are equal where nothing moves", () => {
    const plan = appWave(12, "day", 1, 0);
    const times = Array.from({ length: 21 }, (_, i) => i * 250);
    const at = (t: number) =>
      actorsAt(plan, "day", plan.startMs + t).filter((a) => a.kind === "trader");
    const k = times.findIndex((t, i) => {
      const nxt = times[i + 1];
      if (nxt === undefined) return false;
      const b = at(nxt);
      return at(t).some((a) => {
        const o = b.find((c) => c.id === a.id);
        return o && (o.foot[0] !== a.foot[0] || o.foot[1] !== a.foot[1]);
      });
    });
    expect(k).toBeGreaterThanOrEqual(0); // a walker moves somewhere in the first five seconds
    const [t0, t1] = [times[k] ?? 0, times[k + 1] ?? 0];
    const { r, out } = film(0, 5000, 250);
    expect(r.code).toBe(0);
    const sheet = decodePng(fs.readFileSync(out));
    const one = single(0);
    const a = cellOf(sheet, k, 21, one.w, one.h);
    const b = cellOf(sheet, k + 1, 21, one.w, one.h);
    const scene = sceneOf({ n: 12, light: "day", quality: "standard", day: 1 });
    const cover = coverOf(
      frameScene(openingBox(scene), AREA, mapMeta.zoom, APP_BAND),
      AREA,
      scene.bounds,
    );
    const [ox, oy] = [Math.floor(cover.x * 0.25), Math.floor(cover.y * 0.25)];
    const moved = [...at(t0), ...at(t1)].map((d) => ({
      x0: d.box.x * 0.25 - ox,
      y0: d.box.y * 0.25 - oy,
      x1: (d.box.x + d.box.w) * 0.25 - ox,
      y1: (d.box.y + d.box.h) * 0.25 - oy,
    }));
    const diff = differs(a, b, (x, y) => outsideLabel(x, y, t0) && outsideLabel(x, y, t1));
    const inBox = (x: number, y: number) =>
      moved.some((m) => x >= m.x0 - 3 && x <= m.x1 + 3 && y >= m.y0 - 3 && y <= m.y1 + 3);
    expect(diff.filter(([x, y]) => inBox(x, y)).length).toBeGreaterThan(0);
    // most of the view does not change between the two instants
    expect(diff.length).toBeLessThan(a.w * a.h * 0.5);
    // and what differs is the png's own difference at those two instants
    const [p0, p1] = [single(t0), single(t1)];
    const own = differs(p0, p1, (x, y) => outsideLabel(x, y, t0) && outsideLabel(x, y, t1));
    expect(diff).toEqual(own);
  });

  withRender("the label of each cell reads its t", () => {
    const { r, out } = film(0, 5000, 250);
    expect(r.code).toBe(0);
    const sheet = decodePng(fs.readFileSync(out));
    const one = single(0);
    const read = (k: number, len: number) => {
      const o = origin(k, 21, one.w, one.h);
      return Array.from({ length: len }, (_, g) => {
        const rows = Array.from({ length: 7 }, (_r, dy) =>
          Array.from({ length: 5 }, (_c, dx) => {
            const p = px(
              sheet,
              o.x + FILM_LABEL_AT[0] + (g * 6 + dx) * FILM_LABEL_SIZE,
              o.y + FILM_LABEL_AT[1] + dy * FILM_LABEL_SIZE,
            );
            return p[0] === 255 && p[1] === 255 && p[2] === 255 ? "#" : ".";
          }).join(""),
        );
        return Object.entries(GLYPHS).find(([, v]) => v.join() === rows.join())?.[0] ?? "?";
      }).join("");
    };
    const got = filmTimes(0, 5000, 250).map((t, k) => read(k, String(t).length));
    expect(got).toEqual(filmTimes(0, 5000, 250).map(String));
  });

  withRender("the same input writes the same bytes", () => {
    const a = film(0, 1000, 500);
    const b = film(0, 1000, 500);
    expect([a.r.code, b.r.code]).toEqual([0, 0]);
    expect(fs.readFileSync(a.out).equals(fs.readFileSync(b.out))).toBe(true);
  });

  withRender("--crop gives cells the size of png --crop", () => {
    const scene = sceneOf({ n: 12, light: "day", quality: "standard", day: 1 });
    const id = Object.values(scene.layers)
      .flat()
      .find((e) => e.id.startsWith("building:"))?.id;
    assert(id);
    const one = single(0, ["--crop", id]);
    const { r, out } = film(0, 500, 250, ["--crop", id]);
    expect(r.code).toBe(0);
    const sheet = decodePng(fs.readFileSync(out));
    expect({ w: sheet.w, h: sheet.h }).toEqual({
      w: 2 * one.w + FILM_GAP,
      h: 2 * one.h + FILM_GAP,
    });
  });

  test("bad input exits 2 naming the flag", () => {
    const bad = (argv: string[]) => {
      const r = run(["film", ...argv, "--json"]);
      return { code: r.code, path: (JSON.parse(r.stdout) as { path?: string }).path };
    };
    const o = file();
    const ok = ["--level", "12", "--out", o];
    expect([
      bad([...ok, "--from", "5000", "--to", "0", "--step", "250"]),
      bad([...ok, "--from", "0", "--to", "5000", "--step", "0"]),
      bad(["--level", "12", "--from", "0", "--to", "5000", "--step", "250"]),
      bad([...ok, "--from", "-1", "--to", "5000", "--step", "250"]),
      bad([...ok, "--from", "0.5", "--to", "5000", "--step", "250"]),
      bad([...ok, "--from", "0", "--to", "100000", "--step", "1"]),
      bad([...ok, "--from", "0", "--to", "5000", "--step", "250", "--t", "5"]),
      bad([...ok, "--from", "0", "--to", "500", "--step", "250", "--crop", "nope:missing"]),
    ]).toEqual([
      { code: 2, path: "to" },
      { code: 2, path: "step" },
      { code: 2, path: "out" },
      { code: 2, path: "from" },
      { code: 2, path: "from" },
      { code: 2, path: "step" },
      { code: 2, path: undefined },
      { code: 2, path: "crop" },
    ]);
  });

  test("exits 3 when tools/render is not installed", () => {
    const empty = fs.mkdtempSync(path.join(tmp, "empty-"));
    const r = run(
      ["film", ...base, "--from", "0", "--to", "500", "--step", "250", "--out", file(), "--json"],
      { renderDir: empty },
    );
    expect(r.code).toBe(3);
    expect(JSON.parse(r.stdout)).toMatchObject({ ok: false });
  });
});

// The CLI as a user runs it: jest's transform makes the same draw many times slower than tsx, so in-process time would measure jest.
withRender(
  "film of 20 frames at the default scale answers in under 10 s (the dev loop budget's jest limit)",
  () => {
    const out = file();
    const t0 = Date.now();
    const argv = ["film", "--level", "12", "--from", "0", "--to", "4750", "--step", "250"];
    const stdout = execFileSync(
      process.execPath,
      ["--import", "tsx", "tools/engine/cli.ts", ...argv, "--out", out, "--json"],
      { encoding: "utf8" },
    );
    const ms = Date.now() - t0;
    expect(JSON.parse(stdout).frames).toBe(20);
    // SPEC Loop budget: 5 s is the dev machine's target, jest fails above 10 s (as engine-loop-budget does); 5 s went red at 5.4 and 7.2 s under the full suite's load.
    // on CI the limit follows the runner (14.2 s there on 2026-12-04), as in engine-loop-budget
    expect(ms).toBeLessThan(10_000 * CI_TIMEOUT_FACTOR);
  },
  60000,
);
