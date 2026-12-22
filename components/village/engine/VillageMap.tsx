import { Fragment, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { doorStops, effectSeats } from "@/src/engine/behaviour/plan";
import { rankShots, ritualBoxes } from "@/src/engine/behaviour/ritual";
import {
  type Area,
  type Band,
  type Camera,
  coverOf,
  frameScene,
  openingBox,
} from "@/src/engine/core/camera";
import { intersects, grown as padded, viewRect, visibleSet } from "@/src/engine/core/reach";
import { waveTarget } from "@/src/engine/core/time";
import { ambiance } from "@/src/engine/lighting/ambiance";
import { GROUND_RASTER } from "@/src/engine/scene/ground";
import { parseEntityId } from "@/src/engine/scene/ids";
import { LAYERS } from "@/src/engine/scene/kinds";
import { paintedBox, selectionOf, walking } from "@/src/engine/scene/overlay";
import type {
  BuildingId,
  Entity,
  LayerId,
  Opening,
  QualityLevel,
  Scene,
  SceneInput,
} from "@/src/engine/scene/types";
import { innerWorld } from "@/src/engine/scene/world";
import type { VillageEvent } from "@/src/village/events";
import type { GrowthContext, GrowthItem } from "@/src/village/growth";
import { colourOf, floorColour } from "./colour";
import * as content from "./content";
import { groundAt, mapAt, mapMeta } from "./content";
import {
  bridgeArm,
  bridgeCamera,
  bridgeDrew,
  bridgeReady,
  installedBridge,
  useBridgeOverrides,
} from "./dev/bridge";
import { LoadReportContext, loadGate } from "./dev/loads";
import { mark } from "./dev/perfMarks";
import { FarContext, RestLevelContext, useStableSet } from "./kinds/art";
import { DoorsContext, seatedIds } from "./kinds/doors";
import {
  CrossFadeContext,
  LitContext,
  MomentContext,
  PulseContext,
  QuietContext,
  RitualContext,
  type RitualStart,
} from "./kinds/momentContext";
import { Air } from "./layers/Air";
import { Ambiance } from "./layers/Ambiance";
import { Caption } from "./layers/Caption";
import { CloudShadows } from "./layers/CloudShadows";
import { Ground } from "./layers/Ground";
import { Objects } from "./layers/Objects";
import { Focus, Glows, Overlay } from "./layers/Overlay";
import { PaintedForest } from "./layers/PaintedForest";
import { StreamGlints } from "./layers/StreamGlints";
import { World } from "./layers/World";
import { placeMoment } from "./runtime/moment";
import { planPulse } from "./runtime/pulse";
import { type CameraApi, panInto, pinchInto, useCamera } from "./runtime/useCamera";
import { type ClockModes, useClock } from "./runtime/useClock";
import { useGrowth } from "./runtime/useGrowth";
import { type PickArgs, usePick } from "./runtime/usePick";
import { useQuality } from "./runtime/useQuality";
import { bodyTop, type LevelChange, useLevelRitual, useRankStarts } from "./runtime/useRitual";
import { useScenes } from "./runtime/useScene";
import { useVillageSound } from "./runtime/useVillageSound";
import { useHeldInput, useWave } from "./runtime/useWave";
import {
  probeOn,
  releaseActor,
  resetVillageRuntime,
  villageRuntime,
} from "./runtime/villageRuntime";

// Omitted `life` means not focused: the clock never starts.
const OFF: ClockModes = {
  focused: false,
  reducedMotion: false,
  fige: false,
  e2e: false,
  paused: false,
};
// Opening reveal: the map stays clear until its first view painted, then fades in once, short.
const FADE_MS = 220;
// The cap from mount: past it a slow phone shows the map half painted rather than an empty floor.
// 4.5 s: past 1 s the player sees the host's `waiting` node, so the map can wait longer than a blank floor could.
const WAIT_MS = 4500;
// A fast phone paints at about 0.8 s: before this the floor stays plain, never a loader that flashes.
const SLOW_MS = 1000;
const WEB = Platform.OS === "web";
// G8L-53: a tapped building's pop, a few percent up and a spring back.
const POP_SCALE = 1.05;
const POP_UP = { duration: 90, easing: Easing.out(Easing.quad) };
const POP_BACK = { damping: 9, stiffness: 320, mass: 0.6 };

/**
 * Perf plan 3.1: at rest level 2 and up, every scene id outside the rest view grown by an eighth;
 * those hosts decode at level 1. Null at levels 0 and 1, and on an unmeasured map, which has no view to be off.
 */
function farIds(
  scene: Scene,
  restCamera: Camera,
  measured: Area,
  level: number,
  pre: ReturnType<typeof openingOn>,
): Set<string> | null {
  // unmeasured: the window frame stands in, as it does for the level
  const rest = pre?.frame ?? restCamera;
  const area = pre?.area ?? measured;
  if (level < 2 || area.w <= 0 || probeOn("nofar")) return null;
  const near = visibleSet(scene, rest, area, 0.125);
  const far = new Set<string>();
  for (const layer of Object.values(scene.layers))
    for (const e of layer) if (!near.has(e.id)) far.add(e.id);
  return far;
}

/** The window as the viewport before the first layout, and the frame on it. */
const openingOn = (
  area: Area,
  opened: Opening,
  win: { width: number; height: number },
  band: Band | undefined,
) => {
  if (area.w > 0) return undefined;
  const on = { w: win.width, h: win.height };
  const frame = frameScene(opened, on, mapMeta.zoom, band);
  return { area: on, frame };
};

/** G8L-90: the map's height and the folded title's scrim, which the coins fade out under (overlay.ts underTitle). */
const underOf = (area: Area, band: Band | undefined) =>
  band?.walk ? { h: area.h, scrim: band.walk } : undefined;

// shortcut: RNGH is required on first render of the overlay, not imported, because importing it installs UI-runtime bindings that suites rendering the map without gestures cannot satisfy; import it at the top once the map is mounted only with gestures (G6).
function Gestures({
  cam,
  area,
  tap,
  tapsOff,
}: {
  cam: CameraApi;
  area: Area;
  tap: (x: number, y: number) => void;
  /** A bubble or panel is up: its backdrop closes on the tap, the map must not also act on it. */
  tapsOff: boolean;
}) {
  const { Gesture, GestureDetector } =
    require("react-native-gesture-handler") as typeof import("react-native-gesture-handler");
  // Pan and pinch write the camera on the UI thread; the JS thread hears only of a gesture's end.
  const { camera, limits, drag, fling, release, doubleTap: reframe } = cam;
  const pan = Gesture.Pan()
    .withTestId("village-pan")
    .onStart(() => {
      "worklet";
      cancelAnimation(camera);
      drag.set(drag.get() + 1);
    })
    .onChange((e) => {
      "worklet";
      camera.modify((c) => {
        "worklet";
        return panInto(c, e.changeX, e.changeY, limits);
      });
    })
    .onEnd((e) => {
      "worklet";
      fling(e.velocityX, e.velocityY);
    });
  const pinch = Gesture.Pinch()
    .withTestId("village-pinch")
    .onStart(() => {
      "worklet";
      cancelAnimation(camera);
      drag.set(drag.get() + 1);
    })
    .onChange((e) => {
      "worklet";
      camera.modify((c) => {
        "worklet";
        return pinchInto(c, e.scaleChange, e.focalX - area.w / 2, e.focalY - area.h / 2, limits);
      });
    })
    .onEnd(() => {
      "worklet";
      // the camera rests: the one hop of a pinch
      scheduleOnRN(release);
    });
  const doubleTap = Gesture.Tap()
    .withTestId("village-double-tap")
    .numberOfTaps(2)
    .enabled(!tapsOff)
    .onEnd(() => {
      "worklet";
      scheduleOnRN(reframe);
    });

  const single = Gesture.Tap()
    .withTestId("village-tap")
    .numberOfTaps(1)
    .enabled(!tapsOff)
    .onEnd((e) => {
      "worklet";
      scheduleOnRN(tap, e.x, e.y);
    });

  return (
    <GestureDetector
      gesture={Gesture.Race(Gesture.Exclusive(doubleTap, single), Gesture.Simultaneous(pan, pinch))}
    >
      <View style={StyleSheet.absoluteFill} collapsable={false} />
    </GestureDetector>
  );
}

/** Where a growth's camera goes: in the ritual, close on the painted body (rankShots); else the pose, zoom kept. */
const focusOf = (e: Entity, l: { area: Area; frame: Camera }, ritual: boolean | undefined) => {
  if (!ritual) return { focus: e.pose, zoom: undefined };
  const { focus } = ritualBoxes(e, bodyTop(e));
  return { focus, zoom: rankShots(focus, l.area, l.frame)[0]?.to.zoom };
};

/** The caption over the map: a growth's hold line, else the level ritual's. */
const lineOf = <T,>(growth: T | null, level: T | null) => growth ?? level;

/** Reduced motion with the ritual on: a changed building cross-fades. */
const crossFades = (ritual: boolean | undefined, modes: ClockModes) =>
  ritual === true && modes.reducedMotion;

/** The camera is left to a growth, and to the level ritual (its shots lead it): a double tap does not reframe. */
const cameraHeld = (growing: boolean, levelRitual: object | null) =>
  growing || levelRitual !== null;

/** The ritual the objects draw: a claim's on its buildings, else the level's pieces. */
function ritualOf(
  claim: { ids: readonly BuildingId[]; t: SharedValue<number> } | null,
  level: { t: SharedValue<number>; starts: ReadonlyMap<string, RitualStart> } | null,
  ranks: ReadonlyMap<string, RitualStart> | null,
) {
  if (!claim) return level;
  const starts =
    ranks ??
    new Map(claim.ids.map((id) => [`building:${id}`, { delay: 0, kind: "rank" as const }]));
  return { t: claim.t, starts };
}

export type GrowthProp = {
  request?: Extract<VillageEvent, { type: "claimRequested" }>;
  onClaim: (items: readonly GrowthItem[]) => void;
  /** The screen must pass hapticsEnabled and soundEnabled: omitted reads as on. */
  ctx?: GrowthContext;
};

/** The ground tiles laid (they are not in the gate) and the gate settled (the opening view; the atelier's: every host). */
const paintedOf = (ground: boolean, gate: boolean) => ground && gate;

/** The opening view grown by this share of the screen each side: a host this near still gates ready, so a first pan does not show it blank. */
const OPENING_MARGIN = 0.25;

export function VillageMap({
  input,
  life,
  growth,
  claimable = [],
  onTap,
  tapsOff = false,
  session,
  moment = false,
  ritual,
  levelChange,
  onLevelSeen,
  shown,
  onQualityChange,
  band,
  selected = null,
  free,
  recentre = 0,
  onWalk,
  waiting,
  onReady,
  onPainted,
}: {
  /** Fired once everything the opening view shows is loaded, however long it takes: `onReady` also fires on the deadline, with images missing. */
  onPainted?: () => void;
  /** Fired once per mount, when the map is revealed: the end-of-session panel waits for it. */
  onReady?: () => void;
  /** Shown centred over the clear floor while the opening waits past 1 s, unmounted once the map has faded in over it (the tab's flame). */
  waiting?: ReactNode;
  /** G8L-81: called when the camera comes a pinch closer than the opening (true) and back (false): the title folds. */
  onWalk?: (walking: boolean) => void;
  /** G8L-53: the building whose panel is open: it pops once, keeps a steady halo, and the camera glides it into `free`. */
  selected?: BuildingId | null;
  /** What the open panel and the screen's top cover of the map box: a selected building outside the rest is glided into it. */
  free?: Band;
  /** Each new number brings the camera back to the opening view: a hand can leave the village for the woods. */
  recentre?: number;
  /** The route's `grown` key: a key not celebrated yet makes the next wave a party. */
  session?: string;
  /** The growth plays its moment only when true. */
  moment?: boolean;
  /** The moment is the change ritual (G8L-24): scaffold, dust and reveal over the old body. */
  ritual?: boolean;
  /** A village level not seen yet: its new pieces are held hidden, then come one by one once it is drawn. */
  levelChange?: LevelChange | null;
  /** The level ritual is over (played, skipped, or reduced motion): the screen marks `to` seen. */
  onLevelSeen?: (to: number) => void;
  input: SceneInput;
  claimable?: readonly BuildingId[];
  life?: ClockModes;
  growth?: GrowthProp;
  onTap?: PickArgs["onTap"];
  /**
   * A bubble or panel is up over the map: its backdrop is a JS Pressable, and RNGH's Tap on the
   * map fires beside it anyway (two touch systems), so the tap that closes would also open what
   * lies under the finger. Pan and pinch stay.
   */
  tapsOff?: boolean;
  /** The layers to mount, absent = all; the dev route's `?hide=` sets it and the bridge's `show()` overrides it, the same layers `engine profile --without` removes. */
  shown?: readonly LayerId[];
  /** Raised with the new level when the level asked for differs from the one the map opened with. */
  onQualityChange?: (level: QualityLevel) => void;
  /** What the tab's interface covers at the top and foot of the map box: the opening frame centres in the rest. */
  band?: Band;
}) {
  const modes = life ?? OFF;
  // The growth needs the camera and the scene, which need its view: they reach it through this ref.
  const live = useRef<{ cam: CameraApi; scene: Scene; area: Area; frame: Camera } | null>(null);
  const over = useBridgeOverrides();
  const on = over.shown ?? shown;
  // the atelier's override is drawn, never raised: a dev session must not overwrite the player's level
  const asked = useQuality(input.quality, onQualityChange).live;
  const quality = over.quality ?? asked;
  const { t, touch, waves } = useClock(quality, modes);
  const grown = useGrowth({
    claimable,
    drawn: input.drawn,
    levels: input.village.buildings,
    moment,
    t,
    ctx: {
      ...growth?.ctx,
      reducedMotion: modes.reducedMotion,
      fige: modes.fige,
      e2e: modes.e2e,
      ritual,
    },
    onClaim: (items) => growth?.onClaim(items),
    focus: (ids: readonly BuildingId[], ms) => {
      const at = Object.values(live.current?.scene.layers ?? {})
        .flat()
        .find((e) => e.kind === "building" && e.configId === ids[0]);
      const l = live.current;
      if (!at || !l) return;
      const { focus, zoom } = focusOf(at, l, ritual);
      l.cam.focus(focus, zoom, ms);
    },
    shake: () => live.current?.cam.shake(),
    plan: (items) => (live.current ? planPulse(live.current.scene, items) : []),
    place: (items) => (live.current ? placeMoment(live.current.scene, items) : []),
    remember: () => live.current?.cam.remember(),
    giveBack: () => live.current?.cam.giveBack(),
  });
  const [loaded, setLoaded] = useState(false);
  // Every building a claim of this mount has named: the growth holds each one's rise to its own rest pose.
  const [named, setNamed] = useState<readonly BuildingId[]>([]);
  const requested = growth?.request?.ids ?? [];
  const claimed = [...new Set([...named, ...requested])];
  const liveInput = { ...input, day: over.day ?? input.day, quality };
  const held = useHeldInput({
    input: liveInput,
    // The buildings a growth claimed pass through: it holds their rise to its own rest pose.
    through: Object.fromEntries(
      claimed.flatMap((id) => {
        const rank = (grown.drawn ?? input.drawn)[id];
        return rank === undefined ? [] : [[id, rank]];
      }),
    ),
    session,
    ready: loaded,
    modes,
    waves,
    t,
  });
  // A building leaves the set once nothing holds it and the held rank is the live one, so a later lower input is held again.
  const next = [
    ...new Set([
      ...named.filter((id) => grown.drawn !== undefined || held.base[id] !== input.drawn[id]),
      ...requested,
    ]),
  ];
  if (next.join() !== named.join()) setNamed(next);
  // The map owns SceneInput.growth: whatever the caller passes is overwritten.
  const sceneInput = { ...held.drawn, growth: grown.view };
  const nextInput = held.next && { ...held.next, growth: grown.view };
  const [scene, nextScene] = useScenes(sceneInput, nextInput);
  const rankStarts = useRankStarts(grown.ritual, held.drawn, scene);
  const [armed] = useState(() => installedBridge() !== undefined);
  useEffect(
    () => () => {
      if (armed) resetVillageRuntime();
    },
    [armed],
  );
  const [gate] = useState(() => {
    bridgeArm();
    mark("mount");
    return loadGate();
  });
  // Parent effects run after the children's register effects: what is registered is the first committed frame.
  const [area, setArea] = useState({ w: 0, h: 0 });
  const wave = useWave({
    input: held.drawn,
    scene,
    at: held.at,
    ready: loaded,
    session,
    next: nextInput && nextScene && { input: nextInput, scene: nextScene },
    boundaryRef: held.boundaryRef,
  });
  useEffect(() => {
    // the level the scene draws, held to a rest pose like it
    if (installedBridge()) bridgeDrew({ scene, quality: held.drawn.quality, area, wave });
  }, [scene, held.drawn.quality, area, wave]);
  const drawing = held.drawn;
  // A new day or a new level is a new set of inhabitants: their turns end, in the cleanup of the commit that
  // draws the change (layout phase, so the re-render lands before paint), and when the map unmounts, so a
  // remount never finds one; a trader's is its PlanActor's to release.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the two keys are the trigger
  useLayoutEffect(
    () => () => {
      for (const id in villageRuntime.facing)
        if (parseEntityId(id)?.kind === "inhabitant") releaseActor(id);
    },
    [drawing.day, drawing.village.villageLevel],
  );
  const view = ambiance(
    mapAt(drawing.village.villageLevel).ambiances,
    drawing.light,
    drawing.biome,
    drawing.band,
  );
  const light = drawing.light === "night" ? "night" : "day";
  const ground = groundAt(drawing.village.villageLevel);
  const opened = openingBox(scene);
  const frame = frameScene(opened, area, mapMeta.zoom, band);
  const screen = useWindowDimensions();
  // the first committed frame only: later areas and scenes do not reopen the gate
  // biome-ignore lint/correctness/useExhaustiveDependencies: sealed once, with what the first frame held
  useEffect(() => {
    mark("first commit");
    // The atelier's ready() means every host settled; the app's means the opening view did.
    if (armed) gate.seal();
    else {
      // area is still 0 at the first commit: the window stands in, the map fills it to within the band
      const viewport = area.w > 0 ? area : { w: screen.width, h: screen.height };
      const open = villageRuntime.camera ?? frameScene(opened, viewport, mapMeta.zoom, band);
      const seen = padded(viewRect(open, viewport), OPENING_MARGIN);
      const poses = new Map(
        Object.values(scene.layers).flatMap((es) => es.map((e) => [e.id, e.pose])),
      );
      // an unknown id (an actor) keeps gating
      gate.seal((key) => {
        const pose = poses.get(key.split("/")[0] ?? "");
        return pose !== undefined && !intersects(pose, seen);
      });
    }
    gate.settled.then(() => setLoaded(true));
  }, [gate]);
  // The world and ambiance cover the whole mount, so the capture never shows flat page colour past the scene bounds.
  const cover = coverOf(frame, area, scene.bounds);
  const ledAt = useRef(0);
  const rite = useLevelRitual({
    change: levelChange,
    input: liveInput,
    drawnLevel: held.drawn.village.villageLevel,
    ready: loaded,
    reducedMotion: modes.reducedMotion,
    opening: frame,
    area,
    // A drag since the first shot took the camera: the later shots leave it in the hand (as cam.giveBack does).
    shoot: (s, first) => {
      const c = live.current?.cam;
      if (first) ledAt.current = c?.drag.get() ?? 0;
      if (c?.drag.get() === ledAt.current)
        c.focus({ x: s.to.x, y: s.to.y, w: 0, h: 0 }, s.to.zoom, s.ms);
    },
    onSeen: onLevelSeen,
    focused: modes.focused,
  });
  const pre = openingOn(area, opened, screen, band);
  const cam = useCamera({
    area,
    island: ground.area,
    world: innerWorld(content, drawing.village.villageLevel),
    frame,
    // a double tap leaves the camera to the growth, and to the level ritual, whose shots lead it
    growing: cameraHeld(grown.playing, rite.ritual),
    reducedMotion: modes.reducedMotion,
    // the window stands in for the unmeasured area, so the first decode is already at the level the layout will pick
    opening: pre,
  });

  // computed at rest only: restCamera moves when a gesture settles
  const far = useStableSet(farIds(scene, cam.restCamera, area, cam.level, pre));

  useVillageSound({
    scene,
    camera: cam.rest,
    limits: cam.limits,
    area,
    light,
    soundEnabled: growth?.ctx?.soundEnabled !== false,
    focused: modes.focused,
    fige: modes.fige,
  });
  const { tap: pick } = usePick({
    scene,
    camera: cam.camera,
    shakeY: cam.shakeY,
    area,
    ready: loaded,
    onTap,
  });
  // A tap belongs to what played when its finger came down: the level ritual's skips it and opens nothing, even if it
  // ended before the tap did (a single tap waits for the second one of a double tap).
  const onRitual = useRef(false);
  const tap = (x: number, y: number) => {
    if (onRitual.current) rite.skip();
    else pick(x, y);
  };
  useEffect(() => {
    live.current = { cam, scene, area, frame };
  });
  const opening = frame.zoom;
  // the shared value alone is captured: `cam` also holds the camera's plain functions, which a worklet must not carry
  const liveCamera = cam.camera;
  useAnimatedReaction(
    () => walking(liveCamera.get().zoom, opening),
    (now, before) => {
      if (onWalk && now !== before) scheduleOnRN(onWalk, now);
    },
    [opening, onWalk],
  );
  // G8L-53: a new selection pops its building and glides it out from under the panel; reduced motion: neither.
  const pop = useSharedValue(1);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new selection pops and glides; the rest is read as it runs
  useEffect(() => {
    const l = live.current;
    const e = selected && l?.scene.layers.objects.find((o) => o.id === `building:${selected}`);
    if (!e || !l || modes.reducedMotion) return;
    pop.set(withSequence(withTiming(POP_SCALE, POP_UP), withSpring(1, POP_BACK)));
    if (free) l.cam.reveal(paintedBox(e, content), free);
  }, [selected]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new number glides back; the rest is read as it runs
  useEffect(() => {
    const l = live.current;
    if (!recentre || !l || cameraHeld(grown.playing, rite.ritual)) return;
    l.cam.focus({ x: l.frame.x, y: l.frame.y, w: 0, h: 0 }, l.frame.zoom);
  }, [recentre]);
  // the atelier's live page zooms and reframes through the bridge; no bridge, nothing is kept
  useEffect(() => {
    if (!installedBridge()) return;
    bridgeCamera(cam);
    return () => bridgeCamera(null);
  });
  const request = growth?.request;
  // Each new request object is one claim (the same ids may rise again later); a replayed effect of the same object is not.
  const last = useRef<typeof request>(undefined);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new request object dispatches; dispatch reads its inputs when it runs
  useEffect(() => {
    if (!request || request === last.current) return;
    last.current = request;
    grown.dispatch({ type: "skip" });
    grown.dispatch(request);
  }, [request]);

  const [laid, setLaid] = useState<ReadonlySet<string>>(new Set());
  const ready = laid.size >= scene.layers.ground.filter((e) => e.configId === GROUND_RASTER).length;
  // The ground is images: their loads settling (`loaded`) also says it is there, even if some onTile never fired.
  const groundDone = ready || loaded;
  useEffect(() => {
    if (groundDone) mark("ground loaded");
  }, [groundDone]);
  useEffect(() => {
    if (!loaded) return;
    mark("ready");
    bridgeReady();
  }, [loaded]);
  const fade = useSharedValue(0);
  const reduced = modes.reducedMotion;
  // The deadline counts from mount (a reduced-motion flip must not restart it) and fires the fade from the
  // timer itself, not from a re-render, so the animation starts on the timer's own clock tick.
  const quick = useSharedValue(reduced);
  useEffect(() => {
    quick.set(reduced);
  }, [reduced, quick]);
  // Once per mount: a later scene, level or quality never hides the map again.
  const revealed = useRef(false);
  // The deadline's timer outlives the render that armed it: it calls the latest onReady.
  const readyCb = useRef(onReady);
  useEffect(() => {
    readyCb.current = onReady;
  });
  // The host's `waiting` node: mounted from SLOW_MS to the end of the fade, under the map, so no frame shows the bare floor between the two and the steady view count holds nothing of it.
  const [slow, setSlow] = useState(false);
  // Read when the fade ends: a map that never showed the node pays no render for dropping it.
  const slowNow = useRef(false);
  useEffect(() => {
    slowNow.current = slow;
  });
  const drop = () => {
    if (slowNow.current) setSlow(false);
  };
  const show = () => {
    if (revealed.current) return;
    revealed.current = true;
    readyCb.current?.();
    fade.set(
      withTiming(
        1,
        { duration: quick.get() ? 0 : FADE_MS, easing: Easing.out(Easing.quad) },
        () => {
          "worklet";
          scheduleOnRN(drop);
        },
      ),
    );
  };
  // Painted shows the map; until then the deadline, armed at mount, does. Painted clears it.
  const painted = paintedOf(ready, loaded);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only `painted` re-arms; `show` reads its inputs when it runs
  useEffect(() => {
    if (revealed.current) return;
    if (painted) {
      show();
      return;
    }
    const id = setTimeout(show, WAIT_MS);
    return () => clearTimeout(id);
  }, [painted]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only the painting itself calls back
  useEffect(() => {
    if (painted) onPainted?.();
  }, [painted]);
  // From mount, like the deadline. No node to show, no timer: a host with nothing to show pays no commit at 1 s.
  const hasWaiting = waiting != null;
  useEffect(() => {
    if (!hasWaiting) return;
    const id = setTimeout(() => setSlow(!revealed.current), SLOW_MS);
    return () => clearTimeout(id);
  }, [hasWaiting]);

  // ponytail: the camera-to-transform one-liner the core lacks (G5-09 questions item 2).
  // Only the shared value: `cam` also holds useCamera's plain functions, which a UI worklet must not capture.
  const { camera, shakeY } = cam;
  // transformOrigin is not a synchronous prop: in an animated style it sent the camera through a Fabric commit
  // every frame (pans.md, cause 1). Natively the default centre origin is baked into the translation. The
  // atelier (react-native-web, no Fabric) keeps the top-left origin as a static style, the form its baselines
  // were captured with: the browser resamples the centre-origin matrix differently by a fraction of a pixel.
  // The fade has its own style: the camera's mapper writes transform alone, so a pan frame's update holds nothing else.
  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.get() }));
  const style = useAnimatedStyle(() => {
    const c = camera.get();
    return {
      transform: [
        { translateX: WEB ? area.w / 2 - c.x * c.zoom : c.zoom * (area.w / 2 - c.x) },
        {
          translateY:
            (WEB ? area.h / 2 - c.y * c.zoom : c.zoom * (area.h / 2 - c.y)) + shakeY.get(),
        },
        { scale: c.zoom },
      ],
    };
  });

  // G8L-57/61: the open panel's halo, focus and lifted building, and the buildings under a light column (brightened)
  const selection = selectionOf(scene.layers.objects, selected);
  const lit = scene.layers.overlay.flatMap((o) =>
    o.slot[0]?.visual === "column" ? [o.configId] : [],
  );
  // the doors' clock and seated effects, for the objects and for the lifted building in the overlay (G8L-61)
  const doors = {
    stops: doorStops(wave),
    startMs: wave?.startMs ?? 0,
    t,
    // reduced motion has no wave: it seats wave 0's effects itself, so the still map is lit
    effects: seatedIds(wave, () =>
      modes.reducedMotion
        ? effectSeats(scene, content, drawing.village.villageLevel, quality, {
            day: drawing.day,
            wave: 0,
          })
        : [],
    ),
  };
  const layers: Record<(typeof LAYERS)[number], React.ReactNode> = {
    world: <World input={drawing} cover={cover} />,
    ground: (
      <Ground
        scene={scene}
        input={drawing}
        light={light}
        onTile={(id) => setLaid((s) => (s.has(id) ? s : new Set(s).add(id)))}
      />
    ),
    paintedForest: <PaintedForest scene={scene} input={drawing} light={light} />,
    ambiance: (
      <>
        <Ambiance
          scene={scene}
          input={drawing}
          world={innerWorld(content, drawing.village.villageLevel)}
          camera={cam.camera}
          area={area}
        />
        <StreamGlints scene={scene} t={t} light={light} />
        <Glows scene={scene} t={t} light={light} quietUntil={grown.quietUntil} />
      </>
    ),
    objects: (
      <DoorsContext.Provider value={doors}>
        <RitualContext.Provider value={ritualOf(grown.ritual, rite.ritual, rankStarts)}>
          <CrossFadeContext.Provider value={crossFades(ritual, modes)}>
            <MomentContext.Provider value={grown.moment}>
              <QuietContext.Provider value={grown.quietUntil}>
                <PulseContext.Provider value={grown.pulse}>
                  <LitContext.Provider value={lit}>
                    <Objects
                      scene={scene}
                      light={light}
                      plan={wave}
                      t={t}
                      running={modes.focused && !modes.reducedMotion && !modes.fige && !modes.e2e}
                      end={waves.end}
                    />
                  </LitContext.Provider>
                </PulseContext.Provider>
              </QuietContext.Provider>
            </MomentContext.Provider>
          </CrossFadeContext.Provider>
        </RitualContext.Provider>
      </DoorsContext.Provider>
    ),
    air: <Air plan={wave} t={t} light={light} />,
    cloudShadows: <CloudShadows scene={scene} t={t} />,
    overlay: (
      <DoorsContext.Provider value={doors}>
        <Overlay
          scene={scene}
          t={t}
          light={light}
          camera={cam.camera}
          moment={grown.moment}
          selection={selection}
          pop={popStyle}
          reduced={modes.reducedMotion}
          opening={frame.zoom}
          under={underOf(area, band)}
        />
      </DoorsContext.Provider>
    ),
  };
  return (
    <View
      // Defensive, not the M5 fix: M5's root was already a real, hidden view (testID + backgroundColor kept it). An uncompressed uiautomator dump lists hidden views anyway; only fewer native views (G7-05 baked ground) or `dump --compressed` moves that figure.
      collapsable={false}
      testID="village-map"
      style={[styles.map, { backgroundColor: floorColour(drawing.village.villageLevel) }]}
      onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      onTouchStart={() => {
        // Any touch skips a growth, deliberately: a pan or pinch start too. Nothing playing, nothing to skip: no commit.
        if (grown.playing) grown.touch();
        // The level ritual is skipped by a single tap only (`tap`).
        onRitual.current = rite.playing;
        // A touch that moves the end the running wave waits for needs a render: its boundary is re-armed, or a stopped chain's new wave seen.
        const was = waves.end.get();
        touch();
        if (waves.end.get() !== was && waveTarget(held.at) >= was) held.poll();
      }}
      onTouchEnd={grown.release}
      onTouchCancel={grown.release}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {/* Past the cover (after a pan or pinch out) the camera shows the stack the cover's edge shows (G4-03 questions item 8), so neither light has a second tone there. */}
      <View
        testID="beyond-veil"
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: colourOf(view.veil) }]}
      />
      {view.wash ? (
        <View
          testID="beyond-wash"
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colourOf(view.wash.colour), opacity: view.wash.opacity },
          ]}
        />
      ) : null}
      <View
        testID="beyond-vignette"
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: colourOf(view.vignette.edge) }]}
      />
      <Waiting shown={slow}>{waiting}</Waiting>
      <Animated.View
        testID="village-camera"
        style={[StyleSheet.absoluteFill, WEB && styles.topLeft, fadeStyle, style]}
      >
        <LoadReportContext.Provider value={gate.report}>
          <RestLevelContext.Provider value={cam.level}>
            <FarContext.Provider value={far}>
              {/* ponytail: v1 mounts the whole 29 x 29 map (about 283 MB PSS on the reference phone); a larger map is the trigger for mounting by zones around the camera. */}
              {LAYERS.map((id) =>
                on && !on.includes(id) ? null : (
                  <Fragment key={id}>
                    {/* G8L-61: the focus is the camera's own child, under the overlay layer (Overlay.tsx Focus) */}
                    {id === "overlay" && selection ? (
                      <Focus bounds={scene.bounds} light={light} />
                    ) : null}
                    <View
                      testID={`layer-${id}`}
                      pointerEvents="box-none"
                      style={StyleSheet.absoluteFill}
                    >
                      {layers[id]}
                    </View>
                  </Fragment>
                ),
              )}
            </FarContext.Provider>
          </RestLevelContext.Provider>
        </LoadReportContext.Provider>
      </Animated.View>
      <Caption caption={lineOf(grown.caption, rite.caption)} />
      {/* shortcut: gestures mount once the map is measured (their focal needs the area), over the layers; a single tap picks through usePick. */}
      {area.w > 0 && <Gestures cam={cam} area={area} tap={tap} tapsOff={tapsOff} />}
    </View>
  );
}

/** Under the fading camera and outside it, or the fade would hide it too. */
function Waiting({ shown, children }: { shown: boolean; children?: ReactNode }) {
  if (!shown || !children) return null;
  return (
    <View
      testID="village-waiting"
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.waiting]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1, overflow: "hidden" },
  topLeft: { transformOrigin: [0, 0, 0] },
  waiting: { alignItems: "center", justifyContent: "center" },
});
