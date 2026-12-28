import { useRouter } from "expo-router";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { InkGauge } from "@/components/common/InkGauge";
import { KnightLegend } from "@/components/common/MuscleKnight";
import {
  ChevronRight,
  Clock,
  Dumbbell,
  Medal,
  Share2,
  Skull,
  Target,
  TrendingUp,
} from "@/components/icons";
import { ageOf, shortDate } from "@/components/journal/journalFormat";
import {
  NBlock,
  NButton,
  NHeaderRow,
  NImage,
  NMuted,
  NNum,
  NText,
  NTitle,
} from "@/components/journal/nocturne";
import { getExerciseThumb } from "@/constants/assetMap";
import { rawColors } from "@/constants/rawColors";
import type { WallEntry } from "@/db/journal";
import { muscleNames } from "@/db/labels";
import { toBeat } from "@/db/progress";
import { type MuscleCode, muscleCodes } from "@/db/schema";
import { formatCount, formatTargetValue, perSideLabel } from "@/db/targets";
import { localizedName, localizedTitle } from "@/src/i18n/localized";
import { type AppLanguage, useSettingsStore } from "@/stores/settings";
import { FlameLine } from "./FlameLine";
import { MonthCalendar } from "./MonthCalendar";
import { MonthCard } from "./MonthCard";
import { MonthCompare } from "./MonthCompare";
import { ComebackCard, ProgressCard } from "./ProgressCard";
import { hasTrained, type JournalStats } from "./useJournalStats";
import { wallSub } from "./wall";

/** The caption may shrink and wrap on its own line once it has been pushed there. */
const CAPTION_STYLE = { textAlign: "right", flexShrink: 1 } as const;

/** The number on the right of a row: tonight's target, or after a break the last result. */
function rightFigure(
  t: TFunction,
  language: AppLanguage,
  entry: WallEntry,
  now: Date,
  showTarget: boolean,
  comeback: boolean,
): { figure: number | null; unit: string } {
  if (comeback) return { figure: entry.last, unit: t("journal.wall_last_time") };
  const unit = entry.type === "time" ? t("journal.unit_hold") : t("journal.unit_reps");
  // A movement never logged has nothing to beat: "1 reps" under "Never logged" read as a dare
  // to do one rep. The first try sets the record, which the card's caption says.
  const figure = entry.best == null || !showTarget ? null : toBeat(entry, now);
  return { figure, unit: perSideLabel(unit, entry.perSide, language) };
}

export function WallRow({
  entry,
  now,
  showTarget = true,
  comeback = false,
}: {
  entry: WallEntry;
  now: Date;
  /** False in a light week: the objective is lower than the record, so no target above it. */
  showTarget?: boolean;
  /** After a break: the last result and its date, nothing to beat. */
  comeback?: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const age = entry.recordAt ? ageOf(entry.recordAt, now).kind : null;
  // A record that fell today or yesterday is still news: tagged.
  const fresh = !comeback && (age === "today" || age === "yesterday");
  const sub = comeback
    ? { before: entry.lastAt ? shortDate(language, entry.lastAt, now) : "", when: "", after: "" }
    : wallSub(t, language, entry, now);
  const session = entry.lastHitSessionId;
  const { figure, unit } = rightFigure(t, language, entry, now, showTarget, comeback);
  return (
    <XStack
      testID="journal-wall-row"
      onPress={() => router.push(`/exercises/${entry.exerciseId}` as never)}
      accessibilityRole="button"
      items="center"
      gap={11}
      p={8}
      minH={48}
      rounded={8}
      bg="ink800"
      opacity={`${entry.best == null ? 0.8 : 1} press:0.85`}
    >
      <NImage source={getExerciseThumb(entry.imagePath)} size={44} />
      <YStack flex={1} minW={0}>
        <XStack items="center" gap={6}>
          <NText fontWeight="500" fontSize={16} numberOfLines={1} style={{ flexShrink: 1 }}>
            {localizedName(
              {
                enName: entry.name.en,
                frName: entry.name.fr,
                deName: entry.name.de,
                esName: entry.name.es,
                ruName: entry.name.ru,
                zhName: entry.name.zh,
              },
              language,
            )}
          </NText>
          {fresh ? (
            <YStack bg="gold800" rounded={6} px={7} py={1}>
              <NText fontSize={9.5} lineHeight="14px" letterSpacing={0.8} color="gold100">
                {t("journal.wall_new")}
              </NText>
            </YStack>
          ) : null}
        </XStack>
        {/* Never cut: the date is at the end of the line. */}
        <NMuted testID="journal-wall-sub">
          {sub.before}
          {/* The row opens the movement; the record's date opens that day. A veteran's question
              about a record is "what did I do that day", and History is hundreds of rows away from
              it. A link inside the line, because the row's own tap is taken. */}
          {sub.when && session != null ? (
            <NMuted
              testID="journal-wall-record-day"
              color="text"
              textDecorationLine="underline"
              accessibilityRole="link"
              onPress={() => router.push(`/journal/${session}` as never)}
            >
              {sub.when}
            </NMuted>
          ) : (
            sub.when
          )}
          {sub.after}
        </NMuted>
      </YStack>
      {figure == null ? null : (
        <YStack items="flex-end">
          <NNum fontSize={24} lineHeight="26px">
            {formatTargetValue({ type: entry.type, value: figure }, language)}
          </NNum>
          <NMuted fontSize={11}>{unit}</NMuted>
        </YStack>
      )}
    </XStack>
  );
}

function Wall({ stats }: { stats: JournalStats }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { isFirstDay, lightWeek } = stats;
  const comeback = stats.comeback !== null;
  // A beginner has nothing to beat yet: the card above shows what was done.
  if (stats.progress.firsts.length > 0 && !comeback) return null;
  // Every record shown as a gain above leaves no row, and the door to them all stays.
  const empty = stats.wall.length === 0;
  if (empty && stats.progress.gains.length === 0) return null;
  const title = isFirstDay
    ? "journal.wall_empty"
    : comeback
      ? "journal.wall_resume"
      : // A light week asks less than the record: a target above that would contradict the set.
        lightWeek
        ? "journal.wall_standing"
        : "journal.wall_tonight";

  return (
    <NBlock testID="journal-wall" mx="5">
      <NHeaderRow>
        {empty ? null : <NTitle>{t(title)}</NTitle>}
        {isFirstDay ? (
          <NMuted fontSize={11} style={CAPTION_STYLE}>
            {t("journal.wall_meta_first")}
          </NMuted>
        ) : null}
      </NHeaderRow>
      <YStack pt={8} gap={6}>
        {stats.wall.map((entry) => (
          <WallRow
            key={`${entry.exerciseId}:${entry.type}`}
            entry={entry}
            now={stats.now}
            showTarget={!lightWeek}
            comeback={comeback}
          />
        ))}
        {/* The wall shows the few worth beating; the rest of what stands is one tap away. */}
        {isFirstDay ? null : (
          <NButton
            testID="journal-wall-all-records"
            minH={44}
            onPress={() => router.push("/journal/records" as never)}
          >
            {t("journal.wall_all_records")}
          </NButton>
        )}
      </YStack>
    </NBlock>
  );
}

export function LevelRow({ stats }: { stats: JournalStats }) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const { level, shelf } = stats;
  const count = t("journal.chip_achievements", { unlocked: shelf.unlocked, total: shelf.total });

  return (
    <NBlock
      testID="journal-level"
      mx="5"
      onPress={() => router.push("/journal/achievements" as never)}
    >
      <XStack items="center" gap={11}>
        <Medal size={24} color="resourceGold" strokeWidth={2.5} />
        <YStack flex={1} minW={0} gap={6}>
          <NHeaderRow>
            <NText fontWeight="500">{t("journal.level_kicker", { level: level.level })}</NText>
            <NMuted testID="journal-level-xp">
              {t("journal.level_meta", {
                current: formatCount(language, level.currentLevelXp),
                total: formatCount(language, level.currentLevelXp + level.xpToNextLevel),
              })}
            </NMuted>
          </NHeaderRow>
          <InkGauge
            testIDPrefix="journal-level-gauge"
            progress={level.xpProgress / 100}
            fill="resourceGold"
            track="gold800"
            frame={rawColors.borderStrong}
          />
          <NMuted numberOfLines={1}>
            {[count, shelf.next && localizedTitle(shelf.next.definition, language)]
              .filter(Boolean)
              .join(" · ")}
          </NMuted>
        </YStack>
        <ChevronRight size={18} color="textSecondary" />
      </XStack>
    </NBlock>
  );
}

/** The other pages of the Journal, one tile each. */
function Links({ stats }: { stats: JournalStats }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { chronicle } = stats;
  const links = [
    // No muscle to show to someone who only runs or walks.
    ...(hasTrained(stats)
      ? [
          {
            testID: "journal-work-link",
            Icon: Dumbbell,
            label: "journal.balance_title",
            to: "/journal/balance",
          },
        ]
      : []),
    {
      testID: "journal-chip-lifetime",
      Icon: Clock,
      label: "journal.chip_lifetime",
      to: "/journal/lifetime",
    },
    { testID: "journal-chip-paths", Icon: TrendingUp, label: "journal.link_paths", to: "/paths" },
    { testID: "journal-chip-oath", Icon: Target, label: "journal.link_oath", to: "/oath" },
    ...(stats.bosses > 0
      ? [
          {
            testID: "journal-chip-bosses",
            Icon: Skull,
            label: "journal.link_bosses",
            to: "/journal/bosses",
          },
        ]
      : []),
    ...(chronicle
      ? [
          {
            testID: "journal-chronicle",
            Icon: Share2,
            label: "journal.link_chronicle",
            to: "/chronicle",
          },
        ]
      : []),
  ];

  return (
    // Three a row at most, two where a long word needs the width (320 dp).
    <XStack mx="5" mt={5} flexWrap="wrap" gap={4}>
      {links.map(({ testID, Icon, label, to }) => (
        <YStack
          key={testID}
          testID={testID}
          minW={110}
          style={{ flexGrow: 1, flexBasis: "30%" }}
          minH={60}
          p={4}
          gap={4}
          rounded={8}
          bg="surface2 press:ink800"
          items="center"
          justify="center"
          accessibilityRole="button"
          onPress={() => router.push(to as never)}
        >
          <Icon size={20} color="text" />
          <NText fontSize={12} lineHeight="15px" style={{ textAlign: "center" }}>
            {t(label)}
          </NText>
        </YStack>
      ))}
    </XStack>
  );
}

/** The week as a suit of armour, a plate per muscle touched. Nothing on a week without one. */
export function ArmourCard({ worn }: { worn: readonly MuscleCode[] }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  if (worn.length === 0) return null;
  const missing = muscleCodes.filter((code) => !worn.includes(code));
  return (
    <NBlock testID="journal-armour" mx="5">
      <NTitle>{t("journal.armour_title")}</NTitle>
      <KnightLegend
        testID="journal-armour-knight"
        font="nocturne"
        armour={{ main: worn, missing }}
        lines={
          missing.length === 0
            ? [
                {
                  tone: "main",
                  kicker: t("journal.armour_full"),
                  names: t("journal.armour_full_note"),
                },
              ]
            : [
                {
                  tone: "main",
                  kicker: t("journal.armour_worn"),
                  names: muscleNames(worn, language),
                },
                {
                  tone: "missing",
                  kicker: t("journal.armour_missing"),
                  names: muscleNames(missing, language),
                },
              ]
        }
      />
    </NBlock>
  );
}

/**
 * The summary: the flame, what was gained, the month in pictures, what to beat, the month against
 * the last one, the level. The charts are the Stats tab's (`Charts`).
 */
export function SummaryView({ stats }: { stats: JournalStats }) {
  const { isFirstDay, comeback, progress, month } = stats;
  // A first day, a beginner and a return have no month to set against another.
  const settled = !isFirstDay && comeback === null && progress.firsts.length === 0;
  // One gap for every card, so none can touch the next whichever of them is hidden.
  return (
    <YStack testID="journal-stats" pb={17} gap={6}>
      <FlameLine stats={stats} />
      {stats.monthPicture ? <MonthCard window={stats.monthPicture} /> : null}
      {comeback ? <ComebackCard comeback={comeback} /> : null}
      <ProgressCard progress={progress} />
      <ArmourCard worn={stats.armour} />
      {isFirstDay ? null : <MonthCalendar stats={stats} />}
      <Wall stats={stats} />
      {settled && (month.previous.quests > 0 || month.previous.reps > 0) ? (
        <MonthCompare stats={stats} />
      ) : null}
      <LevelRow stats={stats} />
      <Links stats={stats} />
    </YStack>
  );
}
