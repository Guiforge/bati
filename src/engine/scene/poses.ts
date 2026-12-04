// Poses of paintings and diamonds on the map.
import { ART_CELL_PX, CELL_DP, type Point, project, type Rect } from "../core/projection";
import { round3 } from "./round";
import type { Footprint, SceneInput, SquareEntry } from "./types";

/** A painting posed on a point: its anchor on `origin`, drawn at the cell scale times `scale`. */
export function artPose(
  art: Pick<SquareEntry, "anchor" | "day" | "night">,
  origin: Point,
  light: SceneInput["light"],
  scale = 1,
): Rect {
  const k = (CELL_DP / ART_CELL_PX) * scale;
  const img = light === "night" ? art.night : art.day;
  return {
    x: round3(origin[0] - art.anchor[0] * k),
    y: round3(origin[1] - art.anchor[1] * k),
    w: round3(img.w * k),
    h: round3(img.h * k),
  };
}

/** The box a footprint's diamond fills on the map, until a painting says otherwise. */
export function diamondPose({ corner: [gx, gy], size: [w, h] }: Footprint): Rect {
  const x = project([gx, gy + h])[0];
  const y = project([gx, gy])[1];
  return {
    x: round3(x),
    y: round3(y),
    w: round3(project([gx + w, gy])[0] - x),
    h: round3(project([gx + w, gy + h])[1] - y),
  };
}
