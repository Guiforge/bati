import type { ComponentProps, ReactNode } from "react";
import { Text, View } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
} from "react-native-svg";
import { rawColors } from "@/constants/rawColors";
import { type Camera, OPENING_FLOOR } from "@/src/engine/core/camera";
import { finitePose } from "@/src/engine/core/finite";
import type { Rect } from "@/src/engine/core/projection";
import { cycleMs } from "@/src/engine/core/time";
import {
  COIN_RIM,
  COLUMN,
  COLUMN_BASE_STOPS,
  COLUMN_STOPS,
  coinFigure,
  coinLook,
  coinRim,
  coinTickPaths,
  columnShape,
  FOCUS,
  GLOW_ALPHA,
  GLOW_BREATH,
  GLOW_STOPS,
  liftFilter,
  liftLook,
  liveZoom,
  MARKER_ASPECT,
  MARKER_BOB_DP,
  MARKER_GAP_DP,
  MARKER_PULSE,
  MEDAL,
  medalFade,
  NUMERAL_FONT,
  PIN_INK,
  PLAQUE,
  pinShape,
  plaqueFade,
  RING,
  ringStrokes,
  type Selection,
  ticksReach,
  ticksShown,
  ticksSide,
  underTitle,
} from "@/src/engine/scene/overlay";
import type { Entity, Scene } from "@/src/engine/scene/types";
import { installedBridge } from "../dev/bridge";
import { Overlays } from "../dev/overlays";
import { DoorGlow } from "../kinds/DoorGlow";
import { BuildingEffects } from "../kinds/Effects";
import { EntityView } from "../kinds/EntityView";
import { Halo } from "../kinds/Halo";
import { MapImage as Image } from "../kinds/MapImage";
import { COIN_ART, LAUREL_ART } from "../kinds/marks";
import type { GrowthApi } from "../runtime/useGrowth";
import { Moment } from "./Moment";

const BREATH_MS = cycleMs() / 2;

/** 1 at every multiple of the breath period, which the clock's rest poses are. */
function breath(now: number): number {
  "worklet";
  return 1 + (GLOW_BREATH * (1 - Math.cos((2 * Math.PI * now) / BREATH_MS))) / 2;
}

const hostStyle = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) =>
  ({ position: "absolute", left: x, top: y, width: w, height: h }) as const;

/** 0 at every multiple of the breath period, 1 half way: the swell of what breathes on the clock. */
function swell(now: number): number {
  "worklet";
  return (1 - Math.cos((2 * Math.PI * now) / BREATH_MS)) / 2;
}

/**
 * A ready marker (G8L-53, G8L-57; G8L-74: the braise teardrop of overlay.ts pinShape), MARKER_DP screen dp tall whatever
 * the zoom: scaled by 1 / zoom about its pose's bottom centre (the painted roof's top centre), lifted MARKER_GAP_DP,
 * bobbing MARKER_BOB_DP and swelling MARKER_PULSE on the breath, still under reduced motion (the clock stands). png's
 * drawClaim draws it at rest.
 */
function Marker({
  entity,
  t,
  camera,
}: {
  entity: Entity;
  t: SharedValue<number>;
  camera: SharedValue<Camera> | undefined;
}) {
  const { x, y, w, h } = finitePose(entity, "Overlay");
  const style = useAnimatedStyle(() => {
    const z = liveZoom(camera?.get().zoom);
    const s = swell(t.get());
    return {
      transform: [
        { translateY: -(MARKER_GAP_DP + MARKER_BOB_DP * s) / z },
        { scale: (1 + MARKER_PULSE * s) / z },
      ],
    };
  });
  const pw = h * MARKER_ASPECT;
  const pin = pinShape(pw, h);
  return (
    <Animated.View
      testID={entity.id}
      pointerEvents="none"
      style={[hostStyle({ x, y, w, h }), { transformOrigin: "50% 100%" }, style]}
    >
      <Svg width={pw} height={h} style={{ position: "absolute", left: (w - pw) / 2, top: 0 }}>
        <Path d={pin.rim} fill={rawColors[PIN_INK.rim]} />
        <Path d={pin.body} fill={rawColors[PIN_INK.body]} />
        {pin.marks.map((d) => (
          <Path key={d} d={d} fill={rawColors[PIN_INK.mark]} />
        ))}
      </Svg>
    </Animated.View>
  );
}

/** G8L-81: a mark engraved on a painted disc `d` wide: once in coinLook's `edge`, `dy` of `d` off, then in its `ink`. */
function Engraved({
  d,
  gold,
  children,
}: {
  d: number;
  gold: boolean | undefined;
  children: (colour: string) => ReactNode;
}) {
  const look = coinLook(gold);
  return (
    <>
      <View style={{ position: "absolute", left: 0, top: look.dy * d, width: d, height: d }}>
        {children(rawColors[look.edge])}
      </View>
      <View style={{ position: "absolute", left: 0, top: 0, width: d, height: d }}>
        {children(rawColors[look.ink])}
      </View>
    </>
  );
}

/**
 * G8L-87: one coin `d` wide, the same object on the map and on the roof: the laurel at 10 of 10 (markOf), the
 * painted disc coinLook names (dark iron, gold on the ladder's last painting), the rank's number engraved, and by night the thin light
 * rim (COIN_RIM). Laid at the top left of its parent.
 */
function Coin({
  d,
  mark,
  light,
  tickStyle,
}: {
  d: number;
  mark: NonNullable<Entity["traits"]["mark"]>;
  light: "day" | "night";
  /** The ticks' opacity (Plaque: gone when the coin is drawn too small, ticksShown); absent: always shown. */
  tickStyle?: ComponentProps<typeof Animated.View>["style"];
}) {
  const { gold, top } = mark;
  const look = coinLook(gold);
  const { text, size } = coinFigure(mark, d);
  const ticks = coinTickPaths(mark, d);
  // Android clips an Svg to its size: the outer ticks of a five-rank arc pass the coin's sides
  const side = ticksSide(mark, d);
  // the figures' middle on the disc's: Noto Sans' ascender is 1.069 em, a figure 0.72 em tall on the baseline
  const at = d / 2 + 0.36 * size - 1.069 * size;
  const l = d * MEDAL.laurel;
  return (
    <>
      {top ? (
        <Image
          source={LAUREL_ART}
          contentFit="contain"
          style={{ position: "absolute", left: (d - l) / 2, top: (d - l) / 2, width: l, height: l }}
        />
      ) : null}
      <Image
        source={COIN_ART[look.art]}
        contentFit="contain"
        style={{ position: "absolute", left: 0, top: 0, width: d, height: d }}
      />
      {light === "night" ? (
        <Svg width={d} height={d} style={{ position: "absolute", left: 0, top: 0 }}>
          <Path d={coinRim(d)} fill={rawColors[COIN_RIM.colour]} fillOpacity={COIN_RIM.alpha} />
        </Svg>
      ) : null}
      {mark.of ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: "absolute",
              left: -side,
              top: 0,
              width: d + 2 * side,
              height: ticksReach(d),
            },
            tickStyle,
          ]}
        >
          <Svg
            width={d + 2 * side}
            height={ticksReach(d)}
            viewBox={`${-side} 0 ${d + 2 * side} ${ticksReach(d)}`}
          >
            <Path d={ticks.halo} fill={rawColors.isoInk} fillOpacity={0.7} />
            <Path d={`${ticks.filled} ${ticks.hollow}`} fill={rawColors.gold100} />
          </Svg>
        </Animated.View>
      ) : null}
      <Engraved d={d} gold={gold}>
        {(colour) => (
          <Text
            allowFontScaling={false}
            style={{
              position: "absolute",
              left: -d,
              width: 3 * d,
              top: at,
              fontFamily: NUMERAL_FONT,
              fontSize: size,
              lineHeight: 1.362 * size,
              includeFontPadding: false,
              textAlign: "center",
              color: colour,
            }}
          >
            {text}
          </Text>
        )}
      </Engraved>
    </>
  );
}

/**
 * G8L-74: a rank coin (overlay.ts PLAQUE): its soft drop shadow, then the Coin; still. Its host's opacity follows the
 * zoom (Overlay's coins host). G8L-90: its own fades it out under the folded title's scrim (underTitle), from the
 * camera: a coin there read half drowned in the gradient.
 */
function Plaque({
  entity,
  light,
  camera,
  under,
}: {
  entity: Entity;
  light: "day" | "night";
  camera: SharedValue<Camera> | undefined;
  under: { h: number; scrim: number } | undefined;
}) {
  const { x, y, w, h } = finitePose(entity, "Overlay");
  const style = useAnimatedStyle(() => {
    const c = camera?.get();
    // the map point at the camera's middle is on the area's middle (VillageMap's transform)
    const o =
      c && under
        ? underTitle(liveZoom(c.zoom) * (y + h - c.y) + under.h / 2, under.h, under.scrim)
        : 1;
    return { opacity: o };
  });
  // one animated style a coin, not a tick: the ticks go as a group under ticksShown's size
  const tickStyle = useAnimatedStyle(() => ({
    opacity: ticksShown(liveZoom(camera?.get().zoom) * w) ? 1 : 0,
  }));
  const mark = entity.traits.mark;
  if (!mark) return null;
  const { shadow } = PLAQUE;
  const sid = `s-${entity.id.replace(/\W/g, "_")}`;
  return (
    <Animated.View
      testID={entity.id}
      pointerEvents="none"
      style={[hostStyle({ x, y, w, h }), style]}
    >
      <Svg
        width={w}
        height={w * 2 * shadow.ry}
        style={{ position: "absolute", left: 0, top: h + shadow.dy * w - w * shadow.ry }}
      >
        <Defs>
          <RadialGradient id={sid} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={rawColors.isoInk} stopOpacity={shadow.alpha} />
            <Stop offset="0.55" stopColor={rawColors.isoInk} stopOpacity={shadow.alpha * 0.6} />
            <Stop offset="1" stopColor={rawColors.isoInk} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse
          cx={w / 2}
          cy={w * shadow.ry}
          rx={w * shadow.rx}
          ry={w * shadow.ry}
          fill={`url(#${sid})`}
        />
      </Svg>
      <Coin d={w} mark={mark} light={light} tickStyle={tickStyle} />
    </Animated.View>
  );
}

/**
 * G8L-70: a best building's medal (overlay.ts MEDAL), MEDAL.dp screen dp whatever the zoom, leaving as the coins come
 * (medalFade, switched under reduced motion). G8L-81: on a short stem on its building's roof ridge, scaled by 1 / zoom
 * about the stem's foot. G8L-87: the same Coin as one pinch in, larger, with its rank's number.
 */
function Medal({
  entity,
  camera,
  opening,
  reduced,
  light,
}: {
  entity: Entity;
  camera: SharedValue<Camera> | undefined;
  opening: number;
  reduced: boolean;
  light: "day" | "night";
}) {
  const { x, y, w, h } = finitePose(entity, "Overlay");
  const style = useAnimatedStyle(() => {
    const z = liveZoom(camera?.get().zoom);
    return { opacity: medalFade(z, opening, reduced), transform: [{ scale: 1 / z }] };
  });
  const mark = entity.traits.mark;
  if (!mark) return null;
  return (
    <Animated.View
      testID={entity.id}
      pointerEvents="none"
      style={[hostStyle({ x, y, w, h }), { transformOrigin: "50% 100%" }, style]}
    >
      <View
        style={{
          position: "absolute",
          left: (w - MEDAL.stemW) / 2,
          top: w,
          width: MEDAL.stemW,
          height: h - w,
          backgroundColor: rawColors.isoInk,
        }}
      />
      <Coin d={w} mark={mark} light={light} />
    </Animated.View>
  );
}

/** G8L-70: a ring of light round a ready building's foot (overlay.ts RING), swelling RING.pulse on the breath; G8L-74: in brush strokes (ringStrokes). */
function Ring({
  entity,
  t,
  light,
}: {
  entity: Entity;
  t: SharedValue<number>;
  light: "day" | "night";
}) {
  const { x, y, w, h } = finitePose(entity, "Overlay");
  const style = useAnimatedStyle(() => {
    const s = swell(t.get());
    return { opacity: 1 - 0.25 * s, transform: [{ scale: 1 + RING.pulse * s }] };
  });
  return (
    <Animated.View
      testID={entity.id}
      pointerEvents="none"
      style={[hostStyle({ x, y, w, h }), style]}
    >
      <Svg width={w} height={h}>
        {ringStrokes(w, h).map((s) => (
          <Path
            key={s.d}
            d={s.d}
            fill={rawColors[s.colour]}
            opacity={RING.alpha[light] * s.alpha}
          />
        ))}
      </Svg>
    </Animated.View>
  );
}

/** G8L-57: a light column (overlay.ts columnShape) over a ready building, its opacity breathing a fifth on the clock; png draws it at full. */
function Column({
  entity,
  t,
  light,
}: {
  entity: Entity;
  t: SharedValue<number>;
  light: "day" | "night";
}) {
  const { x, y, w, h } = finitePose(entity, "Overlay");
  const style = useAnimatedStyle(() => ({ opacity: 1 - 0.2 * swell(t.get()) }));
  const shape = columnShape(w, h);
  const g = `c-${entity.id.replace(/\W/g, "_")}`;
  return (
    <Animated.View
      testID={entity.id}
      pointerEvents="none"
      style={[hostStyle({ x, y, w, h }), style]}
    >
      <Svg width={w} height={h}>
        <Defs>
          <RadialGradient id={`${g}-base`} cx="50%" cy="50%" rx="50%" ry="50%">
            {COLUMN_BASE_STOPS.map(([o, a]) => (
              <Stop
                key={o}
                offset={o}
                stopColor={rawColors.isoLueur}
                stopOpacity={Math.min(1, COLUMN.alpha[light] * COLUMN.base.share * a)}
              />
            ))}
          </RadialGradient>
          {COLUMN.layers.map((l, i) => (
            <LinearGradient key={l.half} id={`${g}-${i}`} x1="0" y1="0" x2="0" y2="1">
              {COLUMN_STOPS.map(([o, a]) => (
                <Stop
                  key={o}
                  offset={o}
                  stopColor={rawColors[l.colour]}
                  stopOpacity={COLUMN.alpha[light] * l.share * a}
                />
              ))}
            </LinearGradient>
          ))}
        </Defs>
        {/* G8L-61: the pool at its foot, the shaft over it */}
        <Ellipse
          cx={shape.base.cx}
          cy={shape.base.cy}
          rx={shape.base.rx}
          ry={shape.base.ry}
          fill={`url(#${g}-base)`}
        />
        {shape.layers.map((l, i) => (
          <Path key={l.d} d={l.d} fill={`url(#${g}-${i})`} />
        ))}
        {shape.motes.map((m) => (
          <Circle
            key={`${m.x} ${m.y}`}
            cx={m.x}
            cy={m.y}
            r={m.r}
            fill={rawColors.gold100}
            opacity={m.a}
          />
        ))}
      </Svg>
    </Animated.View>
  );
}

/** A warm ellipse at `pose` with the glow's profile (overlay.ts glowAlpha), breathing on the clock. */
function Glow({
  id,
  pose,
  t,
  light,
}: {
  id: string;
  pose: Rect;
  t: SharedValue<number>;
  light: "day" | "night";
}) {
  const { x, y, w, h } = pose;
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: breath(t.get()) }],
  }));
  const c = rawColors.isoLueur;
  // The id is unique on the map, so two glows never share a gradient id in one DOM.
  const g = `g-${id.replace(/\W/g, "_")}`;
  return (
    <Animated.View testID={id} pointerEvents="none" style={[hostStyle({ x, y, w, h }), style]}>
      <Svg width={w} height={h}>
        <Defs>
          <RadialGradient id={g} cx="50%" cy="50%" rx="50%" ry="50%">
            {GLOW_STOPS.map(([o, a]) => (
              <Stop key={o} offset={o} stopColor={c} stopOpacity={GLOW_ALPHA[light] * a} />
            ))}
          </RadialGradient>
        </Defs>
        <Ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} fill={`url(#${g})`} />
      </Svg>
    </Animated.View>
  );
}

/**
 * G8L-61: while a panel is open, the whole map in shade (overlay.ts FOCUS): a saturation blend of black at FOCUS.desat,
 * then isoInk at FOCUS.dim. Mounted by VillageMap as the camera's own children, between the cloud shadows and the
 * overlay layer: a blend mode mixes with its parent's earlier children, so inside a layer it would see nothing. Its
 * box is the scene's grown by its own size each way, so a pan never shows its edge. Still, so reduced motion is the same.
 */
export function Focus({ bounds, light }: { bounds: Rect; light: "day" | "night" }) {
  const box = hostStyle({
    x: bounds.x - bounds.w,
    y: bounds.y - bounds.h,
    w: bounds.w * 3,
    h: bounds.h * 3,
  });
  return (
    <>
      <View
        testID="selected/desaturate"
        pointerEvents="none"
        style={[
          box,
          { backgroundColor: rawColors.black, mixBlendMode: "saturation", opacity: FOCUS.desat },
        ]}
      />
      <View
        testID="selected/dim"
        pointerEvents="none"
        style={[box, { backgroundColor: rawColors.isoInk, opacity: FOCUS.dim[light] }]}
      />
    </>
  );
}

/**
 * G8L-61: the selected building drawn again over the focus: its painted parts in a host that pops (`pop`) and carries
 * liftFilter (brightness and the warm rim), then its effects and door light unfiltered over them, as png's lift. It
 * stands over its neighbours, even one in front of it: they are in shade, it is not.
 */
function Lifted({
  entity,
  light,
  pop,
}: {
  entity: Entity;
  light: "day" | "night";
  pop: ReturnType<typeof useAnimatedStyle>;
}) {
  return (
    <>
      {/* G8L-70: its own colours by night too: the day painting under lamplight (liftLook), not the violet night one */}
      <EntityView
        entity={{ ...entity, id: `selected/${entity.id}` }}
        light={liftLook(light).art}
        hidden={false}
        pop={{ style: pop, filter: liftFilter((c) => rawColors[c], light) }}
      >
        {/* children (none) keep the host a lone image would skip: the filter and pop live on it */}
        {null}
      </EntityView>
      {/* G8L-74: its flames and smoke pop with the painting, about the same foot, or a chimney's painted fire bowl
          rose away from its flame through the pop */}
      <Animated.View
        pointerEvents="none"
        style={[hostStyle(finitePose(entity, "Lifted")), { transformOrigin: "50% 100%" }, pop]}
      >
        <BuildingEffects entity={entity} light={light} />
        <DoorGlow entity={entity} />
      </Animated.View>
    </>
  );
}

/**
 * G8L-53: the ready glows, mounted after the ambiance so every object stands over them: the light hugs the building
 * (its rim and its pool on the ground) instead of fogging the air above it. The first four ready buildings breathe.
 * Quiet: no ready glow. G8L-64: the light columns (each building hides its own, the shaft shows above its roofline)
 * and the rings are mounted here too.
 */
export function Glows({
  scene,
  t,
  light = "day",
  quietUntil = null,
}: {
  scene: Scene;
  t: SharedValue<number>;
  light?: "day" | "night";
  quietUntil?: number | null;
}) {
  return (
    <>
      {scene.layers.overlay.map((e) => {
        const visual = e.slot[0]?.visual;
        if (visual === "column") return <Column key={e.id} entity={e} t={t} light={light} />;
        if (visual === "ring") return <Ring key={e.id} entity={e} t={t} light={light} />;
        return visual === "glow" && quietUntil === null ? (
          <Glow key={e.id} id={e.id} pose={finitePose(e, "Overlay")} t={t} light={light} />
        ) : null;
      })}
    </>
  );
}

/** The selection's halo and lifted building (G8L-61, over the Focus VillageMap mounts under this layer), the rank coins (G8L-74), the claim overlay's markers (its glows, columns and rings are `Glows`, under the objects), then the atelier's debug drawings when a bridge names any. */
export function Overlay({
  scene,
  t,
  light = "day",
  camera,
  moment = null,
  selection = null,
  pop,
  reduced = false,
  opening = OPENING_FLOOR,
  under,
}: {
  scene: Scene;
  t: SharedValue<number>;
  light?: "day" | "night";
  /** The live camera: a marker keeps its screen size through a pinch; absent, zoom 1. */
  camera?: SharedValue<Camera>;
  moment?: GrowthApi["moment"];
  selection?: Selection | null;
  /** G8L-53: the selection's pop, on the lifted building's host. */
  pop?: ReturnType<typeof useAnimatedStyle>;
  /** Reduced motion: the medals and the rank coins switch, never half faded. */
  reduced?: boolean;
  /** G8L-81: the level's opening zoom, which the coins' and medals' fade is relative to; absent, the farthest opening. */
  opening?: number;
  /** G8L-90: the map area's height and the folded title's scrim at its foot (screen dp): the coins fade out under it. */
  under?: { h: number; scrim: number };
}) {
  const names = installedBridge()?.overlays ?? [];
  const chosen = selection && scene.layers.objects.find((o) => o.id === selection.id);
  // G8L-64 pass 2: every rank coin in one host whose opacity follows the zoom, so a pinch costs one animated style
  const fade = useAnimatedStyle(() => ({
    opacity: plaqueFade(liveZoom(camera?.get().zoom), opening, reduced),
  }));
  const plaques = scene.layers.overlay.filter((e) => e.slot[0]?.visual === "plaque");
  return (
    <>
      {selection ? <Halo key="halo" sel={selection} light={light} /> : null}
      {chosen && pop ? <Lifted key="lifted" entity={chosen} light={light} pop={pop} /> : null}
      {/* G8L-74: no coin while a panel is open, as no medal: the panel says the rank */}
      {plaques.length > 0 && !selection ? (
        <Animated.View
          testID="overlay/plaques"
          pointerEvents="none"
          style={[{ position: "absolute", left: 0, top: 0 }, fade]}
        >
          {plaques.map((e) => (
            <Plaque key={e.id} entity={e} light={light} camera={camera} under={under} />
          ))}
        </Animated.View>
      ) : null}
      {scene.layers.overlay.map((e) => {
        const visual = e.slot[0]?.visual;
        if (visual === "glow" || visual === "column" || visual === "plaque" || visual === "ring")
          return null;
        if (visual === "hammer") return <Marker key={e.id} entity={e} t={t} camera={camera} />;
        // G8L-70: no medal while a panel is open: the lifted building and its panel speak then
        if (visual === "medal")
          return selection ? null : (
            <Medal
              key={e.id}
              entity={e}
              camera={camera}
              opening={opening}
              reduced={reduced}
              light={light}
            />
          );
        throw new Error(`unknown overlay visual: ${visual}`);
      })}
      {moment?.draws
        .filter((d) => d.kind === "stage")
        .map((d) => (
          <Moment key={d.entity.id} id={d.entity.id} corners={d.corners} t={moment.t} />
        ))}
      {names.length > 0 ? <Overlays scene={scene} names={names} /> : null}
    </>
  );
}
