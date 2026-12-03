import { StyleSheet, View } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import Svg, { Defs, Ellipse, RadialGradient, Stop } from "react-native-svg";
import { rawColors } from "@/constants/rawColors";
import { finitePose } from "@/src/engine/core/finite";
import { cloudDrift } from "@/src/engine/core/time";
import { isMist, MIST } from "@/src/engine/lighting/entities";
import type { Scene } from "@/src/engine/scene/types";

const OPACITY = 0.13;

/** Every shadow drifts by the same cloudDrift(t): one animated host for the whole layer, none without clouds. */
export function CloudShadows({ scene, t }: { scene: Scene; t: SharedValue<number> }) {
  return scene.layers.cloudShadows.length > 0 ? <Drifting scene={scene} t={t} /> : null;
}

function Drifting({ scene, t }: { scene: Scene; t: SharedValue<number> }) {
  const drift = useAnimatedStyle(() => ({ transform: [{ translateX: cloudDrift(t.get()) }] }));
  return (
    <Animated.View
      nativeID="cloud-drift"
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, drift]}
    >
      {scene.layers.cloudShadows.map((e) => {
        const { x, y, w, h } = finitePose(e, "CloudShadows");
        const mist = isMist(e);
        const id = mist ? "m" : "g";
        const c = mist ? rawColors.isoBrume : rawColors.isoOmbreNuage;
        const o = mist ? MIST.opacity : OPACITY;
        return (
          <View
            key={e.id}
            testID={e.id}
            pointerEvents="none"
            style={{ position: "absolute", left: x, top: y, width: w, height: h }}
          >
            <Svg width={w} height={h}>
              <Defs>
                <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
                  <Stop offset="0" stopColor={c} stopOpacity={o} />
                  <Stop offset="0.55" stopColor={c} stopOpacity={o * 0.75} />
                  <Stop offset="1" stopColor={c} stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Ellipse
                cx={w * 0.42}
                cy={h * 0.55}
                rx={w * 0.42}
                ry={h * 0.45}
                fill={`url(#${id})`}
              />
              <Ellipse
                cx={w * 0.66}
                cy={h * 0.42}
                rx={w * 0.32}
                ry={h * 0.4}
                fill={`url(#${id})`}
              />
            </Svg>
          </View>
        );
      })}
    </Animated.View>
  );
}
