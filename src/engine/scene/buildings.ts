// Building entities: the drawn stage, its painting, its pose.
import { ART_CELL_PX, artToMap, CELL_DP, project } from "../core/projection";
import { resolveEffects } from "../effects/resolve";
import { entityId } from "./ids";
import { KINDS } from "./kinds";
import { round3 } from "./round";
import { slotParts } from "./slots";
import type { BuildingContent, BuildingId, Content, Entity, SceneInput, SlotPart } from "./types";

export type ArtIndex = "app" | "dev";
export type ComposeOptions = {
  bases?: Readonly<Partial<Record<BuildingId, number>>>;
  index?: ArtIndex;
};

/** A ranked building not built yet: listed in `drawn` at rank 0. A rankless one (the monument, the keep) is never listed. */
const unbuilt = (drawn: SceneInput["drawn"], id: string) =>
  (drawn as Record<string, number>)[id] === 0;
const flies = (p: SlotPart) => p.part === "front" && p.visual === "banner";
/** G8L-33: one banner, on the newest building (the highest layout step among those drawn, content order on a tie);
 * when the newest flies none, none flies. */
function capBanners(entities: Entity[], steps: Readonly<Record<string, number>>): Entity[] {
  const step = (e: Entity) => steps[e.configId] ?? 0;
  const newest = Math.max(0, ...entities.map(step));
  const kept = entities.find((e) => step(e) === newest && e.slot.some(flies));
  return entities.map((e) =>
    e !== kept && e.slot.some(flies) ? { ...e, slot: e.slot.filter((p) => !flies(p)) } : e,
  );
}

/** The stage a building draws at this rank and base, with its painting; undefined when none is. */
export function drawnStage(
  def: BuildingContent,
  rank: number,
  base: number,
  light: SceneInput["light"],
  index?: ArtIndex,
) {
  if (rank < 1) return undefined;
  const app = index === "app";
  const met = def.ladder.filter((e) => rank >= e.from.rank && base >= (e.from.base ?? 0));
  const side = light === "night" ? "night" : "day";
  const painted = (stage: string) => {
    const st = def.stages[stage];
    const img = st && def.images[st.visual]?.[side];
    return st && img && (!app || (st.status === "judged" && st.production))
      ? { art: st, img, stage }
      : undefined;
  };
  // App draws the last met stage or nothing; dev walks down its own ladder.
  return (app ? met.slice(-1) : met.reverse()).map((e) => painted(e.stage)).find(Boolean);
}

type Crown = BuildingContent["crowns"][number];

/** G8L-35: the crown a building wears at this village level (the last one reached), whatever its rank (G8L-48: or none). */
export const crownAt = (def: Pick<BuildingContent, "crowns">, level: number): Crown | undefined =>
  // a module generated before crowns existed has none (the content bake reads the previous one)
  (def.crowns ?? []).findLast((c) => level >= c.from);

/** The building as a crown draws it: the crown's scale, effects and lights, none of the ladder's dressing. */
export function crowned(def: BuildingContent, crown: Crown): BuildingContent {
  return {
    ...def,
    scale: crown.scale,
    effects: crown.effects,
    lights: crown.lights,
    addOns: [],
    anchors: [],
    banner: false,
    clanMark: null,
    gag: { beats: [], slot: null },
    guardian: null,
    magic: null,
    nightSprites: [],
    sails: [],
    site: {},
    teasers: [],
  };
}

/** The crown drawn at this level and light, as drawnStage gives a stage: undefined without one or its painting. */
function wornAt(def: BuildingContent, level: number, side: "day" | "night") {
  const crown = crownAt(def, level);
  const img = crown && def.images[crown.visual]?.[side];
  return crown && img
    ? { crown, art: { anchor: crown.anchor, visual: crown.visual }, img, stage: crown.visual }
    : undefined;
}

/** The def a building entity was drawn with: its crown's (traits.crown) or its own. */
export function drawnDef(def: BuildingContent, e: Pick<Entity, "traits">): BuildingContent {
  const crown = e.traits.crown && def.crowns?.find((c) => c.visual === e.traits.crown);
  return crown ? crowned(def, crown) : def;
}

/** What a building shows: its crown (G8L-48: a crown stands whatever the rank, the monument with none) or its drawn stage. */
function shownStage(
  own: BuildingContent,
  rank: number,
  base: number,
  input: SceneInput,
  options: ComposeOptions,
) {
  const worn = wornAt(own, input.village.villageLevel, input.light === "night" ? "night" : "day");
  if (rank < 1 && !worn) return undefined;
  const def = worn ? crowned(own, worn.crown) : own;
  const found = worn ?? drawnStage(def, rank, base, input.light, options.index);
  return found && { worn, def, found };
}

export function buildingEntities(
  input: SceneInput,
  content: Content,
  options: ComposeOptions,
): Entity[] {
  const out: Entity[] = [];
  const presets = content.effectsConfig();
  // Only the buildings drawn at this level load their module: a ranked one listed at rank 0 is skipped before
  // its module is asked for; the rankless crowned ones (the monument, the keep) always load, a crown stands at any rank.
  for (const id of content.buildingIds) {
    const rank = input.drawn[id as BuildingId] ?? 0; // undefined for a rankless one (the monument)
    // shortcut: an input that leaves an unbuilt ranked id out of `drawn` loads its module, then skips it below.
    if (unbuilt(input.drawn, id)) continue;
    const side = input.light === "night" ? "night" : "day";
    const base = options.bases?.[id as BuildingId] ?? 0;
    const shown = shownStage(content.buildingOf(id), rank, base, input, options);
    if (!shown) continue;
    const { worn, def, found } = shown;
    const plot = content.mapAt(input.village.villageLevel).layout.plots[id];
    const { art, img, stage } = found;
    const k = (def.scale * CELL_DP) / ART_CELL_PX;
    const front = project([plot[0] + def.footprint[0], plot[1] + def.footprint[1]]);
    const [x, y] = artToMap([-art.anchor[0], -art.anchor[1]], { origin: front, scale: k });
    const kind = KINDS.building;
    const slot = slotParts(
      def,
      stage,
      art.visual,
      {
        rank,
        base,
        night: side === "night",
        season: input.season,
        site: input.growth?.sites.includes(id as BuildingId) ?? false,
        gagFloor: input.gagFloor?.[id as BuildingId],
      },
      presets,
    );
    const entity: Entity = {
      id: entityId("building", id),
      kind: "building",
      layer: kind.layer,
      footprint: {
        corner: [plot[0], plot[1]],
        size: [def.footprint[0], def.footprint[1]],
      },
      slot,
      rankRule: kind.rankRule,
      blocks: kind.blocks,
      pose: { x: round3(x), y: round3(y), w: round3(img.w * k), h: round3(img.h * k) },
      configId: id,
      traits: {
        a11yDoor: kind.a11yDoor,
        minHitDp: kind.minHitDp,
        ...(worn && { crown: worn.stage }),
      },
    };
    const effects = resolveEffects(
      entity,
      def,
      { rank, base, ...(input.flame !== undefined && { flame: input.flame }) },
      presets,
      side,
    );
    out.push({ ...entity, traits: { ...entity.traits, effects } });
  }
  return capBanners(out, content.mapAt(input.village.villageLevel).layout.steps);
}
