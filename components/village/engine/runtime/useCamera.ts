import { useEffect, useRef, useState } from "react";
import {
  cancelAnimation,
  Easing,
  type SharedValue,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import {
  type Area,
  type Band,
  type Camera,
  type CameraLimits,
  cameraLimits,
  clampAxis,
  clampCamera,
  clampZoom,
  decayOffset,
  fitZoom,
  focusOn,
  holdView,
  pinchCentre,
  reframeTarget,
  revealIn,
  type Town,
  townInto,
  zoomLevelOf,
} from "@/src/engine/core/camera";
import type { Point, Rect } from "@/src/engine/core/projection";
import { mapMeta } from "../content";
import { markLevel } from "../dev/perfMarks";
import { villageRuntime } from "./villageRuntime";

export type CameraArgs = {
  area: Area;
  island: Rect;
  frame: Camera;
  growing: boolean;
  /** Land at once instead of easing. */
  reducedMotion: boolean;
  /** G8L-87: the town the walking camera keeps in view (camera.ts townInto). */
  town?: Town;
  /** The painted rows the whole view stays inside (camera.ts holdView). */
  world?: Rect;
  /** The window as a stand-in for the unmeasured first render, and the frame on it: its level is the one the first layout will pick. */
  opening?: { area: Area; frame: Camera; town: Town };
};
export type CameraApi = {
  /** The live pose. */
  camera: SharedValue<Camera>;
  /** The limits of this render's area, for the gesture worklets. */
  limits: CameraLimits;
  /** The zoom level the image hosts decode at: changes only when a gesture ends. */
  level: number;
  /** The pose the last gesture rested at: the visible set reads it, never the live camera. */
  restCamera: Camera;
  /** Pan by a screen delta in dp (incremental). */
  panBy: (dx: number, dy: number) => void;
  /** Zoom by a factor around a focal point, in dp from the area centre (incremental). */
  pinchBy: (k: number, focal: Point) => void;
  /** The gesture ended: settle the level and write villageRuntime.camera. Is `settle` itself (the pan test names it): callers must pass no argument. */
  release: () => void;
  /** The pan ended with a velocity (dp/s): glide to where the decay would rest, then settle. A worklet: the pan's `onEnd` calls it on the UI thread. */
  fling: (vx: number, vy: number) => void;
  doubleTap: () => void;
  focus: (pose: Rect, zoom?: number, ms?: number) => void;
  /** G8L-53: glides so `box` shows whole outside `band` (revealIn); nothing when it already does. */
  reveal: (box: Rect, band: Band) => void;
  /** A 3 px vertical shake over 120 ms; nothing under reduced motion. */
  shake: () => void;
  /** Stores the pose the camera will land on: the in-flight glide's target, else the current pose. */
  remember: () => void;
  /** Glides to the remembered pose and forgets it; a second call does nothing. */
  giveBack: () => void;
  /** A drag: forgets the remembered pose and stops any glide, the camera stays in the hand. */
  grab: () => void;
  /** Counts the drags; the gesture worklets bump it on the UI thread, so `remember` and `giveBack` can tell a drag happened. */
  drag: SharedValue<number>;
  /** The pose at the last settle: what the village sound reads, so it hears nothing mid-gesture. */
  rest: SharedValue<Camera>;
  /** The shake's vertical offset in dp, for the map's transform. */
  shakeY: SharedValue<number>;
};

const zoom = mapMeta.zoom;

// ponytail: one-line maths the core lacks (G5-09 questions item 2): built on its scalar worklets, so a gesture frame runs on the UI thread.
/** Pan by a screen delta in dp (a fling's rest offset too), in place: centre minus delta over zoom, clamped. */
export function panInto(c: Camera, dx: number, dy: number, l: CameraLimits): Camera {
  "worklet";
  const z = c.zoom;
  c.x = clampAxis(c.x - dx / z, l.island.x, l.island.w, l.area.w / z);
  c.y = clampAxis(c.y - dy / z, l.island.y, l.island.h, l.area.h / z);
  return holdView(l.town ? townInto(c, l.town, l.area) : c, l);
}

/** Pinch by k around a focal (dp from the area centre), in place: the point under it stays under it. */
export function pinchInto(c: Camera, k: number, fx: number, fy: number, l: CameraLimits): Camera {
  "worklet";
  const z = clampZoom(c.zoom * k, l.zmin, l.zmax);
  c.x = clampAxis(pinchCentre(c.x, fx, c.zoom, z), l.island.x, l.island.w, l.area.w / z);
  c.y = clampAxis(pinchCentre(c.y, fy, c.zoom, z), l.island.y, l.island.h, l.area.h / z);
  c.zoom = z;
  return holdView(l.town ? townInto(c, l.town, l.area) : c, l);
}

// shortcut: the spec's pan decay and glide length are not in layout.json; move them to content when a task tunes them.
const PAN_DECAY = 0.985;
const GLIDE_MS = 350;
const GLIDE = { duration: GLIDE_MS, easing: Easing.out(Easing.cubic) };
const SHAKE_PX = 3;
const SHAKE_MS = 120;

/**
 * The pinch-out floor is the opening frame's zoom or the first zoom step, whichever is further out: the owner found the
 * old floor (the whole island, about 0.36 on a phone) too far out (phone audit 2026-11-30). Unframed, it falls back to it.
 */
const floorOf = (frame: Camera, island: Rect, area: Area): number =>
  frame.zoom > 0 ? frame.zoom : fitZoom(island, area);

/** The level the first layout will pick, read on the window; 0 when the render has no window. */
function placeholderLevel(opening: CameraArgs["opening"], island: Rect, world?: Rect): number {
  if (!opening) return 0;
  const l = cameraLimits(
    island,
    opening.area,
    zoom.steps,
    zoom.steps[0] ?? 0,
    floorOf(opening.frame, island, opening.area),
    opening.town,
    world,
  );
  return zoomLevelOf(clampCamera(opening.frame, l).zoom, -1, zoom);
}

export function useCamera({
  area,
  island,
  frame,
  growing,
  reducedMotion,
  town,
  world,
  opening,
}: CameraArgs): CameraApi {
  const limits = cameraLimits(
    island,
    area,
    zoom.steps,
    zoom.steps[0] ?? 0,
    floorOf(frame, island, area),
    town,
    world,
  );
  // A zero-width area makes the frame zoom 0 and the clamp NaN: it stays raw until the first layout.
  const [start] = useState(() =>
    area.w === 0 && !villageRuntime.camera
      ? frame
      : clampCamera(villageRuntime.camera ?? frame, limits),
  );
  const camera = useSharedValue<Camera>(start);
  const [level, setLevel] = useState(() =>
    area.w === 0 && !villageRuntime.camera
      ? placeholderLevel(opening, island, world)
      : zoomLevelOf(start.zoom, -1, zoom),
  );
  useEffect(() => markLevel(level), [level]);
  const shakeY = useSharedValue(0);
  const drag = useSharedValue(0);
  const rest = useSharedValue<Camera>(start);
  // a fling's rest point, written in place by the worklet (nothing allocated per fling)
  const target = useSharedValue<Camera>(start);
  // the drag count of the fling gliding to `target`, -1 when none: `remember` keeps its rest point
  const flung = useSharedValue(-1);
  const last = useRef(area);
  // No area yet and nothing remembered: the first real area frames the scene instead of clamping a zoom-0 pose.
  const unframed = useRef(area.w === 0 && villageRuntime.camera === undefined);

  // The target of the glide in flight, and the pose a growth asked to be given back.
  // Each remembers the drag count it was made at: a drag since then voids it.
  const landing = useRef<Camera | null>(null);
  const landingAt = useRef(0);
  const kept = useRef<Camera | null>(null);
  const keptAt = useRef(0);

  const [restCamera, setRestCamera] = useState<Camera>(start);
  // `at`: a pose just set, read from the value written, not read back from the shared value (a read-back can still hold the previous pose on the JS thread)
  const settle = (at?: Camera) => {
    const c = at ?? camera.get();
    setRestCamera({ ...c });
    setLevel((l) => zoomLevelOf(c.zoom, l, zoom));
    villageRuntime.camera = c;
    rest.set({ ...c });
  };
  const landed = () => {
    landing.current = null;
    flung.set(-1);
    settle();
  };
  const glide = (to: Camera, ms = GLIDE_MS) => {
    landing.current = reducedMotion ? null : to;
    landingAt.current = drag.get();
    flung.set(-1);
    if (reducedMotion) {
      camera.set(to);
      settle();
      return;
    }
    camera.set(
      withTiming(to, { duration: ms, easing: Easing.out(Easing.cubic) }, (done) => {
        "worklet";
        if (done) scheduleOnRN(landed);
      }),
    );
  };

  /** A pan's end, a worklet the pan's `onEnd` calls on the UI thread: glide to where the decay would rest, then `landed` once (at once under reduced motion or with no velocity). Built per render: it closes over this hook's `landed`, `limits` and `reducedMotion`. */
  const fling = (vx: number, vy: number) => {
    "worklet";
    if (reducedMotion || (vx === 0 && vy === 0)) {
      scheduleOnRN(landed);
      return;
    }
    flung.set(drag.get());
    const from = camera.get();
    target.modify((t) => {
      "worklet";
      t.x = from.x;
      t.y = from.y;
      t.zoom = from.zoom;
      return panInto(
        t,
        decayOffset(vx, Number.POSITIVE_INFINITY, PAN_DECAY),
        decayOffset(vy, Number.POSITIVE_INFINITY, PAN_DECAY),
        limits,
      );
    });
    camera.set(
      withTiming(target.get(), GLIDE, (finished) => {
        "worklet";
        if (finished) scheduleOnRN(landed);
      }),
    );
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new area re-clamps; limits and frame are read as of that render
  useEffect(() => {
    if (last.current.w === area.w && last.current.h === area.h) return;
    last.current = area;
    const fresh = unframed.current;
    const base = fresh ? frame : camera.get();
    if (area.w > 0) unframed.current = false;
    landing.current = null;
    flung.set(-1);
    const framed = clampCamera(base, limits);
    camera.set(framed);
    settle(framed);
    // the first framing reads its level without hysteresis: the zero-width render's placeholder level 1 would hold tier 1 down to 0.564
    if (fresh) setLevel(zoomLevelOf(framed.zoom, -1, zoom));
  }, [area.w, area.h]);

  return {
    camera,
    level,
    restCamera,
    limits,
    panBy: (dx, dy) => {
      landing.current = null;
      flung.set(-1);
      // a copy: callers holding the previous pose must not see it move (the gesture worklets mutate in place)
      camera.set(panInto({ ...camera.get() }, dx, dy, limits));
    },
    pinchBy: (k, focal) => {
      landing.current = null;
      flung.set(-1);
      camera.set(pinchInto({ ...camera.get() }, k, focal[0], focal[1], limits));
    },
    release: settle,
    // shortcut: a 350 ms glide to the decay's rest point replaces the 0.985 decay (questions item 6); split the camera into scalars for withDecay if the phone feels wrong.
    fling,
    doubleTap: () => glide(clampCamera(reframeTarget(camera.get(), frame, growing), limits)),
    focus: (pose, z, ms) => glide(focusOn(camera.get(), pose, limits, z), ms),
    reveal: (box, band) => {
      const to = revealIn(camera.get(), box, area, band, limits);
      if (to) glide(to);
    },
    shakeY,
    remember: () => {
      const d = drag.get();
      keptAt.current = d;
      kept.current =
        landing.current && landingAt.current === d
          ? landing.current
          : flung.get() === d
            ? { ...target.get() }
            : { ...camera.get() };
    },
    giveBack: () => {
      const to = kept.current;
      kept.current = null;
      if (to && keptAt.current === drag.get()) glide(clampCamera(to, limits));
    },
    grab: () => {
      drag.set(drag.get() + 1);
      cancelAnimation(camera);
    },
    drag,
    rest,
    shake: () => {
      if (reducedMotion) return;
      shakeY.set(
        withSequence(
          withTiming(SHAKE_PX, { duration: SHAKE_MS / 4 }),
          withTiming(-SHAKE_PX, { duration: SHAKE_MS / 2 }),
          withTiming(0, { duration: SHAKE_MS / 4 }),
        ),
      );
    },
  };
}
