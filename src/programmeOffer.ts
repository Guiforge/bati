import { count } from "drizzle-orm";
import { db, schema } from "@/db/client";
import { getPreference, preferences, setPreference } from "@/db/preferences";

// Device-local (db/backup.ts), like the other Home offers.
const CLOSED = "programmeOfferClosed";

/** The offer is for the first days: ignored that long, it leaves its place to the others. */
export const PROGRAMME_OFFER_UNTIL_SESSIONS = 5;

/**
 * Whether Home says what a programme is: once a first session is behind the hero, while no
 * programme was ever begun, and never again once answered. After the first session the village's own
 * guide speaks: this waits for the visit after it, or for a second session (villagers can be off).
 */
export async function programmeOfferDue(): Promise<boolean> {
  if ((await getPreference(CLOSED)) === "true") return false;
  const [[done], [runs], guides] = await Promise.all([
    db.select({ n: count() }).from(schema.completedQuest),
    db.select({ n: count() }).from(schema.adventureRuns),
    preferences.getGuidesSeen(),
  ]);
  const sessions = done?.n ?? 0;
  const settled = sessions >= 2 || (sessions === 1 && guides.includes("guide_village"));
  return settled && sessions < PROGRAMME_OFFER_UNTIL_SESSIONS && (runs?.n ?? 0) === 0;
}

export function closeProgrammeOffer(): Promise<void> {
  return setPreference(CLOSED, "true");
}
