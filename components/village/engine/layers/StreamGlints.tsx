import { StyleSheet, View } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import type { Point } from "@/src/engine/core/projection";
import { REFLECTION_LOOK, reflectionAt } from "@/src/engine/effects/motion";
import type { Scene } from "@/src/engine/scene/types";
import { waterConfig } from "../content";
import { disc } from "../kinds/disc";

type Glint = { id: string; from: Point; to: Point };

/** The stream's reflections (the ribbon's shimmer candidates): pale streaks gliding downstream. `delays` animated hosts
 * for the whole stream, each holding every `delays`-th reflection still inside it, a loop share apart, so the water
 * never glints in step. Under reduced motion the clock rests and they hold one pose. */
export function StreamGlints({
  scene,
  t,
  light,
}: {
  scene: Scene;
  t: SharedValue<number>;
  light: "day" | "night";
}) {
  const glints: Glint[] = scene.layers.ground.flatMap((e) =>
    (e.traits.effects ?? []).flatMap((c) => {
      const [from, to] = c.points ?? [];
      return c.kind === "shimmer" && from && to ? [{ id: c.id, from, to }] : [];
    }),
  );
  if (glints.length === 0) return null;
  const { delays, length, course } = waterConfig().reflections;
  // each cell glints twice, the second streak half a glide on and in the next group: a few streaks at different
  // phases on screen at once, never one pill alone (round 7), for no extra host
  const twice = glints.flatMap((c, i) => {
    const [dx, dy] = [(c.to[0] - c.from[0]) / 2, (c.to[1] - c.from[1]) / 2];
    // across the flow, a third of the glide to the other side
    const [ax, ay] = [-dy / 1.5, dx / 1.5];
    const echo: Glint = {
      id: `${c.id}/echo`,
      from: [c.from[0] + dx + ax, c.from[1] + dy + ay],
      to: [c.to[0] + dx + ax, c.to[1] + dy + ay],
    };
    return [
      { c, g: i % delays },
      { c: echo, g: (i + 1) % delays },
    ];
  });
  const groups = Array.from({ length: delays }, (_, g) =>
    twice.filter((x) => x.g === g).map((x) => x.c),
  );
  return groups.map((list, g) =>
    list[0] ? (
      <Group
        key={list[0].id}
        list={list}
        g={g}
        delays={delays}
        share={length / course}
        t={t}
        light={light}
      />
    ) : null,
  );
}

function Group({
  list,
  g,
  delays,
  share,
  t,
  light,
}: {
  list: Glint[];
  g: number;
  delays: number;
  /** A streak's length against its glide. */
  share: number;
  t: SharedValue<number>;
  light: "day" | "night";
}) {
  const look = { ...REFLECTION_LOOK, ...REFLECTION_LOOK[light] };
  // the group's glide: the mean of its reflections' (one host moves them all)
  const [gx, gy] = list
    .reduce<Point>((a, c) => [a[0] + c.to[0] - c.from[0], a[1] + c.to[1] - c.from[1]], [0, 0])
    .map((v) => v / list.length) as unknown as Point;
  const style = useAnimatedStyle(() => {
    const u = reflectionAt(t.get(), g, delays, "u");
    return {
      opacity: look.alpha * reflectionAt(t.get(), g, delays, "alpha"),
      transform: [{ translateX: gx * u }, { translateY: gy * u }],
    };
  });
  return (
    <Animated.View
      testID={`stream-glints/${g}`}
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, style]}
    >
      {list.map((c) => {
        const [dx, dy] = [c.to[0] - c.from[0], c.to[1] - c.from[1]];
        const len = Math.hypot(dx, dy) * share;
        // a capsule stands upright: turned from vertical onto the flow
        const deg = (Math.atan2(dy, dx) * 180) / Math.PI - 90;
        return (
          <View
            key={c.id}
            testID={c.id}
            style={{
              position: "absolute",
              left: c.from[0],
              top: c.from[1],
              width: 0,
              height: 0,
              transform: [{ rotate: `${deg}deg` }],
            }}
          >
            <View
              style={[
                disc({ ...look, len }, look.size, true),
                { left: -look.size / 2, top: -(look.size + len) / 2 },
              ]}
            />
          </View>
        );
      })}
    </Animated.View>
  );
}
