// The kind registry: one row per entity kind.
import type { Blocks } from "../nav/occupancy";

export const MIN_HIT_DP = 48;

export const LAYERS = [
  "world",
  "ground",
  "paintedForest",
  "ambiance",
  "objects",
  "air",
  "cloudShadows",
  "overlay",
] as const;

export const SLOT_PARTS = [
  "behind",
  "shadowSocle",
  "body",
  "seasonDecor",
  "underParts",
  "parts",
  "site",
  "effects",
  "front",
  "ui",
] as const;

export type KindDef = {
  layer: (typeof LAYERS)[number];
  kindOrder: number;
  rankRule: "static" | "perSegment" | "fixedSlot";
  blocks: Blocks;
  a11yDoor?: "list" | "control" | "decorative";
  minHitDp?: number;
  reserved?: true;
};

const ROWS = {
  world: { layer: "world", kindOrder: 0, rankRule: "static", blocks: "none" },
  ground: { layer: "ground", kindOrder: 1, rankRule: "static", blocks: "none" },
  forest: { layer: "paintedForest", kindOrder: 2, rankRule: "static", blocks: "none" },
  ambiance: { layer: "ambiance", kindOrder: 3, rankRule: "static", blocks: "none" },
  building: {
    layer: "objects",
    kindOrder: 4,
    rankRule: "static",
    blocks: "cross",
    a11yDoor: "list",
    minHitDp: MIN_HIT_DP,
  },
  wall: {
    layer: "objects",
    kindOrder: 5,
    rankRule: "static",
    blocks: "cross",
    a11yDoor: "list",
    minHitDp: MIN_HIT_DP,
  },
  decor: { layer: "objects", kindOrder: 6, rankRule: "static", blocks: "stop" },
  water: { layer: "objects", kindOrder: 7, rankRule: "static", blocks: "cross" },
  bridge: { layer: "objects", kindOrder: 8, rankRule: "static", blocks: "none" },
  statue: {
    layer: "objects",
    kindOrder: 9,
    rankRule: "static",
    blocks: "cross",
    a11yDoor: "control",
    minHitDp: MIN_HIT_DP,
  },
  prop: { layer: "objects", kindOrder: 10, rankRule: "static", blocks: "stop" },
  inhabitant: {
    layer: "objects",
    kindOrder: 11,
    rankRule: "perSegment",
    blocks: "none",
    a11yDoor: "decorative",
    minHitDp: MIN_HIT_DP,
  },
  trader: {
    layer: "objects",
    kindOrder: 12,
    rankRule: "perSegment",
    blocks: "none",
    a11yDoor: "decorative",
    minHitDp: MIN_HIT_DP,
  },
  animal: {
    layer: "objects",
    kindOrder: 13,
    rankRule: "fixedSlot",
    blocks: "none",
    a11yDoor: "decorative",
    minHitDp: MIN_HIT_DP,
  },
  trophy: {
    layer: "objects",
    kindOrder: 14,
    rankRule: "static",
    blocks: "cross",
    a11yDoor: "list",
    minHitDp: MIN_HIT_DP,
    reserved: true,
  },
  monument: {
    layer: "objects",
    kindOrder: 15,
    rankRule: "static",
    blocks: "cross",
    a11yDoor: "list",
    minHitDp: MIN_HIT_DP,
    reserved: true,
  },
  air: { layer: "air", kindOrder: 16, rankRule: "static", blocks: "none" },
  cloudShadow: { layer: "cloudShadows", kindOrder: 17, rankRule: "static", blocks: "none" },
  overlay: { layer: "overlay", kindOrder: 18, rankRule: "static", blocks: "none" },
  field: { layer: "ground", kindOrder: 19, rankRule: "static", blocks: "none" },
  hedge: { layer: "objects", kindOrder: 20, rankRule: "static", blocks: "none" },
  road: { layer: "ground", kindOrder: 21, rankRule: "static", blocks: "none" },
  // A building's skirt: the earth patch under it, and the pieces scattered along its contact polygon.
  skirt: { layer: "ground", kindOrder: 22, rankRule: "static", blocks: "none" },
  skirtPiece: { layer: "objects", kindOrder: 23, rankRule: "static", blocks: "none" },
  // the id's @c,r is the tile's column,row in the painted 3x4 grid, not a grid cell (like ground.raster's @i,0).
  terrain: { layer: "world", kindOrder: 24, rankRule: "static", blocks: "none" },
} as const satisfies Record<string, KindDef>;

export type EntityKind = keyof typeof ROWS;

// Widened to KindDef so a reader sees the optional fields on every row.
export const KINDS: Record<EntityKind, KindDef> = ROWS;

export function kindDef(kind: string): KindDef {
  if (!Object.hasOwn(KINDS, kind)) throw new Error(`unknown entity kind: ${kind}`);
  return KINDS[kind as EntityKind];
}
