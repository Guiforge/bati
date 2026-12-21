import { type ReactNode, useContext, useState } from "react";
import { type ImageStyle, StyleSheet, View } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import { rawColors } from "@/constants/rawColors";
import { finitePose } from "@/src/engine/core/finite";
import { SAIL_SKEW_DEG, SAIL_SQUASH, sailTurn } from "@/src/engine/effects/motion";
import {
  FIGURE_SHADOW,
  figureShadowAlpha,
  nightBrightness,
  SOFT_CONTACT,
} from "@/src/engine/scene/art";
import { isLoneImage } from "@/src/engine/scene/costs";
import type { Entity, SlotPart } from "@/src/engine/scene/types";
import { reportError } from "@/src/reportError";
import { useLoadReport } from "../dev/loads";
import { probeOn } from "../runtime/villageRuntime";
import { paintedPart, type Source, useDecodeLevel } from "./art";
import { DoorsContext } from "./doors";
import { softShadow } from "./gradShadow";
import type { EntityViewProps } from "./index";
import { MapImage as Image } from "./MapImage";

// The part's own host takes the new source; the previous one stays drawn above it until the new one loads.
export function PartImage({
  testID,
  source,
  level,
  box,
  loadKey = testID,
}: {
  testID: string;
  /** The first-frame gate's key, unique in the map when several parts share a testID (two `front` parts). */
  loadKey?: string;
  source: Source;
  /** The level the source is decoded at (useDecodeLevel, far-aware), not the rest level: a host leaving the far set reloads only if it changes. */
  level: number;
  /** The image's own layout, when it is not the whole host (a sheet laid out by frames). */
  box?: ImageStyle;
}) {
  const settle = useLoadReport(loadKey);
  const [held, setHeld] = useState<{ cur: Source; old: Source | undefined }>({
    cur: source,
    old: undefined,
  });
  // A swap before the last one loaded keeps the oldest drawn source: it is what is still on screen.
  if (held.cur.uri !== source.uri) setHeld({ cur: source, old: held.old ?? held.cur });
  // svgVariables is the reload contract of PlancheCarte.tsx: a size-only change reloads through it. No cross-fade.
  const common = {
    svgVariables: { "--detail": level },
    contentFit: "contain",
    transition: 0,
    style: box ?? StyleSheet.absoluteFill,
  } as const;
  return (
    <>
      <Image
        {...common}
        testID={testID}
        source={source}
        // Any load clears it: Android reports Glide's model, never the JS uri, and a changed model cancels the outgoing request.
        onLoad={() => {
          setHeld((h) => (h.old ? { cur: h.cur, old: undefined } : h));
          settle();
        }}
        onError={(e) => {
          reportError("village.image", e.error);
          settle();
        }}
      />
      {/* shortcut: a fresh host draws at once only from Glide's memory cache, an eviction shows one blank frame (questions item 5); the phone decides. */}
      {held.old ? <Image {...common} testID={`${testID}:old`} source={held.old} /> : null}
    </>
  );
}

/** A contact ellipse at `box` (in the host's parent space), drawn relative to the host's pose. */
export function ContactShadow({
  id,
  box,
  pose,
  light,
}: {
  id: string;
  box: { x: number; y: number; w: number; h: number };
  pose: { x: number; y: number };
  light: "day" | "night";
}) {
  // a soft disc: its core and blurred box shadow, squashed into the box (SOFT_CONTACT), as png's shade draws it
  const core = box.w * SOFT_CONTACT.core;
  const colour = rawColors[FIGURE_SHADOW.token];
  return (
    <View
      testID={`${id}/shadow`}
      pointerEvents="none"
      style={{
        position: "absolute",
        left: box.x - pose.x + (box.w - core) / 2,
        top: box.y - pose.y + (box.h - core) / 2,
        width: core,
        height: core,
        borderRadius: core / 2,
        backgroundColor: colour,
        opacity: figureShadowAlpha(light),
        ...softShadow(core, core, colour, box.w * SOFT_CONTACT.blur, box.w * SOFT_CONTACT.spread),
        transform: [{ scaleY: box.h / Math.max(1e-6, box.w) }],
      }}
    />
  );
}

/** A part turned on the clock about its box's centre: one animated host over the whole entity, its origin the box's
 * centre, so the image keeps its own box; at rest as painted. */
function Sails({
  t,
  box,
  squash = SAIL_SQUASH,
  skewDeg = SAIL_SKEW_DEG,
  children,
}: {
  t: SharedValue<number>;
  box: ImageStyle;
  /** The disc's own plane (SlotPart squash, skewDeg); the wall's when absent. */
  squash?: number;
  skewDeg?: number;
  children: ReactNode;
}) {
  const turn = useAnimatedStyle(() => ({
    transform: [
      { skewY: `${skewDeg}deg` },
      { scaleX: squash },
      { rotate: `${sailTurn(t.get())}deg` },
    ],
  }));
  const { left = 0, top = 0, width = 0, height = 0 } = box as Record<string, number>;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { transformOrigin: `${left + width / 2}px ${top + height / 2}px` },
        turn,
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** One entity: a host at its pose, one image per slot part that has art, in slot order. */
export function EntityView({
  entity,
  light,
  hidden,
  fallback,
  children,
  pop,
}: EntityViewProps & {
  children?: ReactNode;
  fallback?: (part: SlotPart, entity: Entity, light: "day" | "night") => ReactNode;
  /** G8L-53: a building's host is animated (its tap pop); undefined keeps a plain View. Pass it on every render, not on some, or the host remounts. `filter`: the host's (a ready building's brightness, G8L-61's lifted rim). */
  pop?: { style: ReturnType<typeof useAnimatedStyle> | undefined; filter?: string };
}) {
  const decode = useDecodeLevel(entity.id);
  const doors = useContext(DoorsContext);
  const { x, y, w, h } = finitePose(entity, "EntityView");
  // G8L-01: a painted lone image is its own host at its pose (as a skirt is), no wrapping View
  // (a caller passing children never gets here: Building gives a wall none, and isLoneImage admits no other kind with children)
  const first = entity.slot[0];
  const painted = first && paintedPart(entity, first, light, decode);
  if (painted && isLoneImage(entity, true) && children === undefined)
    return (
      <PartImage
        testID={`${entity.id}/body`}
        source={painted.source}
        level={decode}
        box={{
          position: "absolute",
          left: x,
          top: y,
          width: w,
          height: h,
          ...(hidden && { display: "none" }),
        }}
      />
    );
  const style = {
    position: "absolute",
    left: x,
    top: y,
    width: w,
    height: h,
    ...(!probeOn("nofilter") &&
      nightBrightness(entity, light) !== 1 && {
        filter: `brightness(${nightBrightness(entity, light)})`,
      }),
  } as const;
  const hostStyle = hidden ? [style, { display: "none" as const }] : style;
  const inner = (
    <>
      {entity.traits.contact ? (
        <ContactShadow
          id={entity.id}
          box={entity.traits.contact}
          pose={entity.pose}
          light={light}
        />
      ) : null}
      {entity.slot.map((s, i) => {
        // several parts can share a name (a teaser and a gag both `front`): the n-th of a name keeps its host
        const nth = entity.slot.slice(0, i).filter((o) => o.part === s.part).length;
        const own = nth ? `${s.part}#${nth}` : s.part;
        const painted = paintedPart(entity, s, light, decode);
        if (!painted) return fallback?.(s, entity, light) ?? null;
        // a windmill's sails turn about their pivot, the centre of their box (G8L-19); they come last, over the lights (A4)
        if (s.pivot && painted.box && doors) return null;
        return (
          <PartImage
            key={own}
            testID={`${entity.id}/${s.part}`}
            loadKey={`${entity.id}/${own}`}
            source={painted.source}
            level={decode}
            box={painted.box}
          />
        );
      })}
      {children}
      {doors
        ? entity.slot.map((s) => {
            const painted = s.pivot ? paintedPart(entity, s, light, decode) : undefined;
            if (!painted?.box) return null;
            return (
              <Sails
                key={`sails:${s.visual}`}
                t={doors.t}
                box={painted.box}
                squash={s.squash}
                skewDeg={s.skewDeg}
              >
                <PartImage
                  testID={`${entity.id}/${s.part}`}
                  loadKey={`${entity.id}/${s.part}`}
                  source={painted.source}
                  level={decode}
                  box={painted.box}
                />
              </Sails>
            );
          })
        : null}
    </>
  );
  // G8L-53: a building is always an animated host (its pop), so selecting it never remounts its images
  return pop ? (
    <Animated.View
      testID={entity.id}
      style={[
        hostStyle,
        pop.style && { transformOrigin: "50% 100%" },
        pop.filter !== undefined && { filter: pop.filter },
        pop.style,
      ]}
    >
      {inner}
    </Animated.View>
  ) : (
    <View testID={entity.id} style={hostStyle}>
      {inner}
    </View>
  );
}
