import { useContext } from "react";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { rawColors } from "@/constants/rawColors";
import type { WaveSegment } from "@/src/engine/behaviour/plan";
import { activeSegment } from "@/src/engine/behaviour/plan";
import { DOOR_GLOW, LIGHT_TOKEN } from "@/src/engine/lighting/lights";
import type { Entity } from "@/src/engine/scene/types";
import { type Doors, DoorsContext } from "./doors";
import { softShadow } from "./gradShadow";

function Glow({
  entity,
  stops,
  startMs,
  t,
}: { entity: Entity; stops: readonly WaveSegment[] } & Pick<Doors, "startMs" | "t">) {
  const { x, y } = entity.pose;
  const style = useAnimatedStyle(() => {
    const s = activeSegment(stops, t.get() - startMs);
    const p = s ?? stops[0]; // before any stop, the first one's point (the glow is scale 0 there)
    return {
      transform: [
        { translateX: (p?.from[0] ?? 0) + DOOR_GLOW.at[0] - x },
        { translateY: (p?.from[1] ?? 0) + DOOR_GLOW.at[1] - y },
        { scale: s ? 1 : 0 },
      ],
    };
  });
  return (
    <Animated.View
      testID={`${entity.id}/door`}
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          left: -DOOR_GLOW.size / 2,
          top: -DOOR_GLOW.size / 2,
          width: DOOR_GLOW.size,
          height: DOOR_GLOW.size,
          borderRadius: DOOR_GLOW.size / 2,
          backgroundColor: rawColors[LIGHT_TOKEN],
          ...softShadow(
            DOOR_GLOW.size,
            DOOR_GLOW.size,
            rawColors[LIGHT_TOKEN],
            DOOR_GLOW.blur,
            DOOR_GLOW.spread,
          ),
        },
        style,
      ]}
    />
  );
}

/** The glow of a building that has a door stop in the wave: its last child, hidden outside the stops. */
export function DoorGlow({ entity }: { entity: Entity }) {
  const doors = useContext(DoorsContext);
  const stops = doors?.stops[entity.configId];
  return doors && stops ? (
    <Glow entity={entity} stops={stops} startMs={doors.startMs} t={doors.t} />
  ) : null;
}
