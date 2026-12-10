import { LegendList } from "@legendapp/list/react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, XStack, YStack } from "tamagui";
import { AppButton, AppIconButton } from "@/components/common/AppButton";
import { Card } from "@/components/common/Card";
import { FilterRail, type RailGroup } from "@/components/common/FilterRail";
import { Input } from "@/components/common/Input";
import { Paragraph } from "@/components/common/Paragraph";
import { Skeleton, SkeletonCard } from "@/components/common/Skeleton";
import { ExerciseRow } from "@/components/exercises/ExerciseRow";
import { MineCaption } from "@/components/exercises/MineCaption";
import { ForgeButton } from "@/components/forge/ForgeButton";
import { ChevronLeft, ChevronRight, Link2, Search } from "@/components/icons";
import { getExerciseThumb } from "@/constants/assetMap";
import {
  buildLeadsTo,
  type ExerciseFilters,
  filterExercises,
  NO_EXERCISE_FILTERS,
} from "@/constants/exerciseFilters";
import { toggleInSet } from "@/constants/questFilters";
import { ADMIN_CREATOR, type Exercise, heroFirst, listExercises } from "@/db/exercises";
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from "@/db/labels";
import {
  type DifficultyCode,
  difficultyCodes,
  type EquipmentCode,
  type ExerciseStyle,
  exerciseStyles,
  type MovementPattern,
  type MuscleCode,
} from "@/db/schema";
import { localizedName } from "@/src/i18n/localized";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";

type LoadState =
  | { status: "loading"; exercises: Exercise[] }
  | { status: "ready"; exercises: Exercise[] }
  | { status: "error"; exercises: Exercise[] };

// An outing is not a movement you pick from a library, so it is not a chip.
const FILTERABLE_STYLES = exerciseStyles.filter((s) => s !== "expedition");

const ANDROID_MIN_BOTTOM_INSET = 24;

// Hoisted so the list doesn't get a fresh function identity on every parent render.
const exerciseKey = (e: Exercise) => String(e.id);
const ListGap = () => <YStack height={8} />;

/**
 * "⛓ leads to Scapular Pull-Up" — 4.4's ladder, seen from the list.
 *
 * The row says *that* the movement goes somewhere and where; how close the hero is stays on
 * the detail screen, which already owns it. A per-row progress bar would be the wall of unlit
 * nodes that the dedicated skill-tree screen was dropped for.
 */
function LeadsToCaption({ name }: { name: string }) {
  const { t } = useTranslation();
  return (
    <XStack items="center" gap="1">
      <Link2 size={11} color="muted" strokeWidth={2.5} />
      <Text fontSize={12} fontWeight="700" color="textSecondary" numberOfLines={1}>
        {t("exercises.leads_to", { name })}
      </Text>
    </XStack>
  );
}

function StatusMessage({
  state,
  filteredCount,
  onRetry,
  onClearFilters,
}: {
  state: LoadState;
  filteredCount: number;
  onRetry: () => void;
  onClearFilters: () => void;
}) {
  const { t } = useTranslation();

  if (state.status === "error") {
    return (
      <YStack px="5">
        <Card>
          <YStack gap="3" items="center" py="2">
            <Text fontSize={32}>😵</Text>
            <Text fontWeight="700" fontSize={16} color="text">
              {t("exercises.load_error")}
            </Text>
            <Paragraph color="textSecondary" size="3">
              {t("errors.generic")}
            </Paragraph>
            <AppButton fullWidth={false} variant="outline" onPress={onRetry}>
              {t("exercises.retry")} ↻
            </AppButton>
          </YStack>
        </Card>
      </YStack>
    );
  }

  if (state.status === "loading") {
    // Reserve three row heights instead of a short card the list then jumps from.
    return (
      <YStack px="5" gap="2">
        <SkeletonCard>
          <Skeleton height={56} />
        </SkeletonCard>
        <SkeletonCard>
          <Skeleton height={56} />
        </SkeletonCard>
        <SkeletonCard>
          <Skeleton height={56} />
        </SkeletonCard>
      </YStack>
    );
  }

  if (filteredCount === 0) {
    return (
      <YStack px="5">
        <Card>
          <YStack gap="3" items="center" py="2">
            <Text fontSize={32}>🔍</Text>
            <Text fontWeight="700" fontSize={16} color="text">
              {t("exercises.empty_filters_title")}
            </Text>
            <Paragraph color="textSecondary" size="3">
              {t("exercises.empty_filters_subtitle")}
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

/**
 * Everything Bati knows about movement, in one list.
 *
 * Until this screen existed the only route to an exercise was through a quest that happened to
 * contain it, which is why the variation ladder on the detail screen was invisible: nobody
 * could get there on purpose (roadmap 4.22).
 */
export default function ExerciseCatalogue() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);

  const [state, setState] = useState<LoadState>({ status: "loading", exercises: [] });
  // The Forge's "See all" arrives with the hero's own movements already chosen.
  const { mine, style } = useLocalSearchParams<{ mine?: string; style?: string }>();
  const [filters, setFilters] = useState<ExerciseFilters>({
    ...NO_EXERCISE_FILTERS,
    mine: mine === "1",
    styles: new Set(FILTERABLE_STYLES.filter((s) => s === style)),
  });

  const load = useCallback(async () => {
    setState((s) => (s.exercises.length > 0 ? s : { status: "loading", exercises: [] }));
    try {
      const exercises = await listExercises();
      setState({ status: "ready", exercises });
    } catch (e) {
      reportError("exercises.catalogue", e);
      setState((s) => ({ status: "error", exercises: s.exercises }));
    }
  }, []);

  // On focus, not on mount: this used to say exercises were seed content that nothing could
  // change under the screen. The hero writes here now, so coming back from the editor has to
  // show what they just wrote. `listExercises()` is promise-cached and the writers invalidate
  // it, so an unchanged catalogue costs nothing.
  useFocusEffect(
    useCallback(() => {
      load().catch(() => {
        // Error already handled in `load`.
      });
    }, [load]),
  );

  const exercises = state.exercises;

  // Handlers below are plain closures on purpose: the React Compiler
  // (app.json experiments.reactCompiler) stabilizes them automatically.
  const toggleMuscle = (m: MuscleCode) =>
    setFilters((f) => ({ ...f, muscles: toggleInSet(f.muscles, m) }));
  const toggleEquipment = (e: EquipmentCode) =>
    setFilters((f) => ({ ...f, equipment: toggleInSet(f.equipment, e) }));
  const toggleDifficulty = (d: DifficultyCode) =>
    setFilters((f) => ({ ...f, difficulties: toggleInSet(f.difficulties, d) }));
  const toggleLowImpact = () => setFilters((f) => ({ ...f, lowImpactOnly: !f.lowImpactOnly }));
  const togglePattern = (p: MovementPattern) =>
    setFilters((f) => ({ ...f, patterns: toggleInSet(f.patterns, p) }));
  const toggleStyle = (s: ExerciseStyle) =>
    setFilters((f) => ({ ...f, styles: toggleInSet(f.styles, s) }));
  const toggleLadder = () => setFilters((f) => ({ ...f, ladderOnly: !f.ladderOnly }));
  const toggleMine = () => setFilters((f) => ({ ...f, mine: !f.mine }));
  const toggleRetired = () => setFilters((f) => ({ ...f, retired: !f.retired }));
  const setSearch = (search: string) => setFilters((f) => ({ ...f, search }));
  const clearFilters = () => setFilters(NO_EXERCISE_FILTERS);

  const leadsTo = useMemo(() => buildLeadsTo(exercises), [exercises]);

  // Keyed on the stable full list, not on the filtered one: the asset lookup is a split +
  // regex, and re-running it per row on every keystroke is what this memo exists to stop.
  const thumbById = useMemo(
    () => new Map(exercises.map((e) => [e.id, getExerciseThumb(e.imagePath)] as const)),
    [exercises],
  );

  // Seed order is insertion order across six migrations, which reads as random on a flat list.
  // What the hero wrote leads, then the catalogue alphabetically: a hero-authored movement is a
  // needle in sixty-odd, and they are the one person who cannot browse to find it.
  const sorted = useMemo(
    () =>
      heroFirst(
        [...exercises].sort((a, b) =>
          localizedName(a, language).localeCompare(localizedName(b, language), language),
        ),
      ),
    [exercises, language],
  );

  const visible = useMemo(
    () => filterExercises(sorted, filters, language, leadsTo),
    [sorted, filters, language, leadsTo],
  );

  const availableMuscles = useMemo(() => {
    const s = new Set<MuscleCode>();
    for (const e of exercises) for (const m of e.muscles) s.add(m);
    return [...s];
  }, [exercises]);

  const availableEquipment = useMemo(() => {
    const s = new Set<EquipmentCode>();
    for (const e of exercises) s.add(e.equipment);
    return [...s];
  }, [exercises]);

  const availableDifficulties = useMemo(() => {
    const s = new Set<DifficultyCode>();
    for (const e of exercises) s.add(e.difficulty);
    return [...s];
  }, [exercises]);

  const hasImpact = useMemo(() => exercises.some((e) => e.impact === true), [exercises]);

  const availableStyles = useMemo(() => new Set(exercises.map((e) => e.style)), [exercises]);

  const availablePatterns = useMemo(() => {
    const s = new Set<MovementPattern>();
    for (const e of exercises) if (e.pattern) s.add(e.pattern);
    return [...s];
  }, [exercises]);

  // What the movement *is*, what it works, what it needs — three pills that fit the row — then
  // the ladder toggle, one chip that peeks past the edge and doubles as the scroll cue. Last,
  // not first: drawn as a pill it read as a fourth dimension, and the tap filtered instead of
  // opening.
  const railGroups: RailGroup[] = [
    {
      key: "pattern",
      label: t("exercises.filter_group_pattern"),
      chips: availablePatterns.map((p) => ({
        key: `p-${p}`,
        label: t(`patterns.${p}`),
        active: filters.patterns.has(p),
        onPress: () => togglePattern(p),
      })),
    },
    {
      key: "style",
      label: t("exercises.filter_group_style"),
      chips: FILTERABLE_STYLES.filter((s) => availableStyles.has(s)).map((s) => ({
        key: `s-${s}`,
        label: t(`exercise_editor.style_${s}`),
        active: filters.styles.has(s),
        onPress: () => toggleStyle(s),
      })),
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
    {
      key: "difficulty",
      label: t("exercises.filter_group_difficulty"),
      chips: difficultyCodes
        .filter((d) => availableDifficulties.includes(d))
        .map((d) => ({
          key: `d-${d}`,
          label: t(`exercise_editor.difficulty_${d}`),
          active: filters.difficulties.has(d),
          onPress: () => toggleDifficulty(d),
        })),
    },
    {
      key: "impact",
      label: t("exercises.filter_group_impact"),
      chips: hasImpact
        ? [
            {
              key: "low-impact-only",
              label: t("exercises.filter_low_impact"),
              active: filters.lowImpactOnly,
              onPress: toggleLowImpact,
            },
          ]
        : [],
    },
    {
      key: "mine",
      label: t("exercises.filter_group_mine"),
      // Only once there is hero content to filter — the trailing filter drops an empty group.
      chips: exercises.some((e) => e.creator !== ADMIN_CREATOR)
        ? [
            {
              key: "mine-only",
              label: t("exercises.mine"),
              active: filters.mine,
              onPress: toggleMine,
            },
            {
              key: "retired-only",
              label: t("exercises.retired"),
              active: filters.retired,
              onPress: toggleRetired,
            },
          ]
        : [],
    },
    {
      key: "ladder",
      label: t("exercises.filter_group_ladder"),
      chips: leadsTo.size
        ? [
            {
              key: "ladder-only",
              label: t("exercises.filter_ladder"),
              icon: <Link2 size={14} color={`${filters.ladderOnly ? "bgDark" : "primaryText"}`} />,
              active: filters.ladderOnly,
              onPress: toggleLadder,
            },
          ]
        : [],
    },
  ].filter((g) => g.chips.length > 0);

  const renderItem = ({ item }: { item: Exercise }) => {
    const next = leadsTo.get(item.id);
    const name = localizedName(item, language);
    const nextName = next ? localizedName(next, language) : null;

    return (
      <YStack px="5" testID="exercises-row">
        <ExerciseRow
          exercise={item}
          language={language}
          thumb={thumbById.get(item.id)}
          caption={
            // A hero movement carries no ladder, so these can never both apply — written in
            // this order anyway, because the day one does, "yours" is the more useful of the two.
            item.creator !== ADMIN_CREATOR ? (
              <MineCaption />
            ) : nextName ? (
              <LeadsToCaption name={nextName} />
            ) : undefined
          }
          trailing={<ChevronRight size={20} color="textSecondary" strokeWidth={2.5} />}
          accessibilityLabel={
            nextName ? `${name}, ${t("exercises.leads_to", { name: nextName })}` : name
          }
          onPress={() => router.push(`/exercises/${item.id}` as never)}
        />
      </YStack>
    );
  };

  return (
    // Opaque background on purpose: $background is translucent over the full-screen
    // AppBackground image, which makes the compositor blend the whole viewport per scroll frame.
    <YStack flex={1} bg="bgDark">
      <YStack bg="bgDark" pt={insets.top + 12} px="5" pb="3" gap="3">
        <XStack items="center" justify="space-between" gap="2">
          {/* Same rule as the quests header: only the title gives way. Yoga's flexShrink
              defaults to 0, so the back button and the count keep their box on their own. */}
          <XStack items="center" gap="3" flex={1} minW={0}>
            <AppIconButton
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel={t("exercises.go_back")}
            >
              <ChevronLeft size={22} color="text" strokeWidth={2.5} />
            </AppIconButton>
            {/* No decorative dumbbell beside the title any more: the row gained a create
              button, and with four elements the title — the one thing that gives way here —
              truncated to "Exerci…". The icon was the least informative of the four, on the
              one screen whose whole subject is exercises. */}
            <Text
              flex={1}
              minW={0}
              fontFamily="heading"
              fontWeight="700"
              fontSize={20}
              color="text"
              numberOfLines={1}
            >
              {t("exercises.catalogue_title")}
            </Text>
          </XStack>
          <ForgeButton section="exercises" />
        </XStack>
        {/* The count leaves the title row: beside "Create" it cut the title to "E…" at 130 %. */}
        <Text color="textSecondary" fontSize={13}>
          {t("exercises.count", { count: visible.length })}
        </Text>

        <XStack items="center" gap="2">
          <Input
            flex={1}
            bg="background"
            borderColor="borderStrong"
            color="text"
            value={filters.search}
            onChangeText={setSearch}
            placeholder={t("exercises.search")}
          />
          <Search size={18} color="textSecondary" />
        </XStack>
      </YStack>

      {/* Above the status message on purpose: when a filter empties the list, the way out
          stays right under the sentence that says it is empty. */}
      {exercises.length > 0 ? <FilterRail groups={railGroups} onClearAll={clearFilters} /> : null}

      <StatusMessage
        state={state}
        filteredCount={visible.length}
        onRetry={() => {
          load().catch(() => {
            // Error already handled in `load`.
          });
        }}
        onClearFilters={clearFilters}
      />

      {visible.length > 0 && (
        <LegendList
          // The search field above scrolls with this list, so with the keyboard up the default
          // ("never") spends the first tap on a row dismissing it — react-native#4087. Searching
          // for a movement and then tapping it is the whole point of this screen.
          keyboardShouldPersistTaps="handled"
          data={visible}
          renderItem={renderItem}
          keyExtractor={exerciseKey}
          ItemSeparatorComponent={ListGap}
          recycleItems
          estimatedItemSize={76}
          contentContainerStyle={{
            paddingTop: 4,
            paddingBottom:
              Math.max(insets.bottom, Platform.OS === "android" ? ANDROID_MIN_BOTTOM_INSET : 0) +
              30,
          }}
        />
      )}
    </YStack>
  );
}
