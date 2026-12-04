import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import { rawColors } from "@/constants/rawColors";
import { dustAt, dustScaleAt, type MomentDraw } from "../runtime/moment";

const PUFF = 28;
const CORNERS = ["left", "front", "right"] as const;

// shortcut: the puff is a flat ink disc standing in for the painted dust (legacy IMAGES.bouffees); upgrade when content ships it, through the generated index with a decode-size source.
function Puff({
  id,
  corner,
  at,
  t,
}: {
  id: string;
  corner: (typeof CORNERS)[number];
  at: readonly [number, number];
  t: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const now = t.get();
    return { opacity: dustAt(now, "stage"), transform: [{ scale: dustScaleAt(now, "stage") }] };
  });
  return (
    <Animated.View
      testID={`moment/${id}/dust/${corner}`}
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          left: at[0] - PUFF / 2,
          top: at[1] - PUFF / 2,
          width: PUFF,
          height: PUFF,
          borderRadius: PUFF / 2,
          backgroundColor: rawColors.isoInk,
        },
        style,
      ]}
    />
  );
}

/** The dark dust of a stage moment: a puff on each visible corner of the footprint (left, front, right). */
export function Moment({
  id,
  corners,
  t,
}: {
  id: string;
  corners: MomentDraw["corners"];
  t: SharedValue<number>;
}) {
  return CORNERS.map((corner) => (
    <Puff key={corner} id={id} corner={corner} at={corners[corner]} t={t} />
  ));
}
