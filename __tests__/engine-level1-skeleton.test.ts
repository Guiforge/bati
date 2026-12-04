/** @jest-environment node */
import assert from "node:assert/strict";
import * as content from "@/content/village/generated/index.node";
import layout from "@/content/village/map/layout.json";
import water from "@/content/village/map/water.json";
import { project, tileAt } from "@/src/engine/core/projection";
import { buildStream } from "@/src/engine/scene/stream";
import { waterChain } from "@/src/engine/scene/water";
import { runRoads } from "@/tools/engine/roads-cmd";

type Cell = [number, number];
type Edge = { from: Cell; to: Cell };
type Report = { edges: Edge[]; unreachable: unknown[] };

function roadsAt(level: number): Report {
  const out = runRoads(["--level", String(level), "--json"]);
  assert.equal(out.code, 0);
  return JSON.parse(out.stdout) as Report;
}

const key = (c: Cell) => `${c[0]},${c[1]}`;

/** Independent loops of the graph: E - V + C. */
function loops(edges: Edge[]): number {
  const parent = new Map<string, string>();
  const find = (a: string): string => {
    const p = parent.get(a) ?? a;
    if (p === a) {
      parent.set(a, a);
      return a;
    }
    const r = find(p);
    parent.set(a, r);
    return r;
  };
  for (const e of edges) parent.set(find(key(e.from)), find(key(e.to)));
  const roots = new Set([...parent.keys()].map(find));
  return edges.length - parent.size + roots.size;
}

describe("level-1 skeleton", () => {
  test("the level-1 road network has fewer than 5 independent loops", () => {
    expect(loops(roadsAt(1).edges)).toBeLessThan(5);
  });

  test.each([1, 6, 12])("nothing is unreachable at level %i", (level) => {
    expect(roadsAt(level).unreachable).toEqual([]);
  });

  // Swings of the ribbon's centre line off the chord between its ends, in cells: the peak of each run of one side.
  function swings(): number[] {
    const { points } = buildStream(content.waterConfig());
    const n = points.length / 2; // the widest bank's outline: left side, then right side reversed
    const mid = Array.from({ length: n }, (_, i): [number, number] => {
      const l = points[i];
      const r = points[2 * n - 1 - i];
      assert(l && r);
      return [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2];
    });
    const a = mid[0];
    const b = mid[n - 1];
    assert(a && b);
    const o = project([0, 0]);
    const u = project([1, 0]);
    const cell = Math.hypot(u[0] - o[0], u[1] - o[1]);
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const len = Math.hypot(dx, dy);
    const peaks: number[] = [];
    let cur = 0;
    for (const p of mid) {
      const v = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / len / cell;
      if (Math.sign(v) !== Math.sign(cur) && Math.abs(v) > 0.05) {
        peaks.push(cur);
        cur = v;
      } else if (Math.abs(v) > Math.abs(cur)) cur = v;
    }
    return [...peaks, cur];
  }

  // The cells stay on gx 2 (the legacy pieces and constants/isoOrdre.json read them); the ribbon bends.
  test("the stream bends: at least 4 alternating swings of 0.35 cell or more off its axis (0.2 at amplitude 0.25)", () => {
    const big = swings().filter((p) => Math.abs(p) >= 0.35);
    expect(big.length).toBeGreaterThanOrEqual(4);
    expect(big.every((p, i) => i === 0 || Math.sign(p) !== Math.sign(big[i - 1] ?? 0))).toBe(true);
  });

  test("the stream's water band covers no path, rock or grove cell beside it", () => {
    const { stream } = buildStream(content.waterConfig());
    const over = new Set<string>();
    for (const p of stream.band.replace(/[MZ]/g, "").split("L")) {
      const [x, y] = tileAt(p.split(",").map(Number) as [number, number]);
      const k = layout.ground[y - layout.origin]?.[x - layout.origin];
      if (k === "path" || k === "rocks" || k === "grove") over.add(`${x},${y}:${k}`);
    }
    expect([...over]).toEqual([]);
  });

  test("the stream ribbon is still one chain covering every water cell", () => {
    const cfg = content.waterConfig();
    expect(waterChain(cfg)).toHaveLength(
      cfg.water.length + cfg.bridges.length + cfg.waterfalls.length,
    );
  });

  test("every water ground cell of the layout is in the water list", () => {
    const listed = new Set((water.water as Cell[]).map(key));
    const stray = layout.ground.flatMap((row, y) =>
      row.flatMap((k, x) =>
        k === "water" && !listed.has(key([x + layout.origin, y + layout.origin])) ? [[x, y]] : [],
      ),
    );
    expect(stray).toEqual([]);
  });
});
