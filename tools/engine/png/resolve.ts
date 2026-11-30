// Scene to PNG: which webp an entity's body slot shows.

import { TITLE_BLOCK } from "@/components/chorus/cameoAnchor";
import { HAUTEUR_BARRE } from "@/components/village/iso/bulle";
import { HAUTEUR_BANDEAU } from "@/components/village/iso/disposition";
import { mapMeta } from "@/content/village/generated/config";
import { roadsAt } from "@/content/village/generated/roads";
import type { RoadPiece } from "@/content/village/generated/types";
import type { Area, Band } from "@/src/engine/core/camera";
import { artOf, bodyVisualOf } from "@/src/engine/scene/art";
import { bled, GROUND_RASTER } from "@/src/engine/scene/ground";
import type { Content, Entity, Scene } from "@/src/engine/scene/types";
import { innerWorld } from "@/src/engine/scene/world";
import { contain, type SheetInfo } from "./draw";

/** The reference phone of the app's first view, 412 x 915 dp, edge to edge: status bar and gesture bar 24 dp each (insets, not constants in the app). */
export const APP_SCREEN = { w: 412, h: 915, insetTop: 24, insetBottom: 24 } as const;

/**
 * The area a map png is framed for: the village tab's map box on APP_SCREEN, the window less the tab bar (HAUTEUR_BARRE over the bottom inset) and less the drawer strip (HAUTEUR_BANDEAU), as `aireDepuisFenetre` and `dispositionIso` lay it out
 * (components/village/iso/disposition.ts, bulle.ts), so a change there moves this. 412 x 775 dp.
 */
export const PHONE_AREA: Area = {
  w: APP_SCREEN.w,
  h: APP_SCREEN.h - HAUTEUR_BARRE - APP_SCREEN.insetBottom - HAUTEUR_BANDEAU,
};
/** What VillageScene's scrims cover of the map box on APP_SCREEN: the status inset + 48 dp at the top, the title block + 24 dp at the foot. */
export const APP_BAND: Band = { top: APP_SCREEN.insetTop + 48, bottom: TITLE_BLOCK + 24 };

export type Box = { x: number; y: number; w: number; h: number };

/** Whether the app mounts a host for `e`: a painting, a sheet or a part of it, or a decor's effects. */
function isDrawn(e: Entity, light: "day" | "night", content: Content): boolean {
  if (e.kind === "cloudShadow") return true;
  if (e.kind === "ambiance") return e.slot.some((s) => s.part === "body");
  // G8L-74: a rank coin, its disc at its pose (draw.ts plaqueIn, Overlay.tsx Plaque)
  if (e.kind === "overlay") return e.slot[0]?.visual === "plaque";
  return (
    bodySheet(e, light, content) !== null ||
    bodyKey(e, light, content) !== null ||
    partRefs(e, light, content).length > 0 ||
    // a district house that smokes has no painting of its own: the app's Decor mounts its host for the smoke (G8L-19b)
    (e.kind === "decor" && (e.traits.effects?.length ?? 0) > 0)
  );
}

/** Every entity png draws something for, by id, at its pose in map dp; with the app's village level the veil is reported as the app's, the inner world (a flat fill: inside the canvas the painted pixels are the same). */
export function drawnBoxes(
  scene: Scene,
  light: "day" | "night",
  content: Content,
  appLevel?: number,
): Record<string, Box> {
  const boxes: Record<string, Box> = {};
  const boxOf = (e: Entity) => (e.configId === GROUND_RASTER ? bled(e.pose) : e.pose);
  for (const e of Object.values(scene.layers).flat()) {
    // the app sizes the veil to the inner world, where the camera's whole view stays (Ambiance.tsx)
    if (isDrawn(e, light, content))
      boxes[e.id] =
        appLevel !== undefined && e.kind === "ambiance" && e.configId === "veil"
          ? innerWorld(content, appLevel)
          : boxOf(e);
  }
  return boxes;
}

/**
 * Every part png draws, by `<id>/body`, `<id>/<part>`, `<id>/<use>` (effect rest sheet); the n-th repeat of a part name is `<name>#n`.
 * Each is the art fitted `contain` in its box (the pose for the body, the slot box for a part, the anchor box for an effect).
 */
export function partBoxes(
  scene: Scene,
  light: "day" | "night",
  content: Content,
): Record<string, Box> {
  const boxes: Record<string, Box> = {};
  for (const e of Object.values(scene.layers).flat()) {
    const [w, h] = bodySize(e, light, content);
    // a baked ground tile, a terrain tile (layers/World.tsx), a skirt patch and a skirt piece are their own host: the app's expo-image carries the entity id, not `<id>/body` (drawnBoxes holds its box)
    if (
      w > 0 &&
      e.configId !== GROUND_RASTER &&
      e.kind !== "terrain" &&
      e.kind !== "skirt" &&
      e.kind !== "skirtPiece"
    )
      boxes[`${e.id}/body`] = contain(e.pose, w, h);
    const seen = new Map<string, number>();
    for (const r of namedRefs(e, light, content)) {
      const n = seen.get(r.name) ?? 0;
      seen.set(r.name, n + 1);
      const [rw, rh] = r.sheet ? r.sheet.frame : [r.w, r.h];
      boxes[`${e.id}/${r.name}${n === 0 ? "" : `#${n}`}`] = contain(r.box, rw, rh);
    }
  }
  return boxes;
}

/** The size of the image png fits in the pose: a sheet's frame, else the art's; [0, 0] when it draws no body. */
function bodySize(e: Entity, light: "day" | "night", content: Content): [number, number] {
  const sheet = bodySheet(e, light, content)?.sheet;
  if (sheet) return [sheet.frame[0], sheet.frame[1]];
  const visual = bodyVisualOf(e);
  const art = visual === undefined ? undefined : artOf(e, visual, content, light);
  return art ? [art.w, art.h] : [0, 0];
}

/** The repo-relative webp of the entity's `body` part in this light, or null (no body, no art, statue and field draw none). */
export function bodyKey(entity: Entity, light: "day" | "night", content: Content): string | null {
  const visual = bodyVisualOf(entity);
  return visual === undefined ? null : (artOf(entity, visual, content, light)?.key ?? null);
}

/**
 * The sheet a body visual names, in this light: `animalSheets[visual]`, `effectSheets[visual]` or `actorSheets[<actor>.<animation>]`
 * (visual `farmer.walk`). `key` is the sheet's `[light].key`. Null when the body names no sheet.
 */
export function bodySheet(
  entity: Entity,
  light: "day" | "night",
  content: Content,
): { key: string; sheet: SheetInfo } | null {
  const visual = entity.slot.find((s) => s.part === "body")?.visual;
  if (visual === undefined) return null;
  type S = SheetInfo & Record<"day" | "night", { key: string }>;
  const dot = visual.indexOf(".");
  const actors = content.actorSheetsConfig() as unknown as Record<
    string,
    Record<string, S> | undefined
  >;
  const s: S | undefined =
    (content.animalSheetsConfig() as unknown as Record<string, S | undefined>)[visual] ??
    (content.effectSheetsConfig() as unknown as Record<string, S | undefined>)[visual] ??
    (dot > 0 ? actors[visual.slice(0, dot)]?.[visual.slice(dot + 1)] : undefined);
  if (!s) return null;
  const { columns, rows, frame, frames, fps } = s;
  return { key: s[light].key, sheet: { columns, rows, frame, frames, fps } };
}

/** A non-body slot part or an effect at rest: the repo-relative webp, its box in map dp, and its grid when it is a sheet. */
export type PartRef = {
  key: string;
  box: { x: number; y: number; w: number; h: number };
  sheet?: SheetInfo;
  /** Set for a part before the body in slot order (a `behind` add-on): drawn under the body. */
  under?: true;
  /** A windmill's sails: turned about the box's centre on the clock (G8L-19). */
  turns?: true;
};

/** A part ref with what `partBoxes` names it by: the slot part name or the effect's `use`, and the image's size (a sheet's whole raster). */
type Named = PartRef & { name: string; w: number; h: number };

type Img = { key: string; w: number; h: number };
type Def = { images: Record<string, Record<"day" | "night", Img> | undefined> };

/** A building's non-body slot parts in slot order (their box is the scene's), and the scale of its body image. */
function slotRefs(entity: Entity, def: Def, light: "day" | "night"): { refs: Named[]; k: number } {
  const bodyVisual = entity.slot.find((s) => s.part === "body")?.visual ?? "";
  const bodyImg = def.images[bodyVisual]?.[light];
  if (!bodyImg) return { refs: [], k: 1 };
  const refs: Named[] = [];
  let under = true;
  for (const s of entity.slot) {
    if (s.part === "body") under = false;
    const img = def.images[s.visual]?.[light];
    if (s.part === "body" || !img || !s.box) continue;
    const ref = {
      key: img.key,
      name: s.part,
      w: img.w,
      h: img.h,
      box: s.box,
      ...(s.pivot ? { turns: true as const } : {}),
    };
    refs.push(under ? { ...ref, under } : ref);
  }
  return { refs, k: entity.pose.w / bodyImg.w };
}

/**
 * The entity's non-body slot parts in slot order (each at its scene `box`),
 * then one `rest` sheet per `traits.effects` candidate of kind `sheet`. A part that does not resolve is left out.
 */
export function partRefs(entity: Entity, light: "day" | "night", content: Content): PartRef[] {
  return namedRefs(entity, light, content).map(({ name: _n, w: _w, h: _h, ...ref }) => ref);
}

function namedRefs(entity: Entity, light: "day" | "night", content: Content): Named[] {
  const { pose } = entity;
  const def: Def | undefined =
    entity.kind === "building" && entity.configId
      ? (content.buildingOf(entity.configId) as unknown as Def)
      : undefined;
  const { refs, k } =
    entity.kind === "building" && def ? slotRefs(entity, def, light) : { refs: [], k: 1 };
  const sheets = content.effectSheetsConfig() as unknown as Record<string, EffectSheet | undefined>;
  const effects = content.effectsConfig() as unknown as Record<
    string,
    { rest?: number } | undefined
  >;
  for (const c of entity.traits.effects ?? []) {
    const sheet = sheets[c.use];
    if (c.kind !== "sheet" || !sheet) continue;
    const { columns, rows, frame, frames, fps } = sheet;
    // the sheet's anchor stands on the bottom centre of the pose
    const box = {
      x: pose.x + pose.w / 2 - sheet.anchor[0] * k,
      y: pose.y + pose.h - sheet.anchor[1] * k,
      w: frame[0] * k,
      h: frame[1] * k,
    };
    refs.push({
      key: sheet[light].key,
      name: c.use,
      w: sheet[light].w,
      h: sheet[light].h,
      box,
      sheet: { columns, rows, frame, frames, fps, rest: effects[c.use]?.rest } as SheetInfo,
    });
  }
  return refs;
}

type EffectSheet = {
  anchor: [number, number];
  columns: number;
  rows: number;
  frame: [number, number];
  frames: number;
  fps: number;
} & Record<"day" | "night", Img>;

/** Each road entity's piece in layer order, from the level's own road modules: a piece's `d` can change between levels under the same pose (G8L-04 footpaths). */
export function roadPiecesOf(scene: Scene, level: number | null): RoadPiece[] {
  // shortcut: with no level (a frozen fixture whose ground is a copy) a piece is the newest level's with the same id, look and pose, which can be a later d under the same pose; give the fixture its level to be exact.
  const levels =
    level === null
      ? Array.from({ length: mapMeta.levels }, (_, i) => roadsAt(mapMeta.levels - i))
      : [roadsAt(level)];
  return scene.layers.ground
    .filter((e) => e.kind === "road")
    .map((e) => {
      const look = e.slot[0]?.visual;
      for (const roads of levels) {
        const p = roads[e.id];
        if (
          p &&
          (level !== null || (p.look === look && JSON.stringify(p.pose) === JSON.stringify(e.pose)))
        )
          return p;
      }
      throw new Error(`no road piece for ${e.id}`);
    });
}
