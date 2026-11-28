// The entities of the ambiance and cloud shadow layers (G4-09).
import { entityId } from "../scene/ids";
import { KINDS } from "../scene/kinds";
import { round3 } from "../scene/round";
import type { Content, Entity, Rect, SceneInput } from "../scene/types";
import type { AmbianceView } from "./ambiance";
import { CLOUDS } from "./lights";

function make(
  kind: "ambiance" | "cloudShadow",
  id: string,
  configId: string,
  fields: Pick<Entity, "pose" | "footprint"> & Partial<Pick<Entity, "slot">>,
): Entity {
  const k = KINDS[kind];
  return {
    id,
    kind,
    layer: k.layer,
    slot: [],
    rankRule: k.rankRule,
    blocks: k.blocks,
    configId,
    traits: {},
    ...fields,
  };
}

const span = (content: Content): Entity["footprint"] => {
  const { origin, size } = content.mapMeta;
  return { corner: [origin, origin], size: [size, size] };
};

/**
 * The day's veil. The night has none and no code pool (G8L-06): its palette is baked into the ground raster, the
 * terrain and forest files, and its light into the night skirts of the buildings the player owns.
 */
export function ambianceEntities(content: Content, view: AmbianceView, bounds: Rect): Entity[] {
  if (view.light === "night") return [];
  return [
    make("ambiance", entityId("ambiance", "veil"), "veil", {
      pose: bounds,
      footprint: span(content),
      slot: [{ part: "body", visual: view.veil }],
    }),
  ];
}

/** Two clouds start off the left edge of the bounds, the renderer drifts them. */
export function cloudShadowEntities(
  content: Content,
  input: SceneInput,
  view: AmbianceView,
  bounds: Rect,
): Entity[] {
  if (
    !view.cloudShadows ||
    input.mode === "still" ||
    !content.mapMeta.quality[input.quality].cloudShadows
  )
    return [];
  const footprint = span(content);
  return CLOUDS.map((c, i) =>
    make("cloudShadow", entityId("cloudShadow", `cloud_${i}`), `cloud_${i}`, {
      footprint,
      pose: {
        x: round3(bounds.x - 2 * c.rx),
        y: round3(bounds.y + c.y * bounds.h - c.ry),
        w: round3(2 * c.rx),
        h: round3(2 * c.ry),
      },
    }),
  );
}
