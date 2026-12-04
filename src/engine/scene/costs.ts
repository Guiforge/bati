// Render cost tables. An entity costs its kind row plus its slot parts plus its seated effects (G4-12 sums).
// Each image is drawn at the entity's `pose` (its layout size).

import type { EffectsContent } from "@/content/village/generated/types";
import { FOAM_LOOK, isTongue, lightKindOf, particleLookOf } from "../effects/motion";
import type { EffectKind } from "../effects/registry";
import { GROUND_RASTER } from "./ground";
import type { EntityKind, SLOT_PARTS } from "./kinds";
import { PLAQUE, ticksReach } from "./overlay";
import { ROAD_LOOK_PREFIX } from "./roads";
import type { ShadowsOf } from "./shadows";
import type { Content, EffectCandidate, Entity, Scene } from "./types";
import type { streamGlints } from "./water";

/**
 * How an Svg of a row is sized against its entity's pose: "pose" and "tile" its box; a rank coin's own (Overlay.tsx):
 * "shadow" its soft drop shadow (the disc's width, a flat ellipse tall), "disc" the rim (the disc's width square, a
 * medal's pose also holds its stem), "ticks" the arc under it (ticksReach).
 */
export type SvgBox = "pose" | "tile" | "shadow" | "disc" | "ticks";
export const svgBox = (kind: SvgBox, pose: { w: number; h: number }): { w: number; h: number } =>
  kind === "shadow"
    ? { w: pose.w, h: pose.w * 2 * PLAQUE.shadow.ry }
    : kind === "disc"
      ? { w: pose.w, h: pose.w }
      : kind === "ticks"
        ? { w: pose.w, h: ticksReach(pose.w) }
        : pose;

export type RenderCost = {
  hostViews: number;
  animatedHosts: number;
  fabricProps: number;
  svgs: readonly SvgBox[];
  images: number;
  /** RNSVGPath hosts the row mounts. */
  paths: number;
  /** RNSVGGroup hosts the row mounts. */
  groups: number;
};

const cost = (
  hostViews = 1,
  animatedHosts = 0,
  svgs: RenderCost["svgs"] = [],
  images = 0,
  paths = 0,
  groups = svgs.length, // every Svg mounts an implicit root group
): RenderCost => ({ hostViews, animatedHosts, fabricProps: 0, svgs, images, paths, groups });

export const KIND_COSTS: Record<EntityKind, RenderCost> = {
  world: cost(0), // baked into the ground tile images; no entity of the `world` kind is composed; the painted world is the `terrain` kind
  ground: cost(0), // a baked tile: its image is the body slot part, no host view of its own
  forest: cost(),
  ambiance: cost(),
  building: cost(),
  wall: cost(),
  decor: cost(),
  water: cost(),
  bridge: cost(),
  statue: cost(),
  prop: cost(),
  inhabitant: cost(1, 1), // a still figure that breathes: its host is animated (the breath), its image is the body slot part; its contact shadow is CONTACT_COST
  trader: cost(2, 1, [], 1), // the figure's host and its shadow View, the one animated host moves both; its image is the body
  animal: cost(3, 2, [], 1), // the host, its contact shadow View, the wrapper that clips its sheet to one frame (not the shadow), and the sheet's image, slid to the step's frame: the second animated host
  trophy: cost(),
  monument: cost(),
  air: cost(1, 2, [], 1), // the host (its flight) and its sheet image, slid to the wing beat's frame (fix7): two animated hosts, as an animal
  cloudShadow: cost(1, 0, ["pose"]), // the drift is CLOUD_LAYER_COST's one animated wrapper
  overlay: cost(),
  field: cost(0), // baked into the ground tile images; drawn as nothing of its own
  // shortcut: Decor draws a hedge as it draws decor (a host, its painted parts as images); no content has one yet, add a hedge case to the render audit when content gets one.
  hedge: cost(),
  road: cost(0), // baked into the ground tile images
  skirt: cost(0, 0, [], 1), // the baked patch image is its own host
  skirtPiece: cost(0, 0, [], 1), // one image host per piece
  // ponytail: with the world art on, the 12 tiles add about 50 MB decoded (rich, level 3: 70.6 MB against a 39.23 ceiling; lite 17.7 against 9.83), so G8-04 must lower the terrain decode; trigger: switching world production on.
  terrain: cost(0), // one image host per painted tile: the body slot part, as for a baked ground tile
};

// G8L-01: kinds whose view draws its slot parts and nothing of its own (kinds/EntityView.tsx; a wall through Building, which gives it no child).
const LONE_KINDS: ReadonlySet<EntityKind> = new Set([
  "forest",
  "decor",
  "wall",
  "hedge",
  "bridge",
  "statue",
]);

/**
 * An entity drawn with no host View: a lone kind, one body slot part drawn as an image, no contact shadow, and that body
 * painted in this light (`painted`). Its image is the host at the pose. Unpainted, it keeps its empty View: the hold and
 * hide contract (Objects.tsx, PaintedForest.tsx) mounts every entity under its id.
 */
export const isLoneImage = (
  e: Pick<Entity, "kind" | "slot" | "traits">,
  painted: boolean,
): boolean => {
  const [only, ...rest] = e.slot;
  return (
    painted &&
    LONE_KINDS.has(e.kind) &&
    only?.part === "body" &&
    rest.length === 0 &&
    !e.traits.contact &&
    partCost(only).images === 1
  );
};

/** The entity's kind row, as drawn: a lone image has no host View. */
export const kindCost = (
  e: Pick<Entity, "kind" | "slot" | "traits">,
  painted: boolean,
): RenderCost =>
  isLoneImage(e, painted) ? { ...KIND_COSTS[e.kind], hostViews: 0 } : KIND_COSTS[e.kind];

export const SLOT_PART_COSTS: Record<(typeof SLOT_PARTS)[number], RenderCost> = {
  behind: cost(0, 0, [], 1),
  shadowSocle: cost(0, 0, [], 1),
  body: cost(0, 0, [], 1),
  seasonDecor: cost(0, 0, [], 1),
  underParts: cost(0, 0, [], 1),
  parts: cost(0, 0, [], 1),
  site: cost(0, 0, [], 1),
  effects: cost(0),
  front: cost(0, 0, [], 1),
  ui: cost(),
};

export const EFFECT_RENDER_COSTS: Record<EffectKind, RenderCost> = {
  sheet: cost(1, 1, [], 1),
  particles: cost(1, 1),
  glow: cost(1, 1),
  rotate: cost(1, 1),
  sway: cost(1, 1),
  shimmer: cost(1, 1),
  magic: cost(2, 2, ["pose"]),
  // a rig's own View, which holds the rest: its parts, shadow and burst are its `count` and `hosts` (G8L-25), see effectCost
  rig: cost(1),
};

const NOTHING: RenderCost = cost(0);

/**
 * One seated candidate as BuildingEffects (kinds/Effects.tsx) mounts it, its plain views included (G8L-28):
 * - a rig: its own View holding `count` views, `hosts` animated, `images` images (rigHosts);
 * - a light group: one host and a glow view per point, the host animated unless the light is a window's; a glow of no known light draws nothing;
 * - a painted flame: its clip, the sliding host and the sheet image, and a torch's post under it;
 * - a particle layer: one animated host and `count` discs, each a clip View and its sheet image when painted;
 * - a particle with no look in this light draws nothing; any other kind is its EFFECT_RENDER_COSTS row.
 * `painted`: the preset's `art` sheet has a painting in this light.
 */
export function effectCost(
  c: Pick<EffectCandidate, "kind" | "points" | "count" | "hosts" | "images">,
  preset: EffectsContent | undefined,
  light: "day" | "night",
  painted: boolean,
): RenderCost {
  if (c.kind === "rig") return cost(1 + (c.count ?? 0), c.hosts ?? 0, [], c.images ?? 0);
  if (c.kind === "glow") {
    const kind = light === "night" ? lightKindOf(preset) : null;
    // windows hold still (Effects.tsx StillLights): a plain View, no animated host
    return kind ? cost(1 + (c.points?.length ?? 1), kind === "window" ? 0 : 1) : NOTHING;
  }
  if (c.kind !== "particles") return EFFECT_RENDER_COSTS[c.kind];
  return particleCost(c.count ?? 1, preset, light, painted);
}

function particleCost(
  count: number,
  preset: EffectsContent | undefined,
  light: "day" | "night",
  painted: boolean,
): RenderCost {
  if (preset?.kind !== "particles" || !particleLookOf(preset, light)) return NOTHING;
  if (painted && preset.particle === "flame") return cost(2 + (preset.pole ? 1 : 0), 1, [], 1);
  // a great flame: its host and its painting
  if (painted && isTongue(preset.particle)) return cost(2, 1, [], 1);
  return cost(1 + count, 1, [], painted ? count : 0);
}

/** A part that turns about its pivot (the windmill's sails, G8L-19): its image in one animated host. */
export const SAILS_COST: RenderCost = cost(1, 1, [], 1);

// Zone kinds draw inside a mask: every seated candidate of one preset (`use`) shares one host (questions/G8-20.md).
export const ZONE_EFFECT_KINDS: readonly EffectKind[] = ["shimmer"];

export const AMBIANCE_COSTS: Record<"veil" | "pool" | "hearth", RenderCost> = {
  veil: cost(),
  pool: cost(1, 0, ["pose"]),
  hearth: cost(1, 0, ["pose"]),
};
// shortcut: budget() does not sum the map rows (frame, tiles, cloud layer, vignette, wash); the wash is two views, one in the bounds and one beyond; the render audit does. Upgrade when budget() counts the tiles' host views (it counts their path views and Svg area already).
// The vignette in the clip is animated: it follows the camera, so it stays the screen's (owner's phone audit 2026-11-30).
export const AMBIANCE_VIEW_COSTS: Record<"vignette" | "wash", RenderCost> = {
  vignette: cost(2, 1),
  wash: cost(2),
};
// shortcut: nothing draws lit windows yet, the body paints them; the task that draws them restores the pose Svg.
export const LIT_WINDOWS_COST: RenderCost = cost(0);
/** A scene entity's `traits.contact`: one shadow View in its host (a talking pair draws one, on its drawer). */
export const CONTACT_COST: RenderCost = cost(1);
// The map's own hosts: root, camera (the one animated host), eight layer hosts, gesture host, world floor, ambiance clip, beyond veil.
export const MAP_FRAME_COST: RenderCost = cost(14, 1);
// Per tile Svg, tile-sized: a baked tile holding a cast shadow has one (Ground.tsx), no tile without a shadow does.
export const GROUND_TILE_COST: RenderCost = cost(0, 0, ["tile"]);
// The cloud layer's one animated drift wrapper.
export const CLOUD_LAYER_COST: RenderCost = cost(1, 1);
// The one animated host that holds every rank coin (Overlay.tsx `overlay/plaques`, its opacity follows the zoom): mounted while a plaque exists and no panel is open.
export const PLAQUE_LAYER_COST: RenderCost = cost(1, 1);
// G8L-53: a building's host is always an Animated.View (its tap pop), so selecting it never remounts its images. budget()
// does not count it (KIND_COSTS.building stays a plain view, the quality ceilings were set without it; owner call, README 5.H): the render audit adds it.
export const BUILDING_POP_COST: RenderCost = cost(0, 1);
// A building's door glow: one view, one animated host (its scale), mounted for the wave.
export const DOOR_GLOW_COST: RenderCost = cost(1, 1);
// Hosts drawn at opacity below 1 (SPEC Mounting 7); every other row draws at 1.
export const DIMMED_COSTS: Record<
  "wash" | "plaques" | "ticks" | "nightContact",
  { views: number; images: number }
> = {
  wash: { views: 2, images: 0 },
  ticks: { views: 1, images: 0 }, // a plaque's ticks View, gone while the coin is drawn under PLAQUE.ticks.min dp (ticksShown)
  nightContact: { views: 1, images: 0 }, // a contact shadow's View by night (figureShadowAlpha), full by day
  plaques: { views: 1, images: 0 }, // the coins' host, whose opacity ramps in from 0 at the level's opening zoom
};

/**
 * The stream's reflections as StreamGlints mounts them from the scene, plan or none (water.ts streamGlints): one
 * animated host per non-empty group, whose opacity swells from 0 (so it is dimmed), one View per reflection (its streak,
 * turned onto the flow about its own centre); the foam's host and FOAM_LOOK's blobs per wake, each blob below opacity 1 at its row's alpha.
 */
export const streamCost = (
  s: ReturnType<typeof streamGlints>,
  light: "day" | "night",
): { cost: RenderCost; dimmed: { views: number; images: number } } => {
  const groups = s.groups.filter((g) => g.length > 0).length;
  const seats = s.groups.reduce((n, g) => n + g.length, 0);
  const blobs = (dimmedOnly: boolean) =>
    FOAM_LOOK.rows.reduce(
      (n, r) => n + (!dimmedOnly || r.alpha * FOAM_LOOK[light].dim < 1 ? r.across.length : 0),
      0,
    ) * s.foam.length;
  const foamHost = s.foam.length > 0 ? 1 : 0;
  return {
    cost: cost(groups + seats + foamHost + blobs(false), groups),
    dimmed: { views: groups + blobs(true), images: 0 },
  };
};

// The claim overlay: a pin that bobs and pulses, a glow and a light column (G8L-57) that breathe, one animated host each.
export const OVERLAY_COSTS: Record<
  "hammer" | "glow" | "column" | "plaque" | "medal" | "ring",
  RenderCost
> = {
  hammer: cost(1, 1, ["pose"], 0, 4), // G8L-74: the vector teardrop (rim, body, two chevrons) in its animated host
  // G8L-74/90: the coin's host (its opacity follows the camera) and its soft shadow Svg; the Coin itself is coinCost
  plaque: cost(1, 1, ["shadow"]),
  // G8L-70: the host that keeps its screen size, and its stem View; the Coin itself is coinCost
  medal: cost(2, 1),
  ring: cost(1, 1, ["pose"], 0, 8), // G8L-74: eight brush strokes (flat paths), breathing
  glow: cost(1, 1, ["pose"]),
  column: cost(1, 1, ["pose"], 0, 8), // G8L-61: seven layers and the pool at its foot
};
// The building site, vector in the building's own Svg.
export const SITE_COSTS: Record<"heap" | "scaffold", RenderCost> = {
  heap: cost(0, 0, ["pose"], 0, 6),
  scaffold: cost(0, 0, ["pose"], 0, 1),
};

/** A slot part's cost: a site part is a vector row of SITE_COSTS, any other the part's row. */
export const partCost = (p: Entity["slot"][number]): RenderCost =>
  p.pivot
    ? SAILS_COST
    : p.part === "site" && p.visual in SITE_COSTS
      ? SITE_COSTS[p.visual as keyof typeof SITE_COSTS]
      : p.part === "body" && p.visual.startsWith(ROAD_LOOK_PREFIX)
        ? KIND_COSTS.road // shortcut: a road look is a vector fill, not an image; keyed on the roads.json look prefix, replace by a look table when a second vector kind has a body part
        : SLOT_PART_COSTS[p.part];

const plus = (a: RenderCost, b: RenderCost): RenderCost => ({
  hostViews: a.hostViews + b.hostViews,
  animatedHosts: a.animatedHosts + b.animatedHosts,
  fabricProps: a.fabricProps + b.fabricProps,
  svgs: [...a.svgs, ...b.svgs],
  images: a.images + b.images,
  paths: a.paths + b.paths,
  groups: a.groups + b.groups,
});

/**
 * The Coin a plaque and a medal both draw (Overlay.tsx): two engraved Views (the numeral in `edge`, then in `ink`) and the
 * painted disc; the laurel image at 10 of 10 (`top`); by night the rim's Svg with its one path; on a short ladder (`of`,
 * G8L-93) the ticks' View holding an Svg of two paths (the halo, then the filled and hollow ticks). Under a plaque that
 * View's opacity is the coin's one animated style for its ticks (ticksShown), a medal's has none: one style a coin
 * whatever its tick count.
 */
export const coinCost = (
  mark: Pick<NonNullable<Entity["traits"]["mark"]>, "top" | "of">,
  light: "day" | "night",
  animatedTicks: boolean,
): RenderCost => {
  const ticks = mark.of === undefined ? cost(0) : cost(1, animatedTicks ? 1 : 0, ["ticks"], 0, 2);
  const rim = light === "night" ? cost(0, 0, ["disc"], 0, 1) : cost(0);
  return [cost(2, 0, [], 1 + (mark.top ? 1 : 0)), ticks, rim].reduce(plus);
};

/** An overlay entity's whole cost: its OVERLAY_COSTS row, plus the Coin a plaque or a medal wears. */
export const overlayCost = (e: Entity, light: "day" | "night"): RenderCost => {
  const v = e.slot[0]?.visual;
  const row = (OVERLAY_COSTS as Record<string, RenderCost | undefined>)[v ?? ""];
  if (!row) throw new Error(`unknown overlay visual: ${v}`);
  if (v !== "plaque" && v !== "medal") return row;
  return plus(row, coinCost(e.traits.mark ?? {}, light, v === "plaque"));
};

/**
 * The growth moment's hosts, one row per host type (the ink row counts its host, its images are counted per painted part).
 * svgScale: each Svg's side against the entity's pose (0 when the row has no pose Svg); boxShadows: hosts drawing a boxShadow;
 * dimmed: hosts of the row whose opacity goes below 1 during the moment; dimmedImages: whether images inside the host are dimmed too.
 */
/** The light's size against the building's pose: a stage's moment light is large, the pulse's flare (and a rank's) small. */
export const MOMENT_LIGHT_SIZE = { stage: 1.6, rank: 0.9 } as const;
const momentCost = (
  c: RenderCost,
  o: Partial<{
    svgScale: number;
    boxShadows: number;
    dimmed: number;
    dimmedImages: "none" | "perPart";
  }> = {},
) => ({
  ...c,
  svgScale: 1,
  boxShadows: 0,
  dimmed: 1,
  dimmedImages: "none" as "none" | "perPart",
  ...o,
});
export const MOMENT_COSTS: Record<
  "light" | "ink" | "lights" | "dust" | "flare",
  ReturnType<typeof momentCost>
> = {
  light: momentCost(cost(1, 1, ["pose"]), { svgScale: MOMENT_LIGHT_SIZE.stage }), // a stage moment's light; a rank's light is smaller (MOMENT_LIGHT_SIZE.rank) and costs the flare row
  ink: momentCost(cost(1, 1), { svgScale: 0, dimmedImages: "perPart" }), // no pose Svg: a stage's ink holds the site's ink copy while a site stands, sized by the footprint and costed by SITE_COSTS; a rank's holds none
  lights: momentCost(cost(1, 1), { svgScale: 0, boxShadows: 0 }), // the lit windows' glow is a radial gradient by default (a boxShadow only under probe=blurshadow)
  dust: momentCost(cost(1, 1), { svgScale: 0 }),
  flare: momentCost(cost(1, 1, ["pose"]), { svgScale: MOMENT_LIGHT_SIZE.rank }), // the pulse's light behind one improved building
};

/** What the ground rows read besides `Content`: the shipped cast shadows (the app's content door has them). */
// The index signature lets a caller spread the whole per-level tables of the app (groundAt, fieldsAt, roadsAt) in: the bake reads them, the budget does not.
export type PathContent = Content & { shadowsOf: ShadowsOf; [table: string]: unknown };

/** Per baked tile entity id, the distinct shipped shadow paths of the casters, in scene order. Pure lookups. */
export const shadowPathsByTile = (scene: Scene, shadowsOf: ShadowsOf) => {
  const byTile = new Map<string, Set<string>>();
  for (const e of Object.values(scene.layers).flat()) {
    if (!e.traits?.shadow) continue;
    const stage = e.traits.shadowStage;
    const s = stage === undefined ? undefined : shadowsOf(e.configId)[stage];
    if (!s) throw new Error(`no shipped shadow for ${e.configId} at stage ${stage}`);
    for (const t of s.tiles) byTile.set(t, (byTile.get(t) ?? new Set()).add(s.path));
  }
  return new Map([...byTile].map(([t, paths]) => [t, [...paths]]));
};

/**
 * The ground Svgs Ground.tsx mounts: one per baked tile holding a cast shadow, its Rect, n shadow paths + 1 fill
 * path, and 2 groups (the Svg's root and the clipped G).
 */
export const shadowTiles = (scene: Scene, content: PathContent) => {
  const byTile = shadowPathsByTile(scene, content.shadowsOf);
  return scene.layers.ground
    .filter((e) => e.configId === GROUND_RASTER && byTile.has(e.id))
    .map((e) => ({ rect: e.pose, paths: (byTile.get(e.id)?.length ?? 0) + 1, groups: 2 }));
};
