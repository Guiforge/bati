import { useEffect, useState } from "react";
import { AccessibilityInfo, AppState } from "react-native";
import {
  cancelAnimation,
  Easing,
  type SharedValue,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { LIFE_EASE_MS, lifeEnd, restPose } from "@/src/engine/core/time";
import type { QualityLevel } from "@/src/engine/scene/types";
import * as content from "../content";
import { bridgeClock, installedBridge } from "../dev/bridge";
import { villageRuntime } from "./villageRuntime";

export type ClockModes = {
  focused: boolean;
  reducedMotion: boolean;
  fige: boolean;
  e2e: boolean;
  /** A drawer over the map with nothing playing on it: stops the clock like a mode. Read by useClock only, never mixed with `focused`. */
  paused: boolean;
};

/**
 * Real ms until a clock at `now`, whose life ends at `end`, reads `due`: the clock's own ms, stretched over its last
 * LIFE_EASE_MS. The only place clock ms become real ms (runtime, not simulation: it reads the inexact Math.sqrt the core may not). Never negative, and never past `end`, where the clock stops.
 */
export function realWait(now: number, due: number, end: number): number {
  const from = end - LIFE_EASE_MS;
  const real = (x: number) =>
    x <= from ? x : from + 2 * (LIFE_EASE_MS - Math.sqrt(LIFE_EASE_MS * Math.max(0, end - x)));
  return Math.max(0, real(due) - real(now));
}

/** Two frames: the JS timer and the clock's shared value are never closer than that. */
const FRAME_SLACK_MS = 34;

/**
 * Runs `run` when the clock `t` reads `due`, and returns its cancel. The first wait is the shortest one (a clock
 * never outruns real time); it looks again then, since only by then is it known whether a touch moved the life's
 * ease (realWait) away from `due`.
 * shortcut: a touch inside the ease itself leaves the look up to a second late; a caller that cares re-arms on the touch (useHeldInput's poll).
 */
export function atClock(
  t: SharedValue<number>,
  end: SharedValue<number>,
  due: number,
  run: () => void,
): () => void {
  let id: ReturnType<typeof setTimeout>;
  const wait = (ms: number) => {
    id = setTimeout(() => {
      const left = realWait(t.get(), due, end.get());
      if (left > FRAME_SLACK_MS) wait(left);
      else run();
    }, ms);
  };
  wait(due - t.get());
  return () => clearTimeout(id);
}

// Max: a second map that never ran (or ran less) cannot roll the shared clock back.
const store = (t: number) => {
  villageRuntime.t = Math.max(villageRuntime.t, t);
};

/**
 * The one clock of the village: runs for the quality's life after focus or a touch, then rests on a pose.
 * `waves` is the wave chain: a consumer reads the running wave's start as
 * `waveStartAt(first.get(), end.get(), t.get())` in a worklet. Under the atelier bridge no chain
 * starts (both stay -1): the atelier moves time by hand.
 */
export function useClock(
  quality: QualityLevel,
  modes: ClockModes,
): {
  t: SharedValue<number>;
  touch: () => void;
  waves: { first: SharedValue<number>; end: SharedValue<number> };
} {
  const life = content.mapMeta.quality[quality].lifeAfterTouchMs;
  const t = useSharedValue(villageRuntime.t);
  const first = useSharedValue(-1);
  const end = useSharedValue(-1);
  const [reader, setReader] = useState<boolean | null>(null);
  const [front, setFront] = useState(AppState.currentState !== "background");
  const active =
    installedBridge() === undefined &&
    front &&
    !modes.paused &&
    modes.focused &&
    !modes.reducedMotion &&
    !modes.fige &&
    !modes.e2e &&
    reader === false;

  useEffect(() => {
    let heard = false;
    // A failed query reads as a reader on: the clock staying still is the safe side, nothing is lost.
    AccessibilityInfo.isScreenReaderEnabled().then(
      (on) => {
        if (!heard) setReader(on);
      },
      () => {
        if (!heard) setReader(true);
      },
    );
    const sub = AccessibilityInfo.addEventListener("screenReaderChanged", (on) => {
      heard = true;
      setReader(on);
    });
    return () => sub.remove();
  }, []);

  // Only "background" stops (Android has no "inactive"; an unknown state under jest runs). The app in the background stops the clock like a focus loss; its return starts a new life.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => setFront(s !== "background"));
    return () => sub.remove();
  }, []);

  // The atelier moves time by hand: exactly ms, nothing else.
  useEffect(() => {
    if (!installedBridge()) return;
    bridgeClock((ms) => {
      t.set(t.get() + ms);
      store(t.get());
    });
    return () => bridgeClock(null);
  }, [t]);

  // Plain JS: its timing config is an object literal, not allowed in a worklet.
  const start = () => {
    const from = t.get();
    // A stopped clock (life over, or a mode ended the wave) starts a new chain; a touch mid-life only extends it.
    const fresh = from >= end.get();
    // `first` is never read back after being set: a shared value written from JS is not there yet.
    const head = fresh ? from : first.get();
    if (fresh) first.set(from);
    const target = lifeEnd(head, from, life);
    end.set(target);
    // Linear at the clock's own speed, then the last LIFE_EASE_MS (or all of a shorter life) out-quad over twice the time.
    // Out-quad opens at slope 1 over its double duration: no kink where the two meet. The callback is on the
    // second part only, so it fires when the whole life is done; a cancel stops both.
    const ease = Math.min(LIFE_EASE_MS, target - from);
    t.set(
      withSequence(
        withTiming(target - ease, { duration: target - ease - from, easing: Easing.linear }),
        withTiming(target, { duration: 2 * ease, easing: Easing.out(Easing.quad) }, (done) => {
          "worklet";
          if (done) scheduleOnRN(store, target);
        }),
      ),
    );
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: only `active` starts or stops the clock; a quality change mid-life waits for the next touch, never restarts an ended life
  useEffect(() => {
    if (active) start();
    else {
      cancelAnimation(t);
      t.set(restPose(t.get()));
      // A mode arriving mid-wave ends the wave at this rest pose.
      end.set(t.get());
    }
    return () => {
      cancelAnimation(t);
      store(t.get());
    };
  }, [active]);

  // shortcut: called from the map's onTouchStart on the JS thread; G6's gesture handler needs a worklet hop.
  const touch = () => {
    if (active) start();
  };
  return { t, touch, waves: { first, end } };
}
