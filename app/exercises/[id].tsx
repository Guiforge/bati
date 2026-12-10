import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, XStack, YStack } from "tamagui";
import { AppButton, AppIconButton } from "@/components/common/AppButton";
import { Card } from "@/components/common/Card";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Paragraph } from "@/components/common/Paragraph";
import { PathStrip } from "@/components/common/PathStrip";
import { Recitatif } from "@/components/common/Recitatif";
import { SectionLabel } from "@/components/common/SectionLabel";
import { Skeleton, SkeletonCard } from "@/components/common/Skeleton";
import { StatusBand } from "@/components/common/StatusBand";
import { Tag } from "@/components/common/Tag";
import { useToast } from "@/components/common/Toast";
import { ProgressTrail } from "@/components/exercises/ProgressTrail";
import { ChevronLeft, ChevronRight, Dumbbell, Timer } from "@/components/icons";
import { shortDate } from "@/components/journal/journalFormat";
import { recordWhen } from "@/components/journal/stats/wall";
import { type ArtSource, getExerciseAsset, getExerciseThumb } from "@/constants/assetMap";
import {
  deleteUserExercise,
  getExerciseById,
  getExerciseUsage,
  isUserExercise,
  preferences,
  retireUserExercise,
  unretireUserExercise,
} from "@/db";
import { type Chain, getChainTo, getNextProgression, type NextProgression } from "@/db/exercises";
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from "@/db/labels";
import { getOath } from "@/db/oaths";
import { readPath } from "@/db/paths";
import { type ExerciseGhost, getExerciseHistory, ghostKey } from "@/db/personalRecords";
import type { QuestTargetType } from "@/db/schema";
import { formatSlotTarget } from "@/db/targets";
import { NON_REP_STYLE } from "@/db/workUnits";
import { useSetAside } from "@/hooks/useSetAside";
import { formatList } from "@/src/i18n/list";
import { localizedName, localizedText } from "@/src/i18n/localized";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";

type Exercise = NonNullable<Awaited<ReturnType<typeof getExerciseById>>>;
type Status = "loading" | "ready" | "error";

/**
 * The 1280 px art belongs to the hero frame and nowhere else — an image costs its *source*
 * resolution in memory, not its slot (docs/architecture/performance.md). Every small slot reads
 * the 128 px thumbnail, which is what `ProgressionCard` and the "Tonight" cards already do.
 */
const resolveThumb = (path?: string | null): ArtSource => getExerciseThumb(path ?? "");

const parseId = (raw?: string | string[]): number | null => {
  const val = Array.isArray(raw) ? raw[0] : raw;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
};

// ─────────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────────

function Header({ onBack, title }: { onBack: () => void; title: string }) {
  const { t } = useTranslation();
  return (
    <XStack items="center" gap="3">
      <AppIconButton
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel={t("quests.go_back")}
      >
        <ChevronLeft size={22} color="text" strokeWidth={2.5} />
      </AppIconButton>
      <XStack items="center" gap="2">
        <Dumbbell size={18} color="text" strokeWidth={2.5} />
        <Text fontFamily="heading" fontWeight="700" fontSize={20} color="text">
          {title}
        </Text>
      </XStack>
    </XStack>
  );
}

function ErrorCard({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <Card>
      <YStack gap="3" items="center" py="2">
        <Text fontWeight="700" fontSize={16} color="text">
          {t("exercises.load_error")}
        </Text>
        <Paragraph color="text" opacity={0.6} size="3">
          {message}
        </Paragraph>
        <AppButton fullWidth={false} variant="outline" onPress={onRetry}>
          {t("exercises.retry")} ↻
        </AppButton>
      </YStack>
    </Card>
  );
}

function LoadingCard() {
  // The empty hero frame itself, not a skeleton of the same nominal height: a reserved slot that
  // is a guess drifts from what lands in it, and a fixed 200 under a square frame let the screen
  // jump by a third of the image.
  return (
    <YStack gap="4">
      <ExerciseImage />
      <SkeletonCard>
        <Skeleton height={24} width="60%" />
        <Skeleton height={16} width="80%" />
        <Skeleton height={16} width="40%" />
      </SkeletonCard>
    </YStack>
  );
}

/** Also the loading state, with nothing in it. */
function ExerciseImage({ source, name }: { source?: ArtSource; name?: string }) {
  return (
    <YStack
      width="100%"
      // Square, because the art is: all 64 movement illustrations are 1280×1280, and so is the
      // placeholder every unknown path falls back to. A 16:9 frame around them spent 44 % of its
      // width on empty background, which `contentFit="contain"` had to letterbox (exercise sheet
      // audit, 2026-09-15). The "Tonight" cards already frame the same art square.
      aspectRatio={1}
      bg="bgLight"
      borderWidth={1}
      borderColor="borderStrong"
      rounded="3"
      shadowColor="text"
      shadowRadius={0}
      shadowOffset={{ width: 0, height: 5 }}
      overflow="hidden"
    >
      {source === undefined ? null : (
        <Image
          source={source}
          style={{ width: "100%", height: "100%" }}
          // contain, not cover: a hero's own photo is whatever shape their camera gave it, and a
          // crop of that takes the movement out of frame. The card's bg letterboxes invisibly.
          contentFit="contain"
          transition={200}
        />
      )}
      {name ? (
        <YStack position="absolute" b="3" l="3" r="3">
          <Recitatif testID="exercise-detail-name">{name}</Recitatif>
        </YStack>
      ) : null}
    </YStack>
  );
}

/**
 * The path this movement sits on: its name, how far the hero has climbed, and where they stand.
 *
 * Named, not numbered. Everything else in Bati carries a name — quests, village tiers, the flame —
 * and the ladder alone spoke in coordinates ("rung 3 of 6"), which nobody can want or tell anyone
 * about. `db/paths.ts` supplies the noun; a summit with none falls back to the movement's own name.
 *
 * Segments, not a list of named nodes. A dedicated "my path" screen was designed and dropped for
 * showing a wall of unlit movements; the same wall would be no kinder here. The rung the hero is
 * on is named in the line below, so the colours reinforce it rather than carry it alone.
 *
 * Tapping opens the rung the hero actually stands on — which is also the honest answer to "this is
 * too hard, what do I train instead?". Not the direct prerequisite: on the Pull-ups page that is
 * Chin-Up, which someone who cannot do a pull-up cannot do either.
 */
function PathCard({ chain }: { chain: Chain }) {
  const language = useSettingsStore((s) => s.language);
  const { t } = useTranslation();
  const router = useRouter();

  const { here, isClimbed } = readPath(chain, language);
  if (!here) return null;

  // Standing on this page's own movement: tapping would reload the page the hero is reading.
  const target = chain.position < chain.rungs.length ? here.id : null;
  const hereName = localizedName(here, language);

  return (
    <Card
      onPress={target === null ? undefined : () => router.push(`/exercises/${target}` as never)}
      // The sentence, not the bare name: TalkBack read "Dead bug" with nothing to say what it was.
      accessibilityLabel={
        target === null ? undefined : t("exercises.path_you_are_on", { name: hereName })
      }
    >
      <YStack gap="2">
        <XStack items="flex-start" gap="2">
          <YStack flex={1}>
            <PathStrip chain={chain} />
          </YStack>
          {/* An icon takes no style props in Tamagui 3: v2's `mt` space token 1 was 2 px. */}
          {target === null ? null : (
            <ChevronRight size={16} color="textSecondary" style={{ marginTop: 2 }} />
          )}
        </XStack>

        {isClimbed ? null : (
          <Paragraph color="text" opacity={0.7} size="3">
            {target === null
              ? t("exercises.path_you_are_here")
              : t("exercises.path_you_are_on", {
                  name: hereName,
                })}
          </Paragraph>
        )}
      </YStack>
    </Card>
  );
}

/**
 * What comes after this movement. A hint, never a gate — nothing in the app is locked behind it,
 * and a hero who wants to try the next step tonight can (roadmap §4.4, and §5 on gating a skill
 * branch).
 */
function NextStepCard({ progression }: { progression: NextProgression }) {
  const language = useSettingsStore((s) => s.language);
  const { t } = useTranslation();
  const router = useRouter();

  const name = localizedName(progression.next, language);
  const remaining = Math.max(0, progression.required - progression.metTarget);

  return (
    <Card
      onPress={() => router.push(`/exercises/${progression.next.id}` as never)}
      accessibilityLabel={`${t("exercises.next_step")} · ${name}`}
    >
      {/* The pose was always in the payload and never rendered — a named step you cannot see is
          a to-do list item, an illustrated one is a movement you want to try. */}
      <XStack gap="3" items="center">
        <YStack
          width={80}
          height={80}
          rounded="8"
          bg="bgLight"
          borderWidth={1}
          borderColor="borderStrong"
          overflow="hidden"
        >
          <Image
            source={resolveThumb(progression.next.imagePath)}
            style={{ width: "100%", height: "100%" }}
            contentFit="cover"
            transition={200}
          />
        </YStack>

        <YStack gap="2" flex={1}>
          <SectionLabel>{t("exercises.next_step")}</SectionLabel>
          <Text color="text" fontWeight="700" fontSize={18}>
            {name}
          </Text>
          <Paragraph color="text" opacity={0.7} size="3">
            {progression.isEarned
              ? t("exercises.next_step_earned")
              : t("exercises.next_step_progress", {
                  count: remaining,
                })}
          </Paragraph>

          {/* A fork gets named, not illustrated: Push-ups opens three movements and the card
              announced Dip alone. Names on one line say the whole truth for the price of a line;
              three more 80 px poses would make the page a list of what the hero is not doing.
              The sentence is `progression.*` because the quest log and the victory screen say it
              too, about the same fork. */}
          {progression.alsoNext.length === 0 ? null : (
            <Paragraph color="textSecondary" size="2">
              {t("progression.rung_also_leads_to", {
                names: formatList(
                  progression.alsoNext.map((m) => localizedName(m, language)),
                  language,
                ),
              })}
            </Paragraph>
          )}
        </YStack>

        <ChevronRight size={20} color="textSecondary" />
      </XStack>
    </Card>
  );
}

/**
 * What a hero may do to a movement they wrote. Nothing here is offered for seed content.
 *
 * Retire is the normal path and delete is the narrow one, because foreign keys are off on the
 * device and nine queries innerJoin `exercises` — removing a movement someone has trained would
 * silently rewrite their volume, their village level and their records. `getExerciseUsage` is
 * what decides which of the two this screen shows.
 */
function HeroActions({ exercise, onGone }: { exercise: Exercise; onGone: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { showError } = useToast();
  const [deletable, setDeletable] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getExerciseUsage(exercise.id)
      .then((usage) => {
        // Every count, not the two this screen knows the names of — see `ExerciseUsage`.
        if (!cancelled) setDeletable(Object.values(usage).every((n) => n === 0));
      })
      .catch((error) => {
        // Unknown usage means the safe answer, not a missing button: retire.
        reportError("exercise.usage", error);
        if (!cancelled) setDeletable(false);
      });
    return () => {
      cancelled = true;
    };
  }, [exercise.id]);

  const run = (action: () => Promise<void>, failureKey: string) => {
    setBusy(true);
    action()
      .then(onGone)
      .catch((error: unknown) => {
        setBusy(false);
        reportError("exercise.heroAction", error);
        showError(t(failureKey));
      });
  };

  // The app's own dialog, not the grey native Alert (the one surface that ignored the palette).
  const [confirming, setConfirming] = useState<"retire" | "delete" | null>(null);
  const confirmRetire = () => setConfirming("retire");
  const confirmDelete = () => setConfirming("delete");
  const dialog =
    confirming === "delete"
      ? {
          title: t("exercises.delete_confirm_title"),
          body: t("exercises.delete_confirm_body"),
          label: t("exercises.delete"),
          go: () => run(() => deleteUserExercise(exercise.id), "exercises.delete_failed"),
        }
      : {
          title: t("exercises.retire_confirm_title"),
          body: t("exercises.retire_confirm_body"),
          label: t("exercises.retire"),
          go: () => run(() => retireUserExercise(exercise.id), "exercises.retire_failed"),
        };

  return (
    <Card>
      <YStack gap="3">
        <AppButton
          testID="exercise-edit"
          variant="outline"
          disabled={busy}
          // `as never` like every other push here: typed routes are generated by `expo start`
          // (see AGENTS.md), so a fresh checkout does not know this route exists.
          onPress={() =>
            router.push({ pathname: "/exercises/new", params: { id: exercise.id } } as never)
          }
          accessibilityRole="button"
          accessibilityLabel={t("exercises.edit")}
        >
          {t("exercises.edit")}
        </AppButton>

        {/* A retired movement offers only the way back: it is already out of every list you
            pick from, and "Retirer" promised that door opens both ways. */}
        {exercise.retiredAt !== null ? (
          <AppButton
            testID="exercise-restore"
            variant="outline"
            disabled={busy}
            onPress={() => run(() => unretireUserExercise(exercise.id), "exercises.restore_failed")}
            accessibilityRole="button"
            accessibilityLabel={t("exercises.restore")}
          >
            {t("exercises.restore")}
          </AppButton>
        ) : null}

        {/* One button, never both: a movement with history cannot be deleted, and one that has
            none has nothing to keep. `null` means the count is still in flight. */}
        {exercise.retiredAt !== null ? null : deletable === null ? null : deletable ? (
          <AppButton
            testID="exercise-delete"
            variant="outline"
            disabled={busy}
            onPress={confirmDelete}
            accessibilityRole="button"
            accessibilityLabel={t("exercises.delete")}
          >
            {t("exercises.delete")}
          </AppButton>
        ) : (
          <AppButton
            testID="exercise-retire"
            variant="outline"
            disabled={busy}
            onPress={confirmRetire}
            accessibilityRole="button"
            accessibilityLabel={t("exercises.retire")}
          >
            {t("exercises.retire")}
          </AppButton>
        )}
      </YStack>
      <ConfirmDialog
        open={confirming !== null}
        title={dialog.title}
        body={dialog.body}
        confirmLabel={dialog.label}
        cancelLabel={t("common.cancel")}
        destructive={confirming === "delete"}
        onConfirm={() => {
          setConfirming(null);
          dialog.go();
        }}
        onCancel={() => setConfirming(null)}
      />
    </Card>
  );
}

function ExerciseContent({ exercise, onGone }: { exercise: Exercise; onGone: () => void }) {
  const language = useSettingsStore((s) => s.language);
  const { t } = useTranslation();
  // Read once per render and passed down, the way the Journal's wall takes it: two dates on the
  // same line must not straddle midnight.
  const now = new Date();

  const title = localizedName(exercise, language);
  const desc = localizedText(exercise, "description", language);
  const equipmentLabel = EQUIPMENT_LABELS[exercise.equipment]?.[language] ?? exercise.equipment;
  // `getExerciseAsset` understands a bundled path, a picked illustration and a photo's
  // data URI alike, so this screen no longer needs its own `startsWith("http")` branch.
  const img = getExerciseAsset(exercise.imagePath);

  const [progression, setProgression] = useState<NextProgression | null>(null);
  const [chain, setChain] = useState<Chain | null>(null);
  /**
   * What the hero has already done on this movement, in the units they did it in.
   *
   * The same map the session screen reads for its "Last time / best" line, and the same one a
   * quest reads when it opens: one query, already written, already indexed. Until this call
   * existed, the page for a movement someone had trained for three years held the art, the form
   * cues and the ladder, and not one number that came from their own journal (audit 2026-09-10).
   *
   * Keyed by unit, because reps and seconds share `resultValue` and a movement can have been
   * logged as both: a plank held for 60 and a plank done for 12 reps are two different records.
   */
  const [history, setHistory] = useState<Map<string, ExerciseGhost> | null>(null);
  // Both units, because a movement can have been logged as a hold and as reps, and the two are
  // different records. `getExerciseHistory` simply omits what has never been done.
  const loggedHere = (["reps", "time"] as const)
    .map((type) => ({ type, ghost: history?.get(ghostKey(exercise.id, type)) }))
    .filter((entry): entry is { type: QuestTargetType; ghost: ExerciseGhost } => !!entry.ghost);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getNextProgression(exercise.id),
      getChainTo(exercise.id),
      getExerciseHistory([exercise.id]),
    ])
      .then(([next, path, logged]) => {
        if (cancelled) return;
        setProgression(next);
        setChain(path);
        setHistory(logged);
      })
      .catch((error) => {
        // The ladder is a hint; its absence changes nothing about the screen.
        reportError("exercise.ladder", error);
      });
    return () => {
      cancelled = true;
    };
  }, [exercise.id]);

  return (
    <YStack gap="4">
      <ExerciseImage source={img} name={title} />

      <Card>
        <YStack gap="3">
          {/* Description */}
          {desc ? (
            <Paragraph color="text" opacity={0.7} size="4" lineHeight="22px">
              {desc}
            </Paragraph>
          ) : null}

          {/* Tags */}
          <XStack gap="2" flexWrap="wrap">
            <Tag label={equipmentLabel} />
            {/* A tempo is seconds per repetition, and neither a hold nor an expedition has
                repetitions: one is measured in seconds held, the other in ground covered
                (db/workUnits.ts). The column still holds a 1 so the duration estimator has
                something to multiply; that number is not a fact about the movement, so it does
                not get a chip. `QuestExerciseRow` already drew the line at a hold. */}
            {exercise.measure === "time" || exercise.style === NON_REP_STYLE ? null : (
              <Tag
                icon={<Timer size={12} color="text" opacity={0.7} />}
                label={t("exercises.seconds_per_rep", {
                  count: exercise.secondsPerRep,
                })}
                tone="primary"
              />
            )}
          </XStack>

          {/* What the hero has done here, in the same shape and the same colours the session
              screen uses for it: the number they are trying to beat is the gold one, wherever
              they meet it. */}
          {loggedHere.length > 0 && (
            <YStack gap="2">
              <SectionLabel>{t("exercises.your_numbers")}</SectionLabel>
              {loggedHere.map(({ type, ghost }) => (
                // Two halves that wrap as wholes. One flat wrapping row broke wherever the width
                // ran out, and "Record 1,000 reps" left its "Aug 15" alone on the next line.
                <YStack key={type} gap="2">
                  <XStack items="baseline" gap="2" flexWrap="wrap">
                    <XStack items="baseline" gap="2">
                      <Text fontSize={12} color="textSecondary">
                        {t("session.ghost_last_label")}
                      </Text>
                      <Text fontSize={15} fontWeight="700" color="text">
                        {formatSlotTarget(
                          { target: { type, value: ghost.last }, exercise },
                          language,
                        )}
                      </Text>
                      <Text fontSize={12} color="textSecondary">
                        {shortDate(language, new Date(ghost.at), now)}
                      </Text>
                    </XStack>
                    {ghost.best > ghost.last ? (
                      <XStack testID="exercise-record" items="baseline" gap="2">
                        <Text fontSize={12} color="textSecondary" opacity={0.5}>
                          ·
                        </Text>
                        {/* The Journal's word and the Journal's date. This line said "best 60s"
                          with no date while the wall two taps away said "Record 1:00 · 10 months
                          ago" about the same hold, and an undated number reads as tonight's. */}
                        <Text fontSize={12} color="textSecondary">
                          {t("exercises.record_label")}
                        </Text>
                        <Text fontSize={15} fontWeight="700" color="resourceGold">
                          {formatSlotTarget(
                            { target: { type, value: ghost.best }, exercise },
                            language,
                          )}
                        </Text>
                        <Text fontSize={12} color="textSecondary">
                          {recordWhen(t, language, new Date(ghost.bestAt), now)}
                        </Text>
                      </XStack>
                    ) : null}
                  </XStack>
                  <ProgressTrail exercise={exercise} name={title} type={type} record={ghost.best} />
                </YStack>
              ))}
            </YStack>
          )}

          {/* Muscles */}
          {exercise.muscles.length > 0 && (
            <YStack gap="2">
              <SectionLabel>{t("exercises.muscles")}</SectionLabel>
              <XStack gap="2" flexWrap="wrap">
                {exercise.muscles.map((m) => (
                  <Tag key={m} label={MUSCLE_LABELS[m]?.[language] ?? m} tone="success" />
                ))}
              </XStack>
            </YStack>
          )}
        </YStack>
      </Card>

      {/* Two cards, rendered independently. They used to be one, with the path nested inside the
          next-step card — so on the twelve summits, where there *is* no next step, the whole
          ladder vanished. The movement a hero opens out of ambition showed the least. */}
      {chain ? <PathCard chain={chain} /> : null}
      {progression ? <NextStepCard progression={progression} /> : null}

      {/* Every exercise, seed content included: what a body cannot do is not a question of who
          wrote the movement. Not an outing, which has no near substitute and no warm-up. */}
      {exercise.style === NON_REP_STYLE || exercise.retiredAt !== null ? null : (
        <SetAsideCard
          exercise={exercise}
          hasNextStep={progression !== null}
          heroMade={isUserExercise(exercise)}
        />
      )}

      {/* Seed content is never offered these — a content update must not be clobberable. */}
      {isUserExercise(exercise) ? <HeroActions exercise={exercise} onGone={onGone} /> : null}
    </YStack>
  );
}

/**
 * Set this exercise aside, or put it back (issue #145). The entry point for the warm-up too: its
 * preview's rows open this screen, and the warm-up has no Replace of its own.
 */
function SetAsideCard({
  exercise,
  hasNextStep,
  heroMade,
}: {
  exercise: Exercise;
  hasNextStep: boolean;
  heroMade: boolean;
}) {
  const { t } = useTranslation();
  const { setAside, putBack, markPainful, unmarkPainful } = useSetAside();
  // `null` while the list is read: a button that flips label on arrival reads as a mis-tap.
  const [aside, setAsideState] = useState<boolean | null>(null);
  const [painful, setPainfulState] = useState<boolean | null>(null);
  const [sworn, setSworn] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([preferences.getSetAsideExercises(), getOath()])
      .then(([list, oath]) => {
        if (!alive) return;
        const entry = list.find((e) => e.id === exercise.id);
        setAsideState(entry !== undefined);
        setPainfulState(entry?.reason === "pain");
        setSworn(oath?.exerciseId === exercise.id);
      })
      .catch((error) => reportError("exercise.setAsideRead", error));
    return () => {
      alive = false;
    };
  }, [exercise.id]);

  if (aside === null || painful === null) return null;
  // Not offered on a movement the hero wrote: they chose it, and "Don't suggest again" led the
  // page above Edit (audit 2026-10-03); retire is theirs to use. One set aside before that still
  // shows the card, or its "Put back" would be gone with it.
  if (heroMade && !aside) return null;

  return (
    <Card>
      <YStack gap="3">
        {aside ? <Tag self="flex-start" label={t("setAside.set_aside_tag")} /> : null}
        {painful ? <Tag self="flex-start" label={t("pain.tag")} /> : null}
        <Text fontSize={14} color="textSecondary">
          {t("setAside.hint")}
        </Text>
        {/* What it costs, said before the tap rather than discovered after: the path stops at a
            rung that is never earned again, and an oath on it cannot move. No dialog, the button
            turns into "Put back" the moment it is pressed. */}
        {!aside && hasNextStep ? (
          <Text fontSize={14} color="textSecondary">
            {t("setAside.stops_path")}
          </Text>
        ) : null}
        {!aside && sworn ? (
          <Text fontSize={14} color="textSecondary">
            {t("setAside.oath_stalls")}
          </Text>
        ) : null}
        {/* The pain marking rides on the set-aside: marking it painful sets it aside, and
            unmarking it puts it back. One button either way, so the two can never disagree —
            a painful movement has no separate "Put back" beside its "It stopped hurting". */}
        {painful ? (
          <AppButton
            testID="exercise-unmark-painful"
            variant="outline"
            onPress={() => {
              setPainfulState(false);
              setAsideState(false);
              // Shown at once, taken back if the write failed: the card must not claim a
              // state the list does not hold.
              unmarkPainful(exercise)
                .then((ok) => {
                  if (!ok) {
                    setPainfulState(true);
                    setAsideState(true);
                  }
                })
                .catch(() => {
                  // Reported by `useSetAside`, which never rejects.
                });
            }}
          >
            {t("pain.unmark_painful")}
          </AppButton>
        ) : (
          <>
            <AppButton
              testID={aside ? "exercise-put-back" : "exercise-set-aside"}
              variant="outline"
              onPress={() => {
                setAsideState(!aside);
                // Shown at once, taken back if the write failed: the card must not claim a state the
                // list does not hold.
                // No "Put back" on the toast here: this very button turns into it.
                (aside ? putBack(exercise) : setAside(exercise, null))
                  .then((ok) => {
                    if (!ok) setAsideState(aside);
                  })
                  .catch(() => {
                    // Reported by `useSetAside`, which never rejects.
                  });
              }}
            >
              {aside ? t("setAside.put_back") : t("setAside.set_aside")}
            </AppButton>
            <Text fontSize={14} color="textSecondary">
              {t("pain.hint")}
            </Text>
            <AppButton
              testID="exercise-mark-painful"
              variant="outline"
              onPress={() => {
                setPainfulState(true);
                setAsideState(true);
                // No "Put back" on the toast here: this very button turns into
                // "It stopped hurting".
                markPainful(exercise, null)
                  .then((ok) => {
                    if (!ok) {
                      setPainfulState(false);
                      setAsideState(aside);
                    }
                  })
                  .catch(() => {
                    // Reported by `useSetAside`, which never rejects.
                  });
              }}
            >
              {t("pain.mark_painful")}
            </AppButton>
          </>
        )}
      </YStack>
    </Card>
  );
}

function InvalidIdView({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <YStack flex={1} bg="background" justify="center" items="center" p="6" gap="4">
      <Text fontSize={48}>🤷</Text>
      <Text fontWeight="700" fontSize={18} color="text">
        {t("exercises.invalid_id")}
      </Text>
      <AppButton fullWidth={false} variant="outline" onPress={onBack}>
        {t("exercises.go_back")}
      </AppButton>
    </YStack>
  );
}

// ─────────────────────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────────────────────

export default function ExerciseDetails() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const { t } = useTranslation();

  const exerciseId = parseId(params.id);

  const [status, setStatus] = useState<Status>("loading");
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(
    async (id: number) => {
      setStatus("loading");
      setError("");
      try {
        const data = await getExerciseById(id);
        if (!data) {
          setError(t("exercises.not_found"));
          setStatus("error");
          return;
        }
        setExercise(data);
        setStatus("ready");
      } catch (e) {
        // The raw message goes to the report; the hero gets a translated sentence, not
        // SQLite prose.
        reportError("exercise.load", e);
        setError(t("exercises.load_error"));
        setStatus("error");
      }
    },
    [t],
  );

  useEffect(() => {
    if (exerciseId) load(exerciseId).catch((e) => reportError("exercise.detail", e));
  }, [exerciseId, load]);

  const goBack = () => router.back();

  if (!exerciseId) return <InvalidIdView onBack={goBack} />;

  return (
    <YStack flex={1} bg="background">
      <ScrollView
        contentContainerStyle={{
          paddingBottom: insets.bottom + 24,
          minHeight: "100%",
        }}
        showsVerticalScrollIndicator={false}
      >
        <YStack p="5" pt={insets.top + 12} gap="5">
          <Header onBack={goBack} title={t("exercises.details_title")} />

          {status === "loading" && <LoadingCard />}
          {status === "error" && <ErrorCard message={error} onRetry={() => load(exerciseId)} />}
          {status === "ready" && exercise && (
            <ExerciseContent exercise={exercise} onGone={goBack} />
          )}
        </YStack>
      </ScrollView>

      {/* Content scrolls edge-to-edge; this keeps the status bar readable over it, as on the
          quest screen. Without it the back button slid under the clock. */}
      <StatusBand />
    </YStack>
  );
}
