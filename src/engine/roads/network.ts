// Road network: street cells, rank, footpaths, end stones and exits (G6-14).

import { type Cell, forEachCell, type Grid, getCell } from "../core/grid";
import { ART_CELL_PX, artToMap, CELL_DP, type Point, project, unproject } from "../core/projection";
import type { BuildingContent, Content } from "../scene/types";

type MapContent = ReturnType<Content["mapAt"]>;

export type RoadKind = "earth" | "stones" | "paving";
/** How much walking an edge carries, which sets its width (roads.json `traffic`): the routes out of the village are the main street. */
export type RoadTraffic = "main" | "lane" | "track";
/** Between two 4-neighbour street cells, `to` is `from` + (1,0) or (0,1); listed once, storage order of `from` (gy outer, gx inner), then +gx before +gy. `kind` is the material by rank, `traffic` the width class. */
export type RoadEdge = { from: Cell; to: Cell; kind: RoadKind; traffic: RoadTraffic };
/** From a door point (grid units) to the nearest shown street cell. */
export type Footpath = { id: string; door: Point; to: Cell };
/** A shown street cell whose street carries on into `toward`, a street cell off the island. */
export type EndStone = { at: Cell; toward: Cell };
export type RoadExit = { side: "west" | "east" | "south"; at: Cell };
export type RoadNetwork = {
  camp: boolean;
  square: RoadKind;
  edges: RoadEdge[];
  footpaths: Footpath[];
  ends: EndStone[];
  exits: RoadExit[];
};

const isStreet = (layout: MapContent["layout"], c: Cell): boolean => {
  const k = layout.ground[c[1] - layout.origin]?.[c[0] - layout.origin];
  return k === "path" || k === "bridge";
};

/** A door's footpath goes to the nearest shown street cell, and is dropped when that cell is on the top rank step (the square). */
function footpathsOf(
  streets: Cell[],
  doors: Readonly<Record<string, Point>>,
  rank: (c: Cell) => RoadKind,
  top: string | undefined,
): Footpath[] {
  const out: Footpath[] = [];
  if (streets.length > 0)
    for (const [id, door] of Object.entries(doors)) {
      const dist = (c: Cell) => (c[0] + 0.5 - door[0]) ** 2 + (c[1] + 0.5 - door[1]) ** 2;
      const to = streets.reduce((a, c) => (dist(c) < dist(a) ? c : a));
      if (rank(to) !== top) out.push({ id, door, to });
    }
  return out;
}

function endsOf(
  layout: MapContent["layout"],
  island: Grid<Uint8Array>,
  streets: Cell[],
): EndStone[] {
  const out: EndStone[] = [];
  for (const at of streets)
    for (const toward of [
      [at[0] + 1, at[1]],
      [at[0] - 1, at[1]],
      [at[0], at[1] + 1],
      [at[0], at[1] - 1],
    ] as const)
      if (isStreet(layout, toward) && getCell(island, toward) === 0) out.push({ at, toward });
  return out;
}

const key = (c: Cell) => `${c[0]},${c[1]}`;

/** Every street cell of the layout, island or not, in storage order. */
function layoutStreets(layout: MapContent["layout"]): Cell[] {
  const out: Cell[] = [];
  layout.ground.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c: Cell = [x + layout.origin, y + layout.origin];
      if (isStreet(layout, c)) out.push(c);
    }
  });
  return out;
}

/** The breadth-first tree of the layout's streets from `start`, trying +gx, -gx, +gy, -gy: each reached cell's parent. */
function treeFrom(layout: MapContent["layout"], start: Cell): Map<string, Cell> {
  const parent = new Map<string, Cell>();
  const seen = new Set([key(start)]);
  const queue: Cell[] = [start];
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q] as Cell;
    for (const n of [
      [c[0] + 1, c[1]],
      [c[0] - 1, c[1]],
      [c[0], c[1] + 1],
      [c[0], c[1] - 1],
    ] as Cell[]) {
      if (!isStreet(layout, n) || seen.has(key(n))) continue;
      seen.add(key(n));
      parent.set(key(n), c);
      queue.push(n);
    }
  }
  return parent;
}

/** Every 4-neighbour pair of the layout's street cells, island or not: the graph the road curves follow at every level. */
export function layoutStreetEdges(layout: MapContent["layout"]): { from: Cell; to: Cell }[] {
  return layoutStreets(layout).flatMap((c) =>
    (
      [
        [c[0] + 1, c[1]],
        [c[0], c[1] + 1],
      ] as Cell[]
    )
      .filter((n) => isStreet(layout, n))
      .map((to) => ({ from: c, to })),
  );
}

/**
 * Each layout street edge's traffic, island or not, so an edge keeps its class at every level: the trips from the
 * street cell nearest the rank anchor to the street cell nearest each plot (1 each) and to each road end
 * (`traffic.through` each), along a breadth-first tree that tries +gx, -gx, +gy, -gy in that order. An edge with
 * `through` trips or more is main, `lane` or more a lane, else a track. Keyed `gx,gy>gx,gy` as `from>to`. Only the
 * drawing reads it: walkers keep their own costs.
 */
export function trafficOf(
  layout: MapContent["layout"],
  places: MapContent["places"],
  roads: MapContent["roads"],
): Map<string, RoadTraffic> {
  const streets = layoutStreets(layout);
  const out = new Map<string, RoadTraffic>();
  if (streets.length === 0) return out;
  const anchor = (places as Readonly<Record<string, unknown>>)[
    roads.rank.anchor.slice("place:".length)
  ] as Cell;
  const nearest = (p: Point) => {
    const d = (c: Cell) => (c[0] + 0.5 - p[0]) ** 2 + (c[1] + 0.5 - p[1]) ** 2;
    return streets.reduce((a, c) => (d(c) < d(a) ? c : a));
  };
  const parent = treeFrom(layout, nearest([anchor[0] + 0.5, anchor[1] + 0.5]));
  const trips = new Map<string, number>();
  const walk = (to: Cell, n: number) => {
    for (let c = to, p = parent.get(key(c)); p; c = p, p = parent.get(key(c))) {
      const [a, b] = c[0] + c[1] < p[0] + p[1] ? [c, p] : [p, c];
      trips.set(`${key(a)}>${key(b)}`, (trips.get(`${key(a)}>${key(b)}`) ?? 0) + n);
    }
  };
  for (const at of Object.values(layout.plots)) walk(nearest([at[0] + 0.5, at[1] + 0.5]), 1);
  for (const at of places.roadEnds)
    walk(nearest([at[0] + 0.5, at[1] + 0.5]), roads.traffic.through);
  for (const [k, n] of trips)
    out.set(k, n >= roads.traffic.through ? "main" : n >= roads.traffic.lane ? "lane" : "track");
  return out;
}

/** The street cells drawn, keyed `gx,gy`, island or not: a main street, or the access path of a building that stands here (one of `withDoor`), so no road runs to an empty plot (G8L-10). Walkers read it too (`walkerCosts`). */
export function usedStreets(
  layout: MapContent["layout"],
  withDoor: readonly string[],
  traffic: ReadonlyMap<string, RoadTraffic>,
): Set<string> {
  const used = new Set<string>();
  for (const [k, t] of traffic) if (t === "main") for (const c of k.split(">")) used.add(c);
  for (const id of withDoor) for (const c of layout.island.access[id] ?? []) used.add(key(c));
  return used;
}

export function buildRoads(
  layout: MapContent["layout"],
  island: Grid<Uint8Array>,
  doors: Readonly<Record<string, Point>>,
  places: MapContent["places"],
  roads: MapContent["roads"],
): RoadNetwork {
  const traffic = trafficOf(layout, places, roads);
  const used = usedStreets(layout, Object.keys(doors), traffic);
  const shown = (c: Cell) => getCell(island, c) === 1 && isStreet(layout, c) && used.has(key(c));
  const streets: Cell[] = [];
  let cells = 0;
  forEachCell(island, (c, v) => {
    cells += v;
    if (shown(c)) streets.push(c);
  });
  const camp = cells <= roads.camp.maxCells;
  const anchor = (places as Readonly<Record<string, unknown>>)[
    roads.rank.anchor.slice("place:".length)
  ] as Cell;
  const rank = (c: Cell): RoadKind => {
    const d = Math.max(Math.abs(c[0] - anchor[0]), Math.abs(c[1] - anchor[1]));
    const step = roads.rank.steps.find(([limit]) => d <= limit);
    return (step ? step[1] : roads.rank.else) as RoadKind;
  };
  const width = (k: RoadKind) => roads.kinds[k].width;
  const edges: Omit<RoadEdge, "traffic">[] = [];
  for (const from of streets)
    for (const to of [
      [from[0] + 1, from[1]],
      [from[0], from[1] + 1],
    ] as const) {
      if (!shown(to)) continue;
      const a = rank(from);
      const b = rank(to);
      edges.push({
        from,
        to,
        kind: camp ? (roads.camp.kind as RoadKind) : width(a) >= width(b) ? a : b,
      });
    }
  const footpaths = footpathsOf(streets, doors, rank, roads.rank.steps[0]?.[1]);
  const ends = endsOf(layout, island, streets);
  const sides = ["west", "east", "south"] as const;
  const exits: RoadExit[] = [];
  places.roadEnds.forEach((at, i) => {
    if (shown(at)) exits.push({ side: sides[i] as RoadExit["side"], at });
  });
  return {
    camp,
    square: camp ? (roads.camp.squareKind as RoadKind) : rank(anchor),
    edges: edges.map((e) => ({
      ...e,
      traffic: traffic.get(`${key(e.from)}>${key(e.to)}`) ?? "track",
    })),
    footpaths,
    ends,
    exits,
  };
}

/** A building's door in grid units: the hand point `door` (canvas px) placed through the stage `anchor`, else the anchor (the footprint's front corner, corner + footprint); clamped onto the footprint rectangle [corner, corner+footprint]. `corner` is the building's cell on the map (layout.plots). */
export function doorPoint(
  corner: Point,
  def: Pick<BuildingContent, "footprint" | "scale">,
  anchor: Point,
  door: Point = anchor,
): Point {
  const front = project([corner[0] + def.footprint[0], corner[1] + def.footprint[1]]);
  const hand = artToMap([door[0] - anchor[0], door[1] - anchor[1]], {
    origin: front,
    scale: (def.scale * CELL_DP) / ART_CELL_PX,
  });
  const [gx, gy] = unproject(hand);
  const clamp = (v: number, lo: number, size: number) => Math.min(Math.max(v, lo), lo + size);
  return [clamp(gx, corner[0], def.footprint[0]), clamp(gy, corner[1], def.footprint[1])];
}
