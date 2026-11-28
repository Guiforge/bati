// Fields and their hedge rows: the shown set, and the entities that pick the generated paths.
import { CELL_DP, project } from "../core/projection";
import { rngFromKey } from "../core/rng";
import { standingAt } from "./ground";
import { entityId } from "./ids";
import { islandAt } from "./island";
import { KINDS } from "./kinds";
import { round3 } from "./round";
import type { Content, Entity, SceneInput } from "./types";

export const FIELDS_CONFIG = "layout.fields";
export type FieldRect = readonly [gx: number, gy: number, w: number, h: number];
export type OnIsland = (gx: number, gy: number) => boolean;

/** Whether a cell is on the island of a village level (the plan's standing buildings). */
export function islandOn(content: Pick<Content, "mapAt" | "footprints">, villageLevel: number) {
  const grid = islandAt(content, villageLevel, standingAt(content, villageLevel));
  const { origin, size } = content.mapAt(villageLevel).layout;
  const on: OnIsland = (x, y) =>
    x >= origin &&
    y >= origin &&
    x < origin + size &&
    y < origin + size &&
    grid.data[(y - origin) * size + (x - origin)] === 1;
  return on;
}

export function fieldsShownAt(
  content: Pick<Content, "mapAt" | "footprints">,
  villageLevel: number,
  on: OnIsland = islandOn(content, villageLevel),
): FieldRect[] {
  return content.mapAt(villageLevel).layout.fields.filter(([gx, gy, w, h]) => {
    for (let x = gx; x < gx + w; x++) for (let y = gy; y < gy + h; y++) if (!on(x, y)) return false;
    return true;
  });
}

/** Map dp around a field or hedge pose: bounds the outline jitter (0.08 cell) and the hedge half-width (0.095 cell). */
const PATH_PAD = 0.1 * CELL_DP;

/** The sides of a field that carry a hedge: side s runs from corner s to corner s+1. */
export function hedgeSides([gx, gy]: FieldRect): readonly (0 | 1 | 2 | 3)[] {
  const hash = (salt: number) => rngFromKey(`field:${gx},${gy},${salt}`)();
  // One side carries the hedge, a second one in about two fields in five.
  const side = Math.floor(hash(20) * 4) as 0 | 1 | 2 | 3;
  return hash(21) < 0.4 ? [side, ((side + 2) % 4) as 0 | 2] : [side];
}

/** The cells along a side, as [gx, gy, w, h]. */
const sideCells = ([gx, gy, w, h]: FieldRect, side: number): FieldRect => {
  const sides: FieldRect[] = [
    [gx, gy, w, 1],
    [gx + w - 1, gy, 1, h],
    [gx, gy + h - 1, w, 1],
    [gx, gy, 1, h],
  ];
  return sides[side] ?? [gx, gy, w, h];
};

export function fieldEntities(
  input: SceneInput,
  content: Content,
  on: OnIsland = islandOn(content, input.village.villageLevel),
): Entity[] {
  return fieldsShownAt(content, input.village.villageLevel, on).flatMap((rect) => {
    const [gx, gy, w, h] = rect;
    const rects = hedgeSides(rect).map((s) => sideCells(rect, s));
    const x0 = Math.min(...rects.map((r) => r[0]));
    const y0 = Math.min(...rects.map((r) => r[1]));
    const hedge = {
      corner: [x0, y0] as [number, number],
      size: [
        Math.max(...rects.map((r) => r[0] + r[2])) - x0,
        Math.max(...rects.map((r) => r[1] + r[3])) - y0,
      ] as [number, number],
    };
    const pts = [
      project([gx, gy]),
      project([gx + w, gy]),
      project([gx + w, gy + h]),
      project([gx, gy + h]),
    ];
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const x = Math.min(...xs) - PATH_PAD;
    const y = Math.min(...ys) - PATH_PAD;
    const pose = {
      x: round3(x),
      y: round3(y),
      w: round3(Math.max(...xs) + PATH_PAD - x),
      h: round3(Math.max(...ys) + PATH_PAD - y),
    };
    return (["field", "hedge"] as const).map((kind): Entity => {
      const footprint =
        kind === "field"
          ? { corner: [gx, gy] as [number, number], size: [w, h] as [number, number] }
          : hedge;
      return {
        id: entityId(kind, FIELDS_CONFIG, [gx, gy]),
        kind,
        layer: KINDS[kind].layer,
        footprint,
        slot: [{ part: "body", visual: `${gx},${gy}` }],
        rankRule: KINDS[kind].rankRule,
        blocks: KINDS[kind].blocks,
        pose,
        configId: FIELDS_CONFIG,
        traits: {},
      };
    });
  });
}
