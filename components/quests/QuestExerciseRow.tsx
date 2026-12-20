import { Image } from "expo-image";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { Card } from "@/components/common/Card";
import { Paragraph } from "@/components/common/Paragraph";
import { Tag } from "@/components/common/Tag";
import { Text } from "@/components/common/Text";
import { ChevronDown, ChevronUp, Dumbbell, Footprints } from "@/components/icons";
import { slotCaption } from "@/components/quests/substitutionCaption";
import { type ArtSource, getExerciseThumb } from "@/constants/assetMap";
import { formatDuration } from "@/db/estimate";
import type { Exercise } from "@/db/exercises";
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from "@/db/labels";
import { PROGRESSION_SESSIONS_REQUIRED, PROGRESSION_SESSIONS_WINDOW } from "@/db/progress";
import type { QuestExercise } from "@/db/quests";
import { formatSlotTarget, type Target } from "@/db/targets";
import { NON_REP_STYLE } from "@/db/workUnits";
import type { AppLanguage } from "@/src/i18n/deviceLanguage";
import { localizedName, localizedText } from "@/src/i18n/localized";

/** A row of tiles reads fine; past four it was a nested horizontal ScrollView. */
const MAX_THUMBS = 4;
/** Same cut the gallery card makes: past four muscles the row stops being a summary. */
const MUSCLES_SHOWN = 4;

function resolveExerciseImage(path?: string | null): ArtSource | null {
  if (!path) return null;
  return getExerciseThumb(path);
}

/**
 * A target in the words the hero reads it in.
 *
 * A hold and a count are `formatTarget`'s, the same "1:00" the session and the Journal print. An
 * outing is not a hold: it asks for 900 s, and "15:00" reads as a stopwatch where "15 min" reads
 * as a walk, so its time goes through `formatDuration`. A per-side movement says so: the figure is
 * per side, and so is the last result logged against it.
 */
function targetLabel(
  slot: { target: Target; exercise: Pick<Exercise, "style" | "perSide"> },
  language: AppLanguage,
): string {
  return slot.exercise.style === NON_REP_STYLE && slot.target.type === "time"
    ? formatDuration(slot.target.value, language)
    : formatSlotTarget(slot, language);
}

/** Everything the shut row leaves out: the art, the how-to, and the way to the movement's screen. */
function ExerciseDetail({
  qex,
  language,
  onOpenExercise,
  onPutBack,
  onReplace,
  onPin,
}: {
  qex: QuestExercise;
  language: AppLanguage;
  onOpenExercise: () => void;
  onPutBack: (exerciseId: number) => void;
  onReplace: (questExerciseId: number) => void;
  onPin: (questExerciseId: number, exerciseId: number | null) => void;
}) {
  const { t } = useTranslation();

  const thumbs = Array.from(new Set([qex.exercise.imagePath, ...qex.images].filter(Boolean)))
    .slice(0, MAX_THUMBS)
    .flatMap((path) => {
      const source = resolveExerciseImage(path);
      // Only keep thumbs that actually resolve to a real image; a row of fallback-emoji tiles is
      // noise, not content.
      return source != null && typeof path === "string" ? [{ key: path, source }] : [];
    });

  return (
    <YStack gap="2">
      {thumbs.length > 0 ? (
        <XStack gap="2">
          {thumbs.map((thumb) => (
            <YStack
              key={thumb.key}
              width={64}
              height={64}
              rounded={12}
              overflow="hidden"
              bg="surface"
              borderWidth={1}
              borderColor="borderStrong"
            >
              <Image
                source={thumb.source}
                style={{ width: "100%", height: "100%" }}
                contentFit="cover"
                transition={0}
              />
            </YStack>
          ))}
        </XStack>
      ) : null}

      <Paragraph color="textSecondary" size="3">
        {localizedText(qex.exercise, "description", language)}
      </Paragraph>

      <XStack gap="2" flexWrap="wrap">
        <Tag
          label={EQUIPMENT_LABELS[qex.exercise.equipment]?.[language] ?? qex.exercise.equipment}
        />
        {qex.target.type === "reps" ? (
          <Tag
            label={t("quests.seconds_per_rep", {
              count: qex.exercise.secondsPerRep,
            })}
          />
        ) : null}
        {qex.exercise.muscles.slice(0, MUSCLES_SHOWN).map((m) => (
          <Tag key={m} label={MUSCLE_LABELS[m]?.[language] ?? m} />
        ))}
        {qex.exercise.muscles.length > MUSCLES_SHOWN ? (
          <Tag label={`+${qex.exercise.muscles.length - MUSCLES_SHOWN}`} />
        ) : null}
      </XStack>

      <AppButton
        fullWidth={false}
        variant="outline"
        size="3"
        fontSize={14}
        onPress={onOpenExercise}
      >
        {t("quests.open_exercise")}
      </AppButton>

      {/* Why the slot stands where it does, in the rule's own numbers (`rungProgress`). Not for a
          set-aside movement: no rung is being worked up to there. */}
      {qex.substitutedFor && !qex.substitutedFor.setAside ? (
        <Paragraph color="textSecondary" size="3">
          {t("quests.rung_rule", {
            required: PROGRESSION_SESSIONS_REQUIRED,
            window: PROGRESSION_SESSIONS_WINDOW,
          })}
        </Paragraph>
      ) : null}

      {/* The way back from a set-aside, where the hero sees what it cost: in the panel and not on
          the caption, which sits inside the header's own press. */}
      {qex.substitutedFor?.setAside ? (
        <AppButton
          fullWidth={false}
          variant="outline"
          size="3"
          fontSize={14}
          onPress={() => {
            if (qex.substitutedFor) onPutBack(qex.substitutedFor.id);
          }}
        >
          {t("setAside.put_back_named", {
            name: localizedName(qex.substitutedFor, language),
          })}
        </AppButton>
      ) : null}

      {/* "I can already do this." The ladder stepped this slot down to the hero's rung and the
          caption says so; this is the one tap that asks for the written movement instead. It was
          reachable only through the icon-only Replace inside a folded card, then a search through
          the whole catalogue. Nothing is declared or stored about what the hero can do: it is a
          swap, and one clean session on the movement moves the ladder for every quest. */}
      {qex.substitutedFor && !qex.substitutedFor.setAside ? (
        <AppButton
          testID="quest-pin-written"
          fullWidth={false}
          variant="outline"
          size="3"
          fontSize={14}
          onPress={() => {
            if (qex.substitutedFor) onPin(qex.id, qex.substitutedFor.id);
          }}
        >
          {t("quests.pin_written", { name: localizedName(qex.substitutedFor, language) })}
        </AppButton>
      ) : null}

      {/* And the way back, on the same spot. */}
      {qex.pinnedOver ? (
        <AppButton
          testID="quest-unpin-written"
          fullWidth={false}
          variant="outline"
          size="3"
          fontSize={14}
          onPress={() => onPin(qex.id, null)}
        >
          {t("quests.unpin_written", { name: localizedName(qex.pinnedOver, language) })}
        </AppButton>
      ) : null}

      {/* Set aside and served anyway: the caption admits it, and the way out is the Replace the
          config card already offers, brought to where the hero is reading. */}
      {qex.setAsideServed ? (
        <AppButton
          fullWidth={false}
          variant="outline"
          size="3"
          fontSize={14}
          onPress={() => onReplace(qex.id)}
        >
          {t("quests.swap_exercise")}
        </AppButton>
      ) : null}
    </YStack>
  );
}

/**
 * One movement of a quest, shut by default.
 *
 * It used to open at full height: number, name, "Working up to Squat", a strip of art, three lines
 * of how-to, then the equipment, the tempo and four muscles. Three of those and the list alone was
 * two screens, for a hero who came to read three names (UX audit 2026-09-10). The six elements are
 * all still here; what changed is that the three the hero came for — the name, the target, what
 * they managed last time — are the only ones the shut row spends height on.
 *
 * Tapping expands rather than navigating, because the how-to is what the tap is usually for. The
 * movement's own screen, which also carries its ladder and its records, keeps a door inside.
 */
export function QuestExerciseRow({
  qex,
  index,
  language,
  showTarget,
  onOpenExercise,
  onPutBack,
  onReplace,
  onPin,
}: {
  qex: QuestExercise;
  index: number;
  language: AppLanguage;
  /**
   * False on an outing set by distance: the slot's seconds are the fallback `outingGoal` never
   * reads, and a chip saying "15 min" beside a 5 km goal is the screen contradicting itself about
   * what is going to run. The goal is named once, in the panel above.
   */
  showTarget: boolean;
  onOpenExercise: () => void;
  /** Hands back the exercise this slot stands in for, when the hero set it aside. */
  onPutBack: (exerciseId: number) => void;
  /** Opens the Replace sheet on this slot. */
  onReplace: (questExerciseId: number) => void;
  /**
   * Puts the written movement in a slot the ladder stepped down, or `null` to go back to the
   * hero's own rung.
   */
  onPin: (questExerciseId: number, exerciseId: number | null) => void;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);

  const name = localizedName(qex.exercise, language);
  const caption = slotCaption(t, qex, language);
  const thumb = resolveExerciseImage(qex.exercise.imagePath);
  const Chevron = expanded ? ChevronUp : ChevronDown;

  return (
    <Card gap="3">
      {/* The press sits on the header rather than on the card: the panel it opens carries its own
          button, and a nested control inside a pressable card is a tap two handlers argue over. */}
      <XStack
        gap="3"
        items="center"
        opacity="press:0.6"
        onPress={() => setExpanded((open) => !open)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
      >
        {/* The movement's own painting, not an icon.
            A dumbbell on every row is the journal's old thumbnail problem in a smaller circle:
            three rows that look identical, with the name as the only thing telling them apart,
            on a screen whose whole job is answering "what am I about to do". The icon stays as
            the fallback for a movement with no art, and an outing is never a dumbbell. */}
        <YStack
          width={44}
          height={44}
          rounded={22}
          bg="surface"
          borderWidth={1}
          borderColor="borderStrong"
          justify="center"
          items="center"
          overflow="hidden"
        >
          {thumb ? (
            <Image
              source={thumb}
              style={{ width: "100%", height: "100%" }}
              contentFit="cover"
              transition={0}
              accessible={false}
            />
          ) : qex.exercise.style === NON_REP_STYLE ? (
            <Footprints size={22} color="text" strokeWidth={2.5} />
          ) : (
            <Dumbbell size={22} color="text" strokeWidth={2.5} />
          )}
        </YStack>

        <YStack flex={1} minW={0} gap="1">
          {/* The name gets the row's width, and the tags sit under it.
              They used to share the line: two tags and a chevron hold their width on the right,
              so "2. Wall Push-Up" beside "10 reps" and "Last: 19 reps" was starved down to
              "2. Wall…" with its subtitle broken one word per line. A name is what the hero is
              scanning for, so it is the thing that must never be the one that gives. */}
          <Text fontWeight="700" fontSize={17} color="text" numberOfLines={2}>
            {index + 1}. {name}
          </Text>

          {/* A slot the hero is not on the rung for is served easier (issue #33). Said out loud,
              or the card disagrees with the quest for no visible reason — and the movement it
              names stays one tap away through swap. */}
          {caption ? (
            <Text fontSize={12} color="textSecondary" fontFamily="body">
              {caption}
            </Text>
          ) : null}

          <XStack items="center" gap="2" flexWrap="wrap">
            {showTarget ? (
              <Tag
                label={targetLabel(qex, language)}
                // A hold's target is filled like a count's: "40s" bare under Plank, beside "14
                // reps" in a pill under Squat, read as a different kind of thing.
                tone="primary"
              />
            ) : null}
            {/* What the hero did on this movement last time, in the slot's own unit. In the shut
              row rather than in the config card's steppers: that card is folded shut by default,
              and this is the number that decides whether the target is a stretch. */}
            {qex.ghost ? (
              <Tag
                label={t("quests.ghost_last", {
                  value: targetLabel(
                    {
                      target: { type: qex.target.type, value: qex.ghost.last },
                      exercise: qex.exercise,
                    },
                    language,
                  ),
                })}
              />
            ) : null}
          </XStack>
        </YStack>

        <Chevron size={18} color="textSecondary" strokeWidth={2.5} />
      </XStack>

      {expanded ? (
        <ExerciseDetail
          qex={qex}
          language={language}
          onOpenExercise={onOpenExercise}
          onPutBack={onPutBack}
          onReplace={onReplace}
          onPin={onPin}
        />
      ) : null}
    </Card>
  );
}
