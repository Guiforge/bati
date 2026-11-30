// Types of the generated content index (hand-written, lives beside it). Types only, no runtime import: src/engine reads them through the index.
import type { z } from "zod";
import type { Animal, CrestStage, Practice } from "../../../db/crestRules";
import type { BuildingCode } from "../../../db/schema";
import type { art as artSchema } from "../../../tools/engine/schema/art";
import type { SCHEMAS } from "../../../tools/engine/schema/index";
import type { Stage } from "../../../tools/engine/stages";

/** One stage's cast shadow: polygons in map dp, their one-`d` path, the ground tiles that draw it. */
export type StageShadow = {
  polygons: readonly (readonly (readonly [number, number])[])[];
  path: string;
  tiles: readonly string[];
};

export type Layer = { key: string; w: number; h: number };

// The content a map file holds once its schema has read it: the generated index is typed with these.
// The schema's record() types its keys as string; the keys are known, so a lookup by one is not `| undefined`.
// A string lookup stays possible and is `| undefined`.
type Keyed<K extends string, V> = Record<string, V> & Record<K, V>;
/** G8L-48: the buildings with no player rank, drawn by the village level alone (crowns only): never in a rank table.
 * The monument at the south gate, the keep on the south edge by the bridge (G8L-68). */
export type RanklessId = "monument" | "keep";
type LayoutSchema = z.output<(typeof SCHEMAS)["layout"]>;
export type MapContent = {
  [K in
    | "ambiances"
    | "decor"
    | "dressing"
    | "layout"
    | "places"
    | "quality"
    | "roads"
    | "water"]: K extends "layout"
    ? Omit<LayoutSchema, "plots" | "districts"> & {
        plots: Keyed<BuildingCode | RanklessId, LayoutSchema["plots"][string]>;
        districts: Omit<LayoutSchema["districts"], "vocation"> & {
          vocation: Keyed<Practice, LayoutSchema["districts"]["vocation"][string]>;
        };
      }
    : z.output<(typeof SCHEMAS)[K]>;
};
export type EffectsContent = z.output<(typeof SCHEMAS)["effects"]>[string];
// A preset of one kind, so an export keyed by preset id keeps each preset's own fields.
export type EffectOf<K extends EffectsContent["kind"]> = Extract<EffectsContent, { kind: K }>;

export type ArtGroup = keyof typeof artSchema.shape;
export type ArtEntry = { day: Layer; night: Layer; production: boolean };
export type GroundArt = Record<ArtGroup, Record<string, ArtEntry>>;
export type SquareLayer = { key: string; w: number; h: number };
export type SquareEntry = {
  anchor: [number, number];
  day: SquareLayer;
  night: SquareLayer;
  production: boolean;
};
type SquareSchema = z.output<(typeof SCHEMAS)["square"]>;
export type RampartPiece =
  | "corner"
  | "end"
  | "end_mgx"
  | "end_mgy"
  | "end_pgy"
  | "run_gx"
  | "run_gy";
type WaterSchema = z.output<(typeof SCHEMAS)["water"]>;
export type SquareArt = {
  rampart: {
    owner: string;
    pieces: Keyed<"rough" | "solid" | "high", Keyed<RampartPiece, SquareEntry>>;
    stretches: Keyed<Stage, "rough" | "solid" | "high">;
  };
  statue: {
    animals: Keyed<Animal, SquareEntry>;
    empty: SquareSchema["statue"]["empty"];
    materials: Keyed<CrestStage, SquareSchema["statue"]["materials"][string]>;
    plinth: Keyed<CrestStage, number>;
  };
  vocation: Omit<SquareSchema["vocation"], "practices"> & {
    practices: Keyed<Practice, SquareSchema["vocation"]["practices"][string]>;
  };
  water: Omit<WaterSchema, "pieces"> & {
    pieces: { bridge: SquareEntry; waterfall: { edge: SquareEntry; fall: SquareEntry } };
  };
  earnedSlots: z.output<(typeof SCHEMAS)["places"]>["earnedSlots"];
};
export type EarnedSlot = {
  kind: "trophy" | "monument";
  cells: readonly (readonly [number, number])[];
  from: number;
};

// A visual may have only one side on disk; checkPaintings fails a building that names one without both.
export type Images = Record<string, { day?: Layer; night?: Layer }>;
export type Ladder = { stage: Stage; from: { rank: number; base?: number } }[];
type BuildingSchema = z.output<(typeof SCHEMAS)["building"]>;
export type Gate = BuildingSchema["addOns"][number]["from"];
export type Gated = Pick<BuildingSchema["teasers"][number], "from" | "until" | "visual">;
// measure and the gag prompts are tool-only and not emitted.
type Eager = {
  gag: {
    slot: BuildingSchema["gag"]["slot"];
    beats: Omit<BuildingSchema["gag"]["beats"][number], "beat">[];
  };
};
export type BuildingContent = Omit<BuildingSchema, keyof Eager | "measure"> &
  Eager & {
    images: Images;
    ladder: Ladder;
    /** masks.json contact: the base's polygon in grid units from the building's back corner. */
    contact: [number, number][];
    /** Each stage mask's opaque cells, [c0, r0, c1, r1] end-exclusive, and the mask's width in cells (one cell is pose.w / w map dp): what the opening frame fits, read without decoding a mask. */
    opaque?: Record<string, readonly [number, number, number, number, number]>;
    /** The building's hand.json, written into every module by tools/engine/generate.ts. */
    hand: {
      points: Record<string, [number, number]>;
      offsets: Record<string, [number, number]>;
    };
  };

/** One road entity's precomputed vector content, in map dp; no clip: G6-17 builds it from the square plus the paving-kind pieces. */
export type RoadPiece = {
  kind: "earth" | "stones" | "paving" | "square" | "pavingStones";
  /** roads.json kinds[k].look */
  look: string;
  footprint: { corner: [number, number]; size: [number, number] };
  pose: { x: number; y: number; w: number; h: number };
  /** The filled outline, no stroke. */
  d: string;
  /** Square vector paving only. */
  light?: string;
  dark?: string;
};
