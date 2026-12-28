// The one body-art lookup: decode.ts sizes the image host from it, tools/engine/png draws it.
import type { RoadPiece } from "../../../content/village/generated/index.node";
import { bled, GROUND_RASTER } from "./ground";
import { SUN } from "./shadows";
import type { Content, Entity } from "./types";

const table = (t: unknown, key: string) =>
  (t as Record<string, ReturnType<Content["decorConfig"]>[string] | undefined> | undefined)?.[key];

/** A decor prop canvas's ground point in px: checkDecorCanvases (tools/engine/generate.ts) holds every prop to a 240x220 canvas. */
// shortcut: decor.ts keeps a private copy of this point; it should import this one when a task writes decor.ts.
export const PROP_ANCHOR = [120, 212] as const;

/** The contact shadow under a figure's feet: width as a fraction of the pose width, height as a fraction of that width. */
export const CONTACT_SHADOW = { w: 0.5, h: 0.4, max: 15 } as const;
/** G8L-33: every villager and animal of the map (plan figures, residents) at this share of its painting's size, about
 * its feet, its contact shadow with it. Rig villagers painted inside effects carry their own preset `scale`, set by
 * G8L-36 to the same standing height (about 20 dp). */
export const FIGURE_SCALE = 2 / 3;
/** A bird in the air at this share of its painting (fix7: at 1 the flock's birds were 9 dp, too small to see a wing beat). */
export const AIR_SCALE = 1.5;
/** A plan actor's scale: a bird in the air is drawn larger, nearer the eye than the ground. */
export const figureScale = (kind: string) => (kind === "air" ? AIR_SCALE : FIGURE_SCALE);
/** A standing figure's height in dp at FIGURE_SCALE (G8L-36): what its cast shadow is SUN.len of. */
export const FIGURE_HEIGHT = 20;

/** Phone audit 2026-11-30: a 25 x 3 dp cast read as a hard stroke. A figure's shadow keeps this share of the cast and this
 * multiple of the contact's height, so it reads as a soft contact shadow leaning right, not a line. */
export const FOOT_SHADOW = { cast: 0.25, tall: 1.5 } as const;

/** The bounding box of the shadow ellipse (G8L-41): the contact under the feet stretched toward screen right by the
 * figure's cast, SUN.len x its height, leaning as SUN.dir does, so a villager casts the buildings' shadow. */
export function footShadow(
  [fx, fy]: readonly [number, number],
  poseW: number,
  figures = 1,
): { x: number; y: number; w: number; h: number } {
  // G8L-19c: never wider than a figure's feet (`max` dp a figure), whatever empty margin its painting carries: a walk
  // sheet's wide canvas drew a black blob under the walker
  const w = Math.min(poseW * CONTACT_SHADOW.w, CONTACT_SHADOW.max * FIGURE_SCALE * figures);
  const h = w * CONTACT_SHADOW.h * FOOT_SHADOW.tall;
  const cast = SUN.len * FIGURE_HEIGHT * FOOT_SHADOW.cast;
  return { x: fx - w / 2, y: fy - h / 2 + (SUN.dir[1] * cast) / 2, w: w + cast, h };
}

/** A contact shadow is soft (G8L-19c, WOW-CHECKLIST rule 2: no hard disc under the feet): a core disc this share of the
 * box's width, its box shadow blurred and spread by these shares, the whole squashed to the box's height. */
export const SOFT_CONTACT = { core: 0.5, blur: 0.35, spread: 0.12 } as const;

/** A figure's shadow colour (G8L-41: the buildings' slate at their day mix), and its opacity by night (SUN.mix's ratio). */
export const FIGURE_SHADOW = {
  token: "isoOmbrePortee",
  night: SUN.mix.night / SUN.mix.day,
} as const;
/** A figure's shadow opacity in a light. */
export const figureShadowAlpha = (light: "day" | "night") =>
  light === "night" ? FIGURE_SHADOW.night : 1;

/** Until night actor sheets exist (they are the day images in content), a figure's body draws darker at night: one factor, read by the PNG and by the app. */
export const NIGHT_FIGURE_BRIGHTNESS = 0.5;
export const nightFigure = (e: Entity, light: "day" | "night") =>
  light === "night" && (e.kind === "inhabitant" || e.kind === "trader");

/** A rest figure's: the poses are painted lighter than the walkers (mean value 68 to 109 against 57 to 80), at the
 * walkers' factor the push-ups stood out orange and red in the dark. */
export const NIGHT_REST_BRIGHTNESS = 0.36;
const isRestFigure = (e: Entity) =>
  e.kind === "inhabitant" && e.slot.some((s) => s.part === "body" && !s.visual.endsWith(".idle"));

/** A red standard's night painting kept its full saturation among darkened props: it draws at this brightness by night. */
export const NIGHT_FLAG_BRIGHTNESS = 0.65;
/** The brightness an entity's body draws at in this light: a figure's (its own at rest), a flag's, or 1 (untouched). */
export const nightBrightness = (e: Entity, light: "day" | "night") =>
  nightFigure(e, light)
    ? isRestFigure(e)
      ? NIGHT_REST_BRIGHTNESS
      : NIGHT_FIGURE_BRIGHTNESS
    : light === "night" && e.kind === "decor" && e.configId === "etendard_1"
      ? NIGHT_FLAG_BRIGHTNESS
      : 1;

/** The painting of an entity's body visual in this light, by kind; undefined when content has none for it. */
export const artOf = (e: Entity, visual: string, content: Content, light: "day" | "night") =>
  artEntryOf(e, visual, content)?.[light] as
    | ReturnType<Content["decorConfig"]>[string]["day"]
    | undefined;

/** The whole content entry (both lights, production flag) behind an entity's body visual. */
export function artEntryOf(
  e: Entity,
  visual: string,
  content: Content,
): ReturnType<Content["decorConfig"]>[string] | undefined {
  switch (e.kind) {
    case "building":
      return table(e.configId ? content.buildingOf(e.configId).images : undefined, visual);
    case "decor":
      // camp first: props size from `camp[name] ?? decor[name]` (decor.ts:113), so the art drawn is the one the pose was sized on; edges size from decor alone (decor.ts:56), safe because camp and decor share no names (engine-scene-art asserts it)
      return table(content.campConfig(), visual) ?? table(content.decorConfig(), visual);
    case "terrain":
      return table(content.worldConfig(), visual);
    case "forest":
      return table(content.forestConfig(), visual);
    case "wall": {
      const cut = visual.indexOf("_");
      return table(
        table(content.rampartConfig().pieces, visual.slice(0, cut)),
        visual.slice(cut + 1),
      );
    }
    case "inhabitant":
      // no rest-pose sheet exists yet: the role's idle sheet stands in for `<role>.<pose>`
      return table(table(content.actorSheetsConfig(), e.configId), "idle");
    case "ground": {
      if (e.configId !== GROUND_RASTER) return undefined;
      const scale = content.mapMeta.zoom.groundPxPerDp;
      const drawn = bled(e.pose);
      const size = { key: visual, w: drawn.w * scale, h: drawn.h * scale };
      return { day: size, night: size } as ReturnType<Content["decorConfig"]>[string];
    }
    case "skirt":
      return table(content.skirtsConfig(), visual);
    case "skirtPiece":
      return table(content.decorConfig(), visual);
    case "bridge":
      return content.waterConfig().pieces.bridge;
    case "water":
      return table(content.waterConfig().pieces.waterfall, visual);
    default:
      return undefined;
  }
}

/** One road fill or stroke, colours as rawColors token names; `clip` is a nonzero clip path d. */
export type RoadPaint = {
  /** The paint's role (its look, then `:dark`, `:light`, `:joints`): the same across lights and levels, so a Path never remounts. */
  key: string;
  d: string;
  fill: string;
  fillOpacity: number;
  stroke?: { colour: string; width: number; opacity: number };
  clip?: string;
};

// The road look registry the spec names (SPEC Roads): today's MotifsSol fills by look; textures wait for the G7 raster bake (questions/G6-17.md).
export const ROAD_LOOKS: Record<
  string,
  {
    fill: { day: string; night: string };
    stones?: {
      dark: { day: string; night: string };
      light: { day: string; night: string };
      darkOpacity: number;
      lightOpacity: number;
    };
  }
> = {
  road_earth: { fill: { day: "isoChemin", night: "isoCheminNuit" } },
  road_stones: { fill: { day: "isoRueEmpierree", night: "isoRueEmpierreeNuit" } },
  road_paving: {
    fill: { day: "isoRuePave", night: "isoRuePaveNuit" },
    stones: {
      dark: { day: "isoPaveSombre", night: "isoPaveSombreNuit" },
      light: { day: "isoPaveClair", night: "isoPaveClairNuit" },
      darkOpacity: 0.3,
      lightOpacity: 0.26,
    },
  },
};

const JOINTS = { colour: "isoInk", width: 0.7, opacity: 0.3 };

/** The paints of a tile's road pieces in a light: one per look, then the paving stones and joints clipped to the paving band. */
export function roadPaints(pieces: readonly RoadPiece[], light: "day" | "night"): RoadPaint[] {
  const join = (ps: readonly RoadPiece[], f: (p: RoadPiece) => string | undefined) =>
    ps.map((p) => f(p) ?? "").join("");
  for (const p of pieces) if (!ROAD_LOOKS[p.look]) throw new Error(`unknown road look: ${p.look}`);
  const paints: RoadPaint[] = [];
  for (const [look, row] of Object.entries(ROAD_LOOKS)) {
    const mine = pieces.filter((p) => p.look === look);
    const body = mine.filter((p) => p.kind !== "pavingStones");
    if (body.length === 0) continue;
    const d = join(body, (p) => p.d);
    paints.push({ key: look, d, fill: row.fill[light], fillOpacity: 1 });
    const laid = mine.filter((p) => p.kind === "pavingStones");
    if (!row.stones || laid.length === 0) continue;
    const { stones } = row;
    paints.push(
      {
        key: `${look}:dark`,
        d: join(laid, (p) => p.dark),
        fill: stones.dark[light],
        fillOpacity: stones.darkOpacity,
        clip: d,
      },
      {
        key: `${look}:light`,
        d: join(laid, (p) => p.light),
        fill: stones.light[light],
        fillOpacity: stones.lightOpacity,
        clip: d,
      },
      {
        key: `${look}:joints`,
        d: join(laid, (p) => p.d),
        fill: "none",
        fillOpacity: 1,
        stroke: JOINTS,
        clip: d,
      },
    );
  }
  return paints;
}

/** A skirt's image key: its id, and the stage whose cast shadow it holds. */
export const skirtVisual = (id: string, stage: string | undefined) =>
  stage === undefined ? id : `${id}#${stage}`;

/** The visual of an entity's body: its body slot part, else a skirt's id or a skirt piece's decor art. */
export function bodyVisualOf(e: Entity): string | undefined {
  const body = e.slot.find((s) => s.part === "body")?.visual;
  if (body !== undefined) return body;
  // G8L-41: one image per stage, its cast shadow baked in
  if (e.kind === "skirt") return skirtVisual(e.id, e.traits.shadowStage);
  return e.kind === "skirtPiece" ? (e.traits.piece as string | undefined) : undefined;
}
