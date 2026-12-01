import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { MAX_BUILDING_LEVEL } from "../../constants/buildingLevels";
import * as content from "../../content/village/generated/index.node";
import { type BuildingCode, buildingCodes } from "../../db/schema";
import { type Cell, forEachCell, getCell } from "../../src/engine/core/grid";
import type { Point as PxPoint } from "../../src/engine/core/projection";
import { walkerCosts } from "../../src/engine/roads/costs";
import { buildRoads, doorPoint } from "../../src/engine/roads/network";
import { drawnStage } from "../../src/engine/scene/buildings";
import { standingAt } from "../../src/engine/scene/ground";
import { islandAt as engineIslandAt } from "../../src/engine/scene/island";
import { type opaque, overlapArea, sailSweep } from "../../src/engine/scene/shadows";
import { turningOf } from "../../src/engine/scene/slots";
import type { Content, Gate } from "../../src/engine/scene/types";
import { ROOT } from "./format";
import { stageShadowsGrid } from "./generate-shadows";
import { footprintCells, islandAt, type LayoutData, plotsOf } from "./places-check";
import { doorTargets, unreachableOf } from "./roads-cmd";
import { building as buildingSchema } from "./schema/building";
import { stageFor } from "./stages";
import { type ContentError, validateContent } from "./validate";

// The placement rules of one building at one cell: plot, shadow, door (SPEC.md, Building validation).

type Point = [number, number];
export type Mask = Parameters<typeof opaque>[0];
export type Art = {
  canvas: Point;
  masks: Record<string, Mask>;
  points?: Record<string, Point>;
  contact?: Point[];
};
export type Decor = {
  props: { id: string; cell: Point; footprint: Point; building: string | null }[];
  edge?: { id: string; cell: Point; building: string | null }[];
};
export type PlacementWorld = { layout: LayoutData; decor: Decor };
export type PlacementError = { rule: "plot" | "shadow" | "door"; path: string; message: string };
type Building = Omit<Parameters<typeof stageShadowsGrid>[0], "plot"> & {
  id: string;
  effects?: { at: string; from?: Gate; until?: Gate; use: string }[];
  /** The building's images by key; absent, the generated index's (what the app draws). */
  images?: Record<string, { day: { w: number; h: number } }>;
};
type Rect = [number, number, number, number];

const MAP = "content/village/map";
const readJson = <T>(rel: string): T => JSON.parse(readFileSync(join(ROOT, rel), "utf8"));

/** Pairs whose shadow overlaps today: shrink only, a test refuses a line that no longer fails. `other` is `building:<id>` or a decor id. */
export const SHADOW_EXCEPTIONS: { code: BuildingCode; stage: string; other: string }[] = [
  { code: "armory", stage: "rough", other: "building:castle_wall" },
  { code: "armory", stage: "solid", other: "building:castle_wall" },
  { code: "armory", stage: "grand", other: "building:castle_wall" },
  { code: "armory", stage: "legendary", other: "building:castle_wall" },
  { code: "armory", stage: "mythic", other: "building:castle_wall" },
  { code: "castle_wall", stage: "rough", other: "decor:rochers_a@18,10" },
  { code: "castle_wall", stage: "solid", other: "decor:rochers_a@18,10" },
  { code: "castle_wall", stage: "grand", other: "decor:rochers_a@18,10" },
  { code: "castle_wall", stage: "legendary", other: "decor:rochers_a@18,10" },
];

/** The canvas, the silhouette masks of each stage and the export's named points, from the building folder's masks.json (written by integrate.py). */
export function artOf(id: string): Art | null {
  const file = `content/village/buildings/${id}/masks.json`;
  return existsSync(join(ROOT, file)) ? readJson(file) : null;
}

export type PlacementOptions = {
  /** The parsed building.json; read from the repo when absent. */
  building?: Building;
  /** Its points (the export's, then hand.json's); read from the repo when absent. */
  hand?: Record<string, readonly number[]>;
  art?: Art;
  /** Where a stage's shadow error points; when absent it points at `path` and its message names the stage. */
  stagePath?: (stage: string) => string;
  /** Skip the door rule (it builds the road network). */
  door?: boolean;
};

const key = (c: Cell) => `${c[0]},${c[1]}`;
let presetsCache: Record<string, { kind: string; art?: string }> | undefined;
/** The effect presets, read once per process: a rotate one names the image a building turns. */
const presets = () =>
  (presetsCache ??= readJson<Record<string, { kind: string; art?: string }>>(
    "content/village/effects/presets.json",
  ));
/** A building's points: the export's, then hand.json's over them, as a `hand:` reference resolves. */
const handOf = (id: string, opts: PlacementOptions, art: Art) => {
  if (opts.hand) return opts.hand;
  const file = `content/village/buildings/${id}/hand.json`;
  const own = existsSync(join(ROOT, file))
    ? readJson<{ points: Record<string, Point> }>(file).points
    : {};
  return { ...art.points, ...own };
};
export const movedTo = (layout: LayoutData, id: string, at: Cell): LayoutData => ({
  ...layout,
  placements: layout.placements.some((p) => p.building === id)
    ? layout.placements.map((p) => (p.building === id ? { ...p, at } : p))
    : [...layout.placements, { building: id, at }],
});

let placeCellsCache: [string, string][] | undefined;
/** The cells of every place of places.json: a building covers none of them. Read once per process. */
function placeCellsTaken(): [string, string][] {
  if (placeCellsCache) return placeCellsCache;
  const { cells } = readJson<{ cells: Record<string, { cells: Cell[] }> }>(`${MAP}/places.json`);
  placeCellsCache = Object.entries(cells).flatMap(([name, p]) =>
    p.cells.map((c): [string, string] => [key(c), `place:${name}`]),
  );
  return placeCellsCache;
}

/** Cell -> what stands on it: every other building's footprint, the decor, the rampart and the places. */
function takenCells(layout: LayoutData, decor: Decor, self: string): Map<string, string> {
  const taken = new Map<string, string>();
  for (const [c, who] of placeCellsTaken()) taken.set(c, who);
  for (const c of layout.rampart) taken.set(key(c), "rampart");
  for (const other of Object.keys(plotsOf(layout)))
    if (other !== self) for (const c of footprintCells(layout, other)) taken.set(key(c), other);
  for (const p of decor.props)
    for (let i = 0; i < p.footprint[0]; i++)
      for (let j = 0; j < p.footprint[1]; j++)
        taken.set(key([p.cell[0] + i, p.cell[1] + j]), "decor");
  return taken;
}

/** The level a building first stands at: its layout step, or for one with no player rank its first crown (G8L-48). */
function standsFrom(id: string, layout: LayoutData): number {
  const step = layout.steps[id];
  if (step !== undefined) return step;
  const file = join(ROOT, "content/village/buildings", id, "building.json");
  const crowns = existsSync(file)
    ? ((JSON.parse(readFileSync(file, "utf8")) as { crowns?: { from: number }[] }).crowns ?? [])
    : [];
  return crowns.length > 0 ? Math.min(...crowns.map((c) => c.from)) : 0;
}

function plotErrors(
  id: string,
  moved: LayoutData,
  decor: Decor,
  fp: Point,
  at: Cell,
  path: string,
) {
  const island = islandAt(moved, standsFrom(id, moved));
  const taken = takenCells(moved, decor, id);
  const errors: PlacementError[] = [];
  for (let i = 0; i < fp[0] * fp[1]; i++) {
    const k = key([at[0] + (i % fp[0]), at[1] + Math.floor(i / fp[0])]);
    if (!island.has(k)) errors.push({ rule: "plot", path, message: `cell ${k} is off the island` });
    const who = taken.get(k);
    if (who !== undefined)
      errors.push({ rule: "plot", path, message: `cell ${k} overlaps ${who}` });
  }
  return errors;
}

/** Every stage's shadow (and the sails' sweep) overlaps no other building's footprint and no decor cell. */
function shadowErrors(
  building: Building,
  hand: Record<string, readonly number[]>,
  art: Art,
  moved: LayoutData,
  decor: Decor,
  at: Cell,
  path: string,
  stagePath?: (stage: string) => string,
): PlacementError[] {
  const errors: PlacementError[] = [];
  const plots = plotsOf(moved);
  const { id } = building;
  const buildings = Object.keys(plots)
    .filter((o) => o !== id)
    .flatMap((o) =>
      footprintCells(moved, o).map((c) => ({
        other: `building:${o}`,
        rect: [c[0], c[1], 1, 1] as Rect,
      })),
    );
  const counted = new Set(buildings.map((b) => `${b.rect[0]},${b.rect[1]}`));
  const inside = (r: Rect) =>
    Array.from(
      { length: r[2] * r[3] },
      (_, i) => `${r[0] + (i % r[2])},${r[1] + Math.floor(i / r[2])}`,
    ).every((k) => counted.has(k));
  // Decor tied to this building is its own; decor tied to a standing building and wholly under a counted footprint is named through it.
  const decorHits = [
    ...decor.props.map((p) => ({
      other: p.id,
      building: p.building,
      rect: [p.cell[0], p.cell[1], p.footprint[0], p.footprint[1]] as Rect,
    })),
    ...(decor.edge ?? []).map((p) => ({
      other: p.id,
      building: p.building,
      rect: [p.cell[0], p.cell[1], 1, 1] as Rect,
    })),
  ].filter(
    (d) =>
      d.building !== id &&
      !(d.building !== null && Object.hasOwn(plots, d.building) && inside(d.rect)),
  );
  const others: { other: string; rect: Rect }[] = [...buildings, ...decorHits];
  const grid = stageShadowsGrid({ ...building, plot: at }, art.masks);
  // the turning sails are rotate effects (G8L-27): each needs its image, sized, to sweep
  const images =
    building.images ??
    ((content.buildingIds as readonly string[]).includes(id)
      ? (content.buildingOf(id).images as Building["images"])
      : undefined);
  const effects = building.effects ?? [];
  const sails = turningOf({ effects, hand: { points: hand } }, presets()).flatMap((sail) => {
    const sheet = images?.[sail.visual]?.day;
    if (sheet === undefined) {
      const i = effects.findIndex((e) => presets()[e.use]?.art === sail.visual);
      errors.push({
        rule: "shadow",
        path: stagePath ? `building.effects.${i}.use` : path,
        message: `no sheet for ${sail.visual}`,
      });
      return [];
    }
    // the stages it turns on: a sail sweeps only where it is drawn (the mythic mill has none)
    const live = (r: number) => r >= sail.from.rank && !(sail.until && r >= sail.until.rank);
    const stages = new Set<string>(
      Array.from({ length: MAX_BUILDING_LEVEL }, (_, i) => i + 1)
        .filter(live)
        .map((r) => stageFor(id as BuildingCode, r, 0)),
    );
    return [{ sheet, pivot: sail.pivot as Point, stages }];
  });
  for (const [stage, { anchor }] of Object.entries(building.stages)) {
    const sweeps = sails
      .filter((sail) => sail.stages.has(stage))
      .map(({ sheet, pivot }) =>
        sailSweep({
          plot: at,
          footprint: building.footprint,
          scale: building.scale,
          anchor,
          sheet,
          pivot,
        }),
      );
    const polys = [...(grid[stage] ?? []), ...sweeps];
    const hits = others.filter(
      (o) =>
        !SHADOW_EXCEPTIONS.some((e) => e.code === id && e.stage === stage && e.other === o.other) &&
        polys.some((p) => overlapArea(p, o.rect) > 1e-6),
    );
    if (hits.length)
      errors.push({
        rule: "shadow",
        path: stagePath?.(stage) ?? path,
        // one error per stage: without a per-stage path, the message names the stage
        message: `the ${stagePath ? "" : `${stage} `}shadow overlaps ${[...new Set(hits.map((h) => h.other))].join(", ")}`,
      });
  }
  return errors;
}

/**
 * The door reaches a road from the fire, at the level the building's step stands.
 * ponytail: the door points, network, costs and open street cells repeat runRoads (roads-cmd.ts), which this task may not edit;
 * only doorTargets and unreachableOf are shared. Ceiling: a change to how `roads` finds doors drifts from `place`; fix by
 * exporting one helper from roads-cmd.ts. Only this building's door is checked, not the doors and places it could cut off,
 * and a building missing from the generated index (before `npm run content`) or with no drawn stage skips the rule.
 */
function doorErrors(id: string, moved: LayoutData, at: Cell, path: string): PlacementError[] {
  // a layout missing a building cannot be walked (walkerCosts closes every plot): its own rules report that
  const plots = plotsOf(moved);
  if (!(content.buildingIds as readonly string[]).includes(id)) return [];
  if (content.buildingIds.some((b) => plots[b] === undefined)) return [];
  // G8L-48: a building with no player rank (the monument) has no door and no road of its own
  if (content.buildingOf(id).ladder.length === 0) return [];
  const level = moved.steps[id] ?? 0;
  const view = {
    ...content,
    mapAt: (n: number) => ({ ...content.mapAt(n), layout: { ...moved, plots: plotsOf(moved) } }),
  } as unknown as Content;
  const standing = standingAt(view, level);
  const island = engineIslandAt(view, level, standing);
  const map = view.mapAt(level);
  const doors: Record<string, PxPoint> = {};
  for (const other of standing) {
    const def = content.buildingOf(other);
    const found = drawnStage(def, level, 0, "day");
    if (found) doors[other] = doorPoint(map.layout.plots[other], def, found.art.anchor as PxPoint);
  }
  if (doors[id] === undefined) return [];
  const net = buildRoads(map.layout, island, doors, map.places, map.roads);
  const costs = walkerCosts(view, level, island);
  const open: Cell[] = [];
  forEachCell(island, (c, v) => {
    const k = moved.ground[c[1] - moved.origin]?.[c[0] - moved.origin];
    if (v === 1 && (k === "path" || k === "bridge") && Number.isFinite(getCell(costs, c)))
      open.push(c);
  });
  const mine = doorTargets({ [id]: doors[id] }, net.footpaths, open, map.layout.plots);
  const fire = (map.places.cells as Record<string, { cells: Cell[] }>).fire?.cells ?? [];
  return unreachableOf(costs, fire, mine).map(() => ({
    rule: "door",
    path,
    message: `the ${id} at ${at[0]},${at[1]}: its door reaches no road from the fire`,
  }));
}

/**
 * Every rule that stops `id` standing at `at` in `world`'s layout, each error at `path`
 * (a stage's shadow at `stagePath(stage)` when given). Empty means the cell is free.
 */
export function checkPlacement(
  id: string,
  at: Cell,
  world: PlacementWorld,
  path: string,
  opts: PlacementOptions = {},
): PlacementError[] {
  const building =
    opts.building ??
    (buildingSchema.parse(
      readJson(`content/village/buildings/${id}/building.json`),
    ) as unknown as Building);
  const moved = movedTo(world.layout, id, at);
  const errors = plotErrors(id, moved, world.decor, building.footprint as Point, at, path);
  // ponytail: a building with no masks.json yet (no export) has no shadow to check; integrate.py writes it with the art.
  const art = opts.art ?? artOf(id);
  if (art !== null)
    errors.push(
      ...shadowErrors(
        building,
        handOf(id, opts, art),
        art,
        moved,
        world.decor,
        at,
        path,
        opts.stagePath,
      ),
    );
  if (opts.door !== false && errors.every((e) => e.rule !== "plot"))
    errors.push(...doorErrors(id, moved, at, path));
  return errors;
}

/** Every grid cell where `id` can stand, sorted by x then y. */
export function placeCells(
  id: string,
  world: PlacementWorld = {
    layout: readJson<LayoutData>(`${MAP}/layout.json`),
    decor: readJson<Decor>(`${MAP}/decor.json`),
  },
): Cell[] {
  const building = buildingSchema.parse(
    readJson(`content/village/buildings/${id}/building.json`),
  ) as unknown as Building;
  const art = artOf(id) ?? undefined;
  const { origin, size } = world.layout;
  const cells: Cell[] = [];
  for (let x = origin; x < origin + size; x++)
    for (let y = origin; y < origin + size; y++)
      if (checkPlacement(id, [x, y], world, "", { building, ...(art && { art }) }).length === 0)
        cells.push([x, y]);
  return cells;
}

/** Every placement of `layout` against its building file and the placement rules (the layout branch of `validate`). */
export function layoutErrors(layout: LayoutData, decor: Decor): ContentError[] {
  const world = { layout, decor };
  return layout.placements.flatMap((p, i): ContentError[] => {
    const file = join(ROOT, "content/village/buildings", p.building, "building.json");
    // G8L-48: or a building with no player rank, crowns only (the monument)
    const rankless = () =>
      Object.keys((JSON.parse(readFileSync(file, "utf8")) as { stages?: object }).stages ?? {})
        .length === 0;
    if (
      !existsSync(file) ||
      !((buildingCodes as readonly string[]).includes(p.building) || rankless())
    )
      return [
        {
          path: `layout.placements.${i}.building`,
          expected: "a building of buildingCodes with a building.json",
          found: JSON.stringify(p.building),
        },
      ];
    // a building.json that is not JSON, or off its schema, is reported by its own validation
    let def: unknown;
    try {
      def = JSON.parse(readFileSync(file, "utf8"));
    } catch {
      return [];
    }
    if (validateContent("building", def).length > 0) return [];
    return checkPlacement(p.building, p.at, world, `layout.placements.${i}.at`).map((e) => ({
      path: e.path,
      expected: e.message,
      found: null,
    }));
  });
}
