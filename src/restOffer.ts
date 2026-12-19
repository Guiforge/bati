import { getSessionAggregates } from "@/db/completed";
import { getPreference, preferences, setPreference } from "@/db/preferences";
import { getQuestConfig } from "@/db/questConfig";
import { isUserQuest, type Quest } from "@/db/quests";

/** Rests cut short in one session before the setting is worth a word: fewer is a busy evening. */
export const REST_OFFER_AFTER_CUTS = 3;
/** Past the sessions that offer the reminder in the same place (`WIN_OFFER_SESSIONS`). */
export const REST_OFFER_AFTER_SESSIONS = 5;
/** Twice, because on a small screen the card sits under the fold and can be missed once. */
export const REST_OFFER_MAX_SHOWN = 2;

const SHOWN = "restOfferShown";

async function timesShown(): Promise<number> {
  return Number(await getPreference(SHOWN)) || 0;
}

/**
 * Whether the victory screen offers "Rest between exercises" (issue #199: a hero skipped every
 * rest by hand, not knowing it could be set). Only where the setting would change something: never
 * chosen yet, and a quest that follows it, so not one the hero wrote or gave its own rest.
 */
export async function restOfferDue(cutShort: number, quest: Quest): Promise<boolean> {
  if (cutShort < REST_OFFER_AFTER_CUTS || isUserQuest(quest)) return false;
  const [shown, chosen, config, { totalSessions }] = await Promise.all([
    timesShown(),
    preferences.getRestDefault(),
    getQuestConfig(quest.id, { raw: true }),
    getSessionAggregates(),
  ]);
  return (
    shown < REST_OFFER_MAX_SHOWN &&
    chosen === null &&
    config?.restSeconds === undefined &&
    totalSessions >= REST_OFFER_AFTER_SESSIONS
  );
}

/** One more showing. A choice needs no mark of its own: it fills the setting, which ends the offer. */
export async function noteRestOfferShown(): Promise<void> {
  await setPreference(SHOWN, String((await timesShown()) + 1));
}
