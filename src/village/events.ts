import type { Point } from "@/src/engine/core/projection";
import type { BuildingId } from "@/src/engine/scene/types";

export type VillageEvent =
  | {
      type: "claimRequested";
      ids: readonly BuildingId[];
      via: "map" | "sheet" | "list";
      stages: readonly BuildingId[];
    }
  | { type: "tick"; now: number }
  | { type: "skip" }
  | { type: "unmounted" }
  | { type: "motionReduced" }
  | { type: "sessionCompleted"; key: string }
  | { type: "tap"; point: Point }
  | { type: "levelUp" }
  | { type: "lightChanged"; light: "day" | "night" }
  | { type: "focus" }
  | { type: "touch" }
  | { type: "screenReaderChanged"; on: boolean };
