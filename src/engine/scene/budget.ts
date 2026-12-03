// Static budgets: sums the render cost tables of a scene against quality.json.
import type { EffectsContent } from "@/content/village/generated/types";
import { stillFrame } from "../behaviour/life";
import type { WaveActor, WavePlan } from "../behaviour/plan";
import { artOf } from "./art";
import {
  AMBIANCE_COSTS,
  CONTACT_COST,
  DOOR_GLOW_COST,
  EFFECT_RENDER_COSTS,
  effectCost,
  GROUND_TILE_COST,
  KIND_COSTS,
  kindCost,
  LIT_WINDOWS_COST,
  overlayCost,
  type PathContent,
  partCost,
  type RenderCost,
  shadowTiles,
  streamCost,
  svgBox,
  ZONE_EFFECT_KINDS,
} from "./costs";
import { type DecodeMb, decodeReport, imageHosts } from "./decode";
import type { EntityKind } from "./kinds";
import type { Content, Entity, QualityLevel, Rect, Scene } from "./types";
import { streamGlints } from "./water";

// Re-exported for the dev bridge, which reads the plan type where it reads the budget.
export type { WavePlan } from "../behaviour/plan";

// light defaults to day: the Scene carries none (questions/G4-13.md point 8).
export type RenderEnv = {
  light?: "day" | "night";
  density: number;
  viewport: { w: number; h: number };
  zoomLevel: number;
  zone: Rect;
  /** The village level the scene was composed at: the ground tiles and fields are read at it. */
  villageLevel?: number;
};
export type CostSum = {
  hostViews: number;
  animatedHosts: number;
  fabricProps: number;
  svgs: number;
  images: number;
  paths: number;
  groups: number;
};
export type BudgetLine = { value: number; ceiling: number; ok: boolean };
export type BudgetReport = {
  quality: QualityLevel;
  ok: boolean;
  perKind: Partial<Record<EntityKind, CostSum>>;
  total: CostSum;
  lines: Record<
    | "activeAnimatedHosts"
    | "mountedAnimatedHosts"
    | "walkersPerWave"
    | "familiesAtOnce"
    | "animalsAndBirds"
    | "cloudShadows"
    | "svgCount"
    | "largestSvgScreens"
    | "totalSvgBitmapScreens"
    | "pathViews"
    | "svgDrawnScreens"
    | "animatedSvgChildren"
    | "animatedSvgMaxDp"
    | "commitAnimatedProps"
    | "distinctDecodePairs"
    | "dimmedImageHosts"
    | "dimmedGround"
    | "decodedMb",
    BudgetLine
  >;
  decode: { mb: DecodeMb; assetPairs: number };
  notCounted: readonly string[];
};

const ZERO = (): CostSum => ({
  hostViews: 0,
  animatedHosts: 0,
  fabricProps: 0,
  svgs: 0,
  images: 0,
  paths: 0,
  groups: 0,
});
const add = (a: CostSum, c: RenderCost) => {
  a.hostViews += c.hostViews;
  a.animatedHosts += c.animatedHosts;
  a.fabricProps += c.fabricProps;
  a.svgs += c.svgs.length;
  a.images += c.images;
  a.paths += c.paths;
  a.groups += c.groups;
};

const ambianceRow = (role: string): RenderCost => {
  const row = (AMBIANCE_COSTS as Record<string, RenderCost | undefined>)[role];
  if (!row) throw new Error(`unknown ambiance role: ${role}`);
  return row;
};

// An ambiance role row and an overlay row are the whole cost of their entity.
// A lone image (costs.ts isLoneImage) is its own host when its first slot part has art in this light.
const entityCosts = (e: Entity, content: Content, light: "day" | "night"): RenderCost[] => {
  if (e.kind === "ambiance") return [ambianceRow(e.configId)];
  if (e.kind === "overlay") return [overlayCost(e, light)];
  const first = e.slot[0];
  return [
    kindCost(e, first !== undefined && artOf(e, first.visual, content, light) !== undefined),
    ...e.slot.map(partCost),
    ...(e.traits.lights ? [LIT_WINDOWS_COST] : []),
    ...(e.traits.contact ? [CONTACT_COST] : []),
  ];
};

type Seat = NonNullable<WavePlan["effectsOn"]>[number];
/** A zone seat's preset key: its own `use`, else the owner's one candidate of the kind (a hand-built seat; two presets of it throw). */
function zoneKeyOf(f: Seat, owner: Entity): string {
  if (f.use) return `${f.kind}:${f.use}`;
  const uses = new Set(
    (owner.traits.effects ?? [])
      .filter((x) => x.kind === f.kind && x.family === f.family)
      .map((x) => x.use),
  );
  if (uses.size !== 1) throw new Error(`${uses.size} ${f.kind} presets on ${f.owner}`);
  return `${f.kind}:${[...uses][0]}`;
}

/** A plan actor's row: its kind's, less the sheet's slide when the sheet holds one frame all wave (Actor.tsx HeldSheet). */
export const actorCost = (a: Pick<WaveActor, "kind" | "steps">): RenderCost => {
  const row = KIND_COSTS[a.kind];
  return a.kind !== "trader" && stillFrame(a.steps) !== null
    ? { ...row, animatedHosts: row.animatedHosts - 1 }
    : row;
};

// Active hosts: a trader that walks or works (a gesture moves its style); an animal or air actor always.
const isActive = (a: WaveActor, walkers: readonly string[]) =>
  a.kind !== "trader" ||
  walkers.includes(a.id) ||
  a.segments.some((s) => s.state === "walk" || s.work);

const checkWalkers = (walkers: readonly string[], actors: readonly WaveActor[]) => {
  for (const id of walkers)
    if (!actors.some((x) => x.id === id)) throw new Error(`unknown walker: ${id}`);
};

// shortcut: without env.villageLevel (png overlay, decode tests) no shadowed tile is counted; the CLI and the render audit pass it with the shadows.
const groundViews = (scene: Scene, content: Content | PathContent, env: RenderEnv) => {
  if (env.villageLevel === undefined) return [];
  // a level without the shadows would budget no shadowed tile and stay green
  if (!("shadowsOf" in content)) throw new Error("budget: villageLevel given without shadowsOf");
  return shadowTiles(scene, content);
};

const mbCeilingAt = (ceilings: readonly number[], zoomLevel: number) => {
  const c = ceilings[zoomLevel];
  if (c === undefined) throw new Error(`no decodedMb ceiling for level ${zoomLevel}`);
  return c;
};

export function budget(
  scene: Scene,
  plan: WavePlan | null,
  quality: QualityLevel,
  env: RenderEnv,
  content: Content | PathContent,
): BudgetReport {
  const entities = Object.values(scene.layers).flat();
  const light = env.light ?? "day";
  const byId = new Map(entities.map((e) => [e.id, e]));
  const total = ZERO();
  const perKind: BudgetReport["perKind"] = {};
  const svgPx: number[] = [];
  const count = (e: { kind: EntityKind; pose: Pick<Rect, "w" | "h"> }, c: RenderCost) => {
    const k = perKind[e.kind] ?? ZERO();
    perKind[e.kind] = k;
    add(total, c);
    add(k, c);
    // shortcut: a "tile" Svg is sized by the entity pose. Upgrade when a ground entity spans more than 1024 px.
    for (const k of c.svgs) {
      const b = svgBox(k, e.pose);
      svgPx.push(b.w * b.h * env.density ** 2);
    }
  };
  for (const e of entities) {
    for (const c of entityCosts(e, content, light)) count(e, c);
  }
  // The baked tiles are entities (an image each); a tile holding a cast shadow also mounts one tile-sized Svg (Ground.tsx), counted in every Svg line as the tree mounts it.
  for (const t of groundViews(scene, content, env))
    count(
      { kind: "ground", pose: t.rect },
      { ...GROUND_TILE_COST, paths: t.paths, groups: t.groups },
    );
  // The stream's reflections and foam mount from the scene, plan or none (StreamGlints.tsx).
  const stream = streamCost(streamGlints(scene, content.waterConfig()), light).cost;
  count({ kind: "ground", pose: { w: 0, h: 0 } }, stream);
  const lookup = (id: string, unknown: string) => {
    const o = byId.get(id);
    if (!o) throw new Error(`${unknown}: ${id}`);
    return o;
  };
  const ownerOf = (id: string) => lookup(id, "unknown effect owner");
  const effects = plan?.effectsOn ?? [];
  // A zone kind's seats of one preset share one host; any other seat is a host of its own.
  // A hand-built seat carries no `use`: the owner's one candidate of the kind names the preset, and an owner with two presets of it throws.
  const zoneKey = (f: Seat) => zoneKeyOf(f, ownerOf(f.owner));
  const zones = new Set<string>();
  const hosts = effects.filter((f) => {
    if (!ZONE_EFFECT_KINDS.includes(f.kind)) return true;
    const k = zoneKey(f);
    if (zones.has(k)) return false;
    zones.add(k);
    return true;
  });
  const presets = content.effectsConfig() as Record<string, EffectsContent | undefined>;
  const sheets = content.effectSheetsConfig() as Record<
    string,
    Partial<Record<"day" | "night", unknown>> | undefined
  >;
  // a seat as BuildingEffects mounts it (costs.ts effectCost); a hand-built seat with no candidate on its owner is its kind's row
  const costOf = (f: Seat) => {
    const c = ownerOf(f.owner).traits.effects?.find((x) => x.id === f.id);
    if (!c) return EFFECT_RENDER_COSTS[f.kind];
    const preset = presets[c.use];
    const art = preset?.kind === "particles" ? preset.art : undefined;
    return effectCost(c, preset, light, art !== undefined && !!sheets[art]?.[light]);
  };
  for (const f of hosts) count(ownerOf(f.owner), costOf(f));
  // A plan actor is a host of its kind (no svg, so its pose is never read).
  const actors = plan?.actors ?? [];
  for (const a of actors) count({ kind: a.kind, pose: { w: 0, h: 0 } }, actorCost(a));
  // A door glow is mounted for the wave, once per building that has a door stop in it.
  const doors = new Set(actors.flatMap((a) => a.segments.flatMap((s) => (s.door ? [s.door] : []))));
  for (const _ of doors) count({ kind: "building", pose: { w: 0, h: 0 } }, DOOR_GLOW_COST);
  const walkers = plan?.walkers ?? [];
  checkWalkers(walkers, actors);
  const activeActors = actors.filter((a) => isActive(a, walkers));
  const ofKind = (k: EntityKind) => entities.filter((e) => e.kind === k);
  const active = plan
    ? ofKind("cloudShadow").length * KIND_COSTS.cloudShadow.animatedHosts +
      activeActors.reduce((n, a) => n + actorCost(a).animatedHosts, 0) +
      hosts.reduce((n, f) => n + costOf(f).animatedHosts, 0) +
      doors.size * DOOR_GLOW_COST.animatedHosts +
      stream.animatedHosts
    : 0;
  const svgFx = effects.filter((f) => EFFECT_RENDER_COSTS[f.kind].svgs.length > 0);
  const screen = env.viewport.w * env.viewport.h * env.density ** 2;
  const q: Content["mapMeta"]["quality"][QualityLevel] = content.mapMeta.quality[quality];
  const line = (
    key: Exclude<
      keyof Content["mapMeta"]["quality"][QualityLevel] & keyof BudgetReport["lines"],
      "decodedMb"
    >,
    value: number,
  ): BudgetLine => {
    const c = q[key];
    const ceiling = typeof c === "boolean" ? (c ? Number.POSITIVE_INFINITY : 0) : c;
    return { value, ceiling, ok: value <= ceiling };
  };
  // shortcut: the plan's actor and effect sheets are not image hosts here, so decodedMb and distinctDecodePairs count the scene alone; upgrade when imageHosts reads a sheet entity.
  const decode = decodeReport(imageHosts(scene, content, light), content, {
    density: env.density,
    decodeCap: q.decodeCapPxPerDp ?? null,
    zoomLevel: env.zoomLevel,
    zone: env.zone,
    viewport: env.viewport,
  });
  const mbCeiling = mbCeilingAt(q.decodedMb, env.zoomLevel);
  const decodedLine = { value: decode.mbHere, ceiling: mbCeiling, ok: decode.mbHere <= mbCeiling };
  const lines: BudgetReport["lines"] = {
    activeAnimatedHosts: line("activeAnimatedHosts", active),
    mountedAnimatedHosts: line("mountedAnimatedHosts", total.animatedHosts),
    walkersPerWave: line("walkersPerWave", plan?.walkers.length ?? 0),
    familiesAtOnce: line("familiesAtOnce", new Set(effects.map((f) => f.family)).size),
    animalsAndBirds: line(
      "animalsAndBirds",
      ofKind("animal").length +
        ofKind("air").length +
        // the still guardian a lite level keeps is not one of its animals
        actors.filter((a) => a.kind !== "trader" && !a.still).length,
    ),
    cloudShadows: line("cloudShadows", ofKind("cloudShadow").length),
    svgCount: line("svgCount", total.svgs),
    largestSvgScreens: line("largestSvgScreens", svgPx.length ? Math.max(...svgPx) / screen : 0),
    totalSvgBitmapScreens: line("totalSvgBitmapScreens", svgPx.reduce((a, b) => a + b, 0) / screen),
    pathViews: line("pathViews", total.paths + total.groups),
    // dp areas over the screen: density cancels, so the ceiling holds at every density
    svgDrawnScreens: line("svgDrawnScreens", svgPx.reduce((a, b) => a + b, 0) / screen),
    animatedSvgChildren: line("animatedSvgChildren", svgFx.length),
    animatedSvgMaxDp: line(
      "animatedSvgMaxDp",
      Math.max(
        0,
        ...svgFx.map((f) => {
          const { w, h } = ownerOf(f.owner).pose;
          return Math.max(w, h);
        }),
      ),
    ),
    commitAnimatedProps: line("commitAnimatedProps", total.fabricProps),
    distinctDecodePairs: line("distinctDecodePairs", decode.pairs.length),
    dimmedImageHosts: line("dimmedImageHosts", decode.dimmed),
    dimmedGround: { value: decode.dimmedGround, ceiling: 0, ok: decode.dimmedGround === 0 },
    decodedMb: decodedLine,
  };
  return {
    quality,
    ok: Object.values(lines).every((l) => l.ok),
    perKind,
    total,
    lines,
    decode: { mb: decode.mb, assetPairs: decode.assetPairs.length },
    notCounted: Object.keys(q)
      .filter((k) => !(k in lines) && k !== "decodeCapPxPerDp")
      .sort(),
  };
}
