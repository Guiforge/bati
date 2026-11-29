import { View } from "react-native";
import { finitePose } from "@/src/engine/core/finite";
import type { Rect } from "@/src/engine/core/projection";
import { ambiance } from "@/src/engine/lighting/ambiance";
import type { Entity, Scene, SceneInput } from "@/src/engine/scene/types";
import { colourOf } from "../colour";
import * as content from "../content";

// Content tokens are rawColors names (the ambiance schema checks them).
const bodyColour = (e: Entity) => colourOf(e.slot.find((s) => s.part === "body")?.visual);

/** The day's veil, then the wash and the vignette; the night has the vignette alone, its pools are baked into the skirts (G8L-06). */
export function Ambiance({
  scene,
  input,
  cover,
}: {
  scene: Scene;
  input: SceneInput;
  cover: Rect;
}) {
  const view = ambiance(
    content.mapAt(input.village.villageLevel).ambiances,
    input.light,
    input.biome,
  );
  const over = {
    position: "absolute" as const,
    left: 0,
    top: 0,
    width: cover.w,
    height: cover.h,
  };
  // Each entity is checked once, the veil too though it reads little of its pose.
  const es = scene.layers.ambiance.map((e) => ({ e, p: finitePose(e, "Ambiance") }));
  // Past the cover (a pan or a pinch out) the map is still drawn: the vignette's edge tint is spread
  // outward from the cover to the scene bounds by a shadow on the clip (no extra host view), so no edge
  // of the screen-sized mount shows. The day's veil and wash (4 % each) are left to the cover.
  const b = scene.bounds;
  const reach = Math.max(
    0,
    cover.x - b.x,
    cover.y - b.y,
    b.x + b.w - (cover.x + cover.w),
    b.y + b.h - (cover.y + cover.h),
  );
  return (
    <View
      testID="ambiance-clip"
      pointerEvents="none"
      style={{
        position: "absolute",
        left: cover.x,
        top: cover.y,
        width: cover.w,
        height: cover.h,
        overflow: "hidden",
        ...(reach > 0 && {
          boxShadow: `0 0 0 ${reach}px ${colourOf(view.vignette.edge)}`,
        }),
      }}
    >
      {es
        .filter(({ e }) => e.configId === "veil")
        .map(({ e }) => (
          <View
            key={e.id}
            testID={e.id}
            pointerEvents="none"
            style={{ ...over, backgroundColor: bodyColour(e) }}
          />
        ))}
      {view.wash ? (
        <View
          testID="ambiance-wash"
          pointerEvents="none"
          style={{
            ...over,
            backgroundColor: colourOf(view.wash.colour),
            opacity: view.wash.opacity,
          }}
        />
      ) : null}
      <View
        testID="ambiance-vignette"
        pointerEvents="none"
        style={{
          ...over,
          backgroundImage: `radial-gradient(closest-side, ${colourOf(view.vignette.none)}, ${colourOf(view.vignette.edge)})`,
        }}
      />
    </View>
  );
}
