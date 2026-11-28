import { createContext } from "react";
import type { SharedValue } from "react-native-reanimated";
import type { WavePlan, WaveSegment } from "@/src/engine/behaviour/plan";

/** The door stops of a wave by building id, its seated effects, the wave's start and the clock: one value per wave, never per segment. */
export type Doors = {
  stops: Readonly<Record<string, readonly WaveSegment[]>>;
  startMs: number;
  t: SharedValue<number>;
  /** The building effects seated this wave, by candidate id (G8L-19). */
  effects: ReadonlySet<string>;
};
export const DoorsContext = createContext<Doors | null>(null);

/** The candidate ids the wave seats, what BuildingEffects mounts; with no wave (reduced motion) wave 0's, so a still map is lit. */
export const seatedIds = (
  wave: WavePlan | null,
  still: () => WavePlan["effectsOn"],
): ReadonlySet<string> =>
  new Set((wave?.effectsOn ?? still()).flatMap((f) => (f.id ? [f.id] : [])));
