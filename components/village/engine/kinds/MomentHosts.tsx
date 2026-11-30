import { type ReactNode, useContext } from "react";
import { StyleSheet } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import Svg, { Defs, Ellipse, RadialGradient, Stop } from "react-native-svg";
import { rawColors } from "@/constants/rawColors";
import { LIGHT_TOKEN, MOMENT_LIGHT } from "@/src/engine/lighting/lights";
import { MOMENT_LIGHT_SIZE } from "@/src/engine/scene/costs";
import type { Entity, SlotPart } from "@/src/engine/scene/types";
import {
  inkAt,
  isOldAt,
  lightAt,
  lightScaleAt,
  lightsAt,
  type MomentKind,
  scaleAt,
} from "../runtime/moment";
import { flare } from "../runtime/pulse";
import { paintedPart, RestLevelContext, useDecodeLevel } from "./art";
import { softShadow } from "./gradShadow";
import { MapImage as Image } from "./MapImage";

const GLOW_ALPHA = 0.7;

// shortcut: the light and the lights dot are vector stand-ins for the painted glow (legacy IMAGES.lueur); upgrade when content ships it, through the generated index with a decode-size source.
type LightStyle = ReturnType<typeof useAnimatedStyle>;

/** A radial glow around the entity's pose, k times its size, drawn by the caller's animated style. */
function Light({
  entity,
  k,
  testID,
  gradient,
  style,
}: {
  entity: Entity;
  k: number;
  testID: string;
  /** The gradient id prefix: unique per host type, the entity id makes it unique on the map. */
  gradient: string;
  style: LightStyle;
}) {
  const { x, y, w, h } = entity.pose;
  const id = `${gradient}-${entity.id.replace(/\W/g, "_")}`;
  const c = rawColors.isoLueur;
  return (
    <Animated.View
      testID={testID}
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          left: x + (w - w * k) / 2,
          top: y + (h - h * k) / 2,
          width: w * k,
          height: h * k,
        },
        style,
      ]}
    >
      <Svg width={w * k} height={h * k}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={c} stopOpacity={GLOW_ALPHA} />
            <Stop offset="1" stopColor={c} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse
          cx={(w * k) / 2}
          cy={(h * k) / 2}
          rx={(w * k) / 2}
          ry={(h * k) / 2}
          fill={`url(#${id})`}
        />
      </Svg>
    </Animated.View>
  );
}

/** The light behind the body: a radial glow, a sibling drawn before the entity's host. */
export function MomentLight({
  entity,
  kind,
  t,
}: {
  entity: Entity;
  kind: MomentKind;
  t: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const now = t.get();
    return { opacity: lightAt(now, kind), transform: [{ scale: lightScaleAt(now, kind) }] };
  });
  return (
    <Light
      entity={entity}
      k={MOMENT_LIGHT_SIZE[kind]}
      testID={`moment/${entity.id}/light`}
      gradient="m"
      style={style}
    />
  );
}

/** The pulse's light behind one improved building: it flares once, when the front reaches it. */
export function PulseFlare({
  entity,
  delay,
  t,
}: {
  entity: Entity;
  delay: number;
  t: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => ({ opacity: flare(t.get(), delay) }));
  return (
    <Light
      entity={entity}
      k={MOMENT_LIGHT_SIZE.rank}
      testID={`pulse/${entity.id}/flare`}
      gradient="p"
      style={style}
    />
  );
}

const LIGHTS_SIZE = MOMENT_LIGHT.size;

/**
 * Inside the entity's host, after its parts: the ink copies of the painted parts (a rank: not the body),
 * and the lit windows. The copies are plain images: they register no load gate.
 */
export function MomentInk({
  entity,
  kind,
  light,
  t,
  site,
  before,
}: {
  entity: Entity;
  kind: MomentKind;
  light: "day" | "night";
  t: SharedValue<number>;
  /** The site part drawn in ink (a stage). */
  site: (part: SlotPart) => ReactNode;
  /** The slot before the growth: a rank inks only the parts it adds or changes. */
  before: readonly SlotPart[];
}) {
  const level = useContext(RestLevelContext);
  const decode = useDecodeLevel(entity.id);
  const ink = useAnimatedStyle(() => {
    const now = t.get();
    // The ink never shrinks below the body it covers (the pop is 1 -> 1.06 -> 1), or the colour shows as a rim.
    const scale = kind === "rank" || isOldAt(now, kind) ? 1 : Math.max(1, scaleAt(now, kind));
    return { opacity: inkAt(now, kind), transform: [{ scale }] };
  });
  return (
    <Animated.View
      testID={`moment/${entity.id}/ink`}
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { transformOrigin: "50% 100%" }, ink]}
    >
      {entity.slot.map((s, i) => {
        if (
          kind === "rank" &&
          (s.part === "body" || before.some((o) => o.part === s.part && o.visual === s.visual))
        )
          return null;
        const painted = paintedPart(entity, s, light, decode);
        if (!painted) return kind === "stage" ? site(s) : null;
        return (
          <Image
            // biome-ignore lint/suspicious/noArrayIndexKey: parts may share a name, the slot is fixed for the entity
            key={i}
            source={painted.source}
            svgVariables={{ "--detail": level }}
            contentFit="contain"
            transition={0}
            tintColor={rawColors.isoInk}
            style={painted.box ?? StyleSheet.absoluteFill}
          />
        );
      })}
    </Animated.View>
  );
}

/** The lit windows come on in the black mass (a stage only): a small warm glow inside the entity's host. */
export function MomentLights({ entity, t }: { entity: Entity; t: SharedValue<number> }) {
  const lights = useAnimatedStyle(() => {
    const now = t.get();
    return { opacity: lightsAt(now, "stage") * inkAt(now, "stage") };
  });
  return (
    <Animated.View
      testID={`moment/${entity.id}/lights`}
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          left: (entity.pose.w - LIGHTS_SIZE) / 2,
          top: entity.pose.h / 2 - LIGHTS_SIZE / 2,
          width: LIGHTS_SIZE,
          height: LIGHTS_SIZE,
          borderRadius: LIGHTS_SIZE / 2,
          backgroundColor: rawColors[LIGHT_TOKEN],
          ...softShadow(
            LIGHTS_SIZE,
            LIGHTS_SIZE,
            rawColors[LIGHT_TOKEN],
            MOMENT_LIGHT.blur,
            MOMENT_LIGHT.spread,
          ),
        },
        lights,
      ]}
    />
  );
}
