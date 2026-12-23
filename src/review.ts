import { getSessionAggregates } from "@/db/completed";
import { getPreference, setPreference } from "@/db/preferences";
import { DISTRIBUTION } from "@/src/distribution";
import { playModule } from "@/src/purchaseSource";
import { reportError } from "@/src/reportError";

/** Device-local (db/backup.ts): another phone's answer is not this one's. */
const ASKED_KEY = "reviewAsked";
const FIFTH = 5;

/**
 * Asks Google Play's in-app review once, after a saved session that earned it: a boss felled today,
 * a tier up, or the fifth session. Never at the first. No-op off the play channel or without the
 * module. Never throws: it runs behind the victory screen.
 */
export async function maybeAskForReview(saved: {
  tierUp: boolean;
  bossDefeated: boolean;
}): Promise<void> {
  if (DISTRIBUTION !== "play" || !playModule) return;
  try {
    const { totalSessions } = await getSessionAggregates();
    if (totalSessions <= 1) return;
    if (!(saved.tierUp || saved.bossDefeated || totalSessions === FIFTH)) return;
    if ((await getPreference(ASKED_KEY)) === "1") return;
    // Written first: a crash or a second mount must not ask twice.
    await setPreference(ASKED_KEY, "1");
    await playModule.requestReview();
  } catch (error) {
    reportError("review.ask", error);
  }
}
