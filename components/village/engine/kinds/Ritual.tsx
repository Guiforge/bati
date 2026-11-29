// The change ritual's painted art around one entity (G8L-24): the piece itself fading in (a level), the timber scaffold
// over the old body (a rank), the earth dust swelling over it, lit from inside at the reveal, then the peak: the warm
// light screened on the new painting and its yard, its windows lighting one after the other, a glint. Every pose is
// a worklet of src/engine/behaviour/ritual.ts on the ritual's one clock: nothing re-renders per frame, nothing slides.

import { type ComponentType, type ReactNode, useContext, useEffect, useState } from "react";
import { StyleSheet } from "react-native";
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { rawColors } from "@/constants/rawColors";
import {
  canvasAt,
  FADE_MS,
  fadeAt,
  glintAt,
  glintPeak,
  lightAt,
  lightScaleAt,
  litAt,
  PEAK_WINDOW,
  piecePuffs,
  polesAt,
  puffAt,
  puffLook,
  type RitualKind,
  revealAt,
  ritualBoxes,
  SCAFFOLD_ART,
  type ScaffoldClass,
  windowAt,
} from "@/src/engine/behaviour/ritual";
import type { Point } from "@/src/engine/core/projection";
import type { Entity } from "@/src/engine/scene/types";
import { paintedPart, RestLevelContext } from "./art";
import { disc } from "./disc";
import type { EntityViewProps } from "./index";
import { MapImage as Image } from "./MapImage";
import type { RitualStart } from "./momentContext";

// shortcut: the ritual's art is required here from assets/images/village/iso/rituel (G8L-24, Klein); move it into content/village/effects through the generated index when the effects layer takes sheets of this kind.
const ART = {
  scaffold: {
    s: {
      day: require("@/assets/images/village/iso/rituel/scaffold_s.day.webp"),
      night: require("@/assets/images/village/iso/rituel/scaffold_s.night.webp"),
    },
    m: {
      day: require("@/assets/images/village/iso/rituel/scaffold_m.day.webp"),
      night: require("@/assets/images/village/iso/rituel/scaffold_m.night.webp"),
    },
    l: {
      day: require("@/assets/images/village/iso/rituel/scaffold_l.day.webp"),
      night: require("@/assets/images/village/iso/rituel/scaffold_l.night.webp"),
    },
  },
  poles: {
    s: {
      day: require("@/assets/images/village/iso/rituel/scaffold_s_poles.day.webp"),
      night: require("@/assets/images/village/iso/rituel/scaffold_s_poles.night.webp"),
    },
    m: {
      day: require("@/assets/images/village/iso/rituel/scaffold_m_poles.day.webp"),
      night: require("@/assets/images/village/iso/rituel/scaffold_m_poles.night.webp"),
    },
    l: {
      day: require("@/assets/images/village/iso/rituel/scaffold_l_poles.day.webp"),
      night: require("@/assets/images/village/iso/rituel/scaffold_l_poles.night.webp"),
    },
  },
  dust: {
    day: [
      [
        require("@/assets/images/village/iso/rituel/dust_0_0.day.webp"),
        require("@/assets/images/village/iso/rituel/dust_0_1.day.webp"),
        require("@/assets/images/village/iso/rituel/dust_0_2.day.webp"),
      ],
      [
        require("@/assets/images/village/iso/rituel/dust_1_0.day.webp"),
        require("@/assets/images/village/iso/rituel/dust_1_1.day.webp"),
        require("@/assets/images/village/iso/rituel/dust_1_2.day.webp"),
      ],
      [
        require("@/assets/images/village/iso/rituel/dust_2_0.day.webp"),
        require("@/assets/images/village/iso/rituel/dust_2_1.day.webp"),
        require("@/assets/images/village/iso/rituel/dust_2_2.day.webp"),
      ],
    ],
    night: [
      [
        require("@/assets/images/village/iso/rituel/dust_0_0.night.webp"),
        require("@/assets/images/village/iso/rituel/dust_0_1.night.webp"),
        require("@/assets/images/village/iso/rituel/dust_0_2.night.webp"),
      ],
      [
        require("@/assets/images/village/iso/rituel/dust_1_0.night.webp"),
        require("@/assets/images/village/iso/rituel/dust_1_1.night.webp"),
        require("@/assets/images/village/iso/rituel/dust_1_2.night.webp"),
      ],
      [
        require("@/assets/images/village/iso/rituel/dust_2_0.night.webp"),
        require("@/assets/images/village/iso/rituel/dust_2_1.night.webp"),
        require("@/assets/images/village/iso/rituel/dust_2_2.night.webp"),
      ],
    ],
    "lit-day": [
      [
        require("@/assets/images/village/iso/rituel/dust_0_0.lit-day.webp"),
        require("@/assets/images/village/iso/rituel/dust_0_1.lit-day.webp"),
        require("@/assets/images/village/iso/rituel/dust_0_2.lit-day.webp"),
      ],
      [
        require("@/assets/images/village/iso/rituel/dust_1_0.lit-day.webp"),
        require("@/assets/images/village/iso/rituel/dust_1_1.lit-day.webp"),
        require("@/assets/images/village/iso/rituel/dust_1_2.lit-day.webp"),
      ],
      [
        require("@/assets/images/village/iso/rituel/dust_2_0.lit-day.webp"),
        require("@/assets/images/village/iso/rituel/dust_2_1.lit-day.webp"),
        require("@/assets/images/village/iso/rituel/dust_2_2.lit-day.webp"),
      ],
    ],
    "lit-night": [
      [
        require("@/assets/images/village/iso/rituel/dust_0_0.lit-night.webp"),
        require("@/assets/images/village/iso/rituel/dust_0_1.lit-night.webp"),
        require("@/assets/images/village/iso/rituel/dust_0_2.lit-night.webp"),
      ],
      [
        require("@/assets/images/village/iso/rituel/dust_1_0.lit-night.webp"),
        require("@/assets/images/village/iso/rituel/dust_1_1.lit-night.webp"),
        require("@/assets/images/village/iso/rituel/dust_1_2.lit-night.webp"),
      ],
      [
        require("@/assets/images/village/iso/rituel/dust_2_0.lit-night.webp"),
        require("@/assets/images/village/iso/rituel/dust_2_1.lit-night.webp"),
        require("@/assets/images/village/iso/rituel/dust_2_2.lit-night.webp"),
      ],
    ],
  },
  spill: require("@/assets/images/village/iso/rituel/spill.webp"),
} as const;

type Box = { x: number; y: number; w: number; h: number };
const at = (b: Box) => ({
  position: "absolute" as const,
  left: b.x,
  top: b.y,
  width: b.w,
  height: b.h,
});
const FILL = { flex: 1 } as const;

/** The spill painting's shape (assets/images/village/iso/rituel/spill.webp, 448 x 320). */
const SPILL_ASPECT = 448 / 320;
const scaffoldAspect = (c: ScaffoldClass) => SCAFFOLD_ART[c].size[0] / SCAFFOLD_ART[c].size[1];

/**
 * A painting stretched to a box of another shape, as the ritual draws it: the image keeps its own aspect at the box's
 * width (`contentFit` contain, never fill: SPEC "Rules that pay" 1) and the transform scales it on y about its centre.
 */
function Stretched({ source, aspect, box }: { source: number; aspect: number; box: Box }) {
  const h = box.w / aspect;
  return (
    <Image
      source={source}
      contentFit="contain"
      transition={0}
      style={{
        width: box.w,
        height: h,
        transform: [{ translateY: (box.h - h) / 2 }, { scaleY: box.h / h }],
      }}
    />
  );
}

type Beat = { entity: Entity; kind: RitualKind; t: SharedValue<number>; delay: number };
type Lit = { light: "day" | "night" };

/** One of a puff's three painted moments, weighted on the clock; its lit copy shows as the light comes through. */
function Moment({ t, delay, kind, i, k, light }: Beat & Lit & { i: number; k: 0 | 1 | 2 }) {
  const stage = (["stage0", "stage1", "stage2"] as const)[k];
  const { v } = puffLook(i);
  const style = useAnimatedStyle(() => ({ opacity: puffAt(t.get() - delay, kind, i, stage) }));
  const lit = useAnimatedStyle(() => ({
    opacity: litAt(t.get() - delay, kind, light === "night"),
  }));
  const shape = ART.dust[light][v] ?? ART.dust[light][0];
  const warm = ART.dust[light === "day" ? "lit-day" : "lit-night"][v] ?? ART.dust["lit-day"][0];
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Image
        source={shape?.[k]}
        contentFit="contain"
        contentPosition="bottom"
        transition={0}
        style={FILL}
      />
      <Animated.View style={[StyleSheet.absoluteFill, lit]}>
        <Image
          source={warm?.[k]}
          contentFit="contain"
          contentPosition="bottom"
          transition={0}
          style={FILL}
        />
      </Animated.View>
    </Animated.View>
  );
}

/** A dust puff: three painted moments of one curl cross-faded, swelling from its foot. Nothing rises or slides. */
function Puff(props: Beat & Lit & { i: number; box: Box }) {
  const { entity, kind, t, delay, i, box } = props;
  const flip = puffLook(i).flip ? -1 : 1;
  const style = useAnimatedStyle(() => {
    const now = t.get() - delay;
    const s = puffAt(now, kind, i, "scale");
    return {
      opacity: puffAt(now, kind, i, "alpha"),
      transform: [{ scaleX: s * flip }, { scaleY: s }],
    };
  });
  return (
    <Animated.View
      testID={`ritual/${entity.id}/dust/${i}`}
      pointerEvents="none"
      style={[at(box), { transformOrigin: "50% 100%" }, style]}
    >
      <Moment {...props} k={0} />
      <Moment {...props} k={1} />
      <Moment {...props} k={2} />
    </Animated.View>
  );
}

/** One window of the new body lighting up at the peak, `j` of `n`, bottom first. */
function Window({ t, delay, kind, p, j, n }: Beat & { p: Point; j: number; n: number }) {
  const style = useAnimatedStyle(() => ({ opacity: windowAt(t.get() - delay, kind, j, n) }));
  const d = PEAK_WINDOW.size;
  return (
    <Animated.View
      pointerEvents="none"
      style={[disc(PEAK_WINDOW, d), { left: p[0] - d / 2, top: p[1] - d / 2 }, style]}
    />
  );
}

/** The bare frame uncovered from the ground up (the box slides down, its painting the other way: the art stays put). */
function Poles({
  entity,
  kind,
  t,
  delay,
  box,
  art,
  aspect,
}: Beat & { box: Box; art: number; aspect: number }) {
  const outer = useAnimatedStyle(() => ({
    opacity: polesAt(t.get() - delay, kind) > 0 ? 1 : 0,
    transform: [{ translateY: (1 - polesAt(t.get() - delay, kind)) * box.h }],
  }));
  const inner = useAnimatedStyle(() => ({
    transform: [{ translateY: -(1 - polesAt(t.get() - delay, kind)) * box.h }],
  }));
  return (
    <Animated.View
      testID={`ritual/${entity.id}/poles`}
      pointerEvents="none"
      style={[at(box), { overflow: "hidden" }, outer]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, inner]}>
        <Stretched source={art} aspect={aspect} box={box} />
      </Animated.View>
    </Animated.View>
  );
}

/** The glint: a band of the new painting itself, drawn pale gold, crossing it once. */
function Glint({ entity, kind, t, delay, light }: Beat & Lit) {
  const level = useContext(RestLevelContext);
  const body = entity.slot.find((s) => s.part === "body");
  const painted = body ? paintedPart(entity, body, light, level) : undefined;
  const { w, h } = entity.pose;
  const band = w * 0.3;
  const peak = glintPeak(light === "night");
  const outer = useAnimatedStyle(() => {
    const k = glintAt(t.get() - delay, kind);
    return {
      opacity: k < 0 ? 0 : peak * Math.sin(Math.PI * k),
      transform: [{ translateX: -band + k * (w + band) }],
    };
  });
  const inner = useAnimatedStyle(() => {
    const k = glintAt(t.get() - delay, kind);
    return { transform: [{ translateX: band - Math.max(0, k) * (w + band) }] };
  });
  if (!painted) return null;
  return (
    <Animated.View
      testID={`ritual/${entity.id}/glint`}
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          left: entity.pose.x,
          top: entity.pose.y,
          width: band,
          height: h,
          overflow: "hidden",
          mixBlendMode: "screen",
        },
        outer,
      ]}
    >
      <Animated.View
        style={[{ position: "absolute", left: 0, top: 0, width: w, height: h }, inner]}
      >
        <Image
          source={painted.source}
          contentFit="contain"
          transition={0}
          tintColor={rawColors.isoLueur}
          style={painted.box ?? StyleSheet.absoluteFill}
        />
      </Animated.View>
    </Animated.View>
  );
}

/** The scaffold, the dust, the light, the windows and the glint of one entity, in map dp: siblings drawn after it. */
function Beats(props: Beat & Lit & { start: RitualStart }) {
  const { entity, kind, t, delay, light, start } = props;
  const boxes = ritualBoxes(entity, start.top, start.grow);
  const night = light === "night";
  const canvas = useAnimatedStyle(() => ({ opacity: canvasAt(t.get() - delay, kind) }));
  const warm = useAnimatedStyle(() => {
    const now = t.get() - delay;
    return { opacity: lightAt(now, kind, night), transform: [{ scale: lightScaleAt(now, kind) }] };
  });
  const puffs = kind === "piece" ? piecePuffs(entity, start.grow) : boxes.puffs;
  const windows = start.windows ?? [];
  return (
    <>
      {kind === "rank" ? (
        <>
          <Poles
            {...props}
            box={boxes.scaffold}
            art={ART.poles[boxes.scaffoldClass][light]}
            aspect={scaffoldAspect(boxes.scaffoldClass)}
          />
          <Animated.View
            testID={`ritual/${entity.id}/scaffold`}
            pointerEvents="none"
            style={[at(boxes.scaffold), canvas]}
          >
            <Stretched
              source={ART.scaffold[boxes.scaffoldClass][light]}
              aspect={scaffoldAspect(boxes.scaffoldClass)}
              box={boxes.scaffold}
            />
          </Animated.View>
        </>
      ) : null}
      {puffs.map((box, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a fixed set of puffs, the index is the puff
        <Puff key={i} {...props} i={i} box={box} />
      ))}
      {kind === "piece" ? null : (
        <>
          {/* screened: the warm light lightens the body, its yard and the fronts around, by day as by night */}
          <Animated.View
            testID={`ritual/${entity.id}/light`}
            pointerEvents="none"
            style={[at(boxes.light), { mixBlendMode: "screen" }, warm]}
          >
            <Stretched source={ART.spill} aspect={SPILL_ASPECT} box={boxes.light} />
          </Animated.View>
          {windows.map((p, j) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the body's windows are fixed for its rank, bottom first
            <Window key={j} {...props} p={p} j={j} n={windows.length} />
          ))}
          <Glint {...props} />
        </>
      )}
    </>
  );
}

/**
 * An entity in the ritual: a level's piece fades in at its reveal (or, under reduced motion, over the cross-fade),
 * a rank's building stays; its beats are drawn after it.
 */
export function RitualPiece({
  entity,
  light,
  start,
  t,
  children,
}: {
  entity: Entity;
  light: "day" | "night";
  start: RitualStart;
  t: SharedValue<number>;
  children: ReactNode;
}) {
  const { delay, kind } = start;
  const shown = useAnimatedStyle(() => {
    const now = t.get() - delay;
    return { opacity: kind === "fade" ? fadeAt(now) : kind === "rank" ? 1 : revealAt(now, kind) };
  });
  return (
    <>
      <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, shown]}>
        {children}
      </Animated.View>
      {kind === "fade" ? null : (
        <Beats entity={entity} kind={kind} t={t} delay={delay} light={light} start={start} />
      )}
    </>
  );
}

const paintingOf = (e: Entity) => JSON.stringify(e.slot);

/**
 * Reduced motion: when a building's painting changes, the old one is drawn over the new and fades out (FADE_MS).
 * No camera, no scaffold, no dust.
 */
export function CrossFade({
  entity,
  light,
  View,
  reducedMotion,
  children,
}: {
  entity: Entity;
  light: "day" | "night";
  View: ComponentType<EntityViewProps>;
  /** The cross-fade is reduced motion's stand-in for the ritual: off, a change is drawn at once. */
  reducedMotion: boolean;
  children: ReactNode;
}) {
  const [last, setLast] = useState(entity);
  const [ghost, setGhost] = useState<Entity | null>(null);
  if (reducedMotion && paintingOf(last) !== paintingOf(entity)) {
    setGhost(last);
    setLast(entity);
  } else if (last !== entity) setLast(entity);
  const k = useSharedValue(1);
  useEffect(() => {
    if (!ghost) return;
    k.set(0);
    k.set(withTiming(1, { duration: FADE_MS, easing: Easing.linear }));
    const id = setTimeout(() => setGhost(null), FADE_MS);
    return () => clearTimeout(id);
  }, [ghost, k]);
  const fading = useAnimatedStyle(() => ({ opacity: 1 - fadeAt(k.get() * FADE_MS) }));
  return (
    <>
      {children}
      {ghost ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, fading]}>
          <View entity={ghost} light={light} hidden={false} />
        </Animated.View>
      ) : null}
    </>
  );
}
