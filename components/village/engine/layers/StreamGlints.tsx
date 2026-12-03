import { StyleSheet, View } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import { type Point, project, unproject } from "@/src/engine/core/projection";
import { FOAM_LOOK, REFLECTION_LOOK, reflectionAt } from "@/src/engine/effects/motion";
import type { Scene } from "@/src/engine/scene/types";
import { type Glint, streamGlints } from "@/src/engine/scene/water";
import { waterConfig } from "../content";
import { disc } from "../kinds/disc";

/** The stream's reflections (the ribbon's shimmer candidates): pale streaks gliding downstream. `delays` animated hosts
 * for the whole stream, each holding every `delays`-th reflection in stream order, a loop share apart, so the swell
 * runs down the water with the glide. Under reduced motion the clock rests and they hold one pose. */
export function StreamGlints({
  scene,
  t,
  light,
}: {
  scene: Scene;
  t: SharedValue<number>;
  light: "day" | "night";
}) {
  const water = waterConfig();
  const { groups, foam } = streamGlints(scene, water);
  const { delays, length, course } = water.reflections;
  return (
    <>
      {groups.map((list, g) =>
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
      )}
      {foam.length > 0 ? <Foam list={foam} light={light} /> : null}
    </>
  );
}

/** White water where the stream comes out from under a bridge: FOAM_LOOK's rows of soft blobs across the flow, still
 * (a plain View, no animated host). */
function Foam({ list, light }: { list: Glint[]; light: "day" | "night" }) {
  const look = { ...FOAM_LOOK, ...FOAM_LOOK[light] };
  return (
    <View testID="stream-foam" pointerEvents="none" style={StyleSheet.absoluteFill}>
      {list.flatMap((c) => {
        const [dx, dy] = [c.to[0] - c.from[0], c.to[1] - c.from[1]];
        // across the flow on the water: the flow turned a quarter on the ground (grid), back on screen, unit length
        const [gx, gy] = unproject([dx, dy]);
        const [ax, ay] = project([-gy, gx]);
        const n = Math.hypot(ax, ay) || 1;
        const [px, py] = [ax / n, ay / n];
        return look.rows.flatMap((row, r) =>
          row.across.map((a, i) => (
            <View
              // biome-ignore lint/suspicious/noArrayIndexKey: a wake's blobs are fixed by FOAM_LOOK, in order
              key={`${c.id}/${r}/${i}`}
              style={[
                disc(look, look.size, true),
                {
                  left: c.from[0] + row.down * dx + a * px - look.size / 2,
                  top: c.from[1] + REFLECTION_LOOK.nudge + row.down * dy + a * py - look.size / 2,
                  opacity: row.alpha * look.dim,
                },
              ]}
            />
          )),
        );
      })}
    </View>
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
  // the group's glide: the mean of its reflections', stretched to GLIDE (one host moves them all)
  const [gx, gy] = list
    .reduce<Point>((a, c) => [a[0] + c.to[0] - c.from[0], a[1] + c.to[1] - c.from[1]], [0, 0])
    .map((v) => (v / list.length) * REFLECTION_LOOK.glide) as unknown as Point;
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
          // one View per streak: its box is centred on the streak's point, so turning it about its own centre turns it
          // about that point, as the zero-size wrapper it replaces did (one render node per streak instead of two)
          <View
            key={c.id}
            testID={c.id}
            style={[
              disc({ ...look, len }, look.size, true),
              {
                left: c.from[0] - look.size / 2,
                // shortcut: the painted water lies a little south of the vector centre line (streaks rode the north
                // bank, river pass); a flat nudge until stream.webp and streamCourse are re-aligned
                top: c.from[1] + REFLECTION_LOOK.nudge - (look.size + len) / 2,
                transform: [{ rotate: `${deg}deg` }],
              },
            ]}
          />
        );
      })}
    </Animated.View>
  );
}
