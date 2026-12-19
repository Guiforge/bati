import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView as RNScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { Card } from "@/components/common/Card";
import { Chip } from "@/components/common/Chip";
import { GameIcon } from "@/components/common/GameIcon";
import { Input } from "@/components/common/Input";
import { ProgressBar } from "@/components/common/ProgressBar";
import { ScreenBackButton } from "@/components/common/ScreenBackButton";
import { Text } from "@/components/common/Text";
import { useToast } from "@/components/common/Toast";
import { useConfirmDialog } from "@/components/common/useConfirmDialog";
import { ChevronRight, PenLine } from "@/components/icons";
import { useOathText } from "@/components/oath/useOathText";
import { getDateTimeFormat } from "@/constants/dateFormatters";
import { WEEKLY_TARGETS } from "@/constants/weeklyTargets";
import { canDo } from "@/db/equipment";
import { type Exercise, listExercises, officialByName, pickableExercises } from "@/db/exercises";
import {
  breakOath,
  DEFAULT_WEEKLY_TARGET,
  getOathProgress,
  OATH_PRESETS,
  type OathMetric,
  type OathPreset,
  type OathProgress,
  oathNeedsExercise,
  oathNeedsWeeklyTarget,
  type PresetStanding,
  standingForPreset,
  swearOath,
} from "@/db/oaths";
import { preferences } from "@/db/preferences";
import type { EquipmentCode } from "@/db/schema";
import { getStreakInfo } from "@/db/streaks";
import { targetRangeFor } from "@/db/targets";
import { NON_REP_STYLE } from "@/db/workUnits";
import { useHaptics } from "@/hooks/useHaptics";
import * as Reminders from "@/modules/bati-reminders";
import { localizedName } from "@/src/i18n/localized";
import { reportError } from "@/src/reportError";
import { requestWidgetsUpdate } from "@/src/widget";
import { useSettingsStore } from "@/stores/settings";

const METRICS: OathMetric[] = [
  "weekly_sessions",
  "exercise_pr",
  "exercise_volume",
  "sessions",
  "streak",
  "leagues",
];

function MetricChip({
  metric,
  selected,
  onSelect,
}: {
  metric: OathMetric;
  selected: boolean;
  onSelect: (metric: OathMetric) => void;
}) {
  const { t } = useTranslation();

  return (
    <Chip
      label={t(`oath.metric_label_${metric}`)}
      tone={selected ? "primary" : "default"}
      onPress={() => onSelect(metric)}
    />
  );
}

function WeeklyChip({
  value,
  selected,
  onSelect,
}: {
  value: number;
  selected: boolean;
  onSelect: (value: number) => void;
}) {
  const { t } = useTranslation();

  return (
    <Chip
      label={t("oath.weekly_chip", { count: value })}
      tone={selected ? "primary" : "default"}
      onPress={() => onSelect(value)}
    />
  );
}

function ExerciseChip({
  exercise,
  label,
  selected,
  onSelect,
}: {
  exercise: Exercise;
  label: string;
  selected: boolean;
  onSelect: (id: number) => void;
}) {
  return (
    <Chip
      label={label}
      tone={selected ? "primary" : "default"}
      onPress={() => onSelect(exercise.id)}
    />
  );
}

/**
 * A ready-made oath: tap to swear it, no target to guess.
 *
 * With the ground the hero has already covered under it, when there is any. A row that says
 * "1000 push-ups" and nothing else is the same row for someone at 40 and someone at 960, and
 * only one of them is being asked for a promise.
 */
function PresetRow({
  preset,
  label,
  standing,
  recount,
  onSwear,
}: {
  preset: OathPreset;
  label: string;
  standing: PresetStanding | undefined;
  /** The sessions a week the flame would be recounted at, or null when swearing leaves it be. */
  recount: number | null;
  onSwear: (preset: OathPreset) => void;
}) {
  const { t } = useTranslation();
  const current = standing?.current ?? null;

  return (
    <Card testID="oath-preset" bg="surface" onPress={() => onSwear(preset)}>
      <XStack items="center" gap="3">
        <GameIcon name="star" size={20} color="primaryText" />
        <YStack flex={1} gap="1">
          <Text fontWeight="700" fontSize={15} color="text">
            {label}
          </Text>
          {/* Nothing done yet is not worth a "0 / 50": the target above already says it. */}
          {current !== null && current > 0 && standing !== undefined ? (
            <>
              <Text fontSize={12} color="textSecondary">
                {t("oath.preset_standing", { current, target: standing.target })}
              </Text>
              <ProgressBar
                progress={Math.min(100, (current / standing.target) * 100)}
                color="resourceGold"
                trackColor="gold800"
              />
            </>
          ) : null}
          {/* A preset swears at the tap, so the warning has to be here, before it. */}
          {recount !== null ? (
            <Text testID="oath-flame-recount" fontSize={12} color="textSecondary">
              {t("oath.flame_recount", { count: recount })}
            </Text>
          ) : null}
        </YStack>
        <ChevronRight size={20} color="text" opacity={0.5} />
      </XStack>
    </Card>
  );
}

const SWORN_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "short",
  year: "numeric",
};

/**
 * The oath in force, said in full.
 *
 * Split into its own component so `useOathText` is never called conditionally — the card only
 * renders when there is an oath. Same reason `OathCard` splits out `OathBody`, and the same
 * hook, so the swear screen and Home can never word the same oath differently.
 */
function CurrentOathCard({
  progress,
  onAbandon,
}: {
  progress: OathProgress;
  onAbandon: () => void;
}) {
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const label = useOathText(progress);

  // `isOath` only checks that `swornAt` is a string, so an unparseable one would reach
  // Intl and throw on format. No date is better than no screen.
  const sworn = new Date(progress.oath.swornAt);
  const swornLabel = Number.isNaN(sworn.getTime())
    ? null
    : getDateTimeFormat(language, SWORN_DATE_OPTIONS).format(sworn);

  return (
    <Card testID="oath-current" gap="2">
      <Text fontWeight="700" fontSize={13} color="text" opacity={0.8}>
        {t("oath.current_title")}
      </Text>

      {/* The oath itself — the card showed a bar and two numbers without ever saying what
          had been sworn. */}
      <XStack items="center" gap="2">
        <GameIcon name="star" size={20} color="text" />
        <Text flex={1} fontWeight="700" fontSize={16} color="text">
          {label}
        </Text>
      </XStack>

      <ProgressBar progress={progress.progress} color="resourceGold" trackColor="gold800" />

      <Text fontSize={13} color="text" opacity={0.75}>
        {progress.isFulfilled
          ? t("oath.card_fulfilled")
          : t("oath.card_progress", { current: progress.current, target: progress.target })}
      </Text>

      {swornLabel !== null && (
        <Text fontSize={13} color="text" opacity={0.6}>
          {t("oath.sworn_on", { date: swornLabel })}
        </Text>
      )}

      <OathReminderLine progress={progress} />

      <AppButton variant="outline" size="3" fontSize={15} onPress={onAbandon}>
        {t("oath.abandon")}
      </AppButton>
    </Card>
  );
}

/**
 * A weekly oath is the one that names days, so it is where the reminder is offered: one line, a
 * link to Settings, gone once the reminders are on (docs/designs/rappels.md).
 */
function OathReminderLine({ progress }: { progress: OathProgress }) {
  const { t } = useTranslation();
  const router = useRouter();
  // Read on focus, not on render: coming back from Settings with the switch on takes the line down.
  const [offered, setOffered] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setOffered(Reminders.isAvailable() && !Reminders.getState().enabled);
    }, []),
  );
  if (progress.oath.metric !== "weekly_sessions" || progress.isFulfilled || !offered) return null;
  return (
    <Text
      testID="oath-reminder-offer"
      fontSize={13}
      color="primaryText"
      accessibilityRole="link"
      onPress={() => router.push("/settings" as never)}
    >
      {t("reminders.offer")}
    </Text>
  );
}

/** Sensible starting target per metric, so the field is never empty on open. */
const DEFAULT_TARGET: Record<OathMetric, number> = {
  exercise_pr: 10,
  exercise_volume: 1000,
  sessions: 50,
  streak: 30,
  weekly_sessions: 8, // weeks
  leagues: 50,
};

/**
 * The seed movement a preset names, or undefined.
 *
 * `officialByName`, not a bare name match: a preset names seed content, and since `0035` a hero
 * may own a movement called exactly the same thing — swearing on their half-written note instead
 * of the seeded one is the collision that helper exists for.
 */
function presetExercise(preset: OathPreset, catalogue: Exercise[]): Exercise | undefined {
  return preset.exerciseName ? officialByName(catalogue, preset.exerciseName) : undefined;
}

export default function OathScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const language = useSettingsStore((s) => s.language);

  const [existing, setExisting] = useState<OathProgress | null>(null);
  const [metric, setMetric] = useState<OathMetric>("exercise_pr");
  const [target, setTarget] = useState(String(DEFAULT_TARGET.exercise_pr));
  const [exerciseId, setExerciseId] = useState<number | null>(null);
  const [weeklyTarget, setWeeklyTarget] = useState(DEFAULT_WEEKLY_TARGET);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [ownedEquipment, setOwnedEquipment] = useState<EquipmentCode[] | null>(null);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showCustom, setShowCustom] = useState(false);
  const [standings, setStandings] = useState<Map<string, PresetStanding>>(new Map());
  // The flame the quota decides: swearing a higher one recounts the whole journal at it.
  const [flame, setFlame] = useState<{ quota: number; held: boolean } | null>(null);
  const { showError, showSuccess } = useToast();
  const { success } = useHaptics();
  const { ask, dialog } = useConfirmDialog();

  useEffect(() => {
    getStreakInfo()
      .then((info) => setFlame({ quota: info.quota, held: info.current > 0 || info.dormant > 0 }))
      .catch((e) => reportError("oath.flame", e));
    getOathProgress()
      .then(setExisting)
      .catch((e) => {
        reportError("oath.progress", e);
        setExisting(null);
      });
    preferences
      .getOwnedEquipment()
      .then(setOwnedEquipment)
      .catch((e) => {
        reportError("oath.equipment", e);
        setOwnedEquipment(null);
      });
    listExercises()
      // Retired movements leave every list you pick from.
      .then((all) => setExercises(pickableExercises(all)))
      .catch((e) => {
        reportError("oath.exercises", e);
        setExercises([]);
      });
  }, []);

  const pickMetric = useCallback((next: OathMetric) => {
    setMetric(next);
    setTarget(String(DEFAULT_TARGET[next]));
    setError(null);
  }, []);

  const pickExercise = useCallback((id: number) => {
    setExerciseId(id);
    setError(null);
  }, []);

  const exerciseLabel = useCallback((e: Exercise) => localizedName(e, language), [language]);

  const visibleExercises = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    // An expedition converts to zero rep-equivalents by design (db/workUnits.ts), so a volume
    // oath sworn on one would sit at 0/1000 for as long as the hero kept it — a target with a
    // bar that cannot move. Only *this* metric is affected: `exercise_pr` reads the best raw
    // result, so "my longest walk in one go" already works and stays offered.
    const swearable =
      metric === "exercise_volume" ? exercises.filter((e) => e.style !== NON_REP_STYLE) : exercises;
    const matching = needle
      ? swearable.filter((e) => exerciseLabel(e).toLowerCase().includes(needle))
      : swearable;
    // Long list on a phone mid-session: cap it and let the filter do the work.
    return matching.slice(0, 30);
  }, [exercises, filter, exerciseLabel, metric]);

  // Exercise presets need a real id; drop any whose seed exercise isn't loaded yet/present.
  const eligiblePresets = useMemo(() => {
    const owned = ownedEquipment === null ? null : new Set(ownedEquipment);
    const rows: { preset: OathPreset; exercise: Exercise | null }[] = [];
    for (const p of OATH_PRESETS) {
      if (!oathNeedsExercise(p.metric)) {
        rows.push({ preset: p, exercise: null });
        continue;
      }
      const ex = presetExercise(p, exercises);
      // Drop presets whose exercise is absent, and any that need kit the hero does not own —
      // an oath you cannot move is worse than no oath at all.
      if (!ex || !canDo(ex.equipment, owned)) continue;
      rows.push({ preset: p, exercise: ex });
    }
    return rows;
  }, [exercises, ownedEquipment]);

  // One read of the journal per offered preset, on open. Until it lands the deck shows its own
  // written targets, which is what it showed before, rather than an empty list.
  useEffect(() => {
    let cancelled = false;
    Promise.all(
      eligiblePresets.map(async (row) => {
        const standing = await standingForPreset(row.preset, row.exercise?.id ?? null);
        return [row.preset.id, standing] as const;
      }),
    )
      .then((entries) => {
        if (!cancelled) setStandings(new Map(entries));
      })
      .catch((e) => reportError("oath.standing", e));
    return () => {
      cancelled = true;
    };
  }, [eligiblePresets]);

  /** The quota the flame would be recounted at if `weekly` were sworn, when that changes it. */
  const recountAt = (weekly: number | undefined): number | null =>
    flame?.held && weekly !== undefined && weekly > flame.quota ? weekly : null;

  const presetRows = useMemo(
    () =>
      eligiblePresets.map(({ preset, exercise }) => {
        // The size of the promise comes from the journal, the shape of it from the preset.
        const target = standings.get(preset.id)?.target ?? preset.target;
        // ponytail: `metric_exercise_pr` reads as "N reps in a row", true for every exercise_pr
        // preset except this one hold — L-Sit's PR is seconds. One special case rather than a
        // unit field on OathPreset, since it's the only hold-type preset today; give the field a
        // real home if a second one shows up.
        const label =
          exercise === null
            ? t(`oath.metric_${preset.metric}`, {
                count: target,
                exercise: "",
                weekly: preset.weeklyTarget ?? DEFAULT_WEEKLY_TARGET,
              })
            : preset.id === "lsit_30"
              ? t("oath.preset_lsit_30", { count: target })
              : t(`oath.metric_${preset.metric}`, {
                  count: target,
                  exercise: exerciseLabel(exercise),
                });
        return { preset, label };
      }),
    [eligiblePresets, exerciseLabel, standings, t],
  );

  const performSwear = useCallback(
    async (input: Parameters<typeof swearOath>[0]) => {
      try {
        await swearOath(input);
      } catch (e) {
        // swearOath throws on invalid input; without this the tap looked like it worked
        // while the promise rejected unhandled and the screen never closed.
        reportError("oath.swear", e);
        showError(t("oath.save_error"));
        return;
      }
      // The oath is the bar the flame and the weekly count are measured against — both
      // widgets can jump the moment it changes. Best-effort, never blocks the ceremony.
      requestWidgetsUpdate().catch((e) => reportError("widget.update", e));
      // The app's most ceremonial commitment used to end in a silent router.back().
      success();
      showSuccess(t("oath.sworn_toast"));
      router.back();
    },
    [router, showError, showSuccess, success, t],
  );

  // Swearing overwrites the single stored oath. The screen's own footnote says so; the tap
  // that destroys an oath in force — and its accumulated progress — must say it louder.
  const confirmThenSwear = useCallback(
    (input: Parameters<typeof swearOath>[0]) => {
      if (existing && !existing.isFulfilled) {
        ask({
          title: t("oath.replace_title"),
          body: t("oath.replace_body"),
          cancelLabel: t("common.cancel"),
          confirmLabel: t("oath.replace_confirm"),
          destructive: true,
          onConfirm: () => {
            performSwear(input).catch(() => {
              // Errors already surfaced via showError above
            });
          },
        });
        return;
      }
      performSwear(input).catch(() => {
        // Errors already surfaced via showError above
      });
    },
    [existing, performSwear, t, ask],
  );

  const swearPreset = useCallback(
    (preset: OathPreset) => {
      let id: number | null = null;
      if (oathNeedsExercise(preset.metric)) {
        const ex = presetExercise(preset, exercises);
        if (!ex) return; // filtered out of the list, shouldn't reach here
        id = ex.id;
      }
      confirmThenSwear({
        metric: preset.metric,
        // The number the row is showing, which is the preset's own until the journal says the
        // hero is past it. Swearing the written one would be an oath fulfilled by the tap.
        target: standings.get(preset.id)?.target ?? preset.target,
        exerciseId: id,
        weeklyTarget: preset.weeklyTarget,
      });
    },
    [exercises, confirmThenSwear, standings],
  );

  const submit = useCallback(() => {
    const parsed = Number.parseInt(target, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError(t("oath.error_target"));
      return;
    }
    if (oathNeedsExercise(metric) && exerciseId === null) {
      setError(t("oath.error_exercise"));
      return;
    }

    // A promise nothing could ever fulfil.
    //
    // `exercise_pr` fills from `MAX(resultValue)` over single sets, and a single set is clamped
    // at `targetRangeFor(type).max` before it is ever written. For reps that ceiling is far past
    // anything a hero types. For a held or walked movement it is one hour, which is exactly the
    // first number someone swears an oath about a walk on: "one hour" and "ninety minutes" were
    // both permanently stuck oaths with no way back.
    const measure = exercises.find((e) => e.id === exerciseId)?.measure ?? null;
    const ceiling = measure === null ? null : targetRangeFor(measure).max;
    if (metric === "exercise_pr" && ceiling !== null && parsed > ceiling) {
      setError(t("oath.error_target_unreachable", { max: ceiling }));
      return;
    }

    confirmThenSwear({ metric, target: parsed, exerciseId, weeklyTarget });
  }, [metric, target, exerciseId, weeklyTarget, confirmThenSwear, t, exercises]);

  const abandon = useCallback(() => {
    ask({
      title: t("oath.abandon_title"),
      body: t("oath.abandon_body"),
      cancelLabel: t("common.cancel"),
      confirmLabel: t("oath.abandon"),
      destructive: true,
      onConfirm: () => {
        breakOath()
          .then(() => {
            // Breaking the oath drops the quota back to the baseline, same redraw
            // contract as swearing one.
            requestWidgetsUpdate().catch((e) => reportError("widget.update", e));
            router.back();
          })
          .catch((e) => {
            reportError("oath.abandon", e);
            showError(t("oath.save_error"));
          });
      },
    });
  }, [router, showError, t, ask]);

  return (
    <YStack testID="oath-screen" flex={1} bg="background" pt={insets.top}>
      <XStack px="4" py="3" items="center" gap="3">
        <ScreenBackButton />
        <Text fontFamily="heading" fontSize={20} fontWeight="700" color="text">
          {t("oath.screen_title")}
        </Text>
      </XStack>

      <RNScrollView
        // With the keyboard up, the default ("never") spends the first tap on any control in
        // here dismissing it — react-native#4087, and the reason a button on a screen you
        // type into has to be pressed twice. "handled" keeps the dismiss-on-empty-space
        // gesture and gives the child the tap it was aimed at. Same value the exercise
        // picker sheet already uses.
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 40 + insets.bottom }}
      >
        <YStack px="4" gap="4">
          {/* Current oath — swearing a new one replaces it, so say so up front */}
          {existing !== null && <CurrentOathCard progress={existing} onAbandon={abandon} />}

          {/* Ready-made oaths — a tap, no target to guess. The default path. */}
          {!showCustom && (
            <YStack gap="2">
              <Text fontSize={13} fontWeight="700" color="textSecondary">
                {t("oath.presets_title")}
              </Text>
              {presetRows.map((row) => (
                <PresetRow
                  key={row.preset.id}
                  preset={row.preset}
                  label={row.label}
                  standing={standings.get(row.preset.id)}
                  recount={
                    row.preset.metric === "weekly_sessions"
                      ? recountAt(row.preset.weeklyTarget)
                      : null
                  }
                  onSwear={swearPreset}
                />
              ))}
              <AppButton
                variant="outline"
                size="3"
                fontSize={15}
                icon={<PenLine size={16} color="text" />}
                onPress={() => setShowCustom(true)}
              >
                {t("oath.custom_toggle")}
              </AppButton>
            </YStack>
          )}

          {/* Custom form — behind the toggle, for power users who want an exact target. */}
          {showCustom ? (
            <>
              {/* Metric */}
              <YStack gap="2">
                <Text fontSize={13} fontWeight="700" color="textSecondary">
                  {t("oath.pick_metric")}
                </Text>
                <XStack gap="2" flexWrap="wrap">
                  {METRICS.map((m) => (
                    <MetricChip key={m} metric={m} selected={metric === m} onSelect={pickMetric} />
                  ))}
                </XStack>
              </YStack>

              {/* Target */}
              <YStack gap="2">
                <Text fontSize={13} fontWeight="700" color="textSecondary">
                  {t("oath.pick_target")}
                </Text>
                <Input
                  value={target}
                  onChangeText={setTarget}
                  keyboardType="number-pad"
                  bg="surface"
                  borderColor="borderStrong"
                  color="text"
                  fontSize={18}
                  height={52}
                  accessibilityLabel={t("oath.pick_target")}
                />
              </YStack>

              {/* Sessions per week — only for the weekly metric */}
              {oathNeedsWeeklyTarget(metric) && (
                <YStack gap="2">
                  <Text fontSize={13} fontWeight="700" color="textSecondary">
                    {t("oath.pick_weekly")}
                  </Text>
                  <XStack gap="2" flexWrap="wrap">
                    {WEEKLY_TARGETS.map((n) => (
                      <WeeklyChip
                        key={n}
                        value={n}
                        selected={weeklyTarget === n}
                        onSelect={setWeeklyTarget}
                      />
                    ))}
                  </XStack>
                  {recountAt(weeklyTarget) !== null ? (
                    <Text testID="oath-flame-recount" fontSize={12} color="textSecondary">
                      {t("oath.flame_recount", { count: weeklyTarget })}
                    </Text>
                  ) : null}
                </YStack>
              )}

              {/* Exercise — only for the exercise_* metrics */}
              {oathNeedsExercise(metric) && (
                <YStack gap="2">
                  <Text fontSize={13} fontWeight="700" color="textSecondary">
                    {t("oath.pick_exercise")}
                  </Text>
                  <Input
                    value={filter}
                    onChangeText={setFilter}
                    placeholder={t("oath.search_exercise")}
                    bg="surface"
                    borderColor="borderStrong"
                    color="text"
                    height={48}
                    accessibilityLabel={t("oath.search_exercise")}
                  />
                  <YStack gap="2">
                    {visibleExercises.map((e) => (
                      <ExerciseChip
                        key={e.id}
                        exercise={e}
                        label={exerciseLabel(e)}
                        selected={exerciseId === e.id}
                        onSelect={pickExercise}
                      />
                    ))}
                  </YStack>
                </YStack>
              )}

              {error !== null && (
                <Text fontSize={14} color="error" fontWeight="700">
                  {error}
                </Text>
              )}

              <AppButton onPress={submit}>{t("oath.swear")}</AppButton>
            </>
          ) : null}
        </YStack>
      </RNScrollView>
      {dialog}
    </YStack>
  );
}
