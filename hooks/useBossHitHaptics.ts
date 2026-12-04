import { useEffect, useRef } from "react";
import { useHaptics } from "@/hooks/useHaptics";
import { useSessionStore } from "@/stores/session";

/**
 * A critical hit, and the blow that fells the boss, are felt in the hand: `success`, a pattern
 * `heavyImpact` (every ordinary set) never makes.
 *
 * Mounted by the session screen, which lives the whole session. The arena cannot own this: the
 * store lands the hit and moves to the next step in one write, so the arena that was looking at
 * the hit is gone in the same render. Keyed on the hit count, not on the hit object: a correction
 * of the last set (`updateLastResult`) rebuilds the object but replaces the last entry, so the
 * count holds and the hand is not buzzed again. The count already in the store when the screen
 * mounts (a resumed session) is not replayed. A hit on the last set of the session is left to the
 * victory screen's own `success()` once the save lands, whether the store went to `finished` or to
 * the last rest, so the killing blow of the last set buzzes once, not twice.
 */
export function useBossHitHaptics(): void {
  const { success } = useHaptics();
  const hits = useSessionStore((s) => s.pendingDamage.length);
  const seen = useRef(hits);
  useEffect(() => {
    const grew = hits > seen.current;
    seen.current = hits;
    if (!grew) return;
    const { pendingDamage, bossFight, status, quest, currentExerciseIndex } =
      useSessionStore.getState();
    const lastSet =
      status === "finished" || (quest !== null && currentExerciseIndex >= quest.exercises.length);
    if (lastSet) return;
    const newest = pendingDamage[pendingDamage.length - 1];
    if (newest?.isCritical || (bossFight && bossFight.currentHp <= 0)) success();
  }, [hits, success]);
}
