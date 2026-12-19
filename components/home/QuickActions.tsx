import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet, useWindowDimensions } from "react-native";
import { getTokens, XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { AppText } from "@/components/common/AppText";
import { SectionLabel } from "@/components/common/SectionLabel";
import {
  Bike,
  Footprints,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Zap,
} from "@/components/icons";
import { OutingGoalSheet } from "@/components/quests/OutingGoalSheet";
import { getAdventureAsset, getQuestThumb } from "@/constants/assetMap";
import { formatDistance } from "@/constants/distanceFormat";
import { CONTENT_MAX_WIDTH } from "@/constants/layout";
import { fade, rawColors } from "@/constants/rawColors";
import { getAnyActiveAdventureRun } from "@/db/adventures";
import { getRecentSessionHistory } from "@/db/completed";
import { formatDurationEstimate } from "@/db/estimate";
import { listExercises } from "@/db/exercises";
import { cheapestLocomotion, hasOutdoorSlot, outingGoal, withOutingGoal } from "@/db/expeditions";
import { getOutingHabit } from "@/db/outingHabit";
import { listOutings, type Outing } from "@/db/outings";
import { preferences } from "@/db/preferences";
import { previewOuting } from "@/db/preview";
import {
  getAllQuestConfigs,
  getQuestConfig,
  indexExercises,
  loadConfiguredQuest,
  saveQuestConfig,
} from "@/db/questConfig";
import { Difficulty } from "@/db/targets";
import { useFontScaled } from "@/hooks/useFontScaled";
import { useReloadOnChange } from "@/hooks/useReloadOnChange";
import {
  ensureNotificationPermission,
  getPermissionStatus,
  requestPermission,
} from "@/modules/bati-location";
import type { OutingGoal } from "@/src/gps/track";
import { localizedName, localizedTitle } from "@/src/i18n/localized";
import { reportError } from "@/src/reportError";
import { useSessionStore } from "@/stores/session";
import { useSettingsStore } from "@/stores/settings";
import { useStartQuest } from "./useStartQuest";

const TILE_WIDTH = 94;
const KIND_ICON = { walk: Footprints, run: Zap, ride: Bike } as const;
const REPLAY_WIDTH = 88;
// 84 on a phone with room, 72 under 700 dp. The row never scrolls away, so on a 360x640 screen the
// 12 dp go back to the scene above it instead.
const TILE_HEIGHT = 84;
const TILE_HEIGHT_SHORT = 72;
const SHORT_SCREEN = 700;

/** What the sheet opens on for a quest with no goal to read: half an hour, its most common answer. */
const FALLBACK_GOAL: OutingGoal = { type: "time", seconds: 30 * 60 };

/**
 * Whether the why has been said in this process.
 *
 * Once per process rather than once for ever, and the same reasoning as
 * `ensureNotificationPermission`: what would make it permanent is a stored flag, and the only
 * thing worth storing about a permission here is precisely what the row refuses to store. The
 * preamble is not an answer, it is an explanation, so the cost of saying it a second time is one
 * sentence, while the cost of a stored "already explained" is a hero who never hears it again
 * after a reinstall of habit. In practice the repeat is near-invisible: the check below means the
 * why is only ever said when the grant is missing, so a hero who granted it hears it exactly once
 * in their life, and a hero who refused hears it again next launch, which is the one case where
 * saying it twice is the right answer.
 */
let whySaid = false;

/** The hero's last "GPS : oui / non"; on when it cannot be read, which is how every outing began. */
function readGpsChoice(): Promise<boolean> {
  return preferences.getOutingGps().catch((e: unknown) => {
    reportError("home.outingGps", e);
    return true;
  });
}

/**
 * The row's head notice: one sentence, one action, above the tiles.
 *
 * Two things speak there and never at the same time, why Android is about to ask and where the
 * grant lives once it has been refused, so they share one shape rather than starting a second
 * family. Not on a tile: a sentence printed on an 84 dp thumbnail is a sentence nobody reads.
 */
function BandNotice({
  text,
  action,
  onPress,
}: {
  text: string;
  action: string;
  onPress: () => void;
}) {
  return (
    // Polite, never an alert: neither of the two is an error, and both appear under the thumb
    // that just tapped, where a screen reader has to be told something changed.
    <YStack px="4" gap="2" pb="1" accessibilityLiveRegion="polite">
      <AppText fontSize={13} color="textSecondary">
        {text}
      </AppText>
      <AppButton
        fullWidth={false}
        variant="outline"
        backgroundColor="surface2"
        size="3"
        // Size 3 lands under the 44×44 floor of DESIGN.md:229, and Yoga clamps a height to the
        // larger minimum, so the button keeps its compact type and gains the hit area.
        minH={44}
        fontSize={15}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={action}
      >
        {action}
      </AppButton>
    </YStack>
  );
}

/**
 * Everything Home starts by hand, in one row in the thumb's reach: the ways out, then the last
 * quest again.
 *
 * The ways out are here because Home's suggestion waterfall (`useSmartAction`) cannot reach an
 * expedition: one rule follows the oath's exercise chain, the other the muscles the last thirty
 * days went light on, and an expedition carries no muscles on purpose
 * (drizzle/0041_the_three_ways_out.sql). Deliberately quieter than the stage, art and a name with
 * no filled button, because two commanding actions in one viewport is neither of them commanding.
 *
 * The tile names the *movement*, not the quest: "Course du Messager" says which one is the run,
 * "La Parole Doit Passer" does not.
 *
 * **A tap starts the session**, with the goal written on the tile, so the hero knows what is about
 * to run before running it. The goal chip, or a long press on the tile, opens the same sheet the
 * quest screen uses and saves the answer there: the "Set up" toggle this replaced switched every
 * tile into an invisible mode, and it took five taps to leave with a number.
 *
 * Every tile says its kind in plain words with an icon, and carries its goal as a visible chip from
 * day one: the game name is a second line on the 84 dp layout and always in the accessibility label. The tiles share the row between them
 * (flex), so three or fewer leave no hole, and more than fit scroll.
 */
export function QuickActions() {
  const { t } = useTranslation();
  // The row runs to the physical screen edge: the tile that does not fit is cut by the screen,
  // which reads as "there is more", instead of in mid-air inside a margin. The inset comes back as
  // the scroll's own padding, from the token so it lines up with the stage above.
  const pageInset = getTokens().space["4"].val;
  const { width: windowWidth, height: screenHeight } = useWindowDimensions();
  // In step with the font: a name over two lines and the goal chip no longer fit 72 dp at 130 %,
  // and the tile cut them (persona audit 2, 14).
  // The world's name is a second line only where 84 dp leaves room: at 72 the kind, the name and
  // the 24 dp chip add up to 8 dp more than the tile has inside its padding.
  const showWorldName = screenHeight >= SHORT_SCREEN;
  const tileHeight = useFontScaled(screenHeight < SHORT_SCREEN ? TILE_HEIGHT_SHORT : TILE_HEIGHT);
  const router = useRouter();
  const language = useSettingsStore((s) => s.language);
  const unit = useSettingsStore((s) => s.distanceUnit);
  // No `status` subscription: it flips twice per set during a session, and this row sits mounted
  // under it. The tap reads it when it happens.
  const startSession = useSessionStore((s) => s.startSession);
  const startQuest = useStartQuest();
  const [outings, setOutings] = useState<Outing[] | null>(null);
  /** Each way out's goal as it would leave right now, keyed by quest id. */
  const [goals, setGoals] = useState<Record<number, OutingGoal | null>>({});
  // Which tiles still stand on the app's walk-run proposal, for the goal sheet's ceiling line.
  const [walkRuns, setWalkRuns] = useState<Record<number, boolean>>({});
  /** The last workout, when there is one and it can start from here. */
  const [replay, setReplay] = useState<{ questId: number; title: string } | null>(null);
  /** No adventure under way, and day one behind the hero: the row offers to choose one. */
  const [offersAdventure, setOffersAdventure] = useState(false);
  /** Double-tap guard, the same one the quest screen keeps for the same reason. */
  const [isStarting, setIsStarting] = useState(false);
  /**
   * A refusal that has just happened, never a refusal that was remembered: a stored one would
   * never learn that the hero granted the permission from Android's settings, and the row would
   * say "denied" for ever. We ask on the tap and answer the answer.
   */
  const [deniedFor, setDeniedFor] = useState<number | null>(null);
  /** The tile whose why is on screen, waiting for the tap that lets Android ask. */
  const [whyFor, setWhyFor] = useState<number | null>(null);
  /** The way out whose goal sheet is open. */
  const [goalFor, setGoalFor] = useState<number | null>(null);

  const load = useCallback(async () => {
    // Both reads underneath are cached and invalidated on write, so coming back from the editor
    // picks up a hero-authored outing without costing a query on every focus.
    const [list, configs, exercises, runHabit] = await Promise.all([
      listOutings(),
      getAllQuestConfigs(),
      listExercises(),
      // What a run's duration is proposed from: the chip must say what the tap will run.
      getOutingHabit("run"),
    ]);
    const exercisesById = indexExercises(exercises);

    // At `medium`, the level every tile leaves at, so the chip says what the tap will run. Off the
    // template rather than the loaded quest: see `previewOuting`.
    const previews = list.map(
      ({ quest }) =>
        [
          quest.id,
          previewOuting(quest, exercisesById, configs.get(quest.id) ?? null, runHabit),
        ] as const,
    );
    // Together: tiles drawn before their goals said "Free" on every chip, a goal nobody set.
    setGoals(Object.fromEntries(previews.map(([id, preview]) => [id, preview.goal])));
    setWalkRuns(Object.fromEntries(previews.map(([id, preview]) => [id, preview.walkRun])));
    setOutings(list);

    const last = (await getRecentSessionHistory(1))[0];
    setOffersAdventure(last !== undefined && (await getAnyActiveAdventureRun()) === null);
    const lastQuest = last?.questId == null ? null : await loadConfiguredQuest(last.questId);
    // A quest that reads the position has a preamble to say first, which this tile has no room for.
    setReplay(
      lastQuest && !hasOutdoorSlot(lastQuest.quest)
        ? { questId: lastQuest.quest.id, title: localizedTitle(lastQuest.quest, language) }
        : null,
    );
  }, [language]);

  useFocusEffect(
    useCallback(() => {
      // Coming back from the session must not leave the row stuck on a tap it already served.
      setIsStarting(false);
      setWhyFor(null);
      setGoalFor(null);
    }, []),
  );
  useReloadOnChange("home.quickActions", load);

  const saveGoal = async (questId: number, goal: OutingGoal) => {
    // The hero's saved config as the base, never the one loaded at medium for the chip: that one
    // carries a level the hero did not choose, and writing it back would set it.
    const [saved, loaded] = await Promise.all([
      getQuestConfig(questId),
      loadConfiguredQuest(questId, Difficulty.Medium),
    ]);
    if (!loaded) return;
    await saveQuestConfig(
      questId,
      withOutingGoal(loaded.quest, saved ?? { level: Difficulty.Medium }, goal),
    );
    await load();
  };

  /**
   * The position, asked before an outing measured by GPS: the why first when there is something to
   * explain, then Android's dialog, then the notification. False when it stopped short (the why is
   * on screen waiting for a tap, or the position was refused and the notice says what to do).
   */
  const askPosition = async (questId: number): Promise<boolean> => {
    // Why, before Android's own dialog, and only when there is something to explain.
    // `quests.location_notice` says it on the quest screen, which this door skips: an unprimed
    // system dialog is refused more often, and a final refusal cannot be undone from inside
    // the app. The module answers without prompting, so a hero who granted months ago is
    // never told about a dialog that will not appear, and one who granted from the settings
    // is seen on the very next tap: the same reason a refusal is never persisted.
    const already = await getPermissionStatus();
    if (!whySaid && !already.granted) {
      whySaid = true;
      setDeniedFor(null);
      setWhyFor(questId);
      setIsStarting(false);
      return false;
    }
    setWhyFor(null);

    // Position first, then the notification: from API 33 the ongoing notification is the only
    // surface an outing has in a pocket, and bundling the two would let one refusal veto the
    // other. `begin()` asks again and both are idempotent once granted.
    const permission = await requestPermission();
    if (!permission.granted) {
      // No fix means no ground. The row says so and offers the outing without GPS, which is a
      // choice the hero makes (the chip on the goal sheet), not a state the app falls into.
      setDeniedFor(questId);
      setIsStarting(false);
      return false;
    }
    setDeniedFor(null);
    // Once per process, and `begin()` calls the same helper: a hero who refused here used to
    // get the system dialog again, over a chronometer already counting their walk.
    await ensureNotificationPermission();
    return true;
  };

  /** `withoutGps`: the notice's "Go out without GPS", which has just written the choice down. */
  const startOuting = async (questId: number, withoutGps = false) => {
    if (isStarting) return;
    // A session that is neither idle nor finished is a live one — an outing paused by the
    // hardware back button still holds its uuid and its points. `startSession` would overwrite
    // it and orphan every fix it had written, so the tap rejoins it instead.
    const { status } = useSessionStore.getState();
    if (status !== "idle" && status !== "finished") {
      router.push("/session" as never);
      return;
    }

    // The body and its error path apart: the React Compiler cannot lower a `try` holding `??`,
    // and it used to skip this whole row over one.
    const begin = async () => {
      // The last choice of "GPS : oui / non" (`outing_gps`), set on the goal sheet. Off: no
      // position is asked for, nothing is explained about it, no notification is needed (an outing
      // without GPS posts none), and the outing starts as it is.
      const gps = withoutGps ? false : await readGpsChoice();
      if (gps && !(await askPosition(questId))) return;
      setWhyFor(null);
      setDeniedFor(null);

      // Loaded at `medium` whatever the quest screen was left on: a level stretches an outing's
      // duration and multiplies its XP, and the hero who taps here has chosen neither.
      const loaded = await loadConfiguredQuest(questId, Difficulty.Medium);
      if (!loaded) {
        setIsStarting(false);
        return;
      }

      // Awaited on purpose: `startSession` loads the boss fight and the warm-up preference
      // before it populates the store, and the session screen redirects home on an empty one.
      // The goal is the one on the chip: the hero's own when they set one, otherwise the slot's
      // duration, which is what "no number on it" has always meant here.
      await startSession(loaded.quest, loaded.level, {
        goal: outingGoal(loaded.quest, loaded.config?.distanceM ?? null),
        gps,
      });
      router.push("/session" as never);
    };

    setIsStarting(true);
    await begin().catch((error: unknown) => {
      setIsStarting(false);
      reportError("home.startOuting", error);
    });
  };

  if (outings === null) {
    // Reserve the row rather than guess at its contents: a placeholder tile would claim there is
    // a way out before the read says there is one.
    return <YStack height={tileHeight + 44} />;
  }

  if (outings.length === 0 && replay === null && !offersAdventure) return null;

  const goalLabel = (goal: OutingGoal | null) =>
    goal === null
      ? t("home.goal_free")
      : goal.type === "distance"
        ? formatDistance(goal.metres, unit, language)
        : formatDurationEstimate(goal.seconds, language);

  return (
    <YStack pt="2-5" pb="2" gap="2">
      <YStack px="4">
        <SectionLabel>{t("home.quick_actions")}</SectionLabel>
      </YStack>

      {/* One slot, one occupant: the why is a question still open, so it holds the strip until it
          is answered, and the dead end only speaks once there is one. */}
      {whyFor !== null ? (
        <BandNotice
          text={t("session.expedition_permission_why")}
          action={t("common.continue")}
          onPress={() => {
            startOuting(whyFor).catch((error) => reportError("home.startOuting", error));
          }}
        />
      ) : null}

      {deniedFor !== null && whyFor === null ? (
        <BandNotice
          text={t("session.expedition_status_denied")}
          action={t("quests.go_without_gps")}
          onPress={() => {
            // The choice, written down, then the outing: the chip on the goal sheet shows it.
            preferences
              .setOutingGps(false)
              .then(() => startOuting(deniedFor, true))
              .catch((error: unknown) => reportError("home.startOuting", error));
          }}
        />
      ) : null}

      {/* Horizontal rather than a row of equal columns: the seeded three are not a promise. A hero
          who writes their own outing adds a fourth, and a fixed-width tile that scrolls survives
          that where flexed columns quietly squeeze. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        // The goal sheet's field raises a keyboard over this row; its first tap is a tile's.
        keyboardShouldPersistTaps="handled"
        // Centred past the column: on a tablet nothing scrolls and the tiles hugged the left edge.
        // flexGrow only matters when the content is narrower than the row, so a phone is unchanged.
        // flexGrow always: the tiles (flex 1, TILE_WIDTH floor) split what a short row leaves.
        contentContainerStyle={{
          gap: 8,
          paddingHorizontal: pageInset,
          flexGrow: 1,
          ...(windowWidth > CONTENT_MAX_WIDTH ? { justifyContent: "center" } : null),
        }}
      >
        {/* First, where a phone shows it without a swipe: the stage offers tonight's quest to nearly
            every hero, so this is Home's way to an adventure. Gone while one is under way. */}
        {offersAdventure ? (
          <YStack
            testID="home-choose-adventure"
            flex={1}
            minW={TILE_WIDTH}
            maxW={CONTENT_MAX_WIDTH / 3}
            height={tileHeight}
            bg="surface"
            borderWidth={1}
            borderColor="borderStrong"
            rounded="3"
            overflow="hidden"
            opacity="press:0.85"
            scale="press:0.98"
            onPress={() => router.push("/(tabs)/adventures" as never)}
            accessibilityRole="button"
            accessibilityLabel={t("home.pick_adventure_label")}
          >
            <Image
              source={getAdventureAsset("highest_branch")}
              style={[StyleSheet.absoluteFill, { opacity: 0.5 }]}
              contentFit="cover"
            />
            <LinearGradient
              colors={[fade(rawColors.bgDark, 0.1), fade(rawColors.bgDark, 0.92)]}
              style={StyleSheet.absoluteFill}
            />
            <YStack flex={1} justify="flex-end" p="2" gap={4}>
              <Sparkles size={16} color="primaryText" />
              <AppText
                variant="label"
                fontSize={13}
                fontWeight="700"
                color="text"
                numberOfLines={2}
              >
                {t("home.pick_adventure_label")}
              </AppText>
            </YStack>
          </YStack>
        ) : null}

        {outings.map(({ quest, exercise }) => {
          const name = localizedName(exercise, language);
          const goal = goals[quest.id] ?? null;
          const label = goalLabel(goal);
          const kind = exercise.locomotion ?? "walk";
          const KindIcon = KIND_ICON[kind];
          return (
            <YStack
              key={quest.id}
              testID={`home-outing-${quest.id}`}
              flex={1}
              minW={TILE_WIDTH}
              maxW={CONTENT_MAX_WIDTH / 3}
              height={tileHeight}
              bg="surface"
              borderWidth={1}
              borderColor="borderStrong"
              rounded="3"
              overflow="hidden"
              opacity="press:0.85"
              scale="press:0.98"
              onPress={() => {
                startOuting(quest.id).catch((error) => reportError("home.startOuting", error));
              }}
              onLongPress={() => setGoalFor(quest.id)}
              accessibilityRole="button"
              accessibilityLabel={t("home.outside_start_a11y", { quest: name })}
            >
              {/* The quest's cover, dimmed to texture: at this size no art distinguishes anything,
                  the name carries the meaning. */}
              <Image
                source={getQuestThumb(quest.imagePath)}
                style={[StyleSheet.absoluteFill, { opacity: 0.5 }]}
                contentFit="cover"
                transition={200}
              />
              {/* bgDark (the ink) as rgba - LinearGradient takes plain colors, not tokens. */}
              <LinearGradient
                colors={[fade(rawColors.bgDark, 0.1), fade(rawColors.bgDark, 0.92)]}
                style={StyleSheet.absoluteFill}
              />
              <YStack flex={1} justify="flex-end" p="2" gap={4}>
                {/* The kind in plain words, and the play mark that says this tile starts now. */}
                <XStack items="center" gap={4}>
                  <KindIcon size={16} color="primaryText" />
                  <AppText
                    variant="label"
                    flex={1}
                    fontSize={13}
                    fontWeight="700"
                    color="text"
                    numberOfLines={1}
                    // Shrunk rather than cut: on a 94 dp tile the Spanish "Caminar" read "Cami…".
                    adjustsFontSizeToFit
                  >
                    {t(`home.kind_${kind}`)}
                  </AppText>
                  <Play size={12} color="textSecondary" />
                </XStack>
                {showWorldName ? (
                  <AppText
                    testID={`home-outing-name-${quest.id}`}
                    fontSize={11}
                    color="textSecondary"
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {name}
                  </AppText>
                ) : null}
                {/* The goal, and the way to change it: 24 dp tall, 44 with its slop. Always there,
                    day one included: the tap runs it, so the hero must be able to read it. */}
                <XStack
                  testID={`home-outing-goal-${quest.id}`}
                  height={24}
                  px="2"
                  gap={4}
                  items="center"
                  justify="center"
                  rounded={12}
                  bg="bgLight"
                  borderWidth={1}
                  borderColor="textSecondary"
                  opacity="press:0.7"
                  hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
                  onPress={() => setGoalFor(quest.id)}
                  accessibilityRole="button"
                  accessibilityLabel={t("home.goal_a11y", { quest: name, goal: label })}
                >
                  <SlidersHorizontal size={10} color="textSecondary" />
                  <AppText variant="label" fontSize={11} fontWeight="700" color="text">
                    {label}
                  </AppText>
                </XStack>
              </YStack>
            </YStack>
          );
        })}

        {replay ? (
          <YStack
            testID="home-replay"
            width={REPLAY_WIDTH}
            height={tileHeight}
            p="2"
            gap={3}
            justify="flex-end"
            bg="surface"
            borderWidth={1}
            borderColor="borderStrong"
            rounded="3"
            opacity="press:0.85"
            scale="press:0.98"
            onPress={() => {
              startQuest(replay.questId).catch((error) => reportError("home.replay", error));
            }}
            accessibilityRole="button"
            accessibilityLabel={t("home.replay_a11y", { quest: replay.title })}
          >
            <RotateCcw size={16} color="primaryText" />
            <AppText variant="label" fontSize={10} fontWeight="700" color="textSecondary">
              {t("home.replay")}
            </AppText>
            <AppText variant="label" fontSize={11} fontWeight="700" color="text" numberOfLines={1}>
              {replay.title}
            </AppText>
          </YStack>
        ) : null}
      </ScrollView>

      {/* Mounted on open, so the sheet's own initialiser is its reset. */}
      {goalFor !== null ? (
        <OutingGoalSheet
          open
          onOpenChange={(open) => {
            if (!open) setGoalFor(null);
          }}
          goal={goals[goalFor] ?? FALLBACK_GOAL}
          unit={unit}
          // Through the rule the quest screen's door uses, so both offer the same presets: an
          // outdoor movement that never said becomes a walk there, and must here too.
          locomotion={cheapestLocomotion(
            outings.filter((o) => o.quest.id === goalFor).map((o) => o.exercise),
          )}
          // The tab the outing reads: the same rule, with the Walk tab where it finds nothing.
          displayLocomotion={
            cheapestLocomotion(
              outings.filter((o) => o.quest.id === goalFor).map((o) => o.exercise),
            ) ?? "walk"
          }
          walkRun={walkRuns[goalFor] ?? false}
          onPick={(goal) => {
            saveGoal(goalFor, goal).catch((error) => reportError("home.saveGoal", error));
          }}
        />
      ) : null}
    </YStack>
  );
}
