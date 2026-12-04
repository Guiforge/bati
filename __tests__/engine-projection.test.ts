/**
 * @jest-environment node
 */
import assert from "node:assert/strict";
import {
  ART_CELL_PX,
  artToMap,
  CELL_DP,
  diamondPath,
  type Point,
  project,
  type Rect,
  tileAt,
  tiles,
  unproject,
} from "@/src/engine/core/projection";
import { rngFromKey } from "@/src/engine/core/rng";

describe("engine projection", () => {
  test("project takes the cell width as its last argument, 48 by default (CELL_DP)", () => {
    expect([project([1, 0]), project([1, 0], 0, 96)]).toEqual([
      [CELL_DP / 2, CELL_DP / 4],
      [48, 24],
    ]);
  });

  test("project puts the origin at 0,0 and one cell right-down at half a cell across, a quarter down", () => {
    expect([project([0, 0]), project([1, 0]), project([0, 1]), project([1, 1])]).toEqual([
      [0, 0],
      [24, 12],
      [-24, 12],
      [0, 24],
    ]);
  });

  test("project keeps negative cells on the opposite side of the origin", () => {
    expect(project([-2, -1])).toEqual([-24, -36]);
  });

  test("project adds the x offset", () => {
    expect(project([1, 1], 696)).toEqual([696, 24]);
  });

  test("unproject inverts project on integer cells, negatives included", () => {
    const cells: [number, number][] = [
      [0, 0],
      [5, 3],
      [-9, 4],
      [-3, -7],
      [19, 19],
    ];
    expect(cells.map((c) => unproject(project(c)))).toEqual(cells);
  });

  test("unproject inverts project on fractional cells", () => {
    const p = unproject(project([2.25, -1.5]));
    expect([p[0], p[1]]).toEqual([2.25, -1.5]);
  });

  test("tileAt of a tile centre is that tile, and a corner belongs to the tile behind it", () => {
    expect([tileAt(project([4.5, 6.5])), tileAt(project([4, 6]))]).toEqual([
      [4, 6],
      [3, 5],
    ]);
  });

  test("artToMap scales art px and adds the sprite origin", () => {
    expect(artToMap([384, 192], { origin: [10, 20], scale: CELL_DP / ART_CELL_PX })).toEqual([
      58, 44,
    ]);
  });

  test("diamondPath of the origin cell is the four projected corners, closed", () => {
    expect(diamondPath([0, 0])).toBe("M0,0L24,12L0,24L-24,12Z");
  });

  test("diamondPath of a negative cell walks cell, right, bottom, left", () => {
    expect(diamondPath([-2, -1])).toBe("M-24,-36L0,-24L-24,-12L-48,-24Z");
  });

  test("diamondPath applies the x offset and the cell width", () => {
    expect(diamondPath([1, 1], 696, 96)).toBe("M696,48L744,72L696,96L648,72Z");
  });

  test("diamondPath vertices parsed back are the cell corners through unproject and tileAt", () => {
    const path = diamondPath([3, -4], 100, 64);
    const nums = (path.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    const pts: Point[] = [0, 2, 4, 6].map(
      (i): Point => [nums[i] ?? Number.NaN, nums[i + 1] ?? Number.NaN],
    );
    expect(pts.map((p) => unproject(p, 100, 64))).toEqual([
      [3, -4],
      [4, -4],
      [4, -3],
      [3, -3],
    ]);
    expect(pts.map((p) => tileAt(p, 100, 64))).toEqual([
      [2, -5],
      [3, -5],
      [3, -4],
      [2, -4],
    ]);
  });

  test("tiles at 2.625 px per dp cut 1392x732 into 390 dp tiles on a 389 dp step, clipped at the edge", () => {
    expect(tiles(2.625, { x: 0, y: 0, w: 1392, h: 732 })).toEqual([
      { x: 0, y: 0, w: 390, h: 390 },
      { x: 389, y: 0, w: 390, h: 390 },
      { x: 778, y: 0, w: 390, h: 390 },
      { x: 1167, y: 0, w: 225, h: 390 },
      { x: 0, y: 389, w: 390, h: 343 },
      { x: 389, y: 389, w: 390, h: 343 },
      { x: 778, y: 389, w: 390, h: 343 },
      { x: 1167, y: 389, w: 225, h: 343 },
    ]);
  });

  test("tiles on 200 seeded ratios and areas are the full grid, under 1024 px, overlapping by 1 dp, inside the area", () => {
    const rng = rngFromKey("projection-tiles");
    const ratios = [1.5, 2.75, 3.5, ...Array.from({ length: 200 }, () => 1 + rng() * 3.5)];
    const problems: unknown[] = [];
    for (const ratio of ratios) {
      const area: Rect = {
        x: rng() * 1000 - 500,
        y: rng() * 1000 - 500,
        w: 1.5 + rng() * 2998.5,
        h: 1.5 + rng() * 2998.5,
      };
      const out = tiles(ratio, area);
      const xs = [...new Set(out.map((t) => t.x))].sort((p, q) => p - q);
      const ys = [...new Set(out.map((t) => t.y))].sort((p, q) => p - q);
      const gapsAlong = (v: number[], axis: "x" | "y", size: "w" | "h") =>
        v.slice(0, -1).map((c, i) => {
          const t = out.find((o) => o[axis] === c);
          assert(t);
          return (v[i + 1] ?? Number.NaN) - (t[axis] + t[size]);
        });
      const lastX = out.find((t) => t.x === xs[xs.length - 1]);
      const lastY = out.find((t) => t.y === ys[ys.length - 1]);
      const bad =
        out.length !== xs.length * ys.length ||
        ys.some((y) => xs.some((x) => !out.some((t) => t.x === x && t.y === y))) ||
        out.some(
          (t) =>
            t.w * ratio > 1024 ||
            t.h * ratio > 1024 ||
            t.x < area.x ||
            t.y < area.y ||
            t.x + t.w > area.x + area.w + 1e-9 ||
            t.y + t.h > area.y + area.h + 1e-9,
        ) ||
        gapsAlong(xs, "x", "w").some((g) => Math.abs(g + 1) > 1e-9) ||
        gapsAlong(ys, "y", "h").some((g) => Math.abs(g + 1) > 1e-9) ||
        xs[0] !== area.x ||
        ys[0] !== area.y ||
        Math.abs((lastX?.x ?? 0) + (lastX?.w ?? 0) - (area.x + area.w)) > 1e-9 ||
        Math.abs((lastY?.y ?? 0) + (lastY?.h ?? 0) - (area.y + area.h)) > 1e-9;
      if (bad) problems.push({ ratio, area });
    }
    expect(problems).toEqual([]);
  });

  test.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, 1000])(
    "tiles throws a RangeError on a ratio of %p",
    (ratio) => {
      expect(() => tiles(ratio, { x: 0, y: 0, w: 100, h: 100 })).toThrow(RangeError);
    },
  );

  test.each([
    { x: 0, y: 0, w: 0, h: 10 },
    { x: 0, y: 0, w: 10, h: 0 },
    { x: 0, y: 0, w: -5, h: 10 },
  ])("tiles throws a RangeError on the empty area %p", (area) => {
    expect(() => tiles(2, area)).toThrow(RangeError);
  });

  test("tiles of an area 1 dp or narrower is one tile of the area itself", () => {
    expect(tiles(2, { x: 0, y: 0, w: 1, h: 1 })).toEqual([{ x: 0, y: 0, w: 1, h: 1 }]);
    expect(tiles(2, { x: 5, y: 5, w: 0.5, h: 10 })).toEqual([{ x: 5, y: 5, w: 0.5, h: 10 }]);
  });

  test.each([
    { x: Number.NaN, y: 0, w: 10, h: 10 },
    { x: 0, y: Number.NaN, w: 10, h: 10 },
    { x: Number.NEGATIVE_INFINITY, y: 0, w: 10, h: 10 },
    { x: 0, y: Number.POSITIVE_INFINITY, w: 10, h: 10 },
    { x: 0, y: 0, w: Number.POSITIVE_INFINITY, h: 10 },
    { x: 0, y: 0, w: 10, h: Number.POSITIVE_INFINITY },
    { x: 0, y: 0, w: Number.NaN, h: 10 },
    { x: 0, y: 0, w: 10, h: Number.NaN },
  ])("tiles throws a RangeError on the non finite area %p", (area) => {
    expect(() => tiles(2, area)).toThrow(RangeError);
  });

  test("diamondPath rounds every coordinate to 1e-3", () => {
    expect(diamondPath([1, 2], 0.1, 100 / 3)).toBe(
      "M-16.567,25L0.1,33.333L-16.567,41.667L-33.233,33.333Z",
    );
  });

  test("tileAt on an edge between two tiles is the tile behind it", () => {
    expect([tileAt(project([4, 6.5])), tileAt(project([4.5, 6]))]).toEqual([
      [3, 6],
      [4, 5],
    ]);
  });

  test("tileAt on 500 seeded points on a vertical edge gx is the tile at gx-1", () => {
    const rng = rngFromKey("projection-tileat-edge");
    const wrong: unknown[] = [];
    for (let i = 0; i < 500; i++) {
      const gx = Math.floor(rng() * 40) - 10;
      const gy = Math.floor(rng() * 40) - 10;
      const fy = 0.01 + rng() * 0.98;
      const t = tileAt(project([gx, gy + fy]));
      if (t[0] !== gx - 1 || t[1] !== gy) wrong.push({ gx, gy, fy, t });
    }
    expect(wrong).toEqual([]);
  });

  test("unproject inverts project within 1e-9 on 2000 seeded fractional cells, offsets and cell widths", () => {
    const rng = rngFromKey("projection-roundtrip-cells");
    let worst = 0;
    for (let i = 0; i < 2000; i++) {
      const c: Point = [rng() * 40 - 10, rng() * 40 - 10];
      const o = rng() * 2000 - 1000;
      const d = [48, 96, 128][Math.floor(rng() * 3)] ?? 48;
      const r = unproject(project(c, o, d), o, d);
      worst = Math.max(worst, Math.abs(r[0] - c[0]), Math.abs(r[1] - c[1]));
    }
    expect(worst).toBeLessThan(1e-9);
  });

  test("tileAt of a point strictly inside a cell is that cell on 2000 seeded integer cells", () => {
    const rng = rngFromKey("projection-tileat-inside");
    const wrong: unknown[] = [];
    for (let i = 0; i < 2000; i++) {
      const gx = Math.floor(rng() * 40) - 10;
      const gy = Math.floor(rng() * 40) - 10;
      const fx = 0.01 + rng() * 0.98;
      const fy = 0.01 + rng() * 0.98;
      const o = rng() * 2000 - 1000;
      const d = [48, 96, 128][Math.floor(rng() * 3)] ?? 48;
      const t = tileAt(project([gx + fx, gy + fy], o, d), o, d);
      if (t[0] !== gx || t[1] !== gy) wrong.push({ gx, gy, fx, fy, t });
    }
    expect(wrong).toEqual([]);
  });

  test("project inverts unproject within 1e-9 on 2000 seeded map points", () => {
    const rng = rngFromKey("projection-roundtrip-points");
    let worst = 0;
    for (let i = 0; i < 2000; i++) {
      const p: Point = [rng() * 2000 - 1000, rng() * 1000 - 500];
      const o = rng() * 2000 - 1000;
      const d = [48, 96, 128][Math.floor(rng() * 3)] ?? 48;
      const r = project(unproject(p, o, d), o, d);
      worst = Math.max(worst, Math.abs(r[0] - p[0]), Math.abs(r[1] - p[1]));
    }
    expect(worst).toBeLessThan(1e-9);
  });
});
