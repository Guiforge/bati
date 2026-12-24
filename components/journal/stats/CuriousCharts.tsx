import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import Svg, { Defs, Pattern, Rect } from "react-native-svg";
import { XStack, YStack } from "tamagui";
import { ChevronDown, ChevronUp } from "@/components/icons";
import { dayOfMonth, formatShare } from "@/components/journal/journalFormat";
import { NBlock, NHeaderRow, NMuted, NText, NTitle } from "@/components/journal/nocturne";
import { getDateTimeFormat } from "@/constants/dateFormatters";
import { rawColors } from "@/constants/rawColors";
import { repsByMonth } from "@/db/journal";
import { MUSCLE_LABELS } from "@/db/labels";
import { SET_WEEKS, type SetFamily } from "@/db/lightWeek";
import { MIN_BALANCE_SESSIONS } from "@/db/muscleBalance";
import type { MuscleCode } from "@/db/schema";
import { formatCount } from "@/db/targets";
import { useSettingsStore } from "@/stores/settings";
import { Legend, Stroke } from "./Legend";
import { RunCard } from "./RunCard";
import type { JournalStats } from "./useJournalStats";
import { workVerdict } from "./workVerdict";

const FAMILY_COLOR: Record<SetFamily, string> = {
  push: rawColors.chartPush,
  pull: rawColors.chartPull,
  legs: rawColors.chartLegs,
  core: rawColors.chartCore,
};
const MUSCLE_COLOR: Record<MuscleCode, string> = {
  chest: rawColors.chartPush,
  shoulder: rawColors.chartPush,
  back: rawColors.chartPull,
  legs: rawColors.chartLegs,
  abs: rawColors.chartCore,
  arms: rawColors.chartArms,
};
const MONTHS = Array.from({ length: 12 }, (_, i) => i);
const BARS_HEIGHT = 100;

/** The month still running: hatched, so it is not told apart by its colour. */
function Hatch() {
  // Colons are not allowed in an SVG `url(#…)`.
  const id = `hatch${useId().replaceAll(":", "")}`;
  return (
    <Svg width="100%" height="100%">
      <Defs>
        <Pattern
          id={id}
          width={6}
          height={6}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <Rect width={3} height={6} fill={rawColors.chartDone} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

/** One month's column. No label, no bar: a month before the first session, or still to come. */
function MonthBar({
  index,
  letter,
  label,
  height,
  running,
  mark,
  onPick,
}: {
  index: number;
  letter: string;
  label: string | null;
  height: number;
  running: boolean;
  /** Where last month stood on the same day, in dp from the floor. */
  mark: number | null;
  onPick: () => void;
}) {
  const shown = label !== null;
  return (
    <YStack
      testID={shown ? `journal-month-bar-${index}` : undefined}
      flex={1}
      accessible={shown}
      accessibilityRole={shown ? "button" : undefined}
      accessibilityLabel={label ?? undefined}
      onPress={shown ? onPick : undefined}
    >
      <YStack height={BARS_HEIGHT} justify="flex-end">
        {shown ? (
          <YStack
            height={height}
            rounded={3}
            overflow="hidden"
            style={running ? undefined : { backgroundColor: rawColors.chartDone }}
          >
            {running ? <Hatch /> : null}
          </YStack>
        ) : null}
        {mark === null ? null : (
          <YStack position="absolute" l={0} r={0} b={mark} height={3} bg="text" />
        )}
      </YStack>
      <NMuted style={{ textAlign: "center" }} maxFontSizeMultiplier={1.3}>
        {letter}
      </NMuted>
    </YStack>
  );
}

function RepsPerMonth({ stats }: { stats: JournalStats }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const [picked, setPicked] = useState<number | null>(null);
  const { now, firstSessionAt, repsBySession, month } = stats;
  const year = now.getFullYear();
  const values = repsByMonth(repsBySession, year);
  // Last month up to the same day: the mark the running month is read against.
  const mark = month.previous.reps;
  if (values.every((v) => v === 0) && mark === 0) return null;
  const current = now.getMonth();
  const { previousFrom } = month;
  // The 31st of March is read against February's last day.
  const previousLength = new Date(
    previousFrom.getFullYear(),
    previousFrom.getMonth() + 1,
    0,
  ).getDate();
  const first =
    firstSessionAt && firstSessionAt.getFullYear() === year ? firstSessionAt.getMonth() : 0;
  const top = Math.max(1, mark, ...values) * 1.1;
  const narrow = getDateTimeFormat(language, { month: "narrow" });
  const long = getDateTimeFormat(language, { month: "long", year: "numeric" });
  const short = getDateTimeFormat(language, { month: "short" });
  const count = (value: number) => formatCount(language, value);
  const value = (i: number) =>
    t("journal.month_value", {
      month: long.format(new Date(year, i, 1)),
      count: values[i] ?? 0,
      value: count(values[i] ?? 0),
    });

  return (
    <NBlock testID="journal-months" mx="5">
      <NHeaderRow>
        <NTitle>{t("journal.months_title")}</NTitle>
        <NMuted>{year}</NMuted>
      </NHeaderRow>
      <XStack gap={3} mt={8}>
        {MONTHS.map((i) => {
          const shown = i >= first && i <= current;
          return (
            <MonthBar
              key={i}
              index={i}
              letter={narrow.format(new Date(year, i, 1))}
              label={shown ? value(i) : null}
              height={Math.max(2, ((values[i] ?? 0) / top) * BARS_HEIGHT)}
              running={i === current}
              mark={i === current && mark > 0 ? (mark / top) * BARS_HEIGHT : null}
              onPick={() => setPicked(i)}
            />
          );
        })}
      </XStack>
      <NText testID="journal-month-read" fontSize={13} style={{ textAlign: "center" }}>
        {picked === null ? t("journal.month_tap") : value(picked)}
      </NText>
      <XStack mt={4} flexWrap="wrap" justify="center" columnGap={14} rowGap={4}>
        <Legend label={t("journal.month_current", { month: short.format(now) })}>
          <YStack width={12} height={12} rounded={3} overflow="hidden">
            <Hatch />
          </YStack>
        </Legend>
        {mark > 0 ? (
          <Legend
            label={t("journal.month_mark", {
              month: short.format(month.previousFrom),
              day: dayOfMonth(language, Math.min(month.days, previousLength)),
              value: count(mark),
            })}
          >
            <Stroke color={rawColors.text} />
          </Legend>
        ) : null}
      </XStack>
    </NBlock>
  );
}

function SetsPerWeek({ stats }: { stats: JournalStats }) {
  const { t } = useTranslation();
  const { weeks } = stats;
  const top = Math.max(0, ...weeks.flatMap((w) => w.sets));
  if (top === 0) return null;

  return (
    <NBlock testID="journal-weeks" mx="5">
      <NHeaderRow>
        <NTitle>{t("journal.weeks_title")}</NTitle>
        <NMuted>{t("journal.weeks_meta", { count: SET_WEEKS })}</NMuted>
      </NHeaderRow>
      {weeks.map(({ family, sets }) => {
        const name = t(`journal.family_${family}`);
        const last = sets.at(-1) ?? 0;
        return (
          <XStack
            key={family}
            testID={`journal-weeks-${family}`}
            items="flex-end"
            gap={8}
            mt={8}
            accessible
            accessibilityLabel={t("journal.weeks_a11y", { name, count: last })}
          >
            <NMuted width={72} color="text">
              {name}
            </NMuted>
            <XStack flex={1} height={28} items="flex-end" gap={3}>
              {sets.map((n, i) => (
                <YStack
                  // The twelve windows never move: the index is the week's name.
                  // biome-ignore lint/suspicious/noArrayIndexKey: fixed positions
                  key={i}
                  flex={1}
                  height={n > 0 ? Math.max(3, (n / top) * 28) : 1.5}
                  rounded={2}
                  opacity={i === SET_WEEKS - 1 ? 1 : 0.55}
                  style={{ backgroundColor: FAMILY_COLOR[family] }}
                />
              ))}
            </XStack>
            <NText width={28} fontSize={13} style={{ textAlign: "right" }}>
              {last}
            </NText>
          </XStack>
        );
      })}
      <NMuted mt={8}>{t("journal.weeks_note")}</NMuted>
    </NBlock>
  );
}

function WorkShares({ stats }: { stats: JournalStats }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const { balance } = stats;
  if (balance.totalVolume === 0) return null;
  // Under a few sessions a share is one quest's shape: the block says how far the hero is.
  const early = balance.totalSessions < MIN_BALANCE_SESSIONS;
  const shown = early ? [] : balance.muscles.filter((m) => m.percentage > 0);
  const top = shown[0]?.percentage || 1;

  return (
    <NBlock testID="journal-shares" mx="5">
      <NHeaderRow>
        <NTitle>{t("journal.share_title")}</NTitle>
        <NMuted>{t("journal.share_meta", { count: 30 })}</NMuted>
      </NHeaderRow>
      {early ? <NMuted mt={8}>{workVerdict(t, language, balance).text}</NMuted> : null}
      <YStack mt={early ? 0 : 8} gap={6}>
        {shown.map(({ muscle, percentage }) => (
          <XStack key={muscle} items="center" gap={8} accessible>
            <NMuted width={90} color="text">
              {MUSCLE_LABELS[muscle][language]}
            </NMuted>
            <YStack flex={1}>
              <YStack
                width={`${(percentage / top) * 100}%`}
                height={10}
                rounded={3}
                style={{ backgroundColor: MUSCLE_COLOR[muscle] }}
              />
            </YStack>
            <NText fontSize={12} style={{ textAlign: "right", minWidth: 44 }}>
              {formatShare(language, percentage)}
            </NText>
          </XStack>
        ))}
      </YStack>
    </NBlock>
  );
}

/** The charts, folded away until asked for. Always there: a hero looks for them from day one. */
export function CuriousCharts({ stats }: { stats: JournalStats }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const Chevron = open ? ChevronUp : ChevronDown;
  // A walker's history has no rep to chart: the page says what would fill it.
  const nothing =
    stats.runs.length === 0 &&
    !stats.repsBySession.some((r) => r.reps > 0) &&
    !stats.weeks.some((w) => w.sets.some((n) => n > 0));

  return (
    <YStack gap={6}>
      <XStack
        testID="journal-curious"
        mx="5"
        mt={5}
        px={4}
        minH={48}
        items="center"
        justify="space-between"
        gap={8}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        opacity="press:0.85"
      >
        <NTitle shrink={1}>{t("journal.curious")}</NTitle>
        <Chevron size={20} color="textSecondary" />
      </XStack>
      {open && nothing ? (
        <NBlock testID="journal-curious-empty" mx="5">
          <NText>{t("journal.curious_empty")}</NText>
        </NBlock>
      ) : null}
      {open && !nothing ? (
        <>
          <RepsPerMonth stats={stats} />
          <SetsPerWeek stats={stats} />
          <WorkShares stats={stats} />
          <RunCard stats={stats} />
        </>
      ) : null}
    </YStack>
  );
}
