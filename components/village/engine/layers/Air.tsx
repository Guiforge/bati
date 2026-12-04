import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import { rawColors } from "@/constants/rawColors";
import type { WaveActor, WavePlan } from "@/src/engine/behaviour/plan";
import { coordAt } from "@/src/engine/behaviour/plan";
import { FIREFLY_DOT, isFirefly, LIGHT_TOKEN } from "@/src/engine/lighting/lights";
import { PlanActor } from "../kinds/Actor";
import { animalFrameOf } from "../kinds/art";
import { softShadow } from "../kinds/gradShadow";

/** The app's side of the firefly rule: an animal sheet with a painting in this light. */
const appHasArt = (configId: string, light: "day" | "night") =>
  Boolean(animalFrameOf(configId, light));

// An air config with no art in this light (fireflies): the host is the warm dot itself, its glow a box shadow.
function Dot({ actor, startMs, t }: { actor: WaveActor; startMs: number; t: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const local = t.get() - startMs;
    return {
      transform: [
        { translateX: coordAt(actor.segments, local, 0) },
        { translateY: coordAt(actor.segments, local, 1) },
      ],
    };
  });
  return (
    <Animated.View
      testID={actor.id}
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          left: -FIREFLY_DOT.size / 2,
          top: -FIREFLY_DOT.size / 2,
          width: FIREFLY_DOT.size,
          height: FIREFLY_DOT.size,
          borderRadius: FIREFLY_DOT.size / 2,
          backgroundColor: rawColors[LIGHT_TOKEN],
          ...softShadow(
            FIREFLY_DOT.size,
            FIREFLY_DOT.size,
            rawColors[LIGHT_TOKEN],
            FIREFLY_DOT.blur,
            FIREFLY_DOT.spread,
          ),
        },
        style,
      ]}
    />
  );
}

/** The plan's air actors: birds draw their sheet flapping (frameAt on their crossing step), fireflies a glowing dot; both are moved by the clock alone. */
export function Air({
  plan,
  t,
  light,
}: {
  plan: WavePlan | null;
  t: SharedValue<number>;
  light: "day" | "night";
}) {
  const startMs = plan?.startMs ?? 0;
  return (plan?.actors ?? [])
    .filter((a) => a.kind === "air")
    .map((a) =>
      isFirefly(a, light, appHasArt) ? (
        <Dot key={a.id} actor={a} startMs={startMs} t={t} />
      ) : (
        <PlanActor key={a.id} actor={a} seg={0} startMs={startMs} t={t} light={light} />
      ),
    );
}
