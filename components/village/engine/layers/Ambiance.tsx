import { View } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import { type Area, type Camera, viewStart } from "@/src/engine/core/camera";
import { finitePose } from "@/src/engine/core/finite";
import type { Rect } from "@/src/engine/core/projection";
import { ambiance } from "@/src/engine/lighting/ambiance";
import type { Entity, Scene, SceneInput } from "@/src/engine/scene/types";
import { colourOf } from "../colour";
import * as content from "../content";

// Content tokens are rawColors names (the ambiance schema checks them).
const bodyColour = (e: Entity) => colourOf(e.slot.find((s) => s.part === "body")?.visual);

/**
 * The day's veil, then the wash and the vignette; the night has the vignette alone, its pools are baked into the skirts (G8L-06).
 * The veil and wash cover `world`, where the camera may look; the vignette is the screen's, so it follows the camera
 * (owner's phone audit 2026-11-30: a vignette laid on the opening frame showed its edges at the first pan).
 */
export function Ambiance({
  scene,
  input,
  world,
  camera,
  area,
}: {
  scene: Scene;
  input: SceneInput;
  world: Rect;
  camera: SharedValue<Camera>;
  area: Area;
}) {
  const view = ambiance(
    content.mapAt(input.village.villageLevel).ambiances,
    input.light,
    input.biome,
    input.band,
  );
  const over = {
    position: "absolute" as const,
    left: 0,
    top: 0,
    width: world.w,
    height: world.h,
  };
  // Each entity is checked once, the veil too though it reads little of its pose.
  const es = scene.layers.ambiance.map((e) => ({ e, p: finitePose(e, "Ambiance") }));
  // the area's box at the live camera, in the clip's dp; top-left origin, so native and web agree
  const screen = useAnimatedStyle(() => {
    const c = camera.get();
    // the camera is zoom 0 until its first frame: a NaN or infinite transform there (finite-svg test, level 1 day)
    const zoom = c.zoom > 0 ? c.zoom : 1;
    return {
      transform: [
        { translateX: viewStart(c.x, area.w, zoom) - world.x },
        { translateY: viewStart(c.y, area.h, zoom) - world.y },
        { scale: 1 / zoom },
      ],
    };
  });
  return (
    <View
      testID="ambiance-clip"
      pointerEvents="none"
      style={{
        position: "absolute",
        left: world.x,
        top: world.y,
        width: world.w,
        height: world.h,
        overflow: "hidden",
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
      <Animated.View
        testID="ambiance-vignette"
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            left: 0,
            top: 0,
            width: area.w,
            height: area.h,
            transformOrigin: "0 0",
            backgroundImage: `radial-gradient(closest-side, ${colourOf(view.vignette.none)}, ${colourOf(view.vignette.edge)})`,
          },
          screen,
        ]}
      />
    </View>
  );
}
