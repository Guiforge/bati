import { Image } from "expo-image";
import { useRouter } from "expo-router";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";
import { XStack, YStack } from "tamagui";
import { Dumbbell, Map as MapIcon, PenLine } from "@/components/icons";
import { monthTitle, withHandMark } from "@/components/journal/journalFormat";
import { NBlock, NHeaderRow, NMuted, NText, NTitle } from "@/components/journal/nocturne";
import { getQuestThumb } from "@/constants/assetMap";
import { getDateTimeFormat } from "@/constants/dateFormatters";
import { dayKey } from "@/db/dates";
import type { JournalDay } from "@/db/journal";
import { type AppLanguage, useSettingsStore } from "@/stores/settings";
import { Legend } from "./Legend";
import type { JournalStats } from "./useJournalStats";

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

const onDay = (from: Date, offset: number) =>
  new Date(from.getFullYear(), from.getMonth(), from.getDate() + offset);
/** Monday of `date`'s week: 0 to 6 days back. */
const mondayOf = (date: Date) => onDay(date, -((date.getDay() + 6) % 7));

/**
 * The weeks drawn, each seven days or blanks: the month, or after a break the last four weeks, or
 * for a beginner two.
 */
function calendarWeeks(now: Date, weeksBack: number | null): (Date | null)[][] {
  const first =
    weeksBack === null
      ? new Date(now.getFullYear(), now.getMonth(), 1)
      : onDay(mondayOf(now), -7 * (weeksBack - 1));
  const last =
    weeksBack === null
      ? new Date(now.getFullYear(), now.getMonth() + 1, 0)
      : onDay(mondayOf(now), 6);
  const weeks: (Date | null)[][] = [];
  for (let monday = mondayOf(first); monday <= last; monday = onDay(monday, 7)) {
    weeks.push(
      WEEKDAYS.map((i) => {
        const day = onDay(monday, i);
        return day >= first && day <= last ? day : null;
      }),
    );
  }
  return weeks;
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <YStack width={16} height={16} rounded={8} bg="ink900" items="center" justify="center">
      {children}
    </YStack>
  );
}

/** What a screen reader hears for a day: its date, then everything it held. */
function dayLabel(
  t: TFunction,
  language: AppLanguage,
  date: Date,
  held: JournalDay | undefined,
  today: boolean,
): string {
  const title = held?.quest?.title?.[language] || held?.quest?.title?.en;
  return [
    getDateTimeFormat(language, { day: "numeric", month: "long" }).format(date),
    today ? t("journal.cal_today") : null,
    held?.quest ? title || t("journal.cal_session") : null,
    held?.outings ? t("journal.cal_outing") : null,
    held?.byHand ? t("past_session.hand_mark") : null,
  ]
    .filter(Boolean)
    .join(", ");
}

/** The number sits in a corner of a painting, else in the middle. Today's is on a light disc. */
function DayNumber({
  date,
  onArt,
  today,
  future,
}: {
  date: Date;
  onArt: boolean;
  today: boolean;
  future: boolean;
}) {
  const size = onArt ? 18 : 26;
  const plain = onArt ? "ink900" : undefined;
  const tone = future ? "textSecondary" : "text";
  return (
    <YStack
      minW={size}
      height={size}
      px={3}
      rounded={13}
      bg={today ? "text" : plain}
      items="center"
      justify="center"
    >
      <NText
        fontSize={12}
        lineHeight="15px"
        fontWeight={today ? "700" : "400"}
        color={today ? "ink900" : tone}
        maxFontSizeMultiplier={1.3}
      >
        {date.getDate()}
      </NText>
    </YStack>
  );
}

/** What is not a quest's painting: an outing, a session typed by hand. */
function DayBadges({ held }: { held: JournalDay | undefined }) {
  if (!(held?.outings || held?.byHand)) return null;
  return (
    <XStack position="absolute" r={1} t={1} gap={1}>
      {held.outings ? (
        <Badge>
          <MapIcon size={11} color="text" />
        </Badge>
      ) : null}
      {held.byHand ? (
        <Badge>
          <PenLine size={11} color="text" />
        </Badge>
      ) : null}
    </XStack>
  );
}

function Day({
  date,
  held,
  today,
  future,
}: {
  date: Date;
  held: JournalDay | undefined;
  today: boolean;
  future: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const cover = held?.quest ? getQuestThumb(held.quest.imagePath) : null;
  const number = <DayNumber date={date} onArt={cover !== null} today={today} future={future} />;
  const open = held ? () => router.push(`/journal/${held.sessionId}` as never) : undefined;

  return (
    <YStack
      testID={`journal-day-${dayKey(date)}`}
      flex={1}
      height={44}
      rounded={8}
      overflow="hidden"
      // Not `surface`: the card is painted with it in this theme.
      bg={held && !cover ? "ink800" : undefined}
      opacity={future ? 0.55 : "press:0.8"}
      items="center"
      justify="center"
      accessible
      accessibilityLabel={dayLabel(t, language, date, held, today)}
      accessibilityRole={open ? "button" : undefined}
      onPress={open}
    >
      {cover ? (
        <>
          <Image source={cover} style={StyleSheet.absoluteFill} contentFit="cover" />
          <YStack position="absolute" l={2} b={2}>
            {number}
          </YStack>
        </>
      ) : (
        number
      )}
      {held?.quest && !cover ? (
        <YStack position="absolute" l={2} t={2}>
          <Dumbbell size={11} color="textSecondary" />
        </YStack>
      ) : null}
      <DayBadges held={held} />
    </YStack>
  );
}

/** The month in pictures: each day wears its last quest's painting, and opens that session. */
export function MonthCalendar({ stats }: { stats: JournalStats }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const { now, calendar, month } = stats;
  const weeksBack = stats.comeback ? 4 : stats.progress.firsts.length > 0 ? 2 : null;
  const weeks = calendarWeeks(now, weeksBack);
  const shown = weeks.flat().flatMap((d) => (d ? (calendar.get(dayKey(d)) ?? []) : []));
  // Four weeks away or more: a grid of blanks says nothing the card above has not.
  if (weeksBack === 4 && shown.length === 0) return null;
  // The month's own figures, or for a beginner what the two weeks on screen hold.
  const total = (key: "quests" | "outings" | "handOutings") =>
    shown.reduce((sum, day) => sum + day[key], 0);
  const { quests, outings, handOutings } =
    weeksBack === null
      ? month.current
      : { quests: total("quests"), outings: total("outings"), handOutings: total("handOutings") };
  const counts = [
    t("journal.cal_sessions", { count: quests }),
    outings > 0 ? withHandMark(t, t("journal.fig_outings", { count: outings }), handOutings) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const weekday = getDateTimeFormat(language, { weekday: "narrow" });
  const todayKey = dayKey(now);

  return (
    <NBlock testID="journal-calendar" mx="5" px={6}>
      <NHeaderRow px={5}>
        <NTitle>
          {weeksBack === null
            ? monthTitle(language, now)
            : t(weeksBack === 2 ? "journal.cal_two_weeks" : "journal.cal_recent")}
        </NTitle>
        {weeksBack === 4 ? null : <NMuted testID="journal-calendar-count">{counts}</NMuted>}
      </NHeaderRow>
      <XStack gap={2} mt={8} accessibilityElementsHidden importantForAccessibility="no">
        {WEEKDAYS.map((i) => (
          <NMuted key={i} flex={1} style={{ textAlign: "center" }}>
            {weekday.format(new Date(2024, 0, 1 + i))}
          </NMuted>
        ))}
      </XStack>
      <YStack gap={2} mt={2}>
        {weeks.map((week) => (
          <XStack key={week.map((d) => d?.getDate() ?? "").join("-")} gap={2}>
            {WEEKDAYS.map((i) => {
              const date = week[i];
              if (!date) return <YStack key={i} flex={1} />;
              const key = dayKey(date);
              return (
                <Day
                  key={key}
                  date={date}
                  held={calendar.get(key)}
                  today={key === todayKey}
                  future={key > todayKey}
                />
              );
            })}
          </XStack>
        ))}
      </YStack>
      <XStack mt={8} flexWrap="wrap" justify="center" columnGap={14} rowGap={4}>
        <Legend label={t("journal.cal_today")}>
          <YStack width={12} height={12} rounded={6} bg="text" />
        </Legend>
        {shown.some((d) => d.outings) ? (
          <Legend label={t("journal.cal_outing")}>
            <MapIcon size={12} color="text" />
          </Legend>
        ) : null}
        {shown.some((d) => d.byHand) ? (
          <Legend label={t("past_session.hand_mark")}>
            <PenLine size={12} color="text" />
          </Legend>
        ) : null}
      </XStack>
    </NBlock>
  );
}
