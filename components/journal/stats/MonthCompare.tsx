import { useState } from "react";
import { useTranslation } from "react-i18next";
import Svg, { Circle, Line, Path } from "react-native-svg";
import { XStack, YStack } from "tamagui";
import { dayOfMonth, formatHoursMinutes, monthTitle } from "@/components/journal/journalFormat";
import { NBlock, NHeaderRow, NMuted, NNum, NTitle } from "@/components/journal/nocturne";
import { getDateTimeFormat } from "@/constants/dateFormatters";
import { rawColors } from "@/constants/rawColors";
import { cumulativeByDay } from "@/db/journal";
import { formatCount } from "@/db/targets";
import { useSettingsStore } from "@/stores/settings";
import { Legend, Stroke } from "./Legend";
import type { JournalStats } from "./useJournalStats";

/** A curve of fewer days than this is two points and says nothing. */
const CURVE_FROM_DAY = 4;
const HEIGHT = 90;
const PAD = 5;

/** Reps added up day by day: this month in a plain line, the one before dashed. */
function Curve({ current, previous }: { current: number[]; previous: number[] }) {
  const [width, setWidth] = useState(0);
  const top = Math.max(1, ...current, ...previous) * 1.12;
  const x = (i: number) => PAD + (i * (width - 2 * PAD)) / (current.length - 1);
  const y = (v: number) => HEIGHT - PAD - (v / top) * (HEIGHT - 2 * PAD);
  const path = (values: number[]) =>
    `M${values.map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" L")}`;
  const last = current.length - 1;

  return (
    <YStack height={HEIGHT} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <Svg width={width} height={HEIGHT}>
          <Line
            x1={PAD}
            x2={width - PAD}
            y1={HEIGHT - PAD}
            y2={HEIGHT - PAD}
            stroke={rawColors.ink800}
          />
          <Path
            d={path(previous)}
            fill="none"
            stroke={rawColors.textSecondary}
            strokeWidth={2.5}
            strokeDasharray="5 4"
          />
          <Path d={path(current)} fill="none" stroke={rawColors.chartDone} strokeWidth={2.5} />
          <Circle cx={x(last)} cy={y(previous[last] ?? 0)} r={4} fill={rawColors.textSecondary} />
          <Circle cx={x(last)} cy={y(current[last] ?? 0)} r={4} fill={rawColors.chartDone} />
        </Svg>
      ) : null}
    </YStack>
  );
}

/** One figure and the month before's. Figure and word stay on one line, so the three line up. */
function Column({ value, label, was }: { value: string; label: string; was: string }) {
  return (
    // Read as one by TalkBack: figure, word, then last month's.
    <YStack flex={1} items="stretch" accessible>
      <NNum
        fontSize={20}
        lineHeight="26px"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{ textAlign: "center" }}
      >
        {value}
      </NNum>
      <NMuted numberOfLines={1} adjustsFontSizeToFit style={{ textAlign: "center" }}>
        {label}
      </NMuted>
      <NMuted style={{ textAlign: "center" }}>{was}</NMuted>
    </YStack>
  );
}

/** This month against the same days of the one before. No word on a drop. */
export function MonthCompare({ stats }: { stats: JournalStats }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const { now, month, repsBySession } = stats;
  const { current, previous, previousFrom, days } = month;
  const short = getDateTimeFormat(language, { month: "short" });
  const mc = short.format(now);
  const mp = short.format(previousFrom);
  const count = (value: number) => formatCount(language, value);
  const was = (value: string) => `${mp} ${value}`;

  return (
    <NBlock testID="journal-compare" mx="5">
      <NHeaderRow>
        <NTitle>
          {t("journal.compare_title", {
            month: monthTitle(language, now),
            previous: getDateTimeFormat(language, { month: "long" }).format(previousFrom),
          })}
        </NTitle>
        <NMuted>{t("journal.compare_meta", { day: dayOfMonth(language, days) })}</NMuted>
      </NHeaderRow>
      {days >= CURVE_FROM_DAY ? (
        <YStack
          testID="journal-compare-curve"
          mt={8}
          accessible
          accessibilityRole="image"
          accessibilityLabel={t("journal.compare_a11y", {
            month: mc,
            value: count(current.reps),
            previous: mp,
            was: count(previous.reps),
          })}
        >
          <Curve
            current={cumulativeByDay(
              repsBySession,
              new Date(now.getFullYear(), now.getMonth(), 1),
              days,
            )}
            previous={cumulativeByDay(repsBySession, previousFrom, days)}
          />
          <XStack justify="space-between">
            <NMuted>1</NMuted>
            <NMuted>{days}</NMuted>
          </XStack>
          <XStack justify="center" gap={14}>
            <Legend label={mc}>
              <Stroke color={rawColors.chartDone} />
            </Legend>
            <Legend label={mp}>
              <Stroke color={rawColors.textSecondary} dash="5 4" />
            </Legend>
          </XStack>
        </YStack>
      ) : null}
      <XStack mt={8} gap={4} items="flex-start">
        <Column
          value={count(current.quests)}
          label={t("journal.compare_sessions", { count: current.quests })}
          was={was(count(previous.quests))}
        />
        <Column
          value={count(current.reps)}
          label={t("journal.compare_reps", { count: current.reps })}
          was={was(count(previous.reps))}
        />
        <Column
          value={formatHoursMinutes(t, current.questSeconds)}
          label={t("journal.compare_time")}
          was={was(formatHoursMinutes(t, previous.questSeconds))}
        />
      </XStack>
    </NBlock>
  );
}
