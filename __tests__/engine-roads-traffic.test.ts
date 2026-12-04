/** @jest-environment node */

import * as content from "@/content/village/generated/index.node";
import { cellKey } from "@/src/engine/core/grid";
import { buildRoads, trafficOf } from "@/src/engine/roads/network";
import { standingAt } from "@/src/engine/scene/ground";
import { islandAt } from "@/src/engine/scene/island";
import { footpathPath, networkBands, type Wander } from "@/src/engine/scene/roads";
import { doorsAt } from "@/tools/engine/generate-roads";

const edgeKey = (e: { from: readonly [number, number]; to: readonly [number, number] }) =>
  `${cellKey(e.from)}>${cellKey(e.to)}`;

describe("road traffic (G8L-04)", () => {
  test("a road end's route is main, two plots' shared stretch a lane, one plot's a track, an unused spur nothing", () => {
    // . P . . .
    // P P P P P   anchor (2,1), road end (4,1)
    // . P . . .   plots at (0,0) and (0,2)
    const P = "path";
    const g = "grass";
    const layout = {
      origin: 0,
      ground: [
        [g, P, g, g, g],
        [P, P, P, P, P],
        [g, P, g, g, g],
      ],
      plots: { a: [0, 2], b: [0, 0] },
    };
    const places = { roadRank: [2, 1], roadEnds: [[4, 1]] };
    const roads = {
      rank: { anchor: "place:roadRank" },
      traffic: { through: 4, lane: 2, widths: { main: 1, lane: 0.6, track: 0.4 } },
    };
    const got = Object.fromEntries(trafficOf(layout as never, places as never, roads as never));
    expect(got).toEqual({
      "2,1>3,1": "main",
      "3,1>4,1": "main",
      "1,1>2,1": "lane",
      "0,1>1,1": "track",
      "1,0>1,1": "track",
    });
  });

  test("an edge has the same traffic at every level, so a road never narrows as the village grows", () => {
    const { traffic } = content.mapAt(12).roads;
    expect(traffic.widths.main).toBeGreaterThan(traffic.widths.lane);
    expect(traffic.widths.lane).toBeGreaterThan(traffic.widths.track);
    const seen = new Map<string, string>();
    for (let level = 1; level <= 12; level++) {
      const m = content.mapAt(level);
      const net = buildRoads(
        m.layout,
        islandAt(content, level, standingAt(content, level)),
        doorsAt(level, standingAt(content, level)),
        m.places,
        m.roads,
      );
      const changed = net.edges.filter((e) => (seen.get(edgeKey(e)) ?? e.traffic) !== e.traffic);
      expect([level, changed]).toEqual([level, []]);
      for (const e of net.edges) seen.set(edgeKey(e), e.traffic);
    }
  });

  test("the full village has one main street network to its road ends, and lanes and tracks off it", () => {
    const m = content.mapAt(12);
    const net = buildRoads(
      m.layout,
      islandAt(content, 12, standingAt(content, 12)),
      doorsAt(12, standingAt(content, 12)),
      m.places,
      m.roads,
    );
    const count = (t: string) => net.edges.filter((e) => e.traffic === t).length;
    expect(count("main")).toBeGreaterThan(0);
    expect(count("lane")).toBeGreaterThan(0);
    // owner call 2026-11-29 (Fable): the 44 main edges follow network.ts's rule (road-end routes and one trunk serving
    // 4+ plots), and demoting the trunk would stop drawing it; the hierarchy holds as main below lane plus track
    expect(count("main")).toBeLessThan(count("lane") + count("track"));
    // the south exit's column and the east road end's row (places.json roadEnds) are main
    const main = new Set(net.edges.filter((e) => e.traffic === "main").map(edgeKey));
    expect(main.has("12,15>12,16")).toBe(true);
    expect(main.has("17,10>18,10")).toBe(true);
  });
});

describe("road bands across cells (G8L-04)", () => {
  const wander = content.mapAt(12).roads.wander as Wander;
  // a staircase: east, south, east, south, east
  const cells: [number, number][] = [
    [4, 4],
    [5, 4],
    [5, 5],
    [6, 5],
    [6, 6],
    [7, 6],
  ];
  const edges = cells
    .slice(1)
    .map((to, i) => ({ from: cells[i] as [number, number], to, width: 0.6 }));

  test("a staircase's inner corners are pulled toward its diagonal, never more than 0.4 cell from their centre", () => {
    const bands = networkBands(edges, wander);
    for (const c of cells) {
      const p = bands.node(c);
      expect(p).toBeDefined();
      expect(Math.abs((p?.[0] ?? 99) - c[0] - 0.5)).toBeLessThanOrEqual(0.4 + 1e-9);
      expect(Math.abs((p?.[1] ?? 99) - c[1] - 0.5)).toBeLessThanOrEqual(0.4 + 1e-9);
    }
    // (5,4) is an outer corner of the stair: smoothing moves it toward (4.5,4.5)-(5.5,5.5), down and left
    const corner = bands.node([5, 4]);
    expect((corner?.[1] ?? 0) - (corner?.[0] ?? 0)).toBeGreaterThan(-1 + 0.2);
  });

  test("a run node gets no disc, an end does, and every band is a closed path", () => {
    const { d } = networkBands(edges, wander);
    expect(d.size).toBe(edges.length);
    for (const path of d.values()) expect(path).toMatch(/^M[^Z]+Z(M[^Z]+Z)*$/);
    const subpaths = (k: string) => (d.get(k)?.match(/M/g) ?? []).length;
    expect(subpaths("4,4>5,4")).toBe(2); // ribbon + the end's disc
    expect(subpaths("5,4>5,5")).toBe(1); // a run edge: the ribbon alone
  });

  test("a footpath is a ribbon and an apron at the door", () => {
    const d = footpathPath([5.5, 5.5], [5, 7], 0.34, 0.55, wander);
    expect((d.match(/M/g) ?? []).length).toBe(2);
    expect(d.endsWith("Z")).toBe(true);
  });
});
