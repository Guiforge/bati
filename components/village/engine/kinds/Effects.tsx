import { useContext } from "react";
import { PixelRatio, StyleSheet, View } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import {
  burstDiscs,
  FLAME_LIFT,
  fieldDiscs,
  flameCell,
  greatFlame,
  isTongue,
  LIGHT_LOOKS,
  type LightKind,
  lightAlpha,
  lightKindOf,
  type ParticleLook,
  paintedPeak,
  particleAt,
  particleLookOf,
  particleSlots,
  partMoves,
  postBox,
  RIG_K,
  type RigLoop,
  rigBurst,
  rigCell,
  rigLoopOf,
  rigPose,
  rigShadow,
  SHEET_CELLS,
  seedOf,
} from "@/src/engine/effects/motion";
import { decodeSize } from "@/src/engine/scene/decode";
import type { EffectCandidate, Entity } from "@/src/engine/scene/types";
import * as content from "../content";
import { openDecodeCap, type Painting, RestLevelContext, uriOf } from "./art";
import { disc } from "./disc";
import { DoorsContext } from "./doors";
import { MapImage as Image } from "./MapImage";

type Pose = Entity["pose"];

/** Every light of one kind on the building: plain glows in one host whose opacity breathes, flickers or pulses on the clock. */
function LightGroup({
  c,
  kind,
  pose,
  t,
}: {
  c: EffectCandidate;
  kind: LightKind;
  pose: Pose;
  t: SharedValue<number>;
}) {
  const seed = seedOf(c.id);
  const style = useAnimatedStyle(() => ({ opacity: lightAlpha(kind, t.get(), seed) }));
  return (
    <Animated.View testID={c.id} pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <LightDiscs c={c} kind={kind} pose={pose} />
    </Animated.View>
  );
}

/** A building light: windows hold still, every other kind on the clock (two components, a hook is never conditional). */
function Light(p: { c: EffectCandidate; kind: LightKind; pose: Pose; t: SharedValue<number> }) {
  return p.kind === "window" ? <StillLights c={p.c} pose={p.pose} /> : <LightGroup {...p} />;
}

/** Windows hold still (their breathing was a 2.5 dp disc swinging 0.86 to 1, invisible on a phone): no animated host, no node on the clock. */
function StillLights({ c, pose }: { c: EffectCandidate; pose: Pose }) {
  return (
    <View
      testID={c.id}
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { opacity: lightAlpha("window", 0, seedOf(c.id)) }]}
    >
      <LightDiscs c={c} kind="window" pose={pose} />
    </View>
  );
}

function LightDiscs({ c, kind, pose }: { c: EffectCandidate; kind: LightKind; pose: Pose }) {
  const look = LIGHT_LOOKS[kind];
  return (
    <>
      {(c.points ?? [c.at]).map((p, i) => (
        <View
          // biome-ignore lint/suspicious/noArrayIndexKey: a group's points are fixed for the candidate, in content order
          key={i}
          testID={`${c.id}/${i}`}
          style={[
            disc(look, look.size, true),
            {
              left: p[0] - pose.x - look.size / 2,
              top: p[1] - pose.y - look.size / 2 - (look.len ?? 0),
            },
          ]}
        />
      ))}
    </>
  );
}

/** An effect sheet's painting in this light (`fx.smoke.wood`...), undefined when content has none. */
function sheetArt(id: string, light: "day" | "night"): Painting | undefined {
  const sheet = (content.art.effectSheets as Record<string, Record<string, unknown> | undefined>)[
    id
  ];
  return sheet?.[light] as Painting | undefined;
}

/** An effect painting's source at the decode size the other hosts use: without width and height expo-image decodes at view size, past what the zoom level needs. */
function sourceOf(art: Painting, layout: { w: number; h: number }, level: number) {
  const size = decodeSize(
    layout,
    art,
    PixelRatio.get(),
    openDecodeCap(),
    content.mapMeta.zoom.decode[level] ?? 1,
  );
  return { uri: uriOf(art.src), width: size.w, height: size.h };
}

/** One painted cell of a 4 x 2 sheet in a square of `size` dp: a clip and the whole sheet behind it, still. */
function Cell({
  art,
  cell,
  size,
  left,
  top,
  opacity,
  id,
}: {
  art: Painting;
  cell: number;
  size: number;
  left: number;
  top: number;
  opacity: number;
  id: string;
}) {
  const level = useContext(RestLevelContext);
  return (
    <View
      testID={id}
      style={{
        position: "absolute",
        left,
        top,
        width: size,
        height: size,
        overflow: "hidden",
        opacity,
      }}
    >
      <Image
        source={sourceOf(art, { w: size * SHEET_CELLS.columns, h: size * SHEET_CELLS.rows }, level)}
        contentFit="contain"
        transition={0}
        style={{
          position: "absolute",
          left: -(cell % SHEET_CELLS.columns) * size,
          top: -Math.floor(cell / SHEET_CELLS.columns) * size,
          width: size * SHEET_CELLS.columns,
          height: size * SHEET_CELLS.rows,
        }}
      />
    </View>
  );
}

/** A painted flame (G8L-19c): one host, the sheet sliding cell to cell behind a still clip, standing on its point; a
 * standing torch also has its post, a still painting under it. */
function Flame({
  c,
  art,
  size,
  pole,
  post,
  pose,
  t,
}: {
  c: EffectCandidate;
  art: Painting;
  size: number;
  pole: number | undefined;
  post: Painting | undefined;
  pose: Pose;
  t: SharedValue<number>;
}) {
  const level = useContext(RestLevelContext);
  const seed = seedOf(c.id);
  const style = useAnimatedStyle(() => {
    const f = flameCell(t.get(), seed);
    return {
      transform: [
        { translateX: -(f % SHEET_CELLS.columns) * size },
        { translateY: -Math.floor(f / SHEET_CELLS.columns) * size },
      ],
    };
  });
  const [x, y] = [c.at[0] - pose.x, c.at[1] - pose.y - FLAME_LIFT * size];
  const box = postBox(pole ?? 0);
  return (
    <>
      {post ? (
        <Image
          testID={`${c.id}/post`}
          source={sourceOf(post, box, level)}
          contentFit="contain"
          transition={0}
          style={{
            position: "absolute",
            left: x + box.x,
            top: y + FLAME_LIFT * size + box.y,
            width: box.w,
            height: box.h,
          }}
        />
      ) : null}
      <View
        testID={c.id}
        pointerEvents="none"
        style={{
          position: "absolute",
          left: x - size / 2,
          top: y - size / 2,
          width: size,
          height: size,
          overflow: "hidden",
        }}
      >
        <Animated.View
          style={[
            {
              position: "absolute",
              width: size * SHEET_CELLS.columns,
              height: size * SHEET_CELLS.rows,
            },
            style,
          ]}
        >
          <Image
            source={sourceOf(
              art,
              { w: size * SHEET_CELLS.columns, h: size * SHEET_CELLS.rows },
              level,
            )}
            contentFit="contain"
            transition={0}
            style={{ width: size * SHEET_CELLS.columns, height: size * SHEET_CELLS.rows }}
          />
        </Animated.View>
      </View>
    </>
  );
}

/** A great fire's own painted flame (the body or the tip of the mythic campfire's): its whole painting in a square
 * standing on its point, one host stretched, narrowed and leaned about the point on the clock (greatFlame). */
function GreatFlame({
  c,
  art,
  size,
  tip,
  pose,
  t,
}: {
  c: EffectCandidate;
  art: Painting;
  size: number;
  tip: boolean;
  pose: Pose;
  t: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const now = t.get();
    return {
      transform: [
        { scaleX: greatFlame(now, tip, "sx") },
        { scaleY: greatFlame(now, tip, "sy") },
        { skewX: `${greatFlame(now, tip, "skew")}deg` },
      ],
    };
  });
  // a host of no size at the foot: it scales and leans about the foot itself
  return (
    <Animated.View
      testID={c.id}
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          left: c.at[0] - pose.x,
          top: c.at[1] - pose.y,
          width: 0,
          height: 0,
        },
        style,
      ]}
    >
      <View
        style={{ position: "absolute", left: -size / 2, top: -size, width: size, height: size }}
      >
        <PartImage art={art} size={size} />
      </View>
    </Animated.View>
  );
}

/** One layer of a particle field: still discs in one host the clock moves, grows and fades as a cluster (G8L-19). */
function Layer({
  c,
  look,
  particle,
  size,
  slot,
  pose,
  t,
  art,
  peak,
}: {
  c: EffectCandidate;
  look: ParticleLook;
  particle: string;
  size: number;
  slot: { n: number; count: number; seed: number };
  pose: Pose;
  t: SharedValue<number>;
  /** Painted cells instead of soft discs, `peak` their opacity against the look's (G8L-19c). */
  art?: Painting | undefined;
  peak: number;
}) {
  const { n, count, seed } = slot;
  const style = useAnimatedStyle(() => {
    const now = t.get();
    return {
      opacity: Math.min(1, peak * particleAt(look, particle, now, n, count, seed, "alpha")),
      transform: [
        { translateX: particleAt(look, particle, now, n, count, seed, "dx") },
        { translateY: particleAt(look, particle, now, n, count, seed, "dy") },
        { scale: particleAt(look, particle, now, n, count, seed, "scale") },
      ],
    };
  });
  // a host of no size at the point: it scales about the point itself
  return (
    <Animated.View
      testID={c.id}
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          left: c.at[0] - pose.x,
          top: c.at[1] - pose.y,
          width: 0,
          height: 0,
        },
        style,
      ]}
    >
      {fieldDiscs(particle, look, size, c.count ?? 1, c.id).map((d, k) =>
        art ? (
          <Cell
            // biome-ignore lint/suspicious/noArrayIndexKey: a layer's cells are fixed for the candidate
            key={k}
            id={`${c.id}/${k}`}
            art={art}
            cell={d.cell}
            size={d.size}
            left={d.dx - d.size / 2}
            top={d.dy - d.size / 2}
            opacity={d.alpha}
          />
        ) : (
          <View
            // biome-ignore lint/suspicious/noArrayIndexKey: a layer's discs are fixed for the candidate
            key={k}
            testID={`${c.id}/${k}`}
            style={[
              disc(look, d.size),
              // a streak (len) stands centred on its point, as png's capsule
              {
                left: d.dx - d.size / 2,
                top: d.dy - (d.size + (look.len ?? 0)) / 2,
                opacity: d.alpha,
              },
            ]}
          />
        ),
      )}
    </Animated.View>
  );
}

type RigPreset = Extract<NonNullable<Parameters<typeof particleLookOf>[0]>, { kind: "rig" }>;

/** One painted part of a rig: its square, centred on its joint, at `at` figure px from the feet. */
function partBox(part: RigPreset["parts"][number]) {
  const size = part.px * RIG_K;
  return {
    position: "absolute",
    left: part.at[0] * RIG_K - size / 2,
    top: part.at[1] * RIG_K - size / 2,
    width: size,
    height: size,
  } as const;
}

function PartImage({ art, size }: { art: Painting; size: number }) {
  const level = useContext(RestLevelContext);
  return (
    <Image
      source={sourceOf(art, { w: size, h: size }, level)}
      contentFit="contain"
      transition={0}
      style={StyleSheet.absoluteFill}
    />
  );
}

/** A moving part: one host slid and turned about its centre (the joint) on the clock, carried by the parts it hangs on,
 */
function MovingPart({
  id,
  parts,
  k,
  art,
  seed,
  t,
}: {
  id: string;
  parts: RigPreset["parts"];
  k: number;
  art: Painting;
  seed: number;
  t: SharedValue<number>;
}) {
  const part = parts[k];
  const style = useAnimatedStyle(() => {
    const now = t.get();
    return {
      transform: [
        { translateX: rigPose(parts, k, now, seed, 0) * RIG_K },
        { translateY: rigPose(parts, k, now, seed, 1) * RIG_K },
        { rotate: `${rigPose(parts, k, now, seed, 2)}deg` },
      ],
    };
  });
  if (!part) return null;
  return (
    <Animated.View testID={id} pointerEvents="none" style={[partBox(part), style]}>
      <PartImage art={art} size={part.px * RIG_K} />
    </Animated.View>
  );
}

/** A part painted as a row of square poses: a still clip, and the row behind it slid to the pose of the clock. */
function PosesPart({
  id,
  part,
  poses,
  art,
  seed,
  t,
}: {
  id: string;
  part: RigPreset["parts"][number];
  poses: number;
  art: Painting;
  seed: number;
  t: SharedValue<number>;
}) {
  const level = useContext(RestLevelContext);
  const size = part.px * RIG_K;
  const { motion } = part;
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: -rigCell(motion, t.get(), seed) * size }],
  }));
  return (
    <View pointerEvents="none" style={[partBox(part), { overflow: "hidden" }]}>
      <Animated.View testID={id} style={[{ width: size * poses, height: size }, style]}>
        <Image
          source={sourceOf(art, { w: size * poses, h: size }, level)}
          contentFit="contain"
          transition={0}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

/** A blow's sparks and flash: still discs in one host that grows and fades from the impact. */
function Burst({
  id,
  at,
  loop,
  seed,
  t,
}: {
  id: string;
  at: readonly [number, number];
  loop: RigLoop;
  seed: number;
  t: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const now = t.get();
    return {
      opacity: rigBurst(loop, now, seed, "alpha"),
      transform: [{ scale: rigBurst(loop, now, seed, "scale") }],
    };
  });
  return (
    <Animated.View
      testID={id}
      pointerEvents="none"
      style={[
        { position: "absolute", left: at[0] * RIG_K, top: at[1] * RIG_K, width: 0, height: 0 },
        style,
      ]}
    >
      {burstDiscs(id).map((d, k) => (
        <View
          // biome-ignore lint/suspicious/noArrayIndexKey: a burst's discs are fixed for the rig
          key={k}
          style={[
            disc(d.look, d.look.size),
            { left: d.dx - d.look.size / 2, top: d.dy - (d.look.size + (d.look.len ?? 0)) / 2 },
          ]}
        />
      ))}
    </Animated.View>
  );
}

/** A villager at work (G8L-25): painted parts in preset order (earlier under later), standing on the effect's point. */
function Rig({
  c,
  preset,
  light,
  pose,
  t,
}: {
  c: EffectCandidate;
  preset: RigPreset;
  light: "day" | "night";
  pose: Pose;
  t: SharedValue<number>;
}) {
  const seed = seedOf(c.id);
  const scale = preset.scale ?? 1;
  const shadow = rigShadow(preset.parts);
  return (
    <View
      testID={c.id}
      pointerEvents="none"
      style={{
        position: "absolute",
        left: c.at[0] - pose.x,
        top: c.at[1] - pose.y,
        width: 0,
        height: 0,
        // drawn at the preset's scale (G8L-36: a resident's height), about the feet: the box is 0 wide, its centre the point
        transform: [{ scaleX: (preset.flip ? -1 : 1) * scale }, { scaleY: scale }],
      }}
    >
      <View
        testID={`${c.id}/shadow`}
        style={[disc(shadow, shadow.size), { left: -shadow.size / 2, top: -shadow.size / 2 }]}
      />
      {preset.parts.map((part, k) => {
        const art = sheetArt(part.art, light);
        if (!art) return null;
        const id = `${c.id}/${k}`;
        const poses = Math.round(art.w / art.h);
        if (poses > 1)
          return (
            <PosesPart key={id} id={id} part={part} poses={poses} art={art} seed={seed} t={t} />
          );
        return partMoves(preset.parts, k) ? (
          <MovingPart key={id} id={id} parts={preset.parts} k={k} art={art} seed={seed} t={t} />
        ) : (
          <View key={id} testID={id} style={partBox(part)}>
            <PartImage art={art} size={part.px * RIG_K} />
          </View>
        );
      })}
      {preset.burst ? (
        <Burst
          id={`${c.id}/burst`}
          at={preset.burst}
          loop={rigLoopOf(preset.parts)}
          seed={seed}
          t={t}
        />
      ) : null}
    </View>
  );
}

const nightLight = (preset: Parameters<typeof lightKindOf>[0], light: "day" | "night") =>
  light === "night" ? lightKindOf(preset) : null;

type ParticlesPreset = Extract<
  NonNullable<Parameters<typeof particleLookOf>[0]>,
  { kind: "particles" }
>;

/** A painted flame's host (a torch's cell flip-book, a great fire's swaying painting), or null for any other field. */
function paintedFlame(
  c: EffectCandidate,
  preset: ParticlesPreset,
  art: Painting,
  light: "day" | "night",
  pose: Pose,
  t: SharedValue<number>,
) {
  if (isTongue(preset.particle))
    return (
      <GreatFlame
        key={c.id}
        c={c}
        art={art}
        size={preset.size}
        tip={preset.particle === "tongueTip"}
        pose={pose}
        t={t}
      />
    );
  if (preset.particle !== "flame") return null;
  return (
    <Flame
      key={c.id}
      c={c}
      art={art}
      size={preset.size}
      pole={preset.pole}
      post={c.post ? sheetArt(c.post, light) : undefined}
      pose={pose}
      t={t}
    />
  );
}

/**
 * A building's seated effects (G8L-19), drawn as png's `discsAt` draws them: its night lights, one host per light kind,
 * and its particle fields, two layer hosts each. The clock rests under reduced motion, so they hold their rest pose: lit, never empty.
 */
export function BuildingEffects({ entity, light }: { entity: Entity; light: "day" | "night" }) {
  const doors = useContext(DoorsContext);
  const on = (entity.traits.effects ?? []).filter((c) => doors?.effects.has(c.id));
  if (!doors || on.length === 0) return null;
  const presets = content.effectsConfig() as Record<
    string,
    Parameters<typeof particleLookOf>[0] | undefined
  >;
  const slots = particleSlots(on);
  return on.map((c) => {
    const preset = presets[c.use];
    if (preset?.kind === "rig")
      return <Rig key={c.id} c={c} preset={preset} light={light} pose={entity.pose} t={doors.t} />;
    // a light is a night's: by day its disc floated on a plinth with nothing lit
    const glow = nightLight(preset, light);
    if (glow) return <Light key={c.id} c={c} kind={glow} pose={entity.pose} t={doors.t} />;
    const look = particleLookOf(preset, light);
    const slot = slots.get(c.id);
    if (!look || !slot || preset?.kind !== "particles") return null;
    const art = preset.art ? sheetArt(preset.art, light) : undefined;
    const flame = art && paintedFlame(c, preset, art, light, entity.pose, doors.t);
    if (flame) return flame;
    return (
      <Layer
        key={c.id}
        c={c}
        look={look}
        particle={preset.particle}
        size={preset.size * (art ? 1 : (look.core ?? 1))}
        art={art}
        peak={paintedPeak(preset.particle, preset.art, look, light)}
        slot={slot}
        pose={entity.pose}
        t={doors.t}
      />
    );
  });
}
