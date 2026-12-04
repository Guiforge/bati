import { useContext } from "react";
import { PixelRatio, View } from "react-native";
import type { Rect } from "@/src/engine/core/projection";
import { worldLayer } from "@/src/engine/scene/compose";
import { decodeSize, worldScale } from "@/src/engine/scene/decode";
import type { SceneInput } from "@/src/engine/scene/types";
import { reportError } from "@/src/reportError";
import { floorColour } from "../colour";
import * as content from "../content";
import { FarContext, openDecodeCap, RestLevelContext, uriOf } from "../kinds/art";
import { MapImage as Image } from "../kinds/MapImage";

type Painting = { src: number; w: number; h: number };

// ponytail: recomputes worldLayer because VillageMap.tsx passes no scene; trigger: pass scene.layers.world once VillageMap may change.
export function World({ input, cover }: { input: SceneInput; cover: Rect }) {
  const rest = useContext(RestLevelContext);
  const far = useContext(FarContext);
  const light = input.light === "night" ? "night" : "day";
  // the image table holds the require()d painting; worldConfig holds only its key and size
  const table = content.art.world as unknown as Record<
    string,
    Record<"day" | "night", Painting> | undefined
  >;
  return (
    <>
      <View
        testID="world-floor"
        pointerEvents="none"
        style={{
          position: "absolute",
          left: cover.x,
          top: cover.y,
          width: cover.w,
          height: cover.h,
          backgroundColor: floorColour(input.village.villageLevel),
        }}
      />
      {worldLayer(input, content).map((e) => {
        const art = table[e.slot[0]?.visual ?? ""]?.[light];
        if (!art) return null;
        const decode = far?.has(e.id) ? 1 : rest;
        const size = decodeSize(
          e.pose,
          { w: art.w, h: art.h },
          PixelRatio.get(),
          openDecodeCap(),
          (content.mapMeta.zoom.decode[decode] ?? 1) *
            worldScale(e.slot[0]?.visual ?? "", light, content.mapMeta.zoom.worldDecode),
        );
        return (
          <Image
            key={e.id}
            testID={e.id}
            source={{ uri: uriOf(art.src), width: size.w, height: size.h }}
            contentFit="cover"
            svgVariables={{ "--detail": decode }}
            transition={0}
            style={{
              position: "absolute",
              left: e.pose.x,
              top: e.pose.y,
              width: e.pose.w,
              height: e.pose.h,
            }}
            onError={(err) => reportError("village.image", err.error)}
          />
        );
      })}
    </>
  );
}
