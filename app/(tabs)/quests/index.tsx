import { LegendList } from "@legendapp/list/react-native";
import { Image } from "expo-image";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import type { TFunction } from "i18next";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, XStack, YStack } from "tamagui";
import { useAmbientVisit, useScreenGuide } from "@/components/chorus/screenCues";
import { VillagerLine } from "@/components/chorus/VillagerLine";
import { AppButton, AppIconButton } from "@/components/common/AppButton";
import { Card } from "@/components/common/Card";
import { Chip } from "@/components/common/Chip";
import { FilterRail, type RailGroup } from "@/components/common/FilterRail";
import { GameIcon } from "@/components/common/GameIcon";
import { Paragraph } from "@/components/common/Paragraph";
import { Recitatif } from "@/components/common/Recitatif";
import { Skeleton, SkeletonCard } from "@/components/common/Skeleton";
import { useToast } from "@/components/common/Toast";
import { ForgeButton } from "@/components/forge/ForgeButton";
import { Dices, Dumbbell, Map as MapIcon, Star } from "@/components/icons";
import { type ArtSource, getQuestAsset } from "@/constants/assetMap";
import {
  type ExerciseColorTokens,
  getQuestColorTokensFromTemplateWithExercises,
} from "@/constants/exerciseColors";
import {
  DURATION_BUCKETS,
  type DurationBucket,
  galleryOrder,
  matchesFilters,
  NO_FILTERS,
  type QuestFilters,
  toggleInSet,
} from "@/constants/questFilters";
import { rawColors } from "@/constants/rawColors";
import {
  createQuestTemplate,
  formatDurationEstimate,
  isUserQuest,
  listExercises,
  listQuestTemplates,
  preferences,
  previewQuests,
  type QuestPreview,
  trainingFocus,
  USER_QUEST_AUTHOR,
} from "@/db";
import type { Exercise } from "@/db/exercises";
import { hasOutdoorMovement, isOutingQuest } from "@/db/expeditions";
import { getFavouriteQuestIds, toggleFavouriteQuest } from "@/db/favourites";
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from "@/db/labels";
import { isMuscleCode } from "@/db/muscles";
import { getAllQuestConfigs } from "@/db/questConfig";
import { type QuestTemplate, questTrainingLevel } from "@/db/quests";
import type { EquipmentCode, MuscleCode, QuestArchetype } from "@/db/schema";
import { formatCount } from "@/db/targets";
import type { GameIconName } from "@/hooks/useGameIcon";
import { localizedName, localizedText, localizedTitle } from "@/src/i18n/localized";
import { canCreate } from "@/src/plus";
import { generateRandomWorkout, RANDOM_WORKOUT_MINUTES } from "@/src/randomWorkout";
import { reportError } from "@/src/reportError";
import { keepIfSame } from "@/src/sameContent";
import { type AppLanguage, useSettingsStore } from "@/stores/settings";

/**
 * Everything a card is drawn from. `previews` rides with the quests rather than in its own state
 * because a card priced off one load and a list built from another is exactly the disagreement
 * `previewQuests` exists to close.
 */
type GalleryData = {
  quests: QuestTemplate[];
  exercisesById: Record<number, Exercise>;
  previews: ReadonlyMap<number, QuestPreview>;
};

/** A card whose quest was not in the last pricing: it draws its chips off zero rather than lying. */
const EMPTY_PREVIEW: QuestPreview = { seconds: 0, xp: 0 };

type LoadState =
  | ({ status: "loading" } & GalleryData)
  | ({ status: "ready" } & GalleryData)
  | ({ status: "error" } & GalleryData);

function questGlyph(rounds: number, exerciseCount: number): GameIconName {
  if (rounds >= 4) return "flame";
  if (exerciseCount >= 4) return "sword";
  return "wood";
}

const COVER_IMAGE_STYLE = { width: "100%", height: "100%" } as const;
/**
 * The pin sits on the art, so it needs its own ground to stay legible over a bright cover.
 * A plain object rather than Tamagui props: this is a bare `Pressable`, deliberately, because a
 * Tamagui `Button` inside the card's own press target swallows the card's tap on Android.
 */
const FAVOURITE_STYLE = {
  position: "absolute",
  right: 12,
  bottom: 12,
  padding: 8,
  borderRadius: 999,
  backgroundColor: rawColors.bgOverlay,
} as const;

/** The star's right offset (12) + its box (20 icon + 2 x 8 padding) + a 4 (16) gap. */
const STAR_CLEARANCE = 12 + 36 + 16;

/** No path means no cover: the muscle tint carries the banner instead. Anything else — a bundled
 *  key, a seeded path, a hero's `data:` photo — `getQuestAsset` already knows. */
function resolveCoverImage(path?: string | null): ArtSource | null {
  return path ? getQuestAsset(path) : null;
}

type QuestMeta = {
  quest: QuestTemplate;
  /** The quest's ranked focus muscles — what the card shows, the rail offers, `matchesFilters` reads. */
  muscles: MuscleCode[];
  equipment: EquipmentCode[];
  archetype: QuestArchetype | null;
  /** Any movement in this quest happens outdoors — what `matchesFilters` reads for the chip. */
  outside: boolean;
  // Precomputed once per data load — recomputing these in renderItem made every
  // recycled row rebuild color maps, re-run the duration estimator, and re-interpolate
  // i18next strings while scrolling.
  tokens: ExerciseColorTokens;
  durationSeconds: number;
  xp: number;
  cover: ArtSource | null;
  title: string;
  description: string;
  /** "Strength · Arms · Back" — what the quest trains, in words. Colored dots said nothing. */
  focusLabel: string;
  /** "≈ 12 min" — worn as a chip over the cover banner. */
  durationLabel: string;
  /** Which level the quest is written for: the word onboarding asked the hero for. */
  levelLabel: string;
  /** "4 exercises" — one Text instead of bordered Chips. Empty when there is only one. */
  metaLabel: string;
  /** "+45 XP" — the reward, in gold. */
  xpLabel: string;
  /** "Yours" on a hero-written quest, null on seed content. Resolved here because `QuestRow`
   *  deliberately has no `useTranslation` of its own. */
  heroLabel: string | null;
  /** "Outside" on an expedition, null otherwise. Same reason as `heroLabel` for living here. */
  outsideLabel: string | null;
  /** Whether the hero pinned this quest to the top of their own gallery. */
  favourite: boolean;
  /** What the star's screen reader says, which is the *action*, not the state. */
  favouriteLabel: string;
};

function buildQuestMeta(
  q: QuestTemplate,
  exercisesById: Record<number, Exercise>,
  language: AppLanguage,
  t: TFunction,
  preview: QuestPreview,
  favourite: boolean,
): QuestMeta {
  const equipment = new Set<EquipmentCode>();
  for (const qex of q.exercises) {
    const ex = exercisesById[qex.exerciseId];
    if (ex) equipment.add(ex.equipment);
  }
  // The generous half of `db/expeditions.ts`: the chip asks for anything that happens out
  // there, where Home's band asks for quests that are nothing else.
  const outside = hasOutdoorMovement(q, exercisesById);

  // The level this quest is *written for*, which is not the level the hero will run it at.
  //
  // Onboarding asks "what's your level?" and says it is so the app can suggest the right
  // workouts. It does: `getEligibleQuestIds` keeps advanced work away from someone who answered
  // beginner. But the gallery shows the catalogue, and nothing on a card said which of the
  // thirty-seven were written for whom, so the one question the hero answered bought them
  // nothing where they were choosing (audit 2026-09-10, blocker 9).
  const writtenFor = questTrainingLevel(
    q.exercises.map((qex) => exercisesById[qex.exerciseId]?.difficulty ?? "medium"),
  );
  // The same two numbers the detail screen will show, off the same saved config, the same
  // served rung and the same records: `previewQuests` priced every card in one read.
  const { seconds: durationSeconds, xp } = preview;
  const estimate = formatDurationEstimate(durationSeconds, language);
  // Ranked, not every muscle any exercise brushes: a five-exercise quest touches five groups,
  // and the two it touches once say nothing — "back" matched 28 of 34 seed quests that way,
  // and the filter looked broken. The card's focus line and the filter read the same list.
  const focus = trainingFocus([q], exercisesById);
  // Undefined when a slot points at a row that is not in the catalogue, which is the same
  // hole `hasOutdoorMovement` steps around rather than guessing at.
  const soleMovement = exercisesById[q.exercises[0]?.exerciseId ?? -1];

  return {
    quest: q,
    muscles: focus.muscles,
    equipment: [...equipment],
    archetype: q.archetype,
    outside,
    tokens: getQuestColorTokensFromTemplateWithExercises({ quest: q, exercisesById }),
    durationSeconds,
    xp,
    cover: resolveCoverImage(q.imagePath),
    title: localizedTitle(q, language),
    description: localizedText(q, "description", language),
    // The archetype leads it — what kind of session this is, then what it works. Absent on
    // user-authored quests, which declare no archetype, so their line starts on the muscles.
    // An outing's archetype is `metabolic`, which this line printed as "Cardio" - the one word
    // drizzle/0041_the_three_ways_out.sql spends a paragraph refusing, because cardio is what
    // leaves you breathless and an expedition is what leaves the walls. It carries no muscles
    // either, so the whole line was that single wrong word. On an outing the line names the
    // movement instead, which is what a one-movement quest actually trains.
    focusLabel:
      isOutingQuest(q, exercisesById) && soleMovement
        ? localizedName(soleMovement, language)
        : [
            focus.archetype ? t(`quests.archetype_${focus.archetype}`) : null,
            ...focus.muscles.map((m) => MUSCLE_LABELS[m]?.[language] ?? m),
          ]
            .filter(Boolean)
            .join(" · "),
    durationLabel: t("quests.estimate", { duration: estimate }),
    levelLabel: t(`quests.written_for_${writtenFor}`),
    // Empty on a one-movement quest, the same silence the detail screen keeps: "1 exercice"
    // under a card whose focus line has just named that one movement is a count doing no work.
    // The `flex={1}` on its Text keeps the reward on the right when the string is empty.
    metaLabel:
      q.exercises.length > 1
        ? t("quests.exercises", {
            count: q.exercises.length,
          })
        : "",
    // "Up to" is a claim about a maximum, and an outing has none: its XP follows the ground
    // covered with no target overhead it. See the outing branch in `setEffortSeconds`.
    xpLabel: isOutingQuest(q, exercisesById)
      ? t("quests.reward_xp_open", { count: formatCount(language, xp) })
      : t("quests.reward_xp_estimate", { count: formatCount(language, xp) }),
    heroLabel: isUserQuest(q) ? t("common.hero_badge") : null,
    // The archetype line above reads "Metabolic" on all three outings, which is true of their
    // shape and says nothing about where they happen. This is the word that does.
    outsideLabel: outside ? t("quests.filter_outside") : null,
    favourite,
    // The action, not the state: a screen reader announcing "pinned" on a button leaves the hero
    // guessing what pressing it does. `accessibilityState.selected` carries the state.
    favouriteLabel: favourite ? t("quests.favourite_remove") : t("quests.favourite_add"),
  };
}

// No manual memo/useCallback: the React Compiler (app.json experiments.reactCompiler)
// memoizes components and closures automatically.
function QuestRow({
  meta,
  onPressQuest,
  onToggleFavourite,
}: {
  meta: QuestMeta;
  onPressQuest: (id: number) => void;
  onToggleFavourite: (id: number) => void;
}) {
  const q = meta.quest;
  const handlePress = () => onPressQuest(q.id);

  return (
    <YStack px="5">
      <Card testID="quests-quest-card" bg="surface" p="0" overflow="hidden" onPress={handlePress}>
        {/* Cover banner — same card family as the adventures gallery. */}
        <YStack height={140}>
          {meta.cover ? (
            <Image
              source={meta.cover}
              recyclingKey={String(q.id)}
              style={COVER_IMAGE_STYLE}
              contentFit="cover"
              accessible={false}
            />
          ) : (
            // User-authored quests have no cover art: the muscle tint carries the banner.
            <YStack flex={1} bg={meta.tokens.bg} items="center" justify="center">
              <GameIcon
                name={questGlyph(q.rounds, q.exercises.length)}
                size={44}
                color="textSecondary"
              />
            </YStack>
          )}
          <XStack position="absolute" t="3" l="3" gap="2">
            <Chip label={meta.durationLabel} />
            <Chip label={meta.levelLabel} />
          </XStack>
          {/* Opposite the duration, so a hero's own quest — and a quest that starts by leaving
            the house — is legible from the gallery rather than only once opened. Same words the
            movement rows and the filter rail wear. */}
          {meta.outsideLabel || meta.heroLabel ? (
            <XStack position="absolute" t="3" r="3" gap="2">
              {meta.outsideLabel ? <Chip label={meta.outsideLabel} /> : null}
              {meta.heroLabel ? <Chip label={meta.heroLabel} /> : null}
            </XStack>
          ) : null}

          {/* Bottom-right of the banner, clear of both chip stacks. Its own Pressable inside the
              card's: tapping the star must never open the quest, which is the whole point of
              being able to pin one without leaving the gallery. */}
          <Pressable
            onPress={() => onToggleFavourite(q.id)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={meta.favouriteLabel}
            accessibilityState={{ selected: meta.favourite }}
            style={FAVOURITE_STYLE}
          >
            <Star
              size={20}
              color={`${meta.favourite ? "resourceGold" : "text"}`}
              fill={meta.favourite ? rawColors.resourceGold : "transparent"}
              strokeWidth={2.5}
            />
          </Pressable>

          {/* The title on the art, like Home and the session. Right inset clears the star. */}
          {meta.cover ? (
            <YStack position="absolute" b="3" l="3" r={STAR_CLEARANCE}>
              <Recitatif numberOfLines={2} testID="quest-card-title">
                {meta.title}
              </Recitatif>
            </YStack>
          ) : null}
        </YStack>

        <YStack gap="2" p="4">
          {/* Without a cover there is no art to carry it: the title stays in the body. */}
          {meta.cover ? null : (
            <Text
              fontFamily="heading"
              fontWeight="700"
              fontSize={18}
              color="text"
              numberOfLines={1}
            >
              {meta.title}
            </Text>
          )}

          {meta.focusLabel ? (
            <Text fontSize={12} fontWeight="700" color="textSecondary" numberOfLines={1}>
              {meta.focusLabel}
            </Text>
          ) : null}

          <Paragraph color="textSecondary" size="3" numberOfLines={2}>
            {meta.description}
          </Paragraph>

          <XStack items="center" justify="space-between" gap="2">
            <Text flex={1} fontSize={12} fontWeight="700" color="textSecondary" numberOfLines={1}>
              {meta.metaLabel}
            </Text>
            {/* The reward reads in gold — the design system's resource color for loot. */}
            <Text fontSize={14} fontWeight="700" color="resourceGold">
              {meta.xpLabel}
            </Text>
          </XStack>
        </YStack>
      </Card>
    </YStack>
  );
}

const PAGE_SIZE = 10;

// Hoisted so the list doesn't get a fresh function identity on every parent render.
const questKey = (m: QuestMeta) => String(m.quest.id);
const ListGap = () => <YStack height={12} />;

const DURATION_FALLBACKS: Record<DurationBucket, string> = {
  short: "≤ 15 min",
  medium: "≤ 30 min",
  long: "30 min+",
};

function StatusMessage({
  state,
  filteredCount,
  onRetry,
  onClearFilters,
  onCreate,
}: {
  state: LoadState;
  filteredCount: number;
  onRetry: () => void;
  onClearFilters: () => void;
  onCreate: () => void;
}) {
  const { t } = useTranslation();

  if (state.status === "error") {
    return (
      <YStack px="5">
        <Card>
          <YStack gap="3" items="center" py="2">
            <Text fontSize={32}>😵</Text>
            <Text fontWeight="700" fontSize={16} color="text">
              {t("quests.load_error")}
            </Text>
            <Paragraph color="textSecondary" size="3">
              {t("errors.generic")}
            </Paragraph>
            <AppButton fullWidth={false} variant="outline" onPress={onRetry}>
              {t("quests.retry")} ↻
            </AppButton>
          </YStack>
        </Card>
      </YStack>
    );
  }

  if (state.status === "loading" && state.quests.length === 0) {
    // Reserve two poster-row heights instead of a ~80dp "Loading…" card the list jumps from.
    return (
      <YStack px="5" gap="3">
        <SkeletonCard>
          <Skeleton height={200} />
        </SkeletonCard>
        <SkeletonCard>
          <Skeleton height={200} />
        </SkeletonCard>
      </YStack>
    );
  }

  if (state.status !== "loading" && state.quests.length === 0) {
    return (
      <YStack px="5">
        <Card>
          <YStack gap="3" items="center" py="2">
            <Text fontWeight="700" fontSize={16} color="text">
              {t("quests.empty_title")}
            </Text>
            <Paragraph color="textSecondary" size="3">
              {t("quests.empty_subtitle")}
            </Paragraph>
            {/* The header's 36dp "+" was the only way in; an empty gallery should offer it. */}
            <AppButton fullWidth={false} onPress={onCreate}>
              {t("quests.editor_new_title")}
            </AppButton>
          </YStack>
        </Card>
      </YStack>
    );
  }

  if (state.status !== "loading" && state.quests.length > 0 && filteredCount === 0) {
    return (
      <YStack px="5">
        <Card>
          <YStack gap="3" items="center" py="2">
            <Text fontSize={32}>🔍</Text>
            <Text fontWeight="700" fontSize={16} color="text">
              {t("quests.empty_filters_title")}
            </Text>
            <Paragraph color="textSecondary" size="3">
              {t("quests.empty_filters_subtitle")}
            </Paragraph>
            <AppButton fullWidth={false} variant="outline" onPress={onClearFilters}>
              {t("quests.filters_clear")}
            </AppButton>
          </YStack>
        </Card>
      </YStack>
    );
  }

  return null;
}
const ANDROID_MIN_BOTTOM_INSET = 24;

export default function QuestsGallery() {
  useScreenGuide("guide_quests");
  useAmbientVisit("menu_visit", { owner: "quests" });

  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const { showError } = useToast();
  const language = useSettingsStore((s) => s.language);

  const [surpriseOpen, setSurpriseOpen] = useState(false);
  const [surpriseMinutes, setSurpriseMinutes] = useState<number>(20);
  const [surpriseBusy, setSurpriseBusy] = useState(false);

  const [state, setState] = useState<LoadState>({
    status: "loading",
    quests: [],
    exercisesById: {},
    previews: new Map(),
  });

  const [filters, setFilters] = useState<QuestFilters>(NO_FILTERS);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [favourites, setFavourites] = useState<ReadonlySet<number>>(new Set<number>());

  // Handlers below are plain closures on purpose: the React Compiler
  // (app.json experiments.reactCompiler) stabilizes them automatically.
  // Narrowing the results always resets pagination — page 3 of the old list means nothing.
  const applyFilters = (next: (f: QuestFilters) => QuestFilters) => {
    setFilters(next);
    setVisibleCount(PAGE_SIZE);
  };

  const toggleMuscle = (m: MuscleCode) =>
    applyFilters((f) => ({ ...f, muscles: toggleInSet(f.muscles, m) }));

  const toggleEquipment = (e: EquipmentCode) =>
    applyFilters((f) => ({ ...f, equipment: toggleInSet(f.equipment, e) }));

  const toggleArchetype = (a: QuestArchetype) =>
    applyFilters((f) => ({ ...f, archetypes: toggleInSet(f.archetypes, a) }));

  const toggleOutside = () => applyFilters((f) => ({ ...f, outside: !f.outside }));

  // Single-select: you only ever have one amount of time. Tapping the active one clears it.
  const toggleDuration = (d: DurationBucket) =>
    applyFilters((f) => ({ ...f, duration: f.duration === d ? null : d }));

  const clearFilters = () => applyFilters(() => NO_FILTERS);

  // The village's "find a quest" links arrive with the filter already chosen: the muscle of the
  // building one session away, or the outings for the High Road. The tab stays mounted, so this
  // follows the params instead of seeding the state once.
  const { muscle, outside } = useLocalSearchParams<{ muscle?: string; outside?: string }>();
  useEffect(() => {
    if (!(isMuscleCode(muscle) || outside === "1")) return;
    setFilters({
      ...NO_FILTERS,
      muscles: isMuscleCode(muscle) ? new Set([muscle]) : new Set(),
      outside: outside === "1",
    });
    setVisibleCount(PAGE_SIZE);
  }, [muscle, outside]);

  const load = useCallback(async () => {
    // Only show the loading state on first load — on focus refetches we already have data
    // and flipping status would re-render the whole gallery for nothing.
    setState((s) => (s.quests.length > 0 ? s : { ...s, status: "loading" }));
    try {
      const [quests, exercises, questConfigs, pinned] = await Promise.all([
        listQuestTemplates(),
        listExercises(),
        getAllQuestConfigs(),
        getFavouriteQuestIds(),
      ]);
      const exercisesById = Object.fromEntries(exercises.map((e) => [e.id, e] as const));
      // Two queries for all 37 cards rather than one quest load each: see `previewQuests`. It is
      // read here rather than inside `buildQuestMeta` because the saved configs decide the level,
      // and a card priced at a level the screen behind it will not use is the bug this replaced.
      const previews = await previewQuests(quests, exercisesById, questConfigs);
      setFavourites((previous) => keepIfSame(previous, pinned));
      setState((s) => {
        // listQuestTemplates/listExercises are promise-cached: a warm cache returns the same
        // array identity. The previews are built fresh every time, so they are compared by
        // content — a tab refocus with nothing new must not invalidate questMeta → filtered → list.
        if (s.status === "ready" && s.quests === quests) {
          const kept = keepIfSame(s.previews, previews);
          return kept === s.previews ? s : { ...s, previews: kept };
        }
        return { status: "ready", quests, exercisesById, previews };
      });
    } catch (e) {
      reportError("quests.gallery", e);
      setState((s) => ({ ...s, status: "error" }));
    }
  }, []);

  // On focus: a quest written or deleted in the editor has to show up here on the way back.
  useFocusEffect(
    useCallback(() => {
      load().catch(() => {
        // Error already handled
      });
    }, [load]),
  );

  const quests = state.quests;
  const exercisesById = state.exercisesById;
  const previews = state.previews;

  // Pinned quests lead, then the hero's own, then seed order. The rule itself lives in
  // `constants/questFilters` beside `matchesFilters`, where it is pure and tested.
  const questMeta = useMemo(
    () =>
      galleryOrder(quests, isUserQuest, favourites).map((q) =>
        buildQuestMeta(
          q,
          exercisesById,
          language,
          t,
          previews.get(q.id) ?? EMPTY_PREVIEW,
          favourites.has(q.id),
        ),
      ),
    [exercisesById, quests, language, t, previews, favourites],
  );

  const availableMuscles = useMemo(() => {
    const s = new Set<MuscleCode>();
    for (const m of questMeta) for (const code of m.muscles) s.add(code);
    return [...s];
  }, [questMeta]);

  const availableEquipment = useMemo(() => {
    const s = new Set<EquipmentCode>();
    for (const m of questMeta) for (const code of m.equipment) s.add(code);
    return [...s];
  }, [questMeta]);

  const availableArchetypes = useMemo(() => {
    const s = new Set<QuestArchetype>();
    for (const m of questMeta) if (m.archetype) s.add(m.archetype);
    return [...s];
  }, [questMeta]);

  // Same rule as the archetypes above: never offer a chip that can only empty the list.
  const hasOutside = useMemo(() => questMeta.some((m) => m.outside), [questMeta]);

  const filtered = useMemo(
    () => questMeta.filter((m) => matchesFilters(m, filters)),
    [questMeta, filters],
  );

  // Duration first (the "how long have I got" question), then the kind of training, then muscles,
  // then equipment — one pill per dimension; the rail owns how they open and summarise.
  const railGroups: RailGroup[] = [
    {
      key: "duration",
      label: t("quests.filter_group_duration"),
      single: true,
      chips: DURATION_BUCKETS.map((b) => ({
        key: `d-${b}`,
        label: t(`quests.filter_duration_${b}`, DURATION_FALLBACKS[b]),
        active: filters.duration === b,
        onPress: () => toggleDuration(b),
      })),
    },
    {
      key: "type",
      label: t("quests.filter_group_type"),
      chips: [
        ...availableArchetypes.map((a) => ({
          key: `a-${a}`,
          label: t(`quests.archetype_${a}`),
          active: filters.archetypes.has(a),
          onPress: () => toggleArchetype(a),
        })),
        // Last in the same rail rather than a rail of its own: "outside" is a kind of session,
        // and it is the only kind no archetype names — all three outings declare `metabolic`.
        ...(hasOutside
          ? [
              {
                key: "outside",
                label: t("quests.filter_outside"),
                active: filters.outside,
                onPress: toggleOutside,
              },
            ]
          : []),
      ],
    },
    {
      key: "muscle",
      label: t("quests.filter_group_muscle"),
      chips: availableMuscles.map((m) => ({
        key: `m-${m}`,
        label: MUSCLE_LABELS[m]?.[language] ?? m,
        active: filters.muscles.has(m),
        onPress: () => toggleMuscle(m),
      })),
    },
    {
      key: "equipment",
      label: t("quests.filter_group_equipment"),
      chips: availableEquipment.map((e) => ({
        key: `e-${e}`,
        label: EQUIPMENT_LABELS[e]?.[language] ?? e,
        active: filters.equipment.has(e),
        onPress: () => toggleEquipment(e),
      })),
    },
  ].filter((g) => g.chips.length > 0);

  const visible = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);
  const canLoadMore = visible.length < filtered.length;

  const onEndReached = () => {
    if (!canLoadMore) return;
    setVisibleCount((c) => Math.min(c + PAGE_SIZE, filtered.length));
  };

  const title = t("quests.gallery_title");

  const onPressQuest = (id: number) => router.push(`/quests/${id}` as never);

  // "Surprise me": deal a workout from the catalogue for the time the hero has, save it as
  // one of their quests, and open it — the quest screen is where rounds, rest and targets are
  // still theirs to change before starting. The set-aside list is the exclusion: a painful
  // movement rides in it with reason "pain", so one list covers both.
  const generateSurprise = async () => {
    if (surpriseBusy) return;
    setSurpriseBusy(true);
    try {
      const [catalogue, owned, setAside] = await Promise.all([
        listExercises(),
        preferences.getOwnedEquipment(),
        preferences.getSetAsideExercises(),
      ]);
      const plan = generateRandomWorkout(catalogue, {
        minutesAvailable: surpriseMinutes,
        owned: owned === null ? null : new Set(owned),
        excludedIds: new Set(setAside.map((e) => e.id)),
        seed: Math.floor(Math.random() * 2 ** 31),
      });
      if (plan === null) {
        showError(t("quests.surprise_empty"));
        return;
      }
      const allowed = await canCreate(
        "quests",
        async () => (await listQuestTemplates()).filter(isUserQuest).length,
      );
      // The editor's gate, on the same count: a surprise quest is a created quest, so it
      // counts against the same limit. Nothing visible yet, the "full forge" screen opens
      // here once a limit is set (LIMITS in src/plus.ts).
      if (!allowed) return;
      // A quest written in the app has one language: the hero's. Both columns get the same
      // text rather than a machine translation nobody asked for (the quest editor).
      const title = t("quests.surprise_title");
      const id = await createQuestTemplate({
        enTitle: title,
        frTitle: title,
        deTitle: title,
        esTitle: title,
        ruTitle: title,
        zhTitle: title,
        enDescription: "",
        frDescription: "",
        deDescription: "",
        esDescription: "",
        ruDescription: "",
        zhDescription: "",
        author: USER_QUEST_AUTHOR,
        archetype: null,
        rounds: plan.rounds,
        restSeconds: plan.restSeconds,
        roundRestSeconds: plan.roundRestSeconds,
        imagePath: null,
        exercises: plan.slots.map((s) => ({
          exerciseId: s.exercise.id,
          images: [],
          baseTarget: { type: s.type, min: s.value, max: s.value },
        })),
      });
      setSurpriseOpen(false);
      router.push(`/quests/${id}` as never);
    } catch (error) {
      reportError("quests.surprise", error);
      showError(t("quests.surprise_error"));
    } finally {
      setSurpriseBusy(false);
    }
  };

  // The card moves to the top as the star fills: `favourites` feeds `galleryOrder` through the
  // same memo, so pinning re-sorts at once rather than on the next visit.
  //
  // That is the feedback, and it is why the star is on the card rather than on the quest screen -
  // the hero sees the thing they asked for happen to the thing they asked it of. The cost is that
  // whatever was above it slides down under their thumb, which is survivable here because the
  // pinned card is the one that moves and it moves somewhere visible. Verified on device: the
  // order also survives leaving the tab and a cold start, because it is a preference row and not
  // component state.
  const onToggleFavourite = useCallback((id: number) => {
    toggleFavouriteQuest(id)
      .then(setFavourites)
      .catch((e: unknown) => reportError("quests.toggleFavourite", e));
  }, []);

  const renderItem = ({ item }: { item: QuestMeta }) => (
    <QuestRow meta={item} onPressQuest={onPressQuest} onToggleFavourite={onToggleFavourite} />
  );

  return (
    // Opaque background on purpose: background is translucent (alpha 0.92) over the
    // full-screen AppBackground image, which makes the compositor blend the entire
    // viewport on every scroll frame. Same RGB as background, so visually identical
    // (the image showed through at ~1.4%).
    <YStack flex={1} bg="bgDark">
      {/* Fixed Header - stays in place */}
      <YStack bg="bgDark" pt={insets.top + 12} px="5" pb="3" gap="1">
        {/* Title Row */}
        {/* The title gives way, never the actions: nothing in this row could shrink, so the
            count chip plus two 36dp buttons pushed the "+" off the right edge. */}
        <XStack items="center" justify="space-between" gap="2">
          <XStack items="center" gap="2" flex={1} minW={0}>
            <MapIcon size={18} color="text" strokeWidth={2.5} />
            <Text
              flex={1}
              fontFamily="heading"
              fontWeight="700"
              fontSize={20}
              color="text"
              numberOfLines={1}
            >
              {title}
            </Text>
          </XStack>
          <XStack items="center" gap="2">
            {/* "Surprise me": a workout dealt from the catalogue for the time the hero has. */}
            <AppIconButton
              width={36}
              height={36}
              rounded={18}
              testID="quests-surprise-me"
              onPress={() => setSurpriseOpen((open) => !open)}
              accessibilityRole="button"
              accessibilityLabel={t("quests.surprise_me")}
            >
              <Dices size={18} color="text" strokeWidth={2.5} />
            </AppIconButton>
            {/* The catalogue: the only way to ask "what does Bati know about rows?" without
                first finding a quest that happens to contain one (roadmap 4.22). */}
            <AppIconButton
              width={36}
              height={36}
              rounded={18}
              testID="quests-catalogue"
              onPress={() => router.push("/exercises" as never)}
              accessibilityRole="button"
              accessibilityLabel={t("exercises.catalogue_title")}
            >
              <Dumbbell size={18} color="text" strokeWidth={2.5} />
            </AppIconButton>
            <ForgeButton section="quests" />
          </XStack>
        </XStack>
        {/* The count leaves the title row: beside the catalogue and "Create" it cut the title to
            "Qu…", at 100 % text as at 130 %. */}
        <Text color="textSecondary" fontSize={13} fontWeight="600">
          {t("quests.count", { count: filtered.length })}
        </Text>
        <Text color="textSecondary" fontSize={13}>
          {t("quests.gallery_subtitle")}
        </Text>
        {surpriseOpen ? (
          <YStack gap="2" pt="2">
            <Text color="textSecondary" fontSize={13}>
              {t("quests.surprise_time")}
            </Text>
            <XStack gap="2" flexWrap="wrap">
              {RANDOM_WORKOUT_MINUTES.map((minutes) => (
                <Chip
                  key={minutes}
                  label={t("quests.surprise_minutes", { count: minutes })}
                  selected={surpriseMinutes === minutes}
                  testID={`quests-surprise-minutes-${minutes}`}
                  onPress={() => setSurpriseMinutes(minutes)}
                />
              ))}
            </XStack>
            <AppButton
              fullWidth={false}
              testID="quests-surprise-generate"
              disabled={surpriseBusy}
              onPress={() => {
                generateSurprise().catch(() => {
                  // Error already handled
                });
              }}
            >
              {t("quests.surprise_generate")}
            </AppButton>
          </YStack>
        ) : null}
      </YStack>

      <VillagerLine owner="quests" />

      {/* Filters, in the page rather than behind a modal. Above StatusMessage on purpose:
          when a filter empties the list, the way out stays right under the message. */}
      {quests.length > 0 ? <FilterRail groups={railGroups} onClearAll={clearFilters} /> : null}

      {/* Status Messages */}
      <StatusMessage
        state={state}
        filteredCount={filtered.length}
        onRetry={() => {
          load().catch(() => {
            // Error already handled
          });
        }}
        onClearFilters={clearFilters}
        onCreate={() => router.push("/quests/edit" as never)}
      />

      {/* Scrollable Quest List */}
      {filtered.length > 0 && (
        <LegendList
          data={visible}
          renderItem={renderItem}
          keyExtractor={questKey}
          ItemSeparatorComponent={ListGap}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.5}
          recycleItems
          estimatedItemSize={240}
          contentContainerStyle={{
            paddingTop: 8,
            paddingBottom:
              Math.max(insets.bottom, Platform.OS === "android" ? ANDROID_MIN_BOTTOM_INSET : 0) +
              30,
          }}
        />
      )}
    </YStack>
  );
}
