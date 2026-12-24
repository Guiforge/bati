import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import Svg, { Defs, Pattern, Rect } from "react-native-svg";
import { XStack, YStack } from "tamagui";
import { dayOfMonth } from "@/components/journal/journalFormat";
import { KindFilter } from "@/components/journal/KindFilter";
import { MuscleBalanceCard } from "@/components/journal/MuscleBalanceCard";
import { NBlock, NHeaderRow, NMuted, NText, NTitle } from "@/components/journal/nocturne";
import { getDateTimeFormat } from "@/constants/dateFormatters";
import { rawColors } from "@/constants/rawColors";
import { repsByMonth } from "@/db/journal";
import { SET_WEEKS, type SetFamily } from "@/db/lightWeek";
import { formatCount } from "@/db/targets";
import { useSettingsStore } from "@/stores/settings";
import { Legend, Stroke } from "./Legend";
import { PracticeCard } from "./PracticeCard";
import { YearStep } from "./Step";
import { hasTrained, type JournalStats, type Kind, kindOf } from "./useJournalStats";

const FAMILY_COLOR: Record<SetFamily, string> = {
  push: rawColors.chartPush,
  pull: rawColors.chartPull,
  legs: rawColors.chartLegs,
  core: rawColors.chartCore,
};
const MONTHS = Array.from({ length: 12 }, (_, i) => i);
const BARS_HEIGHT = 100;
const KINDS: readonly Kind[] = ["session", "run", "walk", "ride"];
const RECENT = 30;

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
  const [year, setYear] = useState(now.getFullYear());
  const running = year === now.getFullYear();
  const values = repsByMonth(repsBySession, year);
  // Last month up to the same day: the mark the running month is read against.
  const mark = running ? month.previous.reps : 0;
  // A year that is over runs to December, and no bar is still growing.
  const last = running ? now.getMonth() : 11;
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
      <NHeaderRow center>
        <NTitle>{t("journal.months_title")}</NTitle>
        <YearStep
          testID="journal-months"
          dates={[now, ...repsBySession.map((r) => r.at)]}
          year={year}
          onPick={(y) => {
            setYear(y);
            setPicked(null);
          }}
        />
      </NHeaderRow>
      <XStack gap={3} mt={8}>
        {MONTHS.map((i) => {
          const shown = i >= first && i <= last;
          return (
            <MonthBar
              key={i}
              index={i}
              letter={narrow.format(new Date(year, i, 1))}
              label={shown ? value(i) : null}
              height={Math.max(2, ((values[i] ?? 0) / top) * BARS_HEIGHT)}
              running={running && i === last}
              mark={i === last && mark > 0 ? (mark / top) * BARS_HEIGHT : null}
              onPick={() => setPicked(i)}
            />
          );
        })}
      </XStack>
      <NText testID="journal-month-read" fontSize={13} style={{ textAlign: "center" }}>
        {picked === null ? t("journal.month_tap") : value(picked)}
      </NText>
      <XStack mt={4} flexWrap="wrap" justify="center" columnGap={14} rowGap={4}>
        {running ? (
          <Legend label={t("journal.month_current", { month: short.format(now) })}>
            <YStack width={12} height={12} rounded={3} overflow="hidden">
              <Hatch />
            </YStack>
          </Legend>
        ) : null}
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

/** What the hero does most, over their last sessions: the charts open on it. */
function mainKind(practice: JournalStats["practice"]): Kind {
  const recent = practice.slice(0, RECENT).map((row) => kindOf(row.outing));
  const times = (kind: Kind) => recent.filter((k) => k === kind).length;
  return KINDS.reduce((most, kind) => (times(kind) > times(most) ? kind : most));
}

/** The Stats tab: one practice at a time, the hero's own first. */
export function Charts({
  stats,
  onSeeAll,
}: {
  stats: JournalStats;
  /** Opens the history on one practice. */
  onSeeAll: (kind: Kind) => void;
}) {
  const { t } = useTranslation();
  const { practice } = stats;
  const [picked, setPicked] = useState<Kind | null>(null);
  const kinds = KINDS.filter((k) => practice.some((row) => kindOf(row.outing) === k));
  // A picked practice whose last row was removed is no longer there to show.
  const kind = picked && kinds.includes(picked) ? picked : mainKind(practice);

  if (kinds.length === 0) {
    return (
      <NBlock testID="journal-charts-empty" mx="5">
        <NText>{t("journal.charts_empty")}</NText>
      </NBlock>
    );
  }
  return (
    <YStack testID="journal-charts" pb={17} gap={6}>
      {kinds.length > 1 ? (
        <YStack mx="5">
          <KindFilter kinds={kinds} kind={kind} onPick={setPicked} testID="journal-charts" />
        </YStack>
      ) : null}
      {/* Keyed: another practice opens on its own last year. */}
      <PracticeCard key={kind} stats={stats} kind={kind} onSeeAll={() => onSeeAll(kind)} />
      {kind === "session" && hasTrained(stats) ? (
        <>
          <RepsPerMonth stats={stats} />
          <SetsPerWeek stats={stats} />
          <YStack mx="5">
            <MuscleBalanceCard titled />
          </YStack>
        </>
      ) : null}
    </YStack>
  );
}
