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

/** The mist of a misty day (fix5, behaviour/mood.ts): pale stretched patches, dp, at `opacity`, drawn by the cloud layer
 * but outside its drifting wrapper (a drifting patch would cross the village), so they add no animated host. `clear` is
 * the dp kept between a patch's box and the built area's. */
export const MIST = { w: 380, h: 100, opacity: 0.18, clear: 24 } as const;

/** A mist patch among the cloud layer's entities. */
export const isMist = (e: Pick<Entity, "configId">) => e.configId.startsWith("mist_");

/**
 * On a misty day, by day, where clouds are drawn (rich): three patches around the built area (the screen box of every
 * building, wall and district piece, grown by `clear`), one above it on the outer fields, one below it on the forest edge
 * and one on a seeded side, each slid along its edge by a seeded draw, so one day keeps its mist. The cloud layer draws
 * over the objects, so a patch never reaches into that box: it grows with the village and the mist moves out with it.
 */
export function mistEntities(
  content: Content,
  input: SceneInput,
  view: AmbianceView,
  built: readonly Entity[],
): Entity[] {
  if (
    !view.cloudShadows ||
    input.mode === "still" ||
    !content.mapMeta.quality[input.quality].cloudShadows ||
    dayMood(input.day) !== "misty" ||
    built.length === 0
  )
    return [];
  const c = MIST.clear;
  const x0 = Math.min(...built.map((b) => b.pose.x)) - c;
  const y0 = Math.min(...built.map((b) => b.pose.y)) - c;
  const x1 = Math.max(...built.map((b) => b.pose.x + b.pose.w)) + c;
  const y1 = Math.max(...built.map((b) => b.pose.y + b.pose.h)) + c;
  const h = rngFromKey(`${input.day}:mist`);
  // a seeded spot along an edge from a to b (the patch's own size off), never past it on a small village
  const along = (a: number, b: number, size: number) => a + h() * Math.max(0, b - a - size);
  const side = h() < 0.5;
  const spots = [
    { x: along(x0, x1, MIST.w), y: y0 - MIST.h },
    { x: along(x0, x1, MIST.w), y: y1 },
    { x: side ? x0 - MIST.w : x1, y: along(y0, y1, MIST.h) },
  ];
  const footprint = span(content);
  return spots.map((s, i) =>
    make("cloudShadow", entityId("cloudShadow", `mist_${i}`), `mist_${i}`, {
      footprint,
      pose: { x: round3(s.x), y: round3(s.y), w: MIST.w, h: MIST.h },
    }),
  );
}
