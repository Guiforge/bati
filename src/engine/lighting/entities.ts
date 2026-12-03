// The entities of the ambiance and cloud shadow layers (G4-09).
import { dayMood } from "../behaviour/mood";
import { rngFromKey } from "../core/rng";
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

/** The mist of a misty day (fix5, behaviour/mood.ts): pale stretched patches, dp, at `opacity`, drawn and drifted by the
 * cloud layer's one wrapper, so they add no animated host. */
export const MIST = { w: 380, h: 100, opacity: 0.3, onStream: 2, onFields: 1, clear: 2 } as const;

/** A mist patch among the cloud layer's entities. */
export const isMist = (e: Pick<Entity, "configId">) => e.configId.startsWith("mist_");

/**
 * On a misty day, by day, where clouds are drawn (rich): two patches over the stream and one over the fields (a third on
 * the stream when no field is shown), each centred on a seeded pick of their pieces, so one day keeps its mist. A piece
 * within `clear` cells of a building is never picked: the cloud layer draws over the objects, and mist on a facade read
 * as a washed-out building.
 */
export function mistEntities(
  content: Content,
  input: SceneInput,
  view: AmbianceView,
  stream: readonly Entity[],
  fields: readonly Entity[],
  buildings: readonly Entity[],
): Entity[] {
  if (
    !view.cloudShadows ||
    input.mode === "still" ||
    !content.mapMeta.quality[input.quality].cloudShadows ||
    dayMood(input.day) !== "misty"
  )
    return [];
  const near = (e: Entity) =>
    buildings.some((b) => {
      const [bx, by] = b.footprint.corner;
      const [ex, ey] = e.footprint.corner;
      const c = MIST.clear;
      return (
        ex + e.footprint.size[0] > bx - c &&
        ex < bx + b.footprint.size[0] + c &&
        ey + e.footprint.size[1] > by - c &&
        ey < by + b.footprint.size[1] + c
      );
    });
  const h = rngFromKey(`${input.day}:mist`);
  const pick = (list: readonly Entity[], n: number) =>
    list
      .filter((e) => !near(e))
      .map((e) => ({ e, k: h() }))
      .sort((a, b) => a.k - b.k)
      .slice(0, n)
      .map((x) => x.e);
  const onFields = pick(fields, MIST.onFields);
  const under = [...pick(stream, MIST.onStream + MIST.onFields - onFields.length), ...onFields];
  const footprint = span(content);
  return under.map((e, i) =>
    make("cloudShadow", entityId("cloudShadow", `mist_${i}`), `mist_${i}`, {
      footprint,
      pose: {
        x: round3(e.pose.x + e.pose.w / 2 - MIST.w / 2),
        y: round3(e.pose.y + e.pose.h / 2 - MIST.h / 2),
        w: MIST.w,
        h: MIST.h,
      },
    }),
  );
}
