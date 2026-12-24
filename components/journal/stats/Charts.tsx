import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import Svg, { Defs, Pattern, Rect } from "react-native-svg";
import { XStack, YStack } from "tamagui";
import { dayOfMonth } from "@/components/journal/journalFormat";
import { KindFilter } from "@/components/journal/KindFilter";
import { MuscleBalanceCard } from "@/components/journal/MuscleBalanceCard";
import { NBlock, NHeaderRow, NMuted, NSeg, NText, NTitle } from "@/components/journal/nocturne";
import { getDateTimeFormat } from "@/constants/dateFormatters";
import { rawColors } from "@/constants/rawColors";
import { repsByMonth } from "@/db/journal";
import { SET_WEEKS, type SetFamily } from "@/db/lightWeek";
import { yearsOf } from "@/db/runs";
import { formatCount } from "@/db/targets";
import { useSettingsStore } from "@/stores/settings";
import { Legend, Stroke } from "./Legend";
import { PracticeCard } from "./PracticeCard";
import { hasTrained, type JournalStats, type Kind, kindOf } from "./useJournalStats";

const FAMILY_COLOR: Record<SetFamily, string> = {
  push: rawColors.chartPush,
  pull: rawColors.chartPull,
  legs: rawColors.chartLegs,
  core: rawColors.chartCore,
};
const BARS_HEIGHT = 100;
const KINDS: readonly Kind[] = ["session", "run", "walk", "ride"];
const RECENT = 30;

/** The month or the year still running: hatched, so it is not told apart by its colour. */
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

/** One column. No label, no bar: a month before the first session, or still to come. */
function RepsBar({
  bar,
  height,
  mark,
  onPick,
}: {
  bar: Bar;
  height: number;
  /** Where last month stood on the same day, in dp from the floor. */
  mark: number | null;
  onPick: () => void;
}) {
  const { shown, running } = bar;
  return (
    <YStack
      testID={shown ? `journal-reps-bar-${bar.id}` : undefined}
      flex={1}
      accessible={shown}
      accessibilityRole={shown ? "button" : undefined}
      accessibilityLabel={shown ? bar.label : undefined}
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
        {bar.letter}
      </NMuted>
    </YStack>
  );
}

type Bar = {
  /** The month's index, or the year. */
  id: number;
  letter: string;
  /** What a tap reads: "June 2025: 70 reps". */
  label: string;
  reps: number;
  shown: boolean;
  running: boolean;
};

/** The months of `year`, or every year since the first session (`year` null). */
function useRepsBars({ now, firstSessionAt, repsBySession }: JournalStats, year: number | null) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const thisYear = now.getFullYear();
  const say = (month: string, reps: number) =>
    t("journal.month_value", { month, count: reps, value: formatCount(language, reps) });

  if (year === null) {
    const first = firstSessionAt?.getFullYear() ?? thisYear;
    return Array.from({ length: thisYear - first + 1 }, (_, i): Bar => {
      const id = first + i;
      const reps = repsByMonth(repsBySession, id).reduce((sum, n) => sum + n, 0);
      const name = String(id);
      const running = id === thisYear;
      return { id, letter: name, label: say(name, reps), reps, shown: true, running };
    });
  }
  const narrow = getDateTimeFormat(language, { month: "narrow" });
  const long = getDateTimeFormat(language, { month: "long", year: "numeric" });
  // A year that is over runs to December, and no bar is still growing.
  const last = year === thisYear ? now.getMonth() : 11;
  const first = firstSessionAt?.getFullYear() === year ? firstSessionAt.getMonth() : 0;
  return repsByMonth(repsBySession, year).map((reps, id): Bar => {
    const month = new Date(year, id, 1);
    return {
      id,
      letter: narrow.format(month),
      label: say(long.format(month), reps),
      reps,
      shown: id >= first && id <= last,
      running: year === thisYear && id === last,
    };
  });
}

function RepsChart({ stats, year }: { stats: JournalStats; year: number | null }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const [picked, setPicked] = useState<number | null>(null);
  const { now, month } = stats;
  const bars = useRepsBars(stats, year);
  // Last month up to the same day: the mark the running month is read against.
  const mark = year === now.getFullYear() ? month.previous.reps : 0;
  const { previousFrom } = month;
  // The 31st of March is read against February's last day.
  const previousLength = new Date(
    previousFrom.getFullYear(),
    previousFrom.getMonth() + 1,
    0,
  ).getDate();
  const top = Math.max(1, mark, ...bars.map((b) => b.reps)) * 1.1;
  const short = getDateTimeFormat(language, { month: "short" });
  const read = bars.find((b) => b.id === picked);

  return (
    <NBlock testID="journal-reps" mx="5">
      <NTitle>{t(year === null ? "journal.years_title" : "journal.months_title")}</NTitle>
      <XStack gap={3} mt={8}>
        {bars.map((bar) => (
          <RepsBar
            key={bar.id}
            bar={bar}
            height={Math.max(2, (bar.reps / top) * BARS_HEIGHT)}
            mark={bar.running && mark > 0 ? (mark / top) * BARS_HEIGHT : null}
            onPick={() => setPicked(bar.id)}
          />
        ))}
      </XStack>
      <NText testID="journal-reps-read" fontSize={13} style={{ textAlign: "center" }}>
        {read ? read.label : t("journal.month_tap")}
      </NText>
      <XStack mt={4} flexWrap="wrap" justify="center" columnGap={14} rowGap={4}>
        {bars.some((b) => b.running) ? (
          <Legend
            label={t("journal.month_current", {
              month: year === null ? String(now.getFullYear()) : short.format(now),
            })}
          >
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
              value: formatCount(language, mark),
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

/**
 * The Stats tab: one practice at a time, the hero's own first, since the start unless a year is
 * picked.
 */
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
  const [pickedYear, setPickedYear] = useState<number | null>(null);
  const kinds = KINDS.filter((k) => practice.some((row) => kindOf(row.outing) === k));
  // A picked practice whose last row was removed is no longer there to show.
  const kind = picked && kinds.includes(picked) ? picked : mainKind(practice);
  const years = yearsOf(practice.filter((row) => kindOf(row.outing) === kind));
  // One year is the whole history: read by month, with nothing to choose.
  const [only = null] = years.length === 1 ? years : [];
  // A year this practice does not hold falls back to all of it.
  const year = pickedYear !== null && years.includes(pickedYear) ? pickedYear : only;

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
      {years.length > 1 ? (
        <YStack mx="5">
          {/* shortcut: one row, fits "All" and six years at 320 dp; scroll it past that. */}
          <NSeg
            stretch
            value={String(year ?? "all")}
            onChange={(v) => setPickedYear(v === "all" ? null : Number(v))}
            options={[
              { value: "all", label: t("exercises.range_all"), testID: "journal-period-all" },
              ...years
                .map((y) => ({ value: `${y}`, label: `${y}`, testID: `journal-period-${y}` }))
                .reverse(),
            ]}
          />
        </YStack>
      ) : null}
      <PracticeCard stats={stats} kind={kind} year={year} onSeeAll={() => onSeeAll(kind)} />
      {kind === "session" && hasTrained(stats) ? (
        <>
          {/* Keyed: a bar picked in one year is not read in another. */}
          <RepsChart key={year ?? "all"} stats={stats} year={year} />
          <SetsPerWeek stats={stats} />
          <YStack mx="5">
            <MuscleBalanceCard titled />
          </YStack>
        </>
      ) : null}
    </YStack>
  );
}
