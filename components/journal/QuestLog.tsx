import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import type { TFunction } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { XStack, YStack } from "tamagui";
import { InkGauge } from "@/components/common/InkGauge";
import { MuscleKnight } from "@/components/common/MuscleKnight";
import { Recitatif } from "@/components/common/Recitatif";
import { Text } from "@/components/common/Text";
import { Trophy } from "@/components/icons";
import { HandMark } from "@/components/journal/HandMark";
import {
  feelingLabel,
  foldRounds,
  formatShare,
  questLevelLabel,
  shortDate,
  whenLabel,
} from "@/components/journal/journalFormat";
import {
  NBackButton,
  NBlock,
  NButton,
  NFact,
  NImage,
  NKicker,
  NKickerQuiet,
  NMuted,
  NNum,
  NPanel,
  NRule,
  NText,
} from "@/components/journal/nocturne";
import { recordName, recordValue } from "@/components/journal/recordLabel";
import { SessionNotebook } from "@/components/journal/SessionNotebook";
import { SetEditor } from "@/components/journal/SetEditor";
import { TraceThumb } from "@/components/journal/TraceThumb";
import { ShareButton } from "@/components/share/ShareButton";
import { getExerciseThumb, getQuestAsset } from "@/constants/assetMap";
import { formatDistance, formatElevation, formatRate } from "@/constants/distanceFormat";
import { CONTENT_MAX_WIDTH } from "@/constants/layout";
import { rawColors } from "@/constants/rawColors";
import { formatDuration } from "@/db";
import {
  type CompletedSession,
  creditedOutingSeconds,
  OUTING_COUNTS_AFTER_SECONDS,
} from "@/db/completed";
import type { VariationStep } from "@/db/exercises";
import { type FallenRecord, type MuscleShift, type QuestStanding, sessionReps } from "@/db/journal";
import { MUSCLE_LABELS } from "@/db/labels";
import { correctLoggedSet } from "@/db/personalRecords";
import { HOLD_FLOOR, targetToBeat } from "@/db/progress";
import { sessionMuscles } from "@/db/questMuscles";
import { formatCount, formatTargetValue, PER_SIDE, perSideLabel } from "@/db/targets";
import type { UserLevelInfo } from "@/db/userLevel";
import { useRateKind } from "@/hooks/useRateKind";
import type { LngLat } from "@/src/gps/trace";
import type { AppLanguage } from "@/src/i18n/deviceLanguage";
import { formatList } from "@/src/i18n/list";
import { localizedName } from "@/src/i18n/localized";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";

export type QuestLogData = {
  session: CompletedSession;
  questTitle: string;
  questImage: string | null;
  trace: readonly (readonly LngLat[])[];
  standing: QuestStanding | null;
  records: FallenRecord[];
  shift: MuscleShift | null;
  rung: VariationStep | null;
  latest: boolean;
  level: UserLevelInfo;
};

const MAX_BARS = 24;

/**
 * The painting the page leads with, fading into the ground, with the title written on it. Back on
 * the left, Share on the right: the two ways off the page, reached without scrolling past it.
 */
export function ReportHero({
  source,
  height,
  sessionId,
  children,
}: {
  source: number | { uri: string } | null;
  height: number;
  sessionId: number;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  // No art: the plate is a framed `surface` panel (the Journal's own surface, like its blocks)
  // instead of a bare gradient, and its content sits 11 dp further in so the frame holds the back
  // button and the kicker. The frame is a raw colour: the Journal folds `borderStrong` into
  // `surface`, which would hide it.
  const pad = source == null ? 22 : 11;
  return (
    // A minimum, not a height: with no art and a large font the title outgrows the plate, and a
    // fixed height put it under the buttons.
    <View style={{ minHeight: height + insets.top }}>
      {source == null ? (
        <YStack
          testID="session-details-plate"
          position="absolute"
          t={insets.top}
          b={0}
          l={11}
          r={11}
          bg="surface"
          borderWidth={1}
          borderColor={rawColors.borderStrong}
        />
      ) : (
        <>
          <View style={[StyleSheet.absoluteFill, { top: insets.top }]}>
            <NImage source={source} width="100%" height={height} radius={0} />
          </View>
          <LinearGradient
            colors={[rawColors.bgDarkClear, rawColors.bgOverlaySoft, rawColors.bgDark]}
            locations={[0, 0.55, 0.96]}
            style={StyleSheet.absoluteFill}
          />
        </>
      )}
      <View
        style={{
          flexGrow: 1,
          justifyContent: "space-between",
          paddingTop: insets.top + pad,
          paddingHorizontal: pad,
          paddingBottom: pad,
          gap: 12,
        }}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <NBackButton onPress={() => router.back()} label={t("common.go_back")} veiled />
          <ShareButton testID="journal-share" sessionId={sessionId} veiled />
        </View>
        <YStack>{children}</YStack>
      </View>
    </View>
  );
}

function RecordPanel({ records }: { records: FallenRecord[] }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const distanceUnit = useSettingsStore((s) => s.distanceUnit);
  // A movement first: it names something to beat next time, a session record does not.
  const record = records.find((r) => r.exerciseId != null) ?? records[0];
  if (!record) return null;
  // The panel names one record; the others this session broke are counted, so the page agrees
  // with the victory screen that announced them.
  const others = records.filter((r) => r !== record && r.exerciseId != null).length;

  const next =
    record.exerciseId != null
      ? perSideLabel(
          formatTargetValue({ type: record.type, value: targetToBeat(record.value) }, language),
          record.perSide,
          language,
        )
      : null;
  const context =
    record.previous == null
      ? next
        ? t("journal.record_first_ever", { target: next })
        : t("journal.record_first")
      : next
        ? t("journal.record_up", {
            previous: formatTargetValue({ type: record.type, value: record.previous }, language),
            target: next,
          })
        : t("journal.record_beat", {
            previous: recordValue({ ...record, value: record.previous }, distanceUnit, language),
          });

  return (
    <NPanel center>
      <Trophy size={28} color="resourceGold" strokeWidth={2.5} />
      {/* "A record fell" over a first attempt promised a fall there was nothing to fall from. */}
      <NKicker mt={8}>
        {record.previous == null ? t("journal.record_set_first") : t("journal.record_fell")}
      </NKicker>
      <NNum
        testID="journal-record-fell"
        fontSize={32}
        lineHeight="36px"
        mt={6}
        style={{ textAlign: "center" }}
      >
        {recordName(t, language, record)}, {recordValue(record, distanceUnit, language)}
      </NNum>
      <NMuted fontSize={12.5} lineHeight="19px" mt={6} style={{ textAlign: "center" }}>
        {context}
      </NMuted>
      {others > 0 ? (
        <NText fontSize={12.5} lineHeight="19px" mt={6} color="gold300">
          {t("journal.record_more", { count: others })}
        </NText>
      ) : null}
    </NPanel>
  );
}

function WhereItSits({ standing }: { standing: QuestStanding }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const distanceUnit = useSettingsStore((s) => s.distanceUnit);
  const index = standing.rank - 1;
  const shown = standing.values.slice(0, MAX_BARS);
  // Past the window, the last bar is this run, so it is always on the chart.
  if (index >= MAX_BARS) shown[MAX_BARS - 1] = standing.mine;
  const highlight = Math.min(index, MAX_BARS - 1);
  const max = standing.values[0] ?? 0;
  const min = Math.min(...shown);
  const outing = standing.unit === "metres";
  const show = (v: number) =>
    outing ? formatDistance(v, distanceUnit, language) : formatCount(language, v);
  // From the lowest run shown to the best, not from zero: runs of 94 to 102 reps drawn from zero
  // were five bars of one height, and the two reps between this run and the best were invisible.
  const height = (v: number) =>
    max > min ? `${Math.round(20 + ((v - min) / (max - min)) * 80)}%` : "100%";

  return (
    <NBlock testID="journal-sits" mt={6}>
      <NKickerQuiet>{t("journal.sits_title")}</NKickerQuiet>
      <XStack items="baseline" gap={7} mt={8}>
        <NNum fontSize={26} lineHeight="30px">
          {standing.rank === 1
            ? t("journal.sits_best")
            : t("journal.sits_rank", { rank: standing.rank })}
        </NNum>
        <NText fontSize={13} lineHeight="18px" style={{ flexShrink: 1 }}>
          {t(outing ? "journal.sits_of_outings" : "journal.sits_of_runs", {
            count: standing.outOf,
          })}
        </NText>
      </XStack>
      <XStack height={26} items="flex-end" gap={3} mt={11} accessibilityElementsHidden>
        {shown.map((v, i) => (
          <YStack
            // biome-ignore lint/suspicious/noArrayIndexKey: bars in rank order, no identity of their own
            key={i}
            flex={1}
            height={height(v) as `${number}%`}
            bg={i === highlight ? "resourceGold" : i === 0 ? "textSecondary" : "muted"}
            borderTopLeftRadius={2}
            borderTopRightRadius={2}
          />
        ))}
      </XStack>
      <XStack justify="space-between" flexWrap="wrap" columnGap={11} mt={6}>
        <NMuted fontSize={10.5}>
          {t("journal.sits_best_on", {
            value: show(max),
            date: shortDate(language, standing.bestAt),
          })}
        </NMuted>
        {/* Below the best, the gap: "#6 of 6" with two numbers to subtract said where the run
            sat and never by how much. */}
        <NMuted fontSize={10.5}>
          {standing.rank > 1 && max > standing.mine
            ? t("journal.sits_this_run_gap", {
                value: show(standing.mine),
                gap: show(max - standing.mine),
              })
            : t("journal.sits_this_run", { value: show(standing.mine) })}
        </NMuted>
      </XStack>
    </NBlock>
  );
}

/** The rung the session is climbing, and once it is earned, every movement that rung opens. */
function RungFact({ rung }: { rung: VariationStep }) {
  const floor = HOLD_FLOOR[rung.from.enName];
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  return (
    <NFact tone="quiet">
      <NMuted fontSize={13.5} lineHeight="19px">
        {rung.isEarned
          ? t("journal.moved_rung_earned", {
              movement: localizedName(rung.from, language),
              next: localizedName(rung.next, language),
            })
          : t("journal.moved_rung_left", {
              movement: localizedName(rung.from, language),
              met: rung.metTarget,
              required: rung.required,
              count: rung.required - rung.metTarget,
            })}
      </NMuted>
      {floor === undefined || rung.isEarned ? null : (
        <NMuted fontSize={12.5} lineHeight="18px" mt={2}>
          {t("progression.hold_floor", { seconds: floor })}
        </NMuted>
      )}
      {/* The fork, only once it is earned: below the bar the line counts sessions and names
          no movement at all, so there is nothing yet for the other branches to hang off. */}
      {rung.isEarned && rung.alsoNext.length > 0 ? (
        <NMuted fontSize={12.5} lineHeight="18px" mt={2}>
          {t("progression.rung_also_leads_to", {
            names: formatList(
              rung.alsoNext.map((m) => localizedName(m, language)),
              language,
            ),
          })}
        </NMuted>
      ) : null}
    </NFact>
  );
}

function WhatItMoved({ data }: { data: QuestLogData }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const distanceUnit = useSettingsStore((s) => s.distanceUnit);
  const { session, level, latest, shift, rung } = data;
  const reps = sessionReps(session);
  const holds = session.exercises.some((ex) => ex.result.type === "time");
  const outing = session.outing != null;
  // The same rule the flame reads (`countsAsSession`). Said first on an outing: a walker who read
  // only what an outing does not pay concluded that her walks did not count at all.
  const keepsFlame = outing && creditedOutingSeconds(session) >= OUTING_COUNTS_AFTER_SECONDS;

  return (
    <NBlock testID="journal-moved" mt={6} gap={11}>
      <NKickerQuiet>{t("journal.moved_title")}</NKickerQuiet>
      {keepsFlame ? (
        <NFact>
          <NText fontSize={13.5} lineHeight="19px">
            {t("journal.moved_flame")}
          </NText>
        </NFact>
      ) : null}
      {session.xpEarned > 0 && (
        <YStack gap={6}>
          <NFact>
            <NText fontSize={13.5} lineHeight="19px" color="resourceGold">
              {t("journal.moved_xp", { xp: formatCount(language, session.xpEarned) })}
              {latest ? (
                <NMuted fontSize={13.5}>
                  {" · "}
                  {t("journal.moved_xp_level", {
                    current: formatCount(language, level.currentLevelXp),
                    total: formatCount(language, level.currentLevelXp + level.xpToNextLevel),
                    level: level.level + 1,
                  })}
                </NMuted>
              ) : null}
            </NText>
          </NFact>
          {latest ? (
            <YStack ml={17}>
              <InkGauge
                testIDPrefix="session-details-xp"
                progress={level.xpProgress / 100}
                fill="resourceGold"
                track="gold800"
                frame={rawColors.borderStrong}
              />
            </YStack>
          ) : null}
        </YStack>
      )}
      {outing ? (
        <>
          {session.leaguesM != null && session.leaguesM > 0 && (
            <NFact>
              <NText fontSize={13.5} lineHeight="19px">
                {t("journal.moved_ground", {
                  distance: formatDistance(session.leaguesM, distanceUnit, language),
                })}
              </NText>
            </NFact>
          )}
          <NFact tone="quiet">
            <NMuted fontSize={13.5} lineHeight="19px">
              {t("journal.moved_outing_note")}
            </NMuted>
          </NFact>
        </>
      ) : (
        reps > 0 && (
          <NFact>
            <NText fontSize={13.5} lineHeight="19px">
              {t("journal.moved_reps", { count: reps, formatted: formatCount(language, reps) })}
              {/* A plank's minute is 20 of these reps, a rule Lifetime wrote and this line used
                  without saying. */}
              {holds ? <NMuted fontSize={13.5}> ({t("journal.row_reps_note")})</NMuted> : null}
            </NText>
          </NFact>
        )
      )}
      {shift ? (
        <NFact tone="soft">
          <NText fontSize={13.5} lineHeight="19px">
            {t("journal.moved_muscle", {
              muscle: MUSCLE_LABELS[shift.muscle][language],
              before: formatShare(language, shift.before),
              after: formatShare(language, shift.after),
            })}
          </NText>
        </NFact>
      ) : null}
      {rung ? <RungFact rung={rung} /> : null}
    </NBlock>
  );
}

function Rounds({ session, onChanged }: { session: CompletedSession; onChanged: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const [editing, setEditing] = useState<number | null>(null);
  const rows = foldRounds(session.exercises);
  if (rows.length === 0) return null;
  const rounds = new Set(session.exercises.map((ex) => ex.roundIndex)).size;

  return (
    <NBlock testID="journal-rounds" mt={6}>
      <XStack justify="space-between" items="baseline">
        <NKickerQuiet>{t("journal.rounds_title", { count: rounds })}</NKickerQuiet>
        <NMuted fontSize={11}>{t("journal.rounds_meta")}</NMuted>
      </XStack>
      <YStack mt={6}>
        {rows.map((row, index) => (
          <YStack key={row.exercise.id}>
            <XStack items="center" gap={11} minH={44}>
              <XStack
                flex={1}
                items="center"
                gap={11}
                minH={44}
                opacity="press:0.8"
                onPress={() => router.push(`/exercises/${row.exercise.id}` as never)}
                accessibilityRole="button"
              >
                <NImage source={getExerciseThumb(row.exercise.imagePath)} size={28} />
                <YStack flex={1} minW={0}>
                  <NText fontSize={13.5} lineHeight="19px" numberOfLines={1}>
                    {localizedName(row.exercise, language)}
                  </NText>
                  {/* Said once for the row: the sets and the target are all one side's. */}
                  {row.exercise.perSide ? (
                    <NMuted fontSize={11}>{PER_SIDE[language]}</NMuted>
                  ) : null}
                </YStack>
              </XStack>
              {/* Each set is its own door to the editor. Outings never reach this list. It wraps:
                  a quest runs up to ten rounds, and ten 44 dp targets do not fit on one row. */}
              <XStack
                testID={`journal-sets-${row.exercise.id}`}
                items="center"
                justify="flex-end"
                flexWrap="wrap"
                shrink={1}
                gap={2}
              >
                {row.sets.map((set, i) => (
                  <XStack
                    key={set.id}
                    testID={`journal-set-${set.id}`}
                    minH={44}
                    px={5}
                    items="center"
                    opacity="press:0.8"
                    onPress={() => setEditing(editing === set.id ? null : set.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`${t("journal.set_edit_label")}: ${perSideLabel(formatTargetValue(set, language), row.exercise.perSide, language)}`}
                  >
                    <NNum
                      fontSize={13}
                      // Each set carries its own colour: a nested text re-applies its own, so a
                      // colour on the line alone never reached the numbers.
                      color={set.met === false ? "textSecondary" : row.cleared ? "gold300" : "text"}
                      textDecorationLine={editing === set.id ? "underline" : "none"}
                    >
                      {i > 0 ? "· " : ""}
                      {formatTargetValue(set, language)}
                    </NNum>
                  </XStack>
                ))}
              </XStack>
              <NMuted width={44} fontSize={11} style={{ textAlign: "right" }}>
                {row.target
                  ? t("journal.target_of", {
                      target: formatTargetValue(row.target, language),
                    })
                  : ""}
              </NMuted>
            </XStack>
            {row.sets.map((set) =>
              editing === set.id ? (
                <SetEditor
                  key={set.id}
                  initial={set.value}
                  type={set.type}
                  style={row.exercise.style}
                  onCancel={() => setEditing(null)}
                  onSave={(value) => {
                    correctLoggedSet(set.id, value)
                      .then(() => {
                        setEditing(null);
                        onChanged();
                      })
                      .catch((error: unknown) => reportError("journal.correctSet", error));
                  }}
                />
              ) : null,
            )}
            {index < rows.length - 1 && <NRule my={0} />}
          </YStack>
        ))}
      </YStack>
      <NMuted fontSize={11} lineHeight="16px" mt={6}>
        {t("journal.set_edit_note")}
      </NMuted>
    </NBlock>
  );
}

function Ground({ data }: { data: QuestLogData }) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const distanceUnit = useSettingsStore((s) => s.distanceUnit);
  const { session, trace } = data;
  // Only an outing row reaches this panel, so its stored activity is the tab; a mixed quest has no ground panel.
  const rate = useRateKind(session.outing);
  // Null when nothing measured it (no GPS): the whole duration is not "moving", and a pace over
  // it would be a figure nobody saw.
  const moving = session.movingSeconds;
  if (moving === null && trace.length === 0 && session.ascentM == null) return null;

  return (
    <NBlock
      testID="journal-ground"
      mt={6}
      onPress={
        trace.length > 0 && session.uuid
          ? () => router.push(`/recap?session=${encodeURIComponent(session.uuid ?? "")}` as never)
          : undefined
      }
    >
      <NKickerQuiet>{t("journal.ground_title")}</NKickerQuiet>
      {trace.length > 0 && (
        <YStack mt={11} items="center" py={8} rounded={8} bg="bgDark">
          <TraceThumb segments={trace} size={160} mapKey={session.uuid ?? undefined} />
        </YStack>
      )}
      <XStack gap={17} mt={11}>
        {moving !== null && (
          <YStack>
            <NNum fontSize={17}>{formatDuration(moving, language)}</NNum>
            <NMuted fontSize={10.5}>{t("journal.ground_moving")}</NMuted>
          </YStack>
        )}
        {session.ascentM != null && (
          <YStack>
            <NNum fontSize={17}>{formatElevation(session.ascentM, distanceUnit, language)}</NNum>
            <NMuted fontSize={10.5}>{t("journal.ground_climbed")}</NMuted>
          </YStack>
        )}
        {/* A distance the hero typed makes no pace: it divides a figure nobody measured. */}
        {session.byHand !== "distance" &&
          session.leaguesM != null &&
          session.leaguesM > 0 &&
          moving !== null &&
          moving > 0 && (
            <YStack>
              <NNum fontSize={17}>
                {formatRate(session.leaguesM, moving * 1000, distanceUnit, language, rate)}
              </NNum>
              <NMuted fontSize={10.5}>{t(`journal.ground_${rate}`)}</NMuted>
            </YStack>
          )}
      </XStack>
      {trace.length > 0 && (
        <NText mt={11} fontSize={12.5} color="resourceGold">
          {t("recap.open")} →
        </NText>
      )}
    </NBlock>
  );
}

/**
 * What a session written down holds: how long, how far when the hero said, what it paid. No pace,
 * no record, no boss, no sets: nothing here was measured, and the mark above says so.
 */
function HandFacts({ session }: { session: CompletedSession }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const unit = useSettingsStore((s) => s.distanceUnit);
  return (
    <NBlock testID="journal-hand-facts" mt={6}>
      <XStack gap={17}>
        {session.durationSeconds ? (
          <YStack>
            <NNum fontSize={17}>{formatDuration(session.durationSeconds, language)}</NNum>
          </YStack>
        ) : null}
        {session.leaguesM ? (
          <YStack>
            <NNum fontSize={17}>{formatDistance(session.leaguesM, unit, language)}</NNum>
          </YStack>
        ) : null}
        <YStack>
          <NNum fontSize={17} color="resourceGold">
            {t("quests.reward_xp", { count: formatCount(language, session.xpEarned) })}
          </NNum>
        </YStack>
      </XStack>
    </NBlock>
  );
}

/** The quest screen's knight, lit by what was really done: a movement skipped lights nothing. */
function WhatItWorked({ session }: { session: CompletedSession }) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const muscles = session.outing != null ? null : sessionMuscles(session.exercises);
  if (!muscles) return null;
  return (
    <NBlock testID="journal-session-muscles" mt={6}>
      <NKickerQuiet>{t("journal.worked_title")}</NKickerQuiet>
      <MuscleKnight muscles={muscles} language={language} font="nocturne" />
    </NBlock>
  );
}

/** Level, rounds and duration on one line. */
function metaLine(
  session: CompletedSession,
  rounds: number,
  t: TFunction,
  language: AppLanguage,
): string {
  const outing = session.outing != null;
  return [
    // A difficulty means nothing on a walk, nor on a session the hero wrote down.
    outing || session.byHand === "session" ? null : questLevelLabel(t, session.userLevel),
    session.feedback ? feelingLabel(t, language, session.feedback) : null,
    rounds > 0 && !outing ? t("journal.rounds_completed", { count: rounds }) : null,
    session.durationSeconds ? formatDuration(session.durationSeconds, language) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The quest log: one session, told as where it sits, what it moved, and what was done. */
export function QuestLog({ data, onChanged }: { data: QuestLogData; onChanged: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const { width } = useWindowDimensions();
  const { session } = data;
  const outing = session.outing != null;
  const writtenDown = session.byHand === "session";
  const title = writtenDown ? (session.label ?? t("past_session.default_name")) : data.questTitle;
  const rounds = new Set(session.exercises.map((ex) => ex.roundIndex)).size;

  const meta = metaLine(session, rounds, t, language);

  return (
    <YStack testID="session-details-screen">
      <ReportHero
        source={data.questImage ? getQuestAsset(data.questImage) : null}
        height={data.questImage ? Math.round((Math.min(width, CONTENT_MAX_WIDTH) * 3) / 4) : 184}
        sessionId={session.id}
      >
        {/* Victory's plate, reopened: the date kicks the title off in the body face (a date is
            digits, and Alegreya never sets a digit), the title sits in the cartouche. */}
        <YStack gap={2} self="flex-start">
          <Text
            testID="session-details-kicker"
            fontFamily="body"
            fontWeight="700"
            color="resourceGold"
            fontSize={13}
            letterSpacing={2}
          >
            {whenLabel(t, language, session.performedAt).toLocaleUpperCase(language)}
          </Text>
          <Recitatif>{title}</Recitatif>
        </YStack>
        <NMuted mt={6}>{meta}</NMuted>
        {session.byHand ? <HandMark what={writtenDown ? "entry" : "distance"} size={13} /> : null}
      </ReportHero>

      <YStack px={11} pt={11}>
        {writtenDown ? (
          <HandFacts session={session} />
        ) : (
          <>
            <RecordPanel records={data.records} />
            {data.standing ? <WhereItSits standing={data.standing} /> : null}
            <WhatItWorked session={session} />
            <WhatItMoved data={data} />
            {outing ? <Ground data={data} /> : <Rounds session={session} onChanged={onChanged} />}
          </>
        )}
        <YStack mt={6}>
          <SessionNotebook sessionId={session.id} />
        </YStack>
        {session.questId != null && (
          <YStack py={17} gap={8}>
            <NButton
              testID="journal-cta-quest"
              variant="primary"
              block
              minH={48}
              onPress={() =>
                router.push(
                  `/quests/${session.questId}?from=journal&session=${session.id}` as never,
                  {
                    withAnchor: true,
                  },
                )
              }
            >
              {t(outing ? "journal.cta_outing" : "journal.cta_quest")}
            </NButton>
            <NMuted fontSize={11} style={{ textAlign: "center" }}>
              {t(outing ? "journal.cta_outing_note" : "journal.cta_quest_note")}
            </NMuted>
          </YStack>
        )}
      </YStack>
    </YStack>
  );
}
