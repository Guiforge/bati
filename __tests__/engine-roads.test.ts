/** @jest-environment node */

import assert from "node:assert/strict";
import * as content from "@/content/village/generated/index.node";
import {
  type Cell,
  cellKey,
  forEachCell,
  type Grid,
  getCell,
  makeGrid,
  setCell,
} from "@/src/engine/core/grid";
import { ART_CELL_PX, CELL_DP, type Point, project, unproject } from "@/src/engine/core/projection";
import { rngFromKey } from "@/src/engine/core/rng";
import {
  buildRoads,
  doorPoint,
  type RoadEdge,
  type RoadKind,
  type RoadNetwork,
  trafficOf,
} from "@/src/engine/roads/network";
import { drawnStage } from "@/src/engine/scene/buildings";
import { islandAt } from "@/src/engine/scene/island";
import type { BuildingId } from "@/src/engine/scene/types";

const ids = Object.keys(content.mapAt(12).layout.steps) as BuildingId[];
const roadsOf = () => content.mapAt(12).roads;
const width = (k: RoadKind) => roadsOf().kinds[k].width;

const standingFor = (level: number, pick: (id: BuildingId) => boolean = () => true) =>
  ids.filter((id) => (content.mapAt(12).layout.steps[id] ?? 99) <= level && pick(id));

const seededRank = (id: string) => 1 + Math.floor(rngFromKey(`door-rank-${id}`)() * 10);

/** The door of each standing building, through the stage the scene draws at its rank; none when nothing is drawn. */
function doorsOf(
  standing: readonly BuildingId[],
  rankOf: (id: string) => number = seededRank,
): Record<string, Point> {
  const out: Record<string, Point> = {};
  for (const id of standing) {
    const def = content.buildingOf(id);
    const found = drawnStage(def, rankOf(id), 0, "day");
    if (found)
      out[id] = doorPoint(content.mapAt(12).layout.plots[id], def, found.art.anchor as Point);
  }
  return out;
}

function network(level: number, standing: readonly BuildingId[], island?: Grid<Uint8Array>) {
  const m = content.mapAt(level);
  const isl = island ?? islandAt(content, level, standing);
  return {
    isl,
    m,
    net: buildRoads(m.layout, isl, doorsOf(standing), m.places, m.roads),
  };
}

const cellsOn = (g: Grid<Uint8Array>): number => g.data.reduce((n, v) => n + (v === 1 ? 1 : 0), 0);
const isStreet = (c: Cell): boolean => {
  const { layout } = content.mapAt(12);
  const k = layout.ground[c[1] - layout.origin]?.[c[0] - layout.origin];
  return k === "path" || k === "bridge";
};
const isOn = (g: Grid<Uint8Array>, c: Cell) => getCell(g, c) === 1;
/** G8L-10: a street cell is drawn when it is on a main street, or on the access path of a building with a door. */
function drawnStreet(doorIds: readonly string[]): (c: Cell) => boolean {
  const { places, roads, layout } = content.mapAt(12);
  const on = new Set<string>();
  for (const [k, t] of trafficOf(layout, places, roads))
    if (t === "main") for (const c of k.split(">")) on.add(c);
  for (const id of doorIds) for (const c of layout.island.access[id] ?? []) on.add(cellKey(c));
  return (c) => isStreet(c) && on.has(cellKey(c));
}
const edgeKey = (e: { from: Cell; to: Cell }) => `${cellKey(e.from)}>${cellKey(e.to)}`;
const edgeMap = (n: RoadNetwork) => new Map(n.edges.map((e) => [edgeKey(e), e.kind]));

/** The rule, written out: edges between shown street cells, ranked by Chebyshev distance. */
function reference(g: Grid<Uint8Array>, camp: boolean, doorIds: readonly string[]) {
  const drawn = drawnStreet(doorIds);
  const { places, roads, layout } = content.mapAt(12);
  const traffic = trafficOf(layout, places, roads);
  const rank = (c: Cell): RoadKind => {
    const d = Math.max(Math.abs(c[0] - places.roadRank[0]), Math.abs(c[1] - places.roadRank[1]));
    if (d <= 3) return "paving";
    if (d <= 7) return "stones";
    return "earth";
  };
  const out: RoadEdge[] = [];
  forEachCell(g, (from) => {
    for (const to of [
      [from[0] + 1, from[1]],
      [from[0], from[1] + 1],
    ] as const) {
      if (!(isOn(g, from) && isOn(g, to) && drawn(from) && drawn(to))) continue;
      const a = rank(from);
      const b = rank(to);
      const wide = width(a) >= width(b) ? a : b;
      out.push({
        from,
        to,
        kind: camp ? (roads.camp.kind as RoadKind) : wide,
        traffic: traffic.get(edgeKey({ from, to })) ?? "track",
      });
    }
  });
  return out;
}

describe("buildRoads", () => {
  test("an edge never goes narrower as the village grows, nor the square", () => {
    for (let i = 0; i < 40; i++) {
      const rng = rngFromKey(`roads-grow-${i}`);
      const l = 1 + Math.floor(rng() * 11);
      const small = standingFor(l, () => rng() < 0.4);
      const bigLevel = l + Math.floor(rng() * (13 - l));
      const big = [...new Set([...small, ...standingFor(bigLevel, () => rng() < 0.6)])];
      const a = network(l, small).net;
      const b = network(bigLevel, big).net;
      const wider = edgeMap(b);
      const bad = a.edges.filter((e) => {
        const k = wider.get(edgeKey(e));
        return k === undefined || width(k) < width(e.kind);
      });
      expect([i, bad]).toEqual([i, []]);
      expect([i, width(b.square) >= width(a.square)]).toEqual([i, true]);
    }
  });

  test("a camp island of 100 cells or fewer has only earth streets and an earth square", () => {
    const full = islandAt(content, 1, []);
    const { places } = content.mapAt(1);
    const small = makeGrid(Uint8Array, full.origin, full.size);
    forEachCell(full, (c, v) => {
      const d = Math.max(Math.abs(c[0] - places.roadRank[0]), Math.abs(c[1] - places.roadRank[1]));
      if (v === 1 && d <= 4) setCell(small, c, 1);
    });
    const count = cellsOn(small);
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(100);
    const { net } = network(1, [], small);
    expect(net.camp).toBe(true);
    expect(net.square).toBe("earth");
    expect(net.edges.length).toBeGreaterThan(0);
    expect(net.edges.filter((e) => e.kind !== "earth")).toEqual([]);
  });

  test("camp is true exactly when the island has roads.camp.maxCells cells or fewer", () => {
    const got: [number, boolean][] = [];
    const want: [number, boolean][] = [];
    for (let l = 1; l <= 12; l++) {
      const { isl, net } = network(l, standingFor(l));
      got.push([l, net.camp]);
      want.push([l, cellsOn(isl) <= roadsOf().camp.maxCells]);
    }
    expect(got).toEqual(want);
  });

  test("a camp island makes every edge the camp kind and the square the camp square kind", () => {
    const { net } = network(1, []);
    expect(net.camp).toBe(true);
    expect(net.square).toBe(roadsOf().camp.squareKind);
    expect(net.edges.map((e) => e.kind)).toEqual(net.edges.map(() => roadsOf().camp.kind));
  });

  test("edges are exactly the shown street neighbours, ranked by the wider end, in storage order", () => {
    for (let l = 3; l <= 12; l++) {
      const { isl, net } = network(l, standingFor(l));
      expect([l, net.camp]).toEqual([l, false]);
      const doorIds = Object.keys(doorsOf(standingFor(l)));
      expect([l, net.edges]).toEqual([l, reference(isl, false, doorIds)]);
    }
  });

  test("a door has a footpath to the nearest shown street cell exactly when that cell is not the top rank", () => {
    const { places, roads } = content.mapAt(12);
    const top = roads.rank.steps[0];
    assert(top);
    const topRank = (c: Cell) =>
      Math.max(Math.abs(c[0] - places.roadRank[0]), Math.abs(c[1] - places.roadRank[1])) <= top[0];
    let kept = 0;
    let dropped = 0;
    for (let i = 0; i < 25; i++) {
      const rng = rngFromKey(`roads-foot-${i}`);
      const l = 1 + Math.floor(rng() * 12);
      const standing = standingFor(l, () => rng() < 0.5);
      const { isl, net } = network(l, standing);
      const doors = doorsOf(standing);
      const drawn = drawnStreet(Object.keys(doors));
      const street: Cell[] = [];
      forEachCell(isl, (c, v) => {
        if (v === 1 && drawn(c)) street.push(c);
      });
      const dist = (d: Point, c: Cell) => (c[0] + 0.5 - d[0]) ** 2 + (c[1] + 0.5 - d[1]) ** 2;
      const want = Object.entries(doors).flatMap(([id, door]) => {
        const best = street.reduce((a, c) => (dist(door, c) < dist(door, a) ? c : a));
        if (topRank(best)) {
          dropped++;
          return [];
        }
        kept++;
        return [{ id, door, to: best }];
      });
      const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
      expect([i, [...net.footpaths].sort(byId)]).toEqual([i, want.sort(byId)]);
    }
    expect([kept > 0, dropped > 0]).toEqual([true, true]);
  });

  test("a door whose nearest street cell is a stones cell gets a footpath to it", () => {
    const { m, net } = network(12, ids);
    const doors = { hut: [5.5, 10.9] as Point };
    const got = buildRoads(m.layout, islandAt(content, 12, ids), doors, m.places, m.roads);
    expect(net.camp).toBe(false);
    // [5,10] is 7 from [12,11]: stones, under the paving limit of 3.
    expect(got.footpaths).toEqual([{ id: "hut", door: [5.5, 10.9], to: [5, 10] }]);
  });

  test("the campfire's door, next to the fire, gets no footpath on the full level 12 island", () => {
    const { m, isl } = network(12, ids);
    const doors = doorsOf(["campfire"], () => 10);
    expect(Object.keys(doors)).toEqual(["campfire"]);
    const got = buildRoads(m.layout, isl, doors, m.places, m.roads);
    expect(got.footpaths).toEqual([]);
  });

  test("no footpath when no street cell is shown", () => {
    const m = content.mapAt(1);
    const empty: Grid<Uint8Array> = {
      ...islandAt(content, 1, []),
      data: new Uint8Array(islandAt(content, 1, []).data.length),
    };
    const net = buildRoads(m.layout, empty, { campfire: [12.5, 11.5] }, m.places, m.roads);
    expect(net.footpaths).toEqual([]);
    expect(net.edges).toEqual([]);
  });

  test("on the full level 12 island the rank is paving near the fire, stones further, earth beyond 7", () => {
    const { net } = network(12, ids);
    const kind = (a: Cell, b: Cell) =>
      net.edges.find((e) => edgeKey(e) === edgeKey({ from: a, to: b }))?.kind;
    // distances to [12,11]: 10 -> 2 and 11 -> 1 paving; 5 -> 7 and 6 -> 6 stones; 1 -> 11 and 2 -> 10 earth.
    expect(kind([10, 10], [11, 10])).toBe("paving");
    expect(kind([5, 10], [6, 10])).toBe("stones");
    expect(kind([1, 10], [2, 10])).toBe("earth");
    // the wider end wins: 4 is earth (8), 5 is stones (7); 8 is stones (4), 9 is paving (3).
    expect(kind([4, 10], [5, 10])).toBe("stones");
    expect(kind([8, 10], [9, 10])).toBe("paving");
    expect(net.square).toBe("paving");
    expect(net.camp).toBe(false);
  });

  test("on the full level 12 island the exits are the east and south road ends, the west end is not a street", () => {
    const { net } = network(12, ids);
    expect(net.exits).toEqual([
      { side: "east", at: [19, 10] },
      { side: "south", at: [12, 19] },
    ]);
  });

  test("end stones sit on shown street cells and carry on into street cells off the island", () => {
    for (const l of [1, 5, 12]) {
      const { isl, net } = network(l, standingFor(l));
      const drawn = drawnStreet(Object.keys(doorsOf(standingFor(l))));
      const want: { at: Cell; toward: Cell }[] = [];
      forEachCell(isl, (at, v) => {
        if (v !== 1 || !drawn(at)) return;
        for (const toward of [
          [at[0] + 1, at[1]],
          [at[0] - 1, at[1]],
          [at[0], at[1] + 1],
          [at[0], at[1] - 1],
        ] as const)
          if (isStreet(toward) && getCell(isl, toward) === 0) want.push({ at, toward });
      });
      const key = (e: { at: Cell; toward: Cell }) => `${cellKey(e.at)}|${cellKey(e.toward)}`;
      expect([l, net.ends.map(key).sort()]).toEqual([l, want.map(key).sort()]);
    }
  });

  test("level 1 with nothing standing has end stones, each toward a cell off the island", () => {
    const { isl, net } = network(1, []);
    expect(net.ends.length).toBeGreaterThan(0);
    for (const e of net.ends) {
      expect([cellKey(e.at), getCell(isl, e.at)]).toEqual([cellKey(e.at), 1]);
      expect([cellKey(e.toward), getCell(isl, e.toward)]).toEqual([cellKey(e.toward), 0]);
    }
  });
});

describe("doorPoint", () => {
  const camp = () => content.buildingOf("campfire"); // footprint [1,1], scale 1.25
  const corner = content.mapAt(12).layout.plots.campfire; // [12, 11]
  const anchor: Point = [448, 1088];

  test("without a hand point the door is the footprint's front corner", () => {
    const def = camp();
    expect(doorPoint(corner, def, anchor)).toEqual([
      corner[0] + def.footprint[0],
      corner[1] + def.footprint[1],
    ]);
    expect(doorPoint(corner, def, anchor)).toEqual([13, 12]);
  });

  test("a hand point equal to the anchor gives the same door", () => {
    const a = doorPoint(corner, camp(), anchor, anchor);
    expect(a[0]).toBeCloseTo(13, 9);
    expect(a[1]).toBeCloseTo(12, 9);
  });

  test("a hand point is placed through the anchor at the building's scale", () => {
    const def = camp();
    // 76.8 art px up at scale 1.25 is 96 dp... in grid units both gx and gy drop by 0.5.
    const got = doorPoint(corner, def, anchor, [anchor[0], anchor[1] - 76.8]);
    const k = (def.scale * CELL_DP) / ART_CELL_PX;
    const front = project([13, 12]);
    const want = unproject([front[0], front[1] - 76.8 * k]);
    expect(got[0]).toBeCloseTo(want[0], 9);
    expect(got[1]).toBeCloseTo(want[1], 9);
    expect(got[0]).toBeCloseTo(12.5, 9);
    expect(got[1]).toBeCloseTo(11.5, 9);
  });

  test("a hand point far outside is clamped onto the footprint rectangle", () => {
    const def = camp();
    const right = doorPoint(corner, def, anchor, [anchor[0] + 100000, anchor[1]]);
    const left = doorPoint(corner, def, anchor, [anchor[0] - 100000, anchor[1]]);
    const up = doorPoint(corner, def, anchor, [anchor[0], anchor[1] - 100000]);
    const down = doorPoint(corner, def, anchor, [anchor[0], anchor[1] + 100000]);
    expect(right).toEqual([13, 11]);
    expect(left).toEqual([12, 12]);
    expect(up).toEqual([12, 11]);
    expect(down).toEqual([13, 12]);
  });
});
