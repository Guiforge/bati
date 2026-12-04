// `roads --level N [--json]`: the road network of the CLI's default village, and what a walker cannot reach.

import * as content from "@/content/village/generated/index.node";
import { type Cell, forEachCell, getCell } from "@/src/engine/core/grid";
import type { Point } from "@/src/engine/core/projection";
import { astar, type CostGrid } from "@/src/engine/nav/astar";
import { walkerCosts } from "@/src/engine/roads/costs";
import { buildRoads, doorPoint } from "@/src/engine/roads/network";
import { drawnStage } from "@/src/engine/scene/buildings";
import { standingAt } from "@/src/engine/scene/ground";
import { islandAt } from "@/src/engine/scene/island";
import { maxLevel } from "@/src/engine/scene/square";
import { bad, flagError, flagsOf, line, type Result } from "./scene-cmd";

export type Unreachable = { kind: "door" | "place"; id: string; cell: Cell };

/** The targets no `fire` cell reaches over `costs`, in the order given. */
export function unreachableOf(
  costs: CostGrid,
  fire: readonly Cell[],
  targets: readonly Unreachable[],
): Unreachable[] {
  return targets.filter((t) => !fire.some((start) => astar(costs, start, t.cell) !== null));
}

/** Each door's target: its footpath's end as built, even on a closed cell; a door with no footpath (dropped on the square) takes the nearest street cell a walker can stand on, else its plot cell, which is closed. */
export function doorTargets(
  doors: Readonly<Record<string, Point>>,
  footpaths: readonly { id: string; to: Cell }[],
  open: readonly Cell[],
  plots: Readonly<Record<string, Cell>>,
): Unreachable[] {
  return Object.entries(doors).map(([id, door]) => {
    const dist = (c: Cell) => (c[0] + 0.5 - door[0]) ** 2 + (c[1] + 0.5 - door[1]) ** 2;
    const nearest = open.reduce<Cell | null>(
      (a, c) => (a === null || dist(c) < dist(a) ? c : a),
      null,
    );
    const cell = footpaths.find((f) => f.id === id)?.to ?? nearest ?? (plots[id] as Cell);
    return { kind: "door", id, cell };
  });
}

type PlaceTable = Record<string, { cells: Cell[]; from: number; walkTarget: boolean }>;

export function runRoads(argv: readonly string[]): Result {
  const json = argv.includes("--json");
  const flags = flagsOf(argv, ["--level"]);
  const failed = flagError(flags, json, "--json | --level", "roads");
  if (failed) return failed;
  const raw = flags.values.get("--level") ?? null;
  const max = maxLevel(content);
  const n = Number(raw);
  if (raw === null || !/^\d+$/.test(raw) || n < 1 || n > max)
    return bad("level", `an integer from 1 to ${max}`, raw, json);
  const standing = standingAt(content, n);
  const island = islandAt(content, n, standing);
  const map = content.mapAt(n);
  const doors: Record<string, Point> = {};
  for (const id of standing) {
    const def = content.buildingOf(id);
    const found = drawnStage(def, n, 0, "day");
    if (found) doors[id] = doorPoint(map.layout.plots[id], def, found.art.anchor as Point);
  }
  const net = buildRoads(map.layout, island, doors, map.places, map.roads);
  const table = map.places.cells as PlaceTable;
  const costs = walkerCosts(content, n, island);
  const targets: Unreachable[] = Object.entries(table)
    .filter(([id, p]) => p.walkTarget && id !== "fire" && p.from <= n)
    .flatMap(([id, p]) =>
      p.cells
        .filter((c) => getCell(island, c) === 1)
        .map((cell): Unreachable => ({ kind: "place", id, cell })),
    );
  const open: Cell[] = [];
  forEachCell(island, (c, v) => {
    const k = map.layout.ground[c[1] - map.layout.origin]?.[c[0] - map.layout.origin];
    if (v === 1 && (k === "path" || k === "bridge") && Number.isFinite(getCell(costs, c)))
      open.push(c);
  });
  targets.push(...doorTargets(doors, net.footpaths, open, map.layout.plots));
  const unreachable = unreachableOf(costs, table.fire?.cells ?? [], targets);
  const report = { ...net, unreachable };
  return {
    code: 0,
    stdout: json
      ? line(report)
      : `${net.edges.length} edges, ${net.footpaths.length} footpaths, ${unreachable.length} unreachable\n`,
    stderr: "",
  };
}
