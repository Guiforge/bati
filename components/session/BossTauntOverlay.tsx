import { useEffect, useRef, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { YStack } from "tamagui";
import { Card } from "@/components/common/Card";
import { Paragraph } from "@/components/common/Paragraph";
import { HUD_HEIGHT } from "@/components/session/sessionArt";
import { bossDepartureLine, bossVoice } from "@/constants/bosses";
import type { DamageResult } from "@/db/bossFights";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useSessionStore } from "@/stores/session";
import { useSettingsStore } from "@/stores/settings";
import { getHpPercent, getPhaseFromHp } from "./bossPhase";

/** How long a line stays up before the boss goes quiet again. */
const TAUNT_MS = 4000;

/** Order is deliberate: a cornered boss answers its own state before it answers your hit. */
function momentOf(
  phase: number,
  hit: Pick<DamageResult, "isCritical" | "resistancePenalty">,
): "enrage" | "crit" | "resist" | "idle" {
  if (phase === 4) return "enrage";
  if (hit.isCritical) return "crit";
  return hit.resistancePenalty ? "resist" : "idle";
}

export function BossTauntOverlay() {
  const bossFight = useSessionStore((s) => s.bossFight);
  const lastDamage = useSessionStore((s) => s.lastDamageResult);
  const status = useSessionStore((s) => s.status);
  const language = useSettingsStore((s) => s.language);
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const [taunt, setTaunt] = useState<string | null>(null);

  const isActive = status === "running" || status === "resting";

  // The boss speaks when it is hit, not when a timer says so.
  //
  // It used to fire on a random 15-45 s schedule from one ten-line pool shared by all six bosses,
  // which meant it talked over your set about nothing in particular. `lastDamageResult` already
  // changes identity on exactly the moments worth reacting to, so the whole scheduler goes away
  // and the pool is chosen by what just happened.
  useEffect(() => {
    if (!bossFight || !isActive || !lastDamage || lastDamage.damage <= 0) return;

    // The blow that fells it: a boss at 0 HP taunting "this bar is mine!" read as a bug. It says
    // its leaving line, or nothing for a boss without one.
    if (lastDamage.defeated) {
      setTaunt(bossDepartureLine(bossFight, language) ?? null);
      const id = setTimeout(() => setTaunt(null), TAUNT_MS);
      return () => clearTimeout(id);
    }

    const voice = bossVoice(bossFight.imagePath);
    const phase = getPhaseFromHp(getHpPercent(lastDamage.newHp, bossFight.totalHp));

    const moment = momentOf(phase, lastDamage);
    // The hero's lines (0077) join the painted pool, in every language, as their titles do. A
    // resisted hit keeps the painted lines only.
    const own = moment === "resist" ? [] : (bossFight.bossLines?.[moment] ?? []);
    const lines = [...voice[moment][language], ...own];
    // Modulo a non-empty pool, so always in range; the type does not know that.
    setTaunt(lines[Math.floor(Math.random() * lines.length)] ?? null);

    const id = setTimeout(() => setTaunt(null), TAUNT_MS);
    return () => clearTimeout(id);
  }, [bossFight, lastDamage, isActive, language]);

  // The hero's opening line, once, as the first set starts (0077 voice, `intro`). A hit within the
  // four seconds replaces it; the painted bosses have none, so nothing changes for them.
  const intro = bossFight?.bossLines?.intro[0];
  const opened = useRef(false);
  useEffect(() => {
    if (!intro || status !== "running" || opened.current) return;
    opened.current = true;
    setTaunt(intro);
    // Not cleared when the status moves on: a pause inside the four seconds kept the line up
    // until the first hit. A timer that outlives the screen sets state on nothing, harmlessly.
    setTimeout(() => setTaunt((now) => (now === intro ? null : now)), TAUNT_MS);
  }, [intro, status]);

  if (!taunt || !isActive) return null;
  const resting = status === "resting";

  return (
    // Anchored to the arena's TOP, under the HUD, as if the boss spoke from near its head. It
    // cannot measure the arena — this renders above every session view — and the arena's height is
    // only a floor (it grows into whatever the counter and the CTA leave), so nothing may anchor
    // to its bottom: that is where the name and the HP gauge sit.
    // Non-interactive: a decorative bubble must never swallow a tap aimed at the session.
    <YStack
      position="absolute"
      pointerEvents="none"
      transition={reducedMotion ? undefined : "bouncy"}
      opacity={reducedMotion ? undefined : "enter:0 exit:0"}
      scale={reducedMotion ? undefined : "enter:0.5 exit:0.5"}
      y={reducedMotion ? undefined : "enter:-20px exit:-20px"}
      style={{
        // Under whatever the screen puts above it, which is not the same thing on the two
        // screens the boss speaks on: the arena while the set runs, the flame header once it is
        // over, because a rest looks the same whether or not a boss is being fought. Neither is
        // measured; both are fixed by construction in `sessionArt.ts`. On a rest the bubble sits
        // over the decorative header, wide and short: under the boss strip it covered the clock
        // the hero is reading, and over the strip it hid the bar.
        ...(resting
          ? { top: insets.top + 8, left: 20, right: 64 }
          : { top: insets.top + HUD_HEIGHT + 16, right: 20 }),
        zIndex: 1000,
      }}
    >
      {/* The arena already shows the boss's real art — the bubble only needs its voice, and its
          tail points back up at the portrait. */}
      <Card
        bg="surface"
        p="3"
        rounded="4"
        borderWidth={1}
        borderColor="borderStrong"
        maxW={resting ? undefined : 180}
        // The tail points at the portrait: up-right in the arena, down-left at the rest strip.
        style={resting ? { borderBottomLeftRadius: 0 } : { borderTopRightRadius: 0 }}
      >
        <Paragraph color="text" fontWeight="700" fontSize={14}>
          {taunt}
        </Paragraph>
      </Card>
    </YStack>
  );
}
