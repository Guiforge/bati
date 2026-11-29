import { useContext, useEffect } from "react";
import { bodyVisualOf } from "@/src/engine/scene/art";
import { reportError } from "@/src/reportError";
import { paintedPart, RestLevelContext, useDecodeLevel } from "./art";
import { PartImage } from "./EntityView";
import type { EntityViewProps } from "./index";

/** A skirt's patch image or a skirt piece's decor image: the image is the host, laid out at the pose; no art, nothing. */
export function Skirt({ entity, light, hidden }: EntityViewProps) {
  const level = useContext(RestLevelContext);
  const decode = useDecodeLevel(entity.id);
  const visual = bodyVisualOf(entity);
  const part =
    visual === undefined ? undefined : paintedPart(entity, { part: "body", visual }, light, decode);
  const missing = !part && entity.kind === "skirt";
  // reported once per skirt and light, not on every re-render
  useEffect(() => {
    if (missing)
      reportError("village.skirt", new Error(`no skirt image for ${entity.id} (${light})`));
  }, [missing, entity.id, light]);
  if (!part || (entity.kind !== "skirt" && entity.kind !== "skirtPiece")) return null;
  const { x, y, w, h } = entity.pose;
  return (
    <PartImage
      testID={entity.id}
      source={part.source}
      level={level}
      box={{
        position: "absolute",
        left: x,
        top: y,
        width: w,
        height: h,
        ...(hidden && { display: "none" }),
      }}
    />
  );
}
