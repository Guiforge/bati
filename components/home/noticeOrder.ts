/**
 * One notice on Home at a time, the first present in this order (roadmap P-05). Protect and the
 * password check are not in the roadmap's list: they keep today's relative order, protect before
 * the reminder it used to silence, the password check last as the quietest line.
 *
 * "rhythm" is the running pause or light week (`RhythmLine`): it used to sit under the notice as a
 * second card, which pushed "Voir la quête" below the fold at 130 % text. It shares the light
 * week's rank (the offer and the running week never coexist) and so outranks the backup card.
 *
 * "breakOffer" (a flame a week idle, `src/breakOffer.ts`) is time-sensitive, so it sits above the
 * housekeeping cards; "zone" (the zone being spared) is information only and the quietest but one.
 *
 * "xpRepair" (XP given back, `db/xpRepair.ts`) is shown once in a hero's life and explains a number
 * that just moved, so it speaks before the notes of the version that moved it.
 *
 * "programme" (what a programme is, `src/programmeOffer.ts`) comes after the
 * backup and the reminder: left unanswered, it must hide neither. Gone for good once answered.
 *
 * A-01 "recul" inserts between "sync" and "lightWeek" ("semaine légère", E-03, is in).
 */
export const NOTICE_ORDER = [
  "recovery",
  "sync",
  "lightWeek",
  "rhythm",
  "breakOffer",
  "xpRepair",
  "whatsNew",
  "update",
  "protect",
  "reminder",
  "programme",
  "widget",
  "zone",
  "passwordCheck",
] as const;

export type NoticeKind = (typeof NOTICE_ORDER)[number];

export function pickNotice(present: ReadonlySet<NoticeKind>): NoticeKind | null {
  return NOTICE_ORDER.find((kind) => present.has(kind)) ?? null;
}
