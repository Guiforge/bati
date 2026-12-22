import type { TFunction } from "i18next";
import { chronicleStats } from "@/components/share/shareStats";
import { formatDay } from "@/constants/dateFormatters";
import type { Chronicle } from "@/db/chronicle";
import type { DistanceUnit } from "@/db/preferences";
import type { AppLanguage } from "@/src/i18n/deviceLanguage";
import type { PanelKind } from "./panels";

/** The chronicler's lines, taken in turn, so two months in a row never open on the same one. */
const CAPTIONS: Record<Exclude<PanelKind, "final">, readonly [string, string, string]> = {
  bosses: [
    "chronicle.panels.bosses_caption",
    "chronicle.month.bosses_window",
    "chronicle.month.bosses_door",
  ],
  feat: ["chronicle.panels.path_caption", "chronicle.month.path_steps", "chronicle.month.path_far"],
  exercise: [
    "chronicle.panels.exercise_caption",
    "chronicle.month.exercise_twice",
    "chronicle.month.exercise_page",
  ],
  village: [
    "chronicle.panels.village_caption",
    "chronicle.month.village_drawing",
    "chronicle.month.village_noise",
  ],
  months: [
    "chronicle.month.tower_plain",
    "chronicle.month.tower_watch",
    "chronicle.month.tower_seat",
  ],
};

/** "January", as a line opens with it. */
export function monthName(language: AppLanguage, month: Date): string {
  const name = formatDay(language, month, { month: "long" });
  return name.charAt(0).toLocaleUpperCase(language) + name.slice(1);
}

export type Said = { caption: string; sub: string | undefined; before: string };

/** What a panel says when it stands for a month in place of a year. */
export function monthWords(
  chronicle: Chronicle,
  kind: Exclude<PanelKind, "final">,
  { t, language, unit }: { t: TFunction; language: AppLanguage; unit: DistanceUnit },
): Said {
  const month = monthName(language, chronicle.to);
  const [sessions] = chronicleStats(chronicle, t, language, unit);
  const turn = chronicle.to.getFullYear() * 12 + chronicle.to.getMonth();
  return {
    caption: t(CAPTIONS[kind][turn % 3] ?? CAPTIONS[kind][0]),
    // The tower's title is already the count, and its foot the month.
    sub:
      kind === "months"
        ? undefined
        : t("chronicle.month.sub", { month, sessions: `${sessions?.value} ${sessions?.label}` }),
    before: t("chronicle.month.before"),
  };
}
