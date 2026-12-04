// Cross-file art rules shared by `engine validate` and the generator. Never throws: returns ContentError[].
// Error shape: { path: dotted path into the validated file, expected, found }, so the generator throws
// `${path}: expected ${expected}, found ${found}`.

import { existsSync } from "node:fs";
import { join } from "node:path";
import type { EarnedSlot, Images } from "../../content/village/generated/types";
import { at0 } from "./at0";
import { ROOT } from "./format";
import { footprintCells, islandAt, type LayoutData, plotsOf } from "./places-check";
import type { ContentError } from "./validate";

const fail = (path: string, expected: string, found: string): ContentError => ({
  path,
  expected,
  found,
});

/** A day/night image entry of an art file (square, water, art): the one predicate every walk shares. */
export const isImageEntry = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" &&
  v !== null &&
  typeof (v as Record<string, unknown>).day === "string" &&
  typeof (v as Record<string, unknown>).night === "string" &&
  "production" in v;

export type DecorNames = {
  edge: { name: string }[];
  props: { name: string }[];
  forestMasses: string[];
  forestBorders: string[];
};

// One error per name decor.json draws that no art group holds, at its path in decor.json.
export function checkArtNames(
  decor: DecorNames,
  art: Record<string, Record<string, unknown>>,
): ContentError[] {
  const need = (names: string[], groups: string[], at: (i: number) => string) =>
    names.flatMap((n, i) =>
      groups.some((g) => art[g] && n in art[g])
        ? []
        : [fail(at(i), `a name in art.json ${groups.join(" | ")}`, JSON.stringify(n))],
    );
  return [
    ...need(
      decor.edge.map((p) => p.name),
      ["decor"],
      (i) => `decor.edge.${i}.name`,
    ),
    ...need(
      decor.props.map((p) => p.name),
      ["camp", "decor"],
      (i) => `decor.props.${i}.name`,
    ),
    ...need(decor.forestMasses, ["forest"], (i) => `decor.forestMasses.${i}`),
    ...need(decor.forestBorders, ["forest"], (i) => `decor.forestBorders.${i}`),
  ];
}

// What a slot cell may not sit on: a footprint, decor, the statue, a vocation object.
function blocker(
  places: { statue: readonly number[] },
  layout: LayoutData,
  decor: Parameters<typeof checkEarnedSlots>[2],
  vocationCells: readonly (readonly number[])[],
  c: readonly number[],
): string | undefined {
  const same = (a: readonly number[], b: readonly number[]) => a[0] === b[0] && a[1] === b[1];
  const inside = (p: { cell: readonly number[]; footprint: readonly number[] }) =>
    at0(c, 0) - at0(p.cell, 0) >= 0 &&
    at0(c, 0) - at0(p.cell, 0) < (p.footprint[0] ?? 1) &&
    at0(c, 1) - at0(p.cell, 1) >= 0 &&
    at0(c, 1) - at0(p.cell, 1) < (p.footprint[1] ?? 1);
  const owner = Object.keys(plotsOf(layout)).find((code) =>
    footprintCells(layout, code).some((f) => same(f, c)),
  );
  if (owner) return `on the footprint of ${owner}`;
  const onDecor = decor.edge.find((e) => same(e.cell, c)) ?? decor.props.find(inside);
  if (onDecor) return `on decor ${onDecor.id}`;
  if (same(places.statue, c)) return "on the statue";
  if (vocationCells.some((v) => same(v, c))) return "on a vocation object";
  return undefined;
}

// What is left once a cell is on the island and free of footprints: another slot, the wall, a place.
function late(slot: string, other?: string, onWall = false, place?: string): string | undefined {
  if (other) return `shared with ${other}`;
  if (slot === "rampartStones" ? !onWall : onWall)
    return onWall ? "on a wall cell" : "not a wall cell";
  return place ? `on place ${place}` : undefined;
}

// One error per slot cell that breaks a rule (the first it breaks), path `places.earnedSlots.${slot}.cells.${i}`,
// expected "a free island cell", found one of:
//   off the island at ${from}        cell not on the island at the slot's from level
//   on the footprint of ${building}  cell inside a plot footprint
//   on decor ${id}                   cell is a decor edge cell or inside a prop footprint
//   on the statue                    cell is places.statue
//   on a vocation object             cell is one of the vocation object cells
//   shared with ${path of the other}  cell already held by another slot
//   not a wall cell                  rampartStones cell absent from layout rampart
//   on a wall cell                   any other slot on a layout rampart cell
//   on place ${id}                   cell is in a places.json place's cells
export function checkEarnedSlots(
  places: {
    cells: Record<string, { cells: readonly (readonly number[])[] }>;
    earnedSlots: Record<string, EarnedSlot>;
    statue: readonly number[];
  },
  layout: LayoutData,
  decor: {
    edge: { cell: readonly number[]; id: string }[];
    props: { cell: readonly number[]; footprint: readonly number[]; id: string }[];
  },
  vocationCells: readonly (readonly number[])[],
): ContentError[] {
  const k = (c: readonly number[]) => c.join(",");
  const held = new Map<string, string>();
  const walls = new Set(layout.rampart.map(k));
  const placeOf = new Map<string, string>();
  for (const [id, p] of Object.entries(places.cells))
    for (const c of p.cells) placeOf.set(k(c), id);
  const errors: ContentError[] = [];
  for (const [slot, { cells, from }] of Object.entries(places.earnedSlots)) {
    const island = islandAt(layout, from);
    cells.forEach((c, i) => {
      const at = `places.earnedSlots.${slot}.cells.${i}`;
      const why = !island.has(k(c))
        ? `off the island at ${from}`
        : (blocker(places, layout, decor, vocationCells, c) ??
          late(slot, held.get(k(c)), walls.has(k(c)), placeOf.get(k(c))));
      if (why) errors.push(fail(at, "a free island cell", why));
      else held.set(k(c), at);
    });
  }
  return errors;
}

// An error at `${path}.anchor` when the anchor is outside [0,0]..[w,h].
export function checkAnchor(
  path: string,
  anchor: readonly [number, number],
  w: number,
  h: number,
): ContentError[] {
  const [x, y] = anchor;
  return x < 0 || y < 0 || x > w || y > h
    ? [fail(`${path}.anchor`, `inside ${w}x${h}`, JSON.stringify(anchor))]
    : [];
}

// An error at square.rampart.owner when owner (building:<id>) names no building folder.
export function checkOwner(owner: string): ContentError[] {
  const id = owner.slice("building:".length);
  return existsSync(join(ROOT, "content/village/buildings", id, "building.json"))
    ? []
    : [fail("square.rampart.owner", "building:<id> of a building folder", JSON.stringify(owner))];
}

// One error per stage painting missing, at building.stages.STAGE.visual.
export function checkPaintings(
  stages: Record<string, { visual: string }>,
  images: Images,
): ContentError[] {
  return Object.entries(stages).flatMap(([stage, s]) =>
    (["day", "night"] as const)
      .filter((side) => !images[s.visual]?.[side])
      .map((side) =>
        fail(`building.stages.${stage}.visual`, `a ${side} painting`, JSON.stringify(s.visual)),
      ),
  );
}
