import { useEffect, useRef } from "react";
import { useCountdownCues } from "@/hooks/useCountdownCues";
import { useHaptics } from "@/hooks/useHaptics";

/**
 * The seconds before an upside-down hold counts (`kickUpSeconds`): 3-2-1 and "go", and a vibration,
 * since nobody reads a screen while kicking up.
 */
export function useKickUp(leadSeconds: number): void {
  const { mediumImpact } = useHaptics();
  useCountdownCues(leadSeconds, "go");
  const previous = useRef(leadSeconds);
  useEffect(() => {
    if (previous.current > 0 && leadSeconds === 0) mediumImpact();
    previous.current = leadSeconds;
  }, [leadSeconds, mediumImpact]);
}
