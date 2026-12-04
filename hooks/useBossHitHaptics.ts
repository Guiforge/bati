import { useEffect, useRef } from "react";
import { useHaptics } from "@/hooks/useHaptics";
import { useSessionStore } from "@/stores/session";

/**
 * A critical hit, and the blow that fells the boss, are felt in the hand: `success`, a pattern
 * `heavyImpact` (every ordinary set) never makes.
 *
 * Mounted by the session screen, which lives the whole session. The arena cannot own this: the
 * store lands the hit and moves to the next step in one write, so the arena that was looking at
 * the hit is gone in the same render. Once per hit, keyed on its identity; the hit already in the
 * store when the screen mounts (a resumed session) is not replayed. A hit that finishes the
 * session is left to the victory screen's own `success()` once the save lands, so the killing
 * blow of the last set buzzes once, not twice.
 */
export function useBossHitHaptics(): void {
  const { success } = useHaptics();
  const lastDamage = useSessionStore((s) => s.lastDamageResult);
  const hp = useSessionStore((s) => s.bossFight?.currentHp ?? null);
  const finished = useSessionStore((s) => s.status === "finished");
  const felt = useRef(lastDamage);
  useEffect(() => {
    if (!lastDamage || felt.current === lastDamage) return;
    felt.current = lastDamage;
    if (finished) return;
    if (lastDamage.isCritical || (hp !== null && hp <= 0)) success();
  }, [lastDamage, hp, finished, success]);
}
