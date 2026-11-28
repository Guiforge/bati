import { useEffect, useRef } from "react";
import type { QualityLevel } from "@/src/engine/scene/types";
import { openQualityAt } from "./villageRuntime";

/** `open` is the level of the process's first mount (open levers); `live` is the requested one. */
export function useQuality(
  requested: QualityLevel,
  onQualityChange?: (level: QualityLevel) => void,
): { live: QualityLevel; open: QualityLevel } {
  const open = openQualityAt(requested);
  const mounted = useRef(false);
  // Keyed on `requested` alone: the first run is the mount; a return to the open level is a change too,
  // or the stored level would keep the one the player left.
  // biome-ignore lint/correctness/useExhaustiveDependencies: raised once per change of the request, not per new callback
  useEffect(() => {
    if (mounted.current) onQualityChange?.(requested);
    mounted.current = true;
  }, [requested]);
  return { live: requested, open };
}
