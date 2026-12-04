import { createContext } from "react";
import type { SharedValue } from "react-native-reanimated";
import type { RitualKind } from "@/src/engine/behaviour/ritual";
import type { Point } from "@/src/engine/core/projection";
import type { GrowthApi } from "../runtime/useGrowth";

/** The growth moment the map is playing, for the kinds that draw it (null outside a moment). */
export const MomentContext = createContext<GrowthApi["moment"]>(null);

/** The reader-clock instant the village is quiet until, null when it is not quiet. */
export const QuietContext = createContext<number | null>(null);
/** The pulse crossing the map (null outside the pulse step). */
export const PulseContext = createContext<GrowthApi["pulse"]>(null);

/** One entity's part in the change ritual (G8L-24): its start on the ritual's clock and how it plays. */
export type RitualStart = {
  delay: number;
  kind: RitualKind | "fade";
  /** A rank's scaffold top: the higher painted row of the old and the new body, map dp. */
  top?: number;
  /** The puffs' size (a level's beats grow toward its main piece). */
  grow?: number;
  /** The new body's windows and fires, map dp, bottom first: the peak lights them one after the other. */
  windows?: readonly Point[];
};
/** The change ritual the map is playing: its one clock and the entities in it, by entity id. */
export const RitualContext = createContext<{
  t: SharedValue<number>;
  starts: ReadonlyMap<string, RitualStart>;
} | null>(null);
/** Reduced motion with the ritual on: a building whose painting changes cross-fades from the old one. */
export const CrossFadeContext = createContext(false);
/** G8L-57: the ready buildings under a light column (brightened). G8L-61: the selected one is drawn again over the focus (Overlay.tsx Lifted), so its own host no longer pops. */
export const LitContext = createContext<readonly string[]>([]);
