import { StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { rawColors } from "@/constants/rawColors";
import { finite } from "@/src/engine/core/finite";
import { type Point, project } from "@/src/engine/core/projection";
import { budget } from "@/src/engine/scene/budget";
import { LAYERS } from "@/src/engine/scene/kinds";
import type { Entity, Scene } from "@/src/engine/scene/types";
import * as content from "../content";

export type OverlayName = "footprints" | "ranks" | "budget";

const diamondOf = (e: Entity): string => {
  const [[x, y], [w, h]] = [e.footprint.corner, e.footprint.size];
  const corners: Point[] = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
  const pts = corners.map((c) => project(c));
  return `${pts.map((p, i) => `${i ? "L" : "M"}${finite(p[0], "overlays.diamond")},${finite(p[1], "overlays.diamond")}`).join("")}Z`;
};

/** The cost of an entity alone: the budget of a scene holding only it (as tools/engine/png/overlay.ts). */
function hostViewsOf(scene: Scene, layer: (typeof LAYERS)[number], e: Entity): number {
  const only = { ...scene, layers: { ...scene.layers } };
  for (const l of LAYERS) only.layers[l] = [];
  only.layers[layer] = [e];
  const { bounds } = scene;
  const env = { density: 1, viewport: bounds, zoomLevel: 1, zone: bounds };
  return budget(only, null, "standard", env, content).total.hostViews;
}

export function Overlays({ scene, names }: { scene: Scene; names: readonly OverlayName[] }) {
  const listed = LAYERS.flatMap((layer) =>
    scene.layers[layer].map((e, rank) => ({ e, layer, rank })),
  ).filter(({ e }) => e.kind !== "world" && e.kind !== "ground");
  const { bounds } = scene;
  const number = (name: OverlayName, text: (i: number) => string, colour: string) => (
    <View testID={`overlay-${name}`} pointerEvents="none" style={StyleSheet.absoluteFill}>
      {listed.map(({ e }, i) => (
        <Text
          key={e.id}
          style={{
            position: "absolute",
            left: e.pose.x,
            top: e.pose.y,
            color: colour,
            fontSize: 10,
          }}
        >
          {text(i)}
        </Text>
      ))}
    </View>
  );
  return (
    <>
      {names.includes("footprints") && (
        <View testID="overlay-footprints" pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg
            style={{ position: "absolute", left: bounds.x, top: bounds.y }}
            width={bounds.w}
            height={bounds.h}
            viewBox={`${finite(bounds.x, "overlays.bounds")} ${finite(bounds.y, "overlays.bounds")} ${finite(bounds.w, "overlays.bounds")} ${finite(bounds.h, "overlays.bounds")}`}
          >
            {listed.map(({ e }) => (
              <Path key={e.id} d={diamondOf(e)} fill="none" stroke={rawColors.gold300} />
            ))}
          </Svg>
        </View>
      )}
      {names.includes("ranks") &&
        number("ranks", (i) => String(listed[i]?.rank), rawColors.gold300)}
      {names.includes("budget") &&
        number(
          "budget",
          (i) => {
            const l = listed[i];
            return l ? String(hostViewsOf(scene, l.layer, l.e)) : "";
          },
          rawColors.gold100,
        )}
    </>
  );
}
