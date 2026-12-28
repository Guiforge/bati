// Scene types only, no runtime.

import type * as ContentModule from "../../../content/village/generated/index.node";
import type {
  BuildingContent,
  Gate,
  Gated,
  GroundArt,
  RampartPiece,
  SquareEntry,
} from "../../../content/village/generated/index.node";
import type { RanklessId } from "../../../content/village/generated/types";
import type { Footprint } from "../core/footprint";
import type { Grid } from "../core/grid";
import type { Point, Rect } from "../core/projection";
import type { EffectKind } from "../effects/registry";
import type { Blocks, OccupancyGrid } from "../nav/occupancy";
import type { EntityKind, KindDef, LAYERS, SLOT_PARTS } from "./kinds";

export type {
  Blocks,
  BuildingContent,
  Footprint,
  Gate,
  Gated,
  GroundArt,
  OccupancyGrid,
  RampartPiece,
  Rect,
  SquareEntry,
};
export type Content = typeof ContentModule;
/** A building with a player rank: the game's codes. The content also holds RanklessId ones (the monument, the keep). */
export type BuildingId = Exclude<keyof Content["buildings"] & string, RanklessId>;
export type EarnedKind = keyof ReturnType<Content["earnedSlotsConfig"]> & string;
export type Crest = { animal: string; stage: "young" | "adult" | "venerable" | "legendary" };
export type VocationId = string;
export type ResidentId = string;
export type VisualKey = string;
export type MaskKey = string;
export type SeasonId = string;
export type EventId = string;
export type BiomeId = string;
export type AmbianceId = "day" | "night" | (string & {});
export type QualityLevel = "rich" | "standard" | "lite";
export type GrowthView = {
  masked: readonly BuildingId[];
  sites: readonly BuildingId[];
  phase: "idle" | "site" | "reveal";
  /** Buildings with a claim waiting: each gets a hammer. */
  ready: readonly BuildingId[];
};
export type Polygon = readonly Point[];
export type LightRef = { kind: string; at: string };
export type EffectCandidate = {
  id: EntityId;
  use: string;
  kind: EffectKind;
  family: string;
  at: Point;
  /** A light group's every point, `at` first (G8L-19): one host draws them all. A water reflection's glide: where it
   * starts on the stream's centre line, then where it ends downstream. */
  points?: readonly Point[];
  /** A particle layer's discs (G8L-19): its host moves them as one. A rig's views (G8L-25). */
  count?: number;
  /** A rig's animated hosts (G8L-25): its moving parts and its burst. */
  hosts?: number;
  /** A standing torch's post: the effect sheet painted under its flame. */
  post?: string;
  /** A rig's images (G8L-25): one per part. */
  images?: number;
};
export type EntityId = string;
export type LayerId = (typeof LAYERS)[number];

export type SlotPart = {
  part: (typeof SLOT_PARTS)[number];
  visual: VisualKey;
  pivot?: readonly [number, number];
  /** A turning part's own disc plane (its rotate preset's), when not the wall's: SAIL_SQUASH and SAIL_SKEW_DEG otherwise. */
  squash?: number;
  skewDeg?: number;
  /** The part's box in map dp, set on a non-body part of a building that resolves (image and point); the body has none. */
  box?: { x: number; y: number; w: number; h: number };
};

export type VillageState = {
  schemaVersion: number;
  villageLevel: number;
  buildings: Readonly<Record<BuildingId, number>>;
  crest: Crest | null;
  vocation: VocationId | null;
  seed: number;
  earned: readonly { kind: EarnedKind; id: string; count: number; since: string }[];
  residents: readonly ResidentId[];
};

/** The part of the day behaviour configs weight (SPEC.md, Seams: Life follows the day). */
export type DayBand = "dawn" | "day" | "dusk" | "night";

export type SceneInput = {
  village: VillageState;
  drawn: Readonly<Record<BuildingId, number>>;
  growth: GrowthView | null;
  light: AmbianceId;
  band: DayBand;
  season: SeasonId | null;
  event: EventId | null;
  biome: BiomeId;
  layers: { paintedGround: boolean; paintedForest: boolean; paintedDecor: boolean };
  mode: "map" | "still" | { single: BuildingId };
  quality: QualityLevel;
  /** The hero's flame tier, 0 to 5 (db/streaks.ts getFlameLevel). Only the campfire's lights read it; absent: as authored. */
  flame?: number;
  /** The rank a building's gag reads at least (db/village.ts `villageGagKept`), from one step below it: a hero who already had the gag keeps it. Absent: none. */
  gagFloor?: Readonly<Partial<Record<BuildingId, number>>>;
  day: number;
  partyGathering: boolean;
  /** The practice of the hero's last session ("strength", "yoga"...): the trade that matches it walks first. Absent: the plain order. */
  practice?: string | null;
  /**
   * G8L-70: what the hero trains, read by the overlay's marks: `muscle`, the muscle each muscle building (and its
   * upgrade) stands for; `best`, the hero's best trained muscle buildings, best first (src/village/training.ts).
   * Absent: no medal, and the plaques and pins carry no muscle glyph.
   */
  training?: {
    best: readonly BuildingId[];
    muscle: Readonly<Partial<Record<BuildingId, string>>>;
    /** G8L-81: each standing building's last rank (constants/buildingLevels.ts buildingCeiling): 10, a deed's 5, an upgrade's 3. */
    ceiling: Readonly<Partial<Record<BuildingId, number>>>;
  };
};

export type Entity = {
  id: EntityId;
  kind: EntityKind;
  layer: LayerId;
  owner?: EntityId;
  footprint: Footprint;
  onTop?: EntityId;
  slot: readonly SlotPart[];
  rankRule: KindDef["rankRule"];
  blocks: Blocks;
  cyclic?: true;
  pose: Rect;
  configId: string;
  traits: {
    shadow?: readonly Polygon[];
    /** The key of `shadow` in the building's shipped shadows (the stage `drawnStage` drew). */
    shadowStage?: string;
    lights?: readonly LightRef[];
    effects?: readonly EffectCandidate[];
    tap?: MaskKey;
    /** G8L-35: the crown (building.json `crowns`) the building wears at this level: its body, effects and lights. */
    crown?: string;
    /** G8L-64: a rank coin's (or medal's) rank and the stage that rank earned. G8L-87: `top`, the rank is the building's last (the laurel). G8L-90: `gold`, the ladder's last painting (overlay.ts markOf). */
    mark?: {
      rank: number;
      stage: string;
      gold?: boolean;
      top?: boolean;
      /** G8L-93: a short ladder's length (3 or 5), drawn as ticks on the ring (overlay.ts coinTicks). */
      of?: number;
    };
    a11yDoor?: KindDef["a11yDoor"];
    minHitDp?: number;
    /** The contact shadow's ellipse box in map dp (inhabitants). */
    contact?: { x: number; y: number; w: number; h: number };
    /** A standing figure drawn mirrored (behaviour/facing.ts): its pose is already flipped across its feet, so it turns about the box's centre. */
    mirror?: true;
    /** A skirt's earth patch outline in map dp. */
    patch?: readonly Point[];
    /** A skirt's painted box size in dp, from its pose's corner: the pose past it is transparent padding (SKIRT_CANVAS_DP). */
    painted?: readonly [number, number];
    /** The earth look of a skirt's patch, a dressing.json kit entry. */
    look?: string;
    /** A skirt piece's grid point, absolute, and its decor art name. */
    at?: Point;
    piece?: string;
  };
};

export type Scene = {
  layers: Readonly<Record<LayerId, readonly Entity[]>>;
  occupancy: OccupancyGrid;
  /** veilOf over the occupancy grid: where a figure's feet are painted over by a building in front. Absent without masks. */
  veil?: Grid<Uint8Array>;
  /** crownFront's cells (G8L-36): where a resting figure would stand over the monument. Absent without masks. */
  crownFront?: readonly string[];
  bounds: Rect;
  /** The union of the built buildings' painted boxes (each building entry's `opaque`): what the opening frame fits (camera.ts openingBox). Absent on a single-building scene. */
  opening?: Opening;
};

/** What the opening frames: the built extent, and what compose measured for the opening rule (camera.ts openingRule, G8L-38). */
export type Opening = Rect & {
  /** The campfire's painted box: always whole at the opening (camera.ts openingAt). */
  readonly heart?: Rect;
  /** Every building's painted box: at the opening each is whole in the band or wholly out of it. */
  readonly trophies?: readonly Rect[];
  /** The painted boxes of what the level just earned: always whole at the opening. */
  readonly newest?: readonly Rect[];
  /** Screen dp the opening raises the town by, as far as nothing is cut (layout.json zoom.openingLift, G8L-82). */
  readonly lift?: number;
  /** The farthest zoom the opening may pull back to at this level (layout.json zoom.openingFloor); absent: OPENING_FLOOR. */
  readonly floor?: number;
};

/**
 * The six phases of `composeScene`, named for the `profile` command's timer. ground: fields, ribbons,
 * water pieces, roads, the ground area; buildings: buildings with their lights and slots, statue, walls,
 * vocation, earned objects, districts, sites; shadows: building shadows, the ambiance view and layer, cloud
 * shadows; decor: decor and forest; skirts: the building skirts; order: depth sort, occupancy, inhabitants, overlay, the single-building filter.
 */
export type ComposePhase = "ground" | "buildings" | "shadows" | "decor" | "skirts" | "order";
/** Runs `run` and may time it; the default is `(_, run) => run()`. */
export type ComposeTimer = <T>(phase: ComposePhase, run: () => T) => T;
