import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, XStack, YStack } from "tamagui";
import { AppButton, AppIconButton } from "@/components/common/AppButton";
import { Card } from "@/components/common/Card";
import { Chip } from "@/components/common/Chip";
import { ImageChoiceField } from "@/components/common/ImageChoiceField";
import { Input } from "@/components/common/Input";
import { Stepper } from "@/components/common/Stepper";
import { useToast } from "@/components/common/Toast";
import { useDiscardGuard } from "@/components/common/useDiscardGuard";
import { Check, ChevronDown, ChevronLeft, ChevronUp } from "@/components/icons";
import { EXERCISE_THUMB_ASSETS, getExerciseAsset, getExerciseThumb } from "@/constants/assetMap";
import {
  createUserExercise,
  DEFAULT_USER_EXERCISE_DRAFT,
  getExerciseById,
  isUserExercise,
  listExercises,
  SECONDS_PER_REP_RANGE,
  type UserExerciseDraft,
  updateUserExercise,
} from "@/db/exercises";
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from "@/db/labels";
import {
  difficultyCodes,
  equipmentCodes,
  exerciseStyles,
  type MuscleCode,
  movementPatterns,
  muscleCodes,
  questTargetTypes,
} from "@/db/schema";
import { localizedName } from "@/src/i18n/localized";
import { canCreate } from "@/src/plus";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";

/** Everything under the fold. Split from the two required fields so the draft assembles in one. */
type Details = Omit<UserExerciseDraft, "name" | "description">;

/** The movement art already in the APK. */
const EXERCISE_CHOICES = Object.keys(EXERCISE_THUMB_ASSETS);

/**
 * Where a hero writes a movement of their own.
 *
 * Two fields, and a fold. A name and how to do it is all a movement needs to exist; the rest has
 * a schema default that is honest on its own. The fold says out loud what leaving it closed
 * costs — an exercise with no muscles is counted in no bar and no village building — because
 * `getMuscleBalance` reports the same fact from the other side, and a hero should hear it before
 * the journal tells them.
 *
 * `measure` (reps vs time) is asked here since `0039`: a slot's unit used to be the only one, and
 * a hold swapped into a rep slot ran as reps.
 *
 * Seed content is never editable here. `updateUserExercise` refuses it at the writer, and this
 * screen refuses to even load it, so a content update can never be clobbered.
 */
export default function ExerciseEditor() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const language = useSettingsStore((s) => s.language);
  const { showError } = useToast();

  const params = useLocalSearchParams<{ id?: string }>();
  const parsedId = params.id ? Number(params.id) : Number.NaN;
  const editingId = Number.isInteger(parsedId) ? parsedId : null;
  // Said, not refused: a hero may want their own "Wall sit" beside the game's, but should know it is
  // there (audit 2026-11-20, F8). Names in English and in the app's language, this exercise aside.
  const [takenNames, setTakenNames] = useState<Set<string> | null>(null);
  useEffect(() => {
    listExercises()
      .then((all) =>
        setTakenNames(
          new Set(
            all
              .filter((ex) => ex.id !== editingId)
              .flatMap((ex) => [ex.enName, localizedName(ex, language)])
              .map((n) => n.trim().toLowerCase()),
          ),
        ),
      )
      .catch((error: unknown) => reportError("exercises.editor.names", error));
  }, [editingId, language]);

  const [name, setName] = useState("");
  const nameTaken = takenNames?.has(name.trim().toLowerCase()) ?? false;
  const [description, setDescription] = useState("");
  const [details, setDetails] = useState<Details>(DEFAULT_USER_EXERCISE_DRAFT);
  const [showDetails, setShowDetails] = useState(false);
  const [saving, setSaving] = useState(false);
  // What the form held when it opened (or finished loading): leaving with anything else asks first.
  const [baseline, setBaseline] = useState(() =>
    JSON.stringify(["", "", DEFAULT_USER_EXERCISE_DRAFT]),
  );
  const { dialog: discardDialog, allowLeave } = useDiscardGuard(
    JSON.stringify([name, description, details]) !== baseline,
  );

  useEffect(() => {
    if (editingId === null) return;
    let cancelled = false;

    getExerciseById(editingId)
      .then((ex) => {
        if (cancelled || !ex || !isUserExercise(ex)) return;
        const loaded = {
          muscles: ex.muscles,
          style: ex.style,
          difficulty: ex.difficulty,
          equipment: ex.equipment,
          pattern: ex.pattern,
          measure: ex.measure,
          perSide: ex.perSide,
          secondsPerRep: ex.secondsPerRep,
          imagePath: ex.imagePath,
        };
        setName(ex.enName);
        setDescription(ex.enDescription);
        setDetails(loaded);
        setBaseline(JSON.stringify([ex.enName, ex.enDescription, loaded]));
      })
      .catch((error: unknown) => reportError("exercises.editor.load", error));

    return () => {
      cancelled = true;
    };
  }, [editingId]);

  const toggleMuscle = (muscle: MuscleCode) =>
    setDetails((d) => ({
      ...d,
      muscles: d.muscles.includes(muscle)
        ? d.muscles.filter((m) => m !== muscle)
        : [...d.muscles, muscle],
    }));

  const handleSave = useCallback(async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      showError(t("exercise_editor.name_required"));
      return;
    }

    const draft: UserExerciseDraft = {
      ...details,
      name: trimmedName,
      description: description.trim(),
    };
    // Only a new exercise counts, and a count that cannot be read lets it through.
    if (editingId === null) {
      const allowed = await listExercises()
        .then((rows) => canCreate("exercises", rows.filter(isUserExercise).length))
        .catch((error: unknown) => {
          reportError("exercises.editor.limit", error);
          return true;
        });
      if (!allowed) {
        // shortcut: nothing visible yet, the "full forge" screen opens here once a limit is set
        // (LIMITS in src/plus.ts); a hero over it is stopped silently until then.
        return;
      }
    }
    // A promise chain rather than `try ... finally`, which the React Compiler cannot lower: the
    // catch never rethrows, so `setSaving(false)` runs on both paths.
    setSaving(true);
    await (editingId === null ? createUserExercise(draft) : updateUserExercise(editingId, draft))
      .then(() => {
        allowLeave();
        router.back();
      })
      .catch((error: unknown) => {
        reportError("exercises.editor.save", error);
        // No name-collision branch: `0036` dropped the hero-side unique index, so there is no
        // failure here a hero could act on. A branch nothing can reach is a control wired to
        // nothing, waiting to be believed.
        showError(t("exercise_editor.save_failed"));
      });
    setSaving(false);
  }, [allowLeave, details, description, editingId, name, router, showError, t]);

  return (
    <YStack flex={1} bg="background">
      {/* The window does not resize under the keyboard here (edge-to-edge), so without this the
          focused field and the save bar sat under it. Same pairing as journal/[id]. */}
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          // With the keyboard up, the default ("never") spends the first tap on any control in
          // here dismissing it — react-native#4087, and the reason a button on a screen you
          // type into has to be pressed twice. "handled" keeps the dismiss-on-empty-space
          // gesture and gives the child the tap it was aimed at. Same value the exercise
          // picker sheet already uses.
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            padding: 20,
            paddingTop: insets.top + 12,
            paddingBottom: insets.bottom + 32,
            gap: 16,
          }}
        >
          <XStack items="center" gap="3">
            <AppIconButton
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel={t("quests.go_back")}
            >
              <ChevronLeft size={22} color="text" strokeWidth={2.5} />
            </AppIconButton>
            <Text fontFamily="heading" fontWeight="700" fontSize={20} color="text">
              {editingId === null
                ? t("exercise_editor.title_new")
                : t("exercise_editor.title_edit")}
            </Text>
          </XStack>

          {/* The picture leads. A movement is a card before it is a form — the hero sees it in a
          session, in the catalogue and on its own page long before anyone reads the muscles —
          so the editor opens on that card forming rather than on two text fields. */}
          <ImageChoiceField
            value={details.imagePath}
            onChange={(imagePath) => setDetails((d) => ({ ...d, imagePath }))}
            choices={EXERCISE_CHOICES}
            resolve={getExerciseAsset}
            resolveThumb={getExerciseThumb}
            aspect={[1, 1]}
          />

          <Card>
            <YStack gap="3">
              <Text fontWeight="700" fontSize={13} color="textSecondary">
                {t("exercise_editor.name_label")}
              </Text>
              <Input
                testID="exercise-name"
                value={name}
                onChangeText={setName}
                placeholder={t("exercise_editor.name_placeholder")}
              />
              {nameTaken ? (
                <Text testID="exercise-name-taken" fontSize={13} color="textSecondary">
                  {t("exercise_editor.name_taken")}
                </Text>
              ) : null}

              <Text fontWeight="700" fontSize={13} color="textSecondary">
                {t("exercise_editor.description_label")}
              </Text>
              <Input
                testID="exercise-description"
                value={description}
                onChangeText={setDescription}
                placeholder={t("exercise_editor.description_placeholder")}
                multiline
                py={8}
                numberOfLines={4}
                height={110}
              />

              {/* Out of the fold: a hold saved as reps arrived in its quest as "10 reps" (audit
                  2026-11-20, F8). */}
              <YStack gap="2">
                <Text fontSize={12} color="textSecondary">
                  {t("exercise_editor.measure")}
                </Text>
                <XStack gap="2">
                  {questTargetTypes.map((measure) => (
                    <Chip
                      key={measure}
                      testID={`exercise-measure-${measure}`}
                      label={t(measure === "reps" ? "quests.config_reps" : "quests.config_seconds")}
                      tone={details.measure === measure ? "primary" : "default"}
                      onPress={() => setDetails((d) => ({ ...d, measure }))}
                    />
                  ))}
                </XStack>
              </YStack>
            </YStack>
          </Card>

          <Card>
            <Pressable
              testID="exercise-details-toggle"
              hitSlop={12}
              onPress={() => setShowDetails((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: showDetails }}
              accessibilityLabel={t("exercise_editor.details")}
            >
              <XStack items="center" justify="space-between">
                <Text fontWeight="700" fontSize={13} color="textSecondary">
                  {t("exercise_editor.details")}
                </Text>
                {showDetails ? (
                  <ChevronUp size={16} color="textSecondary" />
                ) : (
                  <ChevronDown size={16} color="textSecondary" />
                )}
              </XStack>
            </Pressable>

            <Text fontSize={12} color="textSecondary" opacity={0.8} pt="2">
              {t("exercise_editor.details_hint")}
            </Text>

            {showDetails ? (
              <YStack gap="4" pt="3">
                <YStack gap="2">
                  <Text fontSize={12} color="textSecondary">
                    {t("exercise_editor.muscles")}
                  </Text>
                  <XStack gap="2" flexWrap="wrap">
                    {muscleCodes.map((muscle) => (
                      <Chip
                        key={muscle}
                        testID={`exercise-muscle-${muscle}`}
                        label={MUSCLE_LABELS[muscle][language]}
                        tone={details.muscles.includes(muscle) ? "primary" : "default"}
                        onPress={() => toggleMuscle(muscle)}
                      />
                    ))}
                  </XStack>
                </YStack>

                <YStack gap="2">
                  <Text fontSize={12} color="textSecondary">
                    {t("exercise_editor.style")}
                  </Text>
                  <XStack gap="2" flexWrap="wrap">
                    {exerciseStyles.map((style) => (
                      <Chip
                        key={style}
                        testID={`exercise-style-${style}`}
                        label={t(`exercise_editor.style_${style}`)}
                        tone={details.style === style ? "primary" : "default"}
                        onPress={() => setDetails((d) => ({ ...d, style }))}
                      />
                    ))}
                  </XStack>
                </YStack>

                <YStack gap="2">
                  <Text fontSize={12} color="textSecondary">
                    {t("exercise_editor.difficulty")}
                  </Text>
                  <XStack gap="2" flexWrap="wrap">
                    {difficultyCodes.map((difficulty) => (
                      <Chip
                        key={difficulty}
                        testID={`exercise-difficulty-${difficulty}`}
                        label={t(`exercise_editor.difficulty_${difficulty}`)}
                        tone={details.difficulty === difficulty ? "primary" : "default"}
                        onPress={() => setDetails((d) => ({ ...d, difficulty }))}
                      />
                    ))}
                  </XStack>
                </YStack>

                <YStack gap="2">
                  <Text fontSize={12} color="textSecondary">
                    {t("exercise_editor.equipment")}
                  </Text>
                  <XStack gap="2" flexWrap="wrap">
                    {equipmentCodes.map((equipment) => (
                      <Chip
                        key={equipment}
                        testID={`exercise-equipment-${equipment}`}
                        label={EQUIPMENT_LABELS[equipment][language]}
                        tone={details.equipment === equipment ? "primary" : "default"}
                        onPress={() => setDetails((d) => ({ ...d, equipment }))}
                      />
                    ))}
                  </XStack>
                </YStack>

                {/* Not offered on an outing, which has no sides; the writer refuses it there too. */}
                {details.style === "expedition" ? null : (
                  <SidesPicker
                    perSide={details.perSide}
                    onChange={(perSide) => setDetails((d) => ({ ...d, perSide }))}
                  />
                )}

                <YStack gap="2">
                  <Text fontSize={12} color="textSecondary">
                    {t("exercise_editor.pattern")}
                  </Text>
                  <XStack gap="2" flexWrap="wrap">
                    <Chip
                      testID="exercise-pattern-none"
                      label={t("exercise_editor.pattern_none")}
                      tone={details.pattern === null ? "primary" : "default"}
                      onPress={() => setDetails((d) => ({ ...d, pattern: null }))}
                    />
                    {movementPatterns.map((pattern) => (
                      <Chip
                        key={pattern}
                        testID={`exercise-pattern-${pattern}`}
                        label={t(`patterns.${pattern}`)}
                        tone={details.pattern === pattern ? "primary" : "default"}
                        onPress={() => setDetails((d) => ({ ...d, pattern }))}
                      />
                    ))}
                  </XStack>
                </YStack>

                {/* A held movement is counted in seconds already: a tempo per rep means nothing for it.
                  The stored value stays whatever it was (the default 3), which is always valid. */}
                {details.measure === "reps" ? (
                  <Stepper
                    label={t("exercise_editor.seconds_per_rep")}
                    hint={t("exercise_editor.seconds_per_rep_hint")}
                    value={details.secondsPerRep}
                    min={SECONDS_PER_REP_RANGE.min}
                    max={SECONDS_PER_REP_RANGE.max}
                    onChange={(secondsPerRep) => setDetails((d) => ({ ...d, secondsPerRep }))}
                  />
                ) : null}
              </YStack>
            ) : null}
          </Card>

          <AppButton
            testID="exercise-save"
            variant="primary"
            disabled={saving}
            onPress={handleSave}
            accessibilityRole="button"
            accessibilityLabel={t("common.save")}
          >
            {t("common.save")}
          </AppButton>
        </ScrollView>
      </KeyboardAvoidingView>
      {discardDialog}
    </YStack>
  );
}

/**
 * One side, then the other (`0068`): the target counts per side, and a timed movement runs both
 * sides with a switch between them.
 *
 * A checkbox, not a choice between two answers: most movements have no sides at all (a push-up, a
 * squat), and "both at once" read wrong for them. Unchecked is the answer for every one of those,
 * and for a movement that alternates within the set, which the hint says because it is the common
 * mistake.
 */
function SidesPicker({
  perSide,
  onChange,
}: {
  perSide: boolean;
  onChange: (perSide: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <YStack gap="2">
      <Chip
        self="flex-start"
        testID="exercise-per-side"
        tone={perSide ? "primary" : "default"}
        icon={perSide ? <Check size={14} color="white" strokeWidth={3} /> : undefined}
        label={t("exercise_editor.sides_each")}
        onPress={() => onChange(!perSide)}
        // `role`, not only `accessibilityRole`: Tamagui sets its own role on a pressable stack.
        role="checkbox"
        accessibilityRole="checkbox"
        accessibilityState={{ checked: perSide }}
      />
      <Text fontSize={12} color="textSecondary">
        {t("exercise_editor.sides_hint")}
      </Text>
    </YStack>
  );
}
