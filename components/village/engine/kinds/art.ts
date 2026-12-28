// The one body-art lookup of the map: src/engine/scene/art.ts artOf, on content.art (which holds `src`).
import { createContext, useContext, useState } from "react";
import { Image, type ImageStyle, PixelRatio } from "react-native";
import { WALK } from "@/src/engine/behaviour/gait";
import type { WaveSegment } from "@/src/engine/behaviour/plan";
import { finitePose } from "@/src/engine/core/finite";
import { decodeSize } from "@/src/engine/scene/decode";
import type { Entity, SlotPart } from "@/src/engine/scene/types";
import { art, mapMeta } from "../content";
import { villageRuntime } from "../runtime/villageRuntime";

export type Painting = {
  src: number;
  w: number;
  h: number;
  /** The foot of the figure in the painting's pixels (actor sheets). */
  anchor?: readonly [number, number];
  /** A multi-frame animal sheet: one frame's size and the frames' grid, and its frame rate. */
  frame?: readonly [number, number];
  columns?: number;
  rows?: number;
  fps?: number;
  /** A sheet stored under the figures' 12 px per dp: map size over painting size (4/3 at 9). */
  scale?: number;
};
type Node = Record<string, unknown> | undefined;

const at = (t: unknown, ...keys: string[]): Node =>
  keys.reduce<unknown>((n, k) => (n as Node)?.[k], t) as Node;

// an actor visual is <role>.<sheet>: a rest pose, idle or walk
// a role without a walkBack sheet walks backward on its walk sheet; a sheet without a night painting draws its day one
const actorSheetOf = (visual: string): Node =>
  at(art.actorSheets, ...visual.split(".")) ??
  at(art.actorSheets, ...visual.replace(/\.walkBack$/, ".walk").split(".")) ??
  at(art.animalSheets, visual);

/** The foot of an actor visual's figure in its painting's pixels. */
export const anchorOf = (visual: string) => actorSheetOf(visual)?.anchor as Painting["anchor"];

/** The painting of an entity's visual in this light; undefined when content has none for its kind. */
export function paintingOf(
  e: Pick<Entity, "kind" | "configId">,
  visual: string,
  light: "day" | "night",
): Painting | undefined {
  const lit = (n: Node) => n?.[light] as Painting | undefined;
  switch (e.kind) {
    case "building":
      return lit(
        at(art.buildings, e.configId, visual) ?? at(art.buildingParts, e.configId, visual),
      );
    case "decor":
      return lit(at(art.camp, visual) ?? at(art.decor, visual));
    case "forest":
      return lit(at(art.forest, visual));
    case "wall": {
      const cut = visual.indexOf("_");
      return lit(at(art.rampart.pieces, visual.slice(0, cut), visual.slice(cut + 1)));
    }
    case "skirt":
      return lit(at(art.skirts, visual));
    case "skirtPiece":
      return lit(at(art.decor, visual));
    case "bridge":
      return lit(at(art.water.pieces, "bridge"));
    case "water":
      return lit(at(art.water.pieces, "waterfall", visual));
    case "inhabitant":
    case "trader":
    case "animal": {
      const sheet = actorSheetOf(visual);
      // shortcut: only a one-frame sheet is a still frame as drawn; a multi-frame one draws nothing here (a plan animal draws its first frame through actorFrameOf).
      return sheet?.frames === 1 ? (lit(sheet) ?? (sheet.day as Painting | undefined)) : undefined;
    }
    default:
      return undefined;
  }
}

/** The zoom level the map rests on: image hosts decode at its factor. */
export const RestLevelContext = createContext(1);

/** Scene ids a level 2+ rest keeps at the level 1 decode (off screen); null at levels 0 and 1. Ids not in it (actors, effects) decode at the level. */
export const FarContext = createContext<ReadonlySet<string> | null>(null);

/** The level an entity's image hosts decode at: the rest level, or 1 when the entity is off screen at a level 2+ rest. */
export function useDecodeLevel(id: string): number {
  const level = useContext(RestLevelContext);
  return useContext(FarContext)?.has(id) ? 1 : level;
}

/**
 * The decode cap of the level this process's map opened at (SPEC "Choosing the quality level" 3: an open
 * lever, so a later level waits for resetVillageRuntime or a new process); null before any map opened.
 * Read from the runtime, not a context: paintedPart's callers render under the map already, and the
 * open level is per process.
 */
export const openDecodeCap = (): number | null => {
  const open = villageRuntime.openQuality;
  return open ? (mapMeta.quality[open].decodeCapPxPerDp ?? null) : null;
};

// jest-expo resolves an asset to { testUri } and no uri; a device gives { uri }.
export const uriOf = (src: number) => {
  const r = Image.resolveAssetSource(src) as { uri?: string; testUri?: string } | null;
  return r?.uri ?? r?.testUri ?? "";
};

/** The index of the segment standing at `local` ms into the wave: the last one begun, the first before any. */
export function segmentAt(segments: readonly WaveSegment[], local: number): number {
  let k = 0;
  for (let i = 0; i < segments.length; i++) if ((segments[i]?.t0 ?? 0) <= local) k = i;
  return k;
}

/** Whether a role's walk is drawn pose by pose: its strip then holds its rest too (gait.ts WALK). */
export const drawsWalk = (role: string): boolean => {
  const walk = at(art.actorSheets, role, "walk");
  return walk?.frames === WALK.frames;
};

/** The first frame of a plan actor's sheet: its painting with the frame size and the frames' grid. A trader's falls back to its day painting. */
export function actorFrameOf(visual: string, light: "day" | "night"): Painting | undefined {
  const sheet = actorSheetOf(visual);
  const day = (sheet?.[light] ?? (visual.includes(".") ? sheet?.day : undefined)) as
    | Painting
    | undefined;
  return (
    day && {
      ...day,
      anchor: sheet?.anchor as Painting["anchor"],
      frame: sheet?.frame as Painting["frame"],
      columns: sheet?.columns as number,
      rows: sheet?.rows as number,
      fps: sheet?.fps as number,
      scale: sheet?.scale as number | undefined,
    }
  );
}

export type Source = { uri: string; width: number; height: number };

/** What a slot part draws: its source at its decode size and its own box, undefined when it has no painting. */
export function paintedPart(
  entity: Entity,
  s: SlotPart,
  light: "day" | "night",
  level: number,
): { source: Source; box?: ImageStyle } | undefined {
  const { x, y, w, h } = finitePose(entity, "EntityView");
  const art = paintingOf(entity, s.visual, light);
  if (!art) return undefined;
  // a non-body part with a box is drawn there (map dp, relative to the host), not over the whole pose
  const box = s.part !== "body" ? s.box : undefined;
  const size = decodeSize(
    box ? { w: box.w, h: box.h } : { w, h },
    { w: art.w, h: art.h },
    PixelRatio.get(),
    openDecodeCap(),
    mapMeta.zoom.decode[level] ?? 1,
  );
  return {
    source: { uri: uriOf(art.src), width: size.w, height: size.h },
    box: box && {
      position: "absolute",
      left: box.x - x,
      top: box.y - y,
      width: box.w,
      height: box.h,
    },
  };
}

/** The previous set while the next holds the same ids: an unchanged rest re-renders no context consumer. */
export function useStableSet(next: Set<string> | null): Set<string> | null {
  const [kept, setKept] = useState(next);
  if (
    kept === next ||
    (kept && next && kept.size === next.size && [...next].every((x) => kept.has(x)))
  )
    return kept;
  setKept(next); // derived state: React re-renders at once with the new set, no ref read in render
  return next;
}
