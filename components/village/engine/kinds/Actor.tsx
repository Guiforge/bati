import {
  type ComponentProps,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { PixelRatio, View } from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { sheetOf, standsStill, WALK, walkCell } from "@/src/engine/behaviour/gait";
import {
  type Gesture,
  gestureOf,
  gestureRotate,
  gestureScale,
  gestureY,
} from "@/src/engine/behaviour/gestures";
import { frameAt, stillFrame } from "@/src/engine/behaviour/life";
import type { WaveActor, WaveSegment } from "@/src/engine/behaviour/plan";
import {
  activeSegment,
  coordAt,
  faceOf,
  sideAt,
  TURN_MS,
  veilAlpha,
  walkerSide,
} from "@/src/engine/behaviour/plan";
import { daySeed } from "@/src/engine/core/rng";
import { breathScale, tugLean } from "@/src/engine/effects/motion";
import {
  figureScale,
  footShadow,
  NIGHT_FIGURE_BRIGHTNESS,
  nightFigure,
} from "@/src/engine/scene/art";
import { decodeSize } from "@/src/engine/scene/decode";
import { artPose } from "@/src/engine/scene/poses";
import type { Entity } from "@/src/engine/scene/types";
import { reportError } from "@/src/reportError";
import * as content from "../content";
import { useLoadReport } from "../dev/loads";
import { atClock } from "../runtime/useClock";
import {
  type Facing,
  probeOn,
  ReducedMotionContext,
  releaseActor,
  useFacing,
  villageRuntime,
} from "../runtime/villageRuntime";
import {
  actorFrameOf,
  anchorOf,
  drawsWalk,
  openDecodeCap,
  paintingOf,
  RestLevelContext,
  uriOf,
} from "./art";
import { DoorsContext } from "./doors";
import { ContactShadow, EntityView } from "./EntityView";
import type { EntityViewProps } from "./index";
import { MapImage as Image } from "./MapImage";

const AnimatedImage = Animated.createAnimatedComponent(Image);

/** An inhabitant: its slot parts like every kind. Turned by a tap through a mirror wrapper that exists only while it has a facing. */
export function Actor(props: EntityViewProps) {
  const tug = tugOf(props);
  return tug < 0 ? <Breathing {...props} /> : <Tugging {...props} under={tug} />;
}

type Pop = ComponentProps<typeof EntityView>["pop"];

function Breathing(props: EntityViewProps) {
  const mirror = props.entity.traits.mirror ? -1 : 1;
  const pop = useBreath(props.entity.id, props.entity.kind === "inhabitant", mirror);
  return <Facable {...props} pop={pop} />;
}

function Facable(props: EntityViewProps & { pop: Pop }) {
  const facing = useFacing(props.entity.id);
  return facing ? <Turned {...props} facing={facing} /> : <EntityView {...props} />;
}

/** How far under its feet the box of a pose that plays a tug of war ends, dp (inhabitants.json `motion`); -1 for any other figure. */
function tugOf({ entity, light }: EntityViewProps): number {
  if (entity.kind !== "inhabitant") return -1;
  const visual = entity.slot.find((s) => s.part === "body")?.visual ?? "";
  const { poses } = content.inhabitantsConfig() as {
    poses: readonly { id: string; motion?: string }[];
  };
  if (!poses.some((p) => p.motion === "tug" && p.id === visual.split(".")[1])) return -1;
  const h = paintingOf(entity, visual, light)?.h;
  const anchor = anchorOf(visual);
  return h && anchor ? entity.pose.h * (1 - anchor[1] / h) : 0;
}

/** The cook and Tiggy pull on the sausages: the painting leans about its feet on the map's clock, still under reduced motion. */
function Tugging({ under, ...props }: EntityViewProps & { under: number }) {
  const doors = useContext(DoorsContext);
  const reducedMotion = useContext(ReducedMotionContext);
  const mirror = props.entity.traits.mirror ? -1 : 1;
  const style = useAnimatedStyle(() => {
    const lean = doors && !reducedMotion ? tugLean(doors.t.get()) : 0;
    return {
      transform: [
        { scaleX: mirror },
        // the host pivots on its box's bottom edge, `under` dp below the feet: this shift keeps the feet still
        { translateX: Math.tan((lean * Math.PI) / 180) * under },
        { skewX: `${lean}deg` },
      ],
    };
  });
  return <Facable {...props} pop={{ style }} />;
}

/** A still inhabitant breathes: its host swells about the feet on the map's clock (no timer of its own), still under reduced motion; `undefined` for any other kind. `mirror` -1 turns it about its box's centre for good (traits.mirror: the box is already flipped across the feet). */
function useBreath(id: string, on: boolean, mirror: number): Pop {
  const doors = useContext(DoorsContext);
  const reducedMotion = useContext(ReducedMotionContext);
  const phase = daySeed(id) / 10000;
  const style = useAnimatedStyle(() => ({
    transform: [
      { scaleX: mirror },
      { scaleY: doors && !reducedMotion ? breathScale(doors.t.get(), phase) : 1 },
    ],
  }));
  return on ? { style } : undefined;
}

function Turned({ facing, pop, ...props }: EntityViewProps & { facing: Facing; pop: Pop }) {
  const turn = useSharedValue(1);
  const reducedMotion = useContext(ReducedMotionContext);
  // the tap names a side on screen, the host's own mirror sits under this turn
  const sens = facing.sens * (props.entity.traits.mirror ? -1 : 1);
  useEffect(() => {
    turn.set(reducedMotion ? sens : withTiming(sens, { duration: TURN_MS }));
  }, [sens, turn, reducedMotion]);
  const { pose } = props.entity;
  const fx = pose.x + pose.w / 2;
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: fx }, { scaleX: turn.get() }, { translateX: -fx }],
  }));
  return (
    <Animated.View
      testID={`${props.entity.id}/turn`}
      pointerEvents="none"
      style={[{ position: "absolute", left: 0, top: 0, width: 0, height: 0 }, style]}
    >
      <EntityView {...props} pop={pop} />
    </Animated.View>
  );
}

// shortcut: SPEC Rendering rules want the shadow box in the WavePlan; WaveActor (behaviour/plan.ts) is outside R-24's writes, so a plan actor's shadow is footShadow at render, the function composeScene uses for inhabitants; move it to the plan when plan.ts is next touched.
function Shadow({
  id,
  pose,
  light,
}: {
  id: string;
  pose: { x: number; y: number; w: number };
  light: "day" | "night";
}) {
  return <ContactShadow id={id} box={footShadow([0, 0], pose.w)} pose={pose} light={light} />;
}

/** The painting of an actor's current sheet, its pose (one frame, anchored at the foot) and the layout of the whole sheet from the pose's top-left. */
function figureOf(actor: WaveActor, sheet: string, light: "day" | "night", level: number) {
  const visual = `${actor.configId}${sheet}`;
  const art = actorFrameOf(visual, light);
  const [fw, fh] = art?.frame ?? [art?.w ?? 0, art?.h ?? 0];
  const layer = art && { ...art, w: fw, h: fh, key: "" };
  const pose =
    art?.anchor && layer
      ? artPose(
          { anchor: [art.anchor[0], art.anchor[1]], day: layer, night: layer },
          [0, 0],
          light,
          figureScale(actor.kind) * (art.scale ?? 1),
        )
      : undefined;
  // a multi-frame sheet is laid out by columns x rows from the host's top-left; the host clips to the first frame
  const box = pose && { w: pose.w * (art?.columns ?? 1), h: pose.h * (art?.rows ?? 1) };
  const size =
    box &&
    art &&
    decodeSize(
      box,
      art,
      PixelRatio.get(),
      openDecodeCap(),
      content.mapMeta.zoom.decode[level] ?? 1,
    );
  return { art, pose, box, size };
}

/** The turn holds until `until`, and a walk that began since the tap ends it too. */
function turnHeld(
  segments: readonly WaveSegment[],
  startMs: number,
  now: number,
  at: number,
  until: number,
): boolean {
  "worklet";
  if (now >= until) return false;
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if (s && s.state === "walk" && startMs + s.t0 > at && startMs + s.t0 <= now) return false;
  }
  return true;
}

/** Releases the actor's facing when its hold is over, and when it unmounts: at `until` on the clock, since the walk that
 * ends the hold draws the same sheet as the rest before it and so renders nothing by itself. */
// shortcut: without `end` (the clock stands still), or past the clock's life, it is checked only when PlanActor renders; arm again on a touch if a profile shows an idle Mirror.
function useReleaseWhen(
  id: string,
  over: boolean,
  until: number | undefined,
  t: SharedValue<number>,
  end: SharedValue<number> | undefined,
) {
  useEffect(() => {
    if (over) releaseActor(id);
  }, [over, id]);
  useEffect(() => {
    if (!end || until === undefined || t.get() >= end.get() || until > end.get()) return;
    return atClock(t, end, until, () => releaseActor(id));
  }, [id, until, t, end]);
  useEffect(() => () => releaseActor(id), [id]);
}

/** The hold has ended at the start of the drawn segment `seg`. */
function holdOver(segments: readonly WaveSegment[], seg: number, startMs: number, f?: Facing) {
  const s = segments[seg];
  return (
    f !== undefined &&
    s !== undefined &&
    !turnHeld(segments, startMs, startMs + s.t0, f.at, f.until)
  );
}

/** A step's lift (0), lean (1) or scale (2) at `local`; at rest outside a walk segment. */
function stepOf(
  gesture: Gesture | null,
  act: WaveSegment | undefined,
  local: number,
  axis: 0 | 1 | 2,
): number {
  "worklet";
  if (!gesture || act?.state !== "walk") return axis === 2 ? 1 : 0;
  if (axis === 0) return gestureY(gesture, act, local);
  return axis === 1 ? gestureRotate(gesture, act, local) : gestureScale(gesture, act, local);
}

/** The host's night darkening, off under the `nofilter` probe. */
const nightFilter = (kind: Entity, light: "day" | "night") =>
  !probeOn("nofilter") && nightFigure(kind, light)
    ? { filter: `brightness(${NIGHT_FIGURE_BRIGHTNESS})` }
    : {};

/** An animal's sheet, slid under its clip to the frame its step names (frameAt) on the clock: the image is the one host, moved by transform. */
function SheetImage({
  steps,
  startMs,
  t,
  fps,
  frameW,
  style,
  ...props
}: ComponentProps<typeof Image> & {
  steps: WaveActor["steps"];
  startMs: number;
  t: SharedValue<number>;
  fps: number;
  frameW: number;
}) {
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: -frameAt(steps, t.get() - startMs, fps) * frameW }],
  }));
  return <AnimatedImage {...props} style={[style, slide]} />;
}

/** A sheet that holds one frame all wave (a sitting cat, a still guardian): the same slide as a plain style, so no
 * worklet maps a constant every frame. */
function HeldSheet({
  frame,
  frameW,
  style,
  ...props
}: ComponentProps<typeof Image> & { frame: number; frameW: number }) {
  return <Image {...props} style={[style, { transform: [{ translateX: -frame * frameW }] }]} />;
}

/** True from the first render `now` is: a view that was animated keeps its animated style, since Reanimated leaves the last
 * values of one taken off a live view over its plain style (a figure at rest frozen in its last stride). */
function useOnceTrue(now: boolean): boolean {
  const [once, setOnce] = useState(now);
  if (now && !once) setOnce(true);
  return once || now;
}

/** A trader's body: the strip of its drawn walk, slid to the pose its ground covered names (gait.ts walkCell). Until its
 * first walk it holds the rest cell in a plain style, and a role whose walk is one still painting never slides. */
function WalkImage({
  segments,
  startMs,
  t,
  frameW,
  style,
  ...props
}: ComponentProps<typeof Image> & {
  segments: readonly WaveSegment[];
  startMs: number;
  t: SharedValue<number>;
  frameW: number;
}) {
  const slide = useAnimatedStyle(() => {
    const local = t.get() - startMs;
    return {
      transform: [{ translateX: -walkCell(activeSegment(segments, local), local) * frameW }],
    };
  });
  const walks = useOnceTrue(segments.some((s) => s.state === "walk"));
  return (
    <AnimatedImage
      {...props}
      style={[style, walks ? slide : { transform: [{ translateX: -WALK.rest * frameW }] }]}
    />
  );
}

/** A trader or a bird going left is drawn mirrored: their sheets are painted facing right (a bird's crossing is a walk segment too). A trader's stop, or a short run, keeps the side plan.ts gave it (faceOf); it swings to it, unless a tap holds it (`held`): the Mirror under it undoes the side at once. */
function facingOf(
  { kind, segments }: WaveActor,
  act: WaveSegment | undefined,
  local: number,
  held: boolean,
  drawn: boolean,
): number {
  "worklet";
  if (kind === "animal") return 1;
  if (held) return faceOf(act);
  return drawn ? walkerSide(segments, local) : sideAt(segments, local);
}

/** The breath of a trader at work (1 when it walks or stands idle). */
function breathOf(
  still: boolean,
  kind: WaveActor["kind"],
  act: WaveSegment | undefined,
  t: number,
  phase: number,
  breathes: boolean,
): number {
  "worklet";
  return !still && (breathes || (kind === "trader" && act?.state === "act" && act.work))
    ? breathScale(t, phase)
    : 1;
}

/** The actor's one body image: an animal's or a bird's slides by frame (a bird's wing beat), a trader's by the pose of its walk. */
function Body({
  actor,
  drawn,
  figure: { art, pose, box, size },
  level,
  settle,
  startMs,
  t,
}: {
  actor: WaveActor;
  drawn: boolean;
  figure: ReturnType<typeof figureOf>;
  level: number;
  settle: () => void;
  startMs: number;
  t: SharedValue<number>;
}) {
  const imageProps =
    art &&
    size &&
    ({
      testID: `${actor.id}/body`,
      source: { uri: uriOf(art.src), width: size.w, height: size.h },
      svgVariables: { "--detail": level },
      contentFit: "contain",
      transition: 0,
      onLoad: settle,
      onError: (e: { error: string }) => {
        reportError("village.image", e.error);
        settle();
      },
    } as const);
  const flat = { position: "absolute", left: 0, top: 0, width: box?.w, height: box?.h } as const;
  const held = stillFrame(actor.steps);
  if (!imageProps) return null;
  // one host per actor: its source swaps in place at a segment change, and the old frame is the host's own until the new one decodes (no second host for the budget to count).
  const frameW = pose?.w ?? 0;
  if (actor.kind === "trader")
    return drawn ? (
      <WalkImage
        {...imageProps}
        style={flat}
        segments={actor.segments}
        startMs={startMs}
        t={t}
        frameW={frameW}
      />
    ) : (
      <Image {...imageProps} style={flat} />
    );
  return held !== null ? (
    <HeldSheet {...imageProps} style={flat} frame={held} frameW={frameW} />
  ) : (
    <SheetImage
      {...imageProps}
      style={flat}
      steps={actor.steps}
      startMs={startMs}
      t={t}
      fps={art?.fps ?? 1}
      frameW={frameW}
    />
  );
}

/** The style of a trader that keeps one place, one side and no breath all wave: plain, so no worklet maps constants every
 * frame; undefined for any other actor. */
function standOf({ kind, segments, veils }: WaveActor) {
  const [s] = segments;
  if (kind !== "trader" || !s || !standsStill(segments)) return undefined;
  return {
    opacity: veilAlpha(veils, s.t0),
    transform: [{ translateX: s.to[0] }, { translateY: s.to[1] }, { scaleX: faceOf(s) }],
  };
}

/** An animal whose life entry says `breath` (the guardian's still poses) breathes all the time, as an inhabitant does:
 * a slow scale about its feet on the map's clock, never a frame swap (two swapped frames read as a flicker). */
const breathesOn = ({ kind, still, configId }: WaveActor): boolean =>
  kind === "animal" &&
  !still &&
  (content.lifeConfig() as Readonly<Record<string, { breath?: boolean }>>)[configId]?.breath ===
    true;

/** The box of an actor without art (the dragon). */
const NOWHERE = { x: 0, y: 0, w: 0, h: 0 };

/** A plan actor: one host at its painting's pose, moved by transform alone from the clock; re-rendered only when `seg` changes. */
export function PlanActor({
  actor,
  seg,
  startMs,
  t,
  end,
  light,
}: {
  actor: WaveActor;
  seg: number;
  startMs: number;
  t: SharedValue<number>;
  /** The clock's life end while it runs. */
  end?: SharedValue<number> | undefined;
  light: "day" | "night";
}) {
  const level = useContext(RestLevelContext);
  const settle = useLoadReport(`${actor.id}/body`);
  const facing = useFacing(actor.id);
  // The drawn segment's start, not t.get(), which can be a frame short at a boundary.
  const over = holdOver(actor.segments, seg, startMs, facing);
  useReleaseWhen(actor.id, over, facing?.until, t, end);
  useEffect(() => {
    villageRuntime.clock = t;
    return () => {
      if (villageRuntime.clock === t) villageRuntime.clock = null;
    };
  }, [t]);
  const drawn = actor.kind === "trader" && drawsWalk(actor.configId);
  // Read on the JS side; a worklet gets the string. Only a trader has a gesture, and one whose walk is drawn takes none:
  // its painted legs step.
  const gesture = actor.kind === "trader" && !drawn ? gestureOf(content, actor.configId) : null;
  const { veils } = actor;
  const breathes = breathesOn(actor);
  const still = useContext(ReducedMotionContext);
  const phase = daySeed(actor.id) / 10000;
  const { art, pose, box, size } = figureOf(
    actor,
    sheetOf(actor.kind, actor.segments[seg], drawn),
    light,
    level,
  );
  const at = pose ?? NOWHERE;
  const held = facing !== undefined && !over;
  const style = useAnimatedStyle(() => {
    const local = t.get() - startMs;
    // WOW-CHECKLIST rule 5 (G8L-19c): only a step moves a figure; a work gesture tilted the whole painted figure, a
    // motion no painting holds, so a trader at work stands still until painted work poses exist
    const act = activeSegment(actor.segments, local);
    // scalars only: the frame allocates nothing but the style it returns, whose shape never changes
    return {
      // hidden behind a building it would seem to stand on (A2); a bird is drawn painted, flapping (fix7: its shadow read as a dark blob)
      opacity: veilAlpha(veils, local),
      transform: [
        { translateX: coordAt(actor.segments, local, 0) },
        {
          translateY: coordAt(actor.segments, local, 1) + stepOf(gesture, act, local, 0),
        },
        { rotate: `${stepOf(gesture, act, local, 1)}deg` },
        { scale: stepOf(gesture, act, local, 2) },
        // about the feet (transformOrigin below): a walker faces where it walks, a trader at work breathes
        { scaleX: facingOf(actor, act, local, held, drawn) },
        { scaleY: breathOf(still, actor.kind, act, t.get(), phase, breathes) },
      ],
    };
  });
  const kind = { kind: actor.kind, configId: actor.configId };
  const body = (
    <Body
      actor={actor}
      drawn={drawn}
      figure={{ art, pose, box, size }}
      level={level}
      settle={settle}
      startMs={startMs}
      t={t}
    />
  );
  const feet = drawn ? `${-at.y}px` : "100%";
  const stand = standOf(actor);
  const moves = useOnceTrue(stand === undefined);
  return (
    <Animated.View
      testID={actor.id}
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          left: at.x,
          top: at.y,
          width: at.w,
          height: at.h,
          // an animal clips its sheet in its own wrapper, so its shadow can spill below the feet; a drawn walk's cell holds
          // the shadow, so its host clips, or the turn a tap adds inside it (a cell is not even about its feet)
          overflow: actor.kind === "air" || (drawn && !held) ? "hidden" : "visible",
          // the feet: the cell centre sits at -pose.x in the host, and the mirror and the breath both pivot there
          transformOrigin: `${-at.x}px ${feet}`,
          ...nightFilter(kind as Entity, light),
        },
        moves ? style : stand,
      ]}
    >
      <Turn
        id={actor.id}
        segments={actor.segments}
        startMs={startMs}
        t={t}
        facing={facing}
        over={over}
        fx={-at.x}
        clip={drawn ? { width: at.w, height: at.h } : undefined}
      >
        {/* shortcut: an animal without art (the dragon) has no pose and mounts a zero-size shadow and clip, so KIND_COSTS.animal stays exact; count by art when the dragon gets a sheet */}
        {actor.kind !== "air" ? <Shadow id={actor.id} pose={at} light={light} /> : null}
        {actor.kind === "animal" ? (
          <View
            testID={`${actor.id}/clip`}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: at.w,
              height: at.h,
              overflow: "hidden",
            }}
          >
            {body}
          </View>
        ) : (
          body
        )}
      </Turn>
    </Animated.View>
  );
}

/** The mirror: a child of the host that lives only while a hold does (none: the children, no shared value, no mapper). */
// shortcut: the first facing and the end of a hold re-parent the body Image (and an inhabitant's EntityView), one remount each that can show a blank frame until it decodes; mount the wrapper always once the node budget allows it.
// `over`: the hold ended in this render, so no Mirror is drawn while the release effect runs.
function Turn({
  facing,
  over,
  children,
  ...rest
}: TurnProps & { facing: Facing | undefined; over: boolean }) {
  return facing && !over ? (
    <Mirror facing={facing} {...rest}>
      {children}
    </Mirror>
  ) : (
    children
  );
}

type TurnProps = {
  id: string;
  segments: readonly WaveSegment[];
  startMs: number;
  t: SharedValue<number>;
  fx: number;
  /** The cell to clip to, for a drawn walk: its host stops clipping while this turn stands in it. */
  clip?: { width: number; height: number };
  children: ReactNode;
};

function Mirror({
  id,
  segments,
  startMs,
  t,
  facing,
  fx,
  clip,
  children,
}: TurnProps & { facing: Facing }) {
  const turn = useSharedValue(1);
  // The previous facing's [at, until], copied: the Facing objects are reused buffers (faceActor).
  const last = useRef<[number, number]>([Number.NaN, Number.NaN]);
  const reducedMotion = useContext(ReducedMotionContext);
  // Primitives only into the worklet: Reanimated caches and freezes a captured object by identity,
  // and the Facing buffer is rewritten two taps later.
  const { sens, at, until } = facing;
  useEffect(() => {
    const [lastAt, lastUntil] = last.current;
    // A hold that ended shows the actor facing front again: start the new turn from there. Only a tap in the
    // window between the worklet seeing `until` and the commit that releases the facing reaches this.
    if (!Number.isNaN(lastAt) && !turnHeld(segments, startMs, t.get(), lastAt, lastUntil))
      turn.set(1);
    last.current[0] = at;
    last.current[1] = until;
    // Reduced motion keeps the information (which way it faces) and drops the 180 ms swing.
    turn.set(reducedMotion ? sens : withTiming(sens, { duration: TURN_MS }));
  }, [sens, at, until, turn, segments, startMs, t, reducedMotion]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: fx },
      // the tap names a side on screen: undo the stop's own mirror (its host's facingOf) under it
      {
        scaleX: turnHeld(segments, startMs, t.get(), at, until)
          ? turn.get() * (activeSegment(segments, t.get() - startMs)?.face ?? 1)
          : 1,
      },
      { translateX: -fx },
    ],
  }));
  return (
    <Animated.View
      testID={`${id}/turn`}
      pointerEvents="none"
      style={[
        { position: "absolute", left: 0, top: 0, width: 0, height: 0 },
        // `style` turns about fx from a zero-size box, whose origin is its corner: keep it there
        clip && { ...clip, overflow: "hidden", transformOrigin: "0px 0px" },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}
