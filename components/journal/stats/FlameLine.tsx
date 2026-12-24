import type { TFunction } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { Flame } from "@/components/icons";
import { shortDate, withHandMark } from "@/components/journal/journalFormat";
import { NMuted, NNum, NText } from "@/components/journal/nocturne";
import { getDateTimeFormat } from "@/constants/dateFormatters";
import { flameChip } from "@/db/streaks";
import { formatCount } from "@/db/targets";
import { type AppLanguage, useSettingsStore } from "@/stores/settings";
import type { JournalStats } from "./useJournalStats";

/** The rule behind the count, as the line unfolds it. */
function flameRule(t: TFunction, language: AppLanguage, stats: JournalStats): string {
  const { flame, now, flameSpan } = stats;

  // The two dates the count can be checked against: "1,104 days" is lit days, not first session to
  // last, because the flame holds up to two weeks past a session.
  const since = !flameSpan
    ? ""
    : flame.dormant > 0
      ? t("journal.flame_span", {
          from: shortDate(language, flameSpan.from, now),
          to: shortDate(language, flameSpan.to, now),
        })
      : t("journal.flame_since", { date: shortDate(language, flameSpan.from, now) });

  const best = flame.bestIsCurrent
    ? t("journal.flame_best_now")
    : flame.bestEndedOn && flame.best > 0
      ? t("journal.flame_best_ended", {
          // `count` picks the plural form, `days` is what the line prints: a formatted "1,822" is
          // not a number i18next can pluralise on.
          count: flame.best,
          days: formatCount(language, flame.best),
        })
      : "";
  // Short of the quota, the note says how many are missing: "2 keep it lit" beside "0 days lit"
  // after a first session told a new hero she had failed, not that one more would do it.
  return [
    // The window counts sessions the hero wrote down too; the bracket says how many.
    withHandMark(t, t("journal.flame_window", { count: flame.inWindow }), stats.handInWindow),
    // The playable half of the rule, said before "N more": without it "45 asleep" over "4 more"
    // reads as "four sessions this week or I lose everything".
    flame.dormant > 0 ? t("journal.flame_dormant_note") : "",
    flame.inWindow < flame.quota
      ? t("journal.flame_more", { count: flame.quota - flame.inWindow })
      : t("journal.flame_quota", { count: flame.quota }),
    // The date a hero resting today wants: lit until when.
    flame.litUntil
      ? t("journal.flame_until", { date: shortDate(language, flame.litUntil, now) }).replace(
          /\.\.$/,
          ".",
        )
      : "",
    // An abbreviated month ends with its own dot ("5 sept."): the sentence's full stop is then one too many.
    since.replace(/\.\.$/, "."),
    best,
  ]
    .filter(Boolean)
    .join(" ");
}

/** One dot per day of the last seven, gold when it holds a session or an outing. */
function WeekDots({ week, now }: { week: JournalStats["week"]; now: Date }) {
  const language = useSettingsStore((s) => s.language);
  const weekday = getDateTimeFormat(language, { weekday: "narrow" });
  return (
    <XStack gap={2}>
      {week.map((day, index) => {
        const date = new Date(now);
        date.setDate(date.getDate() - (week.length - 1 - index));
        return (
          <YStack key={date.getDate()} width={20} items="center" gap={3}>
            <YStack height={12} justify="center">
              <YStack
                width={day ? 12 : 8}
                height={day ? 12 : 8}
                rounded={6}
                bg={day ? "resourceGold" : "ink800"}
              />
            </YStack>
            <NMuted fontSize={11} lineHeight="14px">
              {weekday.format(date)}
            </NMuted>
          </YStack>
        );
      })}
    </XStack>
  );
}

/** The flame in one line, the last seven days beside it. A tap unfolds the rule behind the count. */
export function FlameLine({ stats }: { stats: JournalStats }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const [open, setOpen] = useState(false);
  const { flame, now } = stats;

  // Lit, banked (with no figure before the first lit day) or the total of lit days: one rule,
  // shared with the widget.
  const chip = flameChip(flame);
  const label =
    chip.kind === "banked"
      ? t("journal.flame_dormant")
      : chip.kind === "total"
        ? t("journal.flame_total", { count: chip.count })
        : t("journal.flame_lit", { count: flame.current });
  const figure = chip.count === null ? null : formatCount(language, chip.count);

  return (
    <YStack testID="journal-flame" px="5">
      {/* Wraps: at 320 dp and large text the days drop under the count rather than over it. */}
      <XStack
        testID="journal-flame-line"
        items="center"
        justify="space-between"
        flexWrap="wrap"
        columnGap={8}
        rowGap={4}
        minH={48}
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${figure === null ? label : `${figure} ${label}`}. ${t("journal.flame_window", { count: flame.inWindow })}`}
        opacity="press:0.85"
      >
        <XStack items="center" gap={6} shrink={1}>
          <Flame size={20} color={flame.litUntil ? "resourceGold" : "muted"} strokeWidth={2.5} />
          {figure === null ? null : (
            <NNum fontSize={19} lineHeight="24px">
              {figure}
            </NNum>
          )}
          <NText shrink={1} fontSize={12} lineHeight="15px" color="textSecondary">
            {label}
          </NText>
        </XStack>
        <WeekDots week={stats.week} now={now} />
      </XStack>
      {open ? (
        <NMuted testID="journal-flame-rule" pb={8} lineHeight="17px">
          {flameRule(t, language, stats)}
        </NMuted>
      ) : null}
    </YStack>
  );
}
