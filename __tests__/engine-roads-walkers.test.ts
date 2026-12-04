/** @jest-environment node */
// G8L-28: the walker mechanism, on the walking fixture (the shipped content walks nobody, engine-shipped-walkers)
jest.mock("@/content/village/generated/index.node", () =>
  require("./helpers/walkingContent").walkingContent(),
);

import * as content from "@/content/village/generated/index.node";
import { maskOf } from "@/content/village/generated/masks";
import { staticOrder } from "@/content/village/generated/order";
import { roadsAt } from "@/content/village/generated/roads";
import { shadowsOf } from "@/content/village/generated/shadows";
import { planWave, waveInputFor } from "@/src/engine/behaviour/plan";
import { type Cell, getCell } from "@/src/engine/core/grid";
import { type Point, project, tileAt } from "@/src/engine/core/projection";
import { walkerCosts } from "@/src/engine/roads/costs";
import { buildRoads } from "@/src/engine/roads/network";
import { composeScene } from "@/src/engine/scene/compose";
import { standingAt } from "@/src/engine/scene/ground";
import { islandAt } from "@/src/engine/scene/island";
import { doorsAt } from "@/tools/engine/generate-roads";
import { villageInput } from "@/tools/engine/scene-cmd";

/** A path's subpaths as polygons: M/L corners, Q/T quadratics flattened to 8 steps (the square's blob). */
function polygons(d: string): Point[][] {
  const out: Point[][] = [];
  for (const sub of d.match(/M[^Z]*Z/g) ?? []) {
    const toks = [...sub.matchAll(/([MLQT])?(-?[\d.]+),(-?[\d.]+)/g)];
    const pts: Point[] = [];
    let cmd = "M";
    let cur: Point = [0, 0];
    let ctrl: Point = [0, 0];
    const quad = (c: Point, b: Point) => {
      for (let k = 1; k <= 8; k++) {
        const t = k / 8;
        pts.push([
          (1 - t) ** 2 * cur[0] + 2 * t * (1 - t) * c[0] + t * t * b[0],
          (1 - t) ** 2 * cur[1] + 2 * t * (1 - t) * c[1] + t * t * b[1],
        ]);
      }
      [ctrl, cur] = [c, b];
    };
    for (let i = 0; i < toks.length; i++) {
      const [, c, x, y] = toks[i] as RegExpMatchArray;
      cmd = c ?? cmd;
      const p: Point = [Number(x), Number(y)];
      if (cmd === "Q") {
        const [, , bx, by] = toks[++i] as RegExpMatchArray;
        quad(p, [Number(bx), Number(by)]);
      } else if (cmd === "T") quad([2 * cur[0] - ctrl[0], 2 * cur[1] - ctrl[1]], p);
      else {
        pts.push(p);
        cur = p;
      }
    }
    out.push(pts);
  }
  return out;
}

const inside = ([x, y]: Point, poly: readonly Point[]) => {
  let odd = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i] as Point;
    const [xj, yj] = poly[j] as Point;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) odd = !odd;
  }
  return odd;
};

describe("walkers walk on the drawn road (G8L-04b)", () => {
  test.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])(
    "level %i: every street cell centre a walker passes lies inside a road band",
    (level) => {
      const m = content.mapAt(level);
      const net = buildRoads(
        m.layout,
        islandAt(content, level, standingAt(content, level)),
        doorsAt(level, standingAt(content, level)),
        m.places,
        m.roads,
      );
      const polys = Object.values(roadsAt(level)).flatMap((p) => polygons(p.d));
      const cells = new Map(
        net.edges.flatMap((e) => [e.from, e.to]).map((c) => [`${c[0]},${c[1]}`, c]),
      );
      const off = [...cells.keys()].filter((k) => {
        const c = cells.get(k) as readonly [number, number];
        const at = project([c[0] + 0.5, c[1] + 0.5]);
        return !polys.some((p) => inside(at, p));
      });
      expect([level, cells.size > 0, off]).toEqual([level, true, []]);
    },
  );
});

/** The trader plan of the CLI's default village at `level` on `day`. */
function planAt(level: number, day: number, party: boolean) {
  const input = villageInput(level, "day", null, "standard", day);
  const scene = composeScene(input, content, {
    roads: roadsAt,
    shadows: shadowsOf,
    order: staticOrder(),
    masks: maskOf,
  });
  return planWave(
    waveInputFor({
      content,
      input,
      scene,
      startMs: day * 7919,
      waveSinceMount: 0,
      start: {},
      party,
      favoured: null,
    }),
  );
}

/** The cells a straight walk run crosses, both ends included. */
const runCells = (from: Point, to: Point): Cell[] => {
  const [f, t] = [tileAt(from), tileAt(to)];
  const n = Math.max(Math.abs(t[0] - f[0]), Math.abs(t[1] - f[1]));
  return Array.from(
    { length: n + 1 },
    (_, i): Cell => [f[0] + Math.sign(t[0] - f[0]) * i, f[1] + Math.sign(t[1] - f[1]) * i],
  );
};

/** Every cell centre the traders' walk segments cross at `level`, over 20 days, with and without the party. */
const walkCells = (level: number): Cell[] =>
  Array.from({ length: 20 }, (_, day) => [false, true].map((p) => planAt(level, day, p)))
    .flat()
    .flatMap((plan) => plan.actors.filter((a) => a.kind === "trader"))
    .flatMap((a) => a.segments.filter((s) => s.state === "walk"))
    .flatMap((s) => runCells(s.from, s.to));

describe("walkers pay the road price only on a drawn road (G8L-10c)", () => {
  // G8L-10 stopped drawing path cells walkers still priced as road: 32 of 212 walk points at level 1 were on one
  test.each([1, 6, 12])(
    "level %i: every walk point a walker crosses at the road price lies inside a road band",
    (level) => {
      const polys = Object.values(roadsAt(level)).flatMap((p) => polygons(p.d));
      const costs = walkerCosts(
        content,
        level,
        islandAt(content, level, standingAt(content, level)),
      );
      const road = content.mapAt(level).roads.costs.path;
      const cells = walkCells(level);
      const off = cells.filter(
        (c) =>
          getCell(costs, c) === road &&
          !polys.some((p) => inside(project([c[0] + 0.5, c[1] + 0.5]), p)),
      );
      expect([
        level,
        cells.length > 0,
        [...new Set(off.map((c) => `${c[0]},${c[1]}`))].sort(),
      ]).toEqual([level, true, []]);
    },
  );
});
