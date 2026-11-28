// The painted terrain tiles of the world layer (G8-03): one image host per tile, never remounted, its source swaps with the village level.
import { entityId } from "./ids";
import { KINDS } from "./kinds";
import { PARKED } from "./parked";
import type { Content, Entity, SceneInput } from "./types";

/** One `terrain` entity per place of the layout's `terrain` array, at the art of the village level. */
export function terrainEntities(input: SceneInput, content: Content): Entity[] {
  const level = input.village.villageLevel;
  return content.mapAt(level).layout.terrain.map((t) => {
    const visual = (t.variants ?? []).reduce(
      (best, v) =>
        v.fromLevel <= level && v.fromLevel > best.from && !PARKED.terrain.has(v.art)
          ? { from: v.fromLevel, art: v.art }
          : best,
      { from: 0, art: t.art },
    ).art;
    return {
      id: entityId("terrain", t.art, t.tile),
      kind: "terrain",
      layer: "world",
      configId: t.art,
      pose: t.rect,
      slot: [{ part: "body", visual }],
      footprint: { corner: [0, 0], size: [0, 0] },
      rankRule: KINDS.terrain.rankRule,
      blocks: KINDS.terrain.blocks,
      traits: {},
    };
  });
}
