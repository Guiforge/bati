import type { TFunction } from "i18next";
import { ageOf, shortDate } from "@/components/journal/journalFormat";
import type { WallEntry } from "@/db/journal";
import { isOldRecord } from "@/db/progress";
import { formatTargetValue } from "@/db/targets";
import type { AppLanguage } from "@/stores/settings";

/** The wall's arithmetic and its line of text, apart from the page so they can be checked alone. */

/**
 * When a record fell, said the way its age calls for: "set yesterday", "7 months ago", or the date.
 * Past a year it is the date with its year: "2 years ago" floored two years and eleven months.
 *
 * Exported for the exercise page, which wrote "best 60s" with no date at all while the wall two
 * taps away wrote "Record 1:00 · 10 months ago" about the same hold (exercise sheet audit,
 * 2026-09-15). One reader of "how old is a record", or the two surfaces will drift.
 */
export function recordWhen(t: TFunction, language: AppLanguage, at: Date, now: Date): string {
  const age = ageOf(at, now);
  switch (age.kind) {
    case "today":
      return t("journal.when_set_today");
    case "yesterday":
      return t("journal.when_set_yesterday");
    case "months":
      return t("journal.months_ago", { count: age.count });
    default:
      return shortDate(language, at, now);
  }
}

/** Stands in for the date inside a translated line, so the date can be cut out and made a link. */
const WHEN_MARK = "⁣";

/**
 * The line under a movement, in three parts: what comes before the record's date, the date, and
 * what comes after. Cut on a mark rather than built from pieces, so each language keeps its own
 * word order around the date.
 */
export function wallSub(
  t: TFunction,
  language: AppLanguage,
  entry: WallEntry,
  now: Date,
): { before: string; when: string; after: string } {
  if (entry.best == null || entry.lastHitAt == null) {
    return { before: t("journal.wall_never"), when: "", after: "" };
  }
  const value = (v: number) => formatTargetValue({ type: entry.type, value: v }, language);
  const best = value(entry.best);
  // A count says it is reps; a hold already reads as a clock. Null: no last result under the record.
  const under = (v: number | null) =>
    v == null ? "" : entry.type === "time" ? value(v) : `${value(v)} ${t("journal.unit_reps")}`;
  let line: string;
  if (isOldRecord(entry, now) && entry.seasonBest != null) {
    line = t("journal.wall_sub_season", {
      last: under(entry.last),
      season: value(entry.seasonBest),
      best,
      when: WHEN_MARK,
    });
  } else if (entry.last != null && entry.last < entry.best) {
    // The last result is always there when it is under the record: it is the number a hero
    // compares the target against, and an audit found it hidden on the one row it mattered most.
    line = t("journal.wall_sub_last", { best, when: WHEN_MARK, last: under(entry.last) });
  } else {
    line = t("journal.wall_sub", { best, when: WHEN_MARK });
  }
  const [before = "", after = ""] = line.split(WHEN_MARK);
  return { before, when: shortDate(language, entry.lastHitAt, now), after };
}
