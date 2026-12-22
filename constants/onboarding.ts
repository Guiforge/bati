/**
 * The on-ramp quest, named once.
 *
 * About eleven minutes, five movements, no equipment, authored for a hero's first day. The title is the
 * identifier on purpose: the quest is seeded by an immutable migration
 * (drizzle/0016_seed_new_quests.sql) that keys on this exact string, so it cannot be looked up by
 * id and it must never be re-typed at a second call site.
 *
 * Home recommends it to a hero with no session yet (`db/homeOffer.ts`).
 */
export const FIRST_QUEST_TITLE = "The Squire's Awakening";

/**
 * The names a new village can arrive with, so the only mandatory step of onboarding needs no
 * keyboard: one is drawn, the hero keeps it or types their own. One list for every language,
 * because a place name is not translated. Each fits the 3 to 20 characters the field accepts.
 */
export const VILLAGE_NAMES = [
  "Kerbati",
  "Rochebrune",
  "Hautevigie",
  "Pierrefeu",
  "Brumeval",
  "Boisfer",
  "Montclair",
  "Valombre",
  "Ferrance",
  "Grandgué",
  "Clairmont",
  "Sombrepin",
  "Hauterive",
  "Pontfer",
  "Hurlevent",
  "Fort-Chêne",
  "Roc-Ardent",
  "Val-Hardi",
  "Bourg-Tison",
  "Haut-Rempart",
] as const;
