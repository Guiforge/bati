import { useRouter } from "expo-router";
import type { TFunction } from "i18next";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatDurationEstimate } from "@/db/estimate";
import { decideHomeOffer, type HomeOffer } from "@/db/homeOffer";
import { getActivePause } from "@/db/pause";
import { getReminderDays, WEEKDAYS, type Weekday } from "@/db/reminders";
import { questType } from "@/db/schema";
import { useReloadOnChange } from "@/hooks/useReloadOnChange";
import { adventureHref } from "@/src/adventureOrigin";
import type { AppLanguage } from "@/src/i18n/deviceLanguage";
import { localizedTitle } from "@/src/i18n/localized";
import { useSettingsStore } from "@/stores/settings";
import { tonightLine } from "./tonightLine";

/** What the stage shows: a scene to walk into, whether it is an adventure or tonight's quest. */
export type SmartScene = {
  title: string;
  imagePath: string | null;
  /** Adventures only: steps done out of steps total. */
  progress?: { done: number; total: number };
  /** Quests only: "4 exercises · Strength · ≈ 20 min". */
  meta?: string;
  /** Why this scene when it is not the usual one: "Day one", "Adventure". */
  kicker?: string;
  /** Quests only, from the movement's second session: "Tonight: Push-ups, at least 13". */
  tonight?: string;
};

export type SmartActionConfig = {
  label: string;
  subtext: string;
  /** Today's session of the adventure is done: the line that says so, beside a quieter button. */
  rest?: string;
  /** Where the scene leads: the adventure, the gallery, or the quest screen (Details). */
  onPress: () => void;
  /** `done`: the day's session is behind the hero, so the stage has no filled button. */
  variant: "adventure" | "quest" | "gallery" | "done";
  scene: SmartScene | null;
  /**
   * The quest the stage's Start runs itself, or null when its button only navigates. Null for a
   * quest that reads the position: its location notice lives on the quest screen, and a system
   * dialog arriving over a countdown with nothing having warned the hero is what that notice is for.
   */
  startQuestId: number | null;
};

type Router = ReturnType<typeof useRouter>;

type QuestHomeOffer = Exclude<
  HomeOffer,
  { kind: "adventure" } | { kind: "gallery" } | { kind: "done_today" }
>;

/** Why this quest, in one line under the stage. */
function questSubtext(offer: QuestHomeOffer, t: TFunction): string {
  switch (offer.kind) {
    // A full sentence, not the compact "Étape 2/5 · Rowing inversé" the ladder uses elsewhere:
    // on the exercise screen the ladder is drawn right there to explain itself, and here it is
    // not. Home is where the hero meets it cold.
    case "oath_exercise":
      return offer.rung
        ? t("home.oath_focus_chain", {
            goal: offer.goal,
            position: offer.rung.position,
            total: offer.rung.total,
            name: offer.rung.name,
          })
        : t("home.oath_focus_simple", { goal: offer.goal });
    case "oath_leagues":
      return t("home.oath_focus_simple", {
        goal: t("oath.metric_leagues", { count: offer.target }),
      });
    case "weak_muscles":
      return t("home.focus_on", {
        muscles: offer.muscles,
      });
    case "stale_quest":
      return t("home.last_done", { count: offer.days });
    // The onboarding step's own title, not a second copy of it: the hero met these words one
    // screen ago, and the offer is the same offer.
    case "first_day":
      return t("onboarding.first_session_title");
  }
}

/** The adventure under way: its goal, the session it is at, and whether today's is done. */
function adventureStage(
  offer: Extract<HomeOffer, { kind: "adventure" }>,
  t: TFunction,
  router: Router,
): SmartActionConfig {
  return {
    label: t("home.continue_adventure_label"),
    subtext: t("adventures.step_progress", {
      current: offer.step,
      total: offer.total,
    }),
    ...(offer.doneToday ? { rest: t("adventures.done_today") } : {}),
    variant: "adventure",
    // The step's own screen starts it: it has a narrative to tell first.
    startQuestId: null,
    // withAnchor: if the tab was never opened, the stack must hold [index, id], or the tab
    // reopens on this page for good and the list is unreachable.
    onPress: () =>
      router.push(adventureHref(offer.adventureId, "home") as never, { withAnchor: true }),
    scene: {
      // The goal leads here as on its poster, and the story steps back to the kicker.
      title: offer.goal
        ? t(`adventures.goal_${offer.goal}`)
        : (offer.title ?? t("home.resume_journey")),
      imagePath: offer.imagePath,
      progress: { done: offer.done, total: offer.total },
      kicker: offer.goal && offer.title ? offer.title : t("home.kicker_adventure"),
    },
  };
}

/**
 * The stage for an offer: a quest turned into the one thing on Home, the scene announcing it and
 * the button starting it, or an adventure to walk back into.
 *
 * This hook never starts anything itself: it says which quest, `useStartQuest` runs it, and
 * `onPress` opens it for the hero who wants to look. What to offer is `decideHomeOffer`'s, which
 * the reminders read too.
 */
function stageFor(
  offer: HomeOffer,
  t: TFunction,
  language: AppLanguage,
  router: Router,
  yourDay: boolean,
): SmartActionConfig {
  if (offer.kind === "adventure") return adventureStage(offer, t, router);

  if (offer.kind === "gallery") {
    return {
      label: t("home.pick_adventure_label"),
      subtext: t("adventures.programmes_hint"),
      variant: "gallery",
      // A hero with sessions is not at the start of a journey, which is what the stage's own
      // fallback title says; a scene with no picture takes the stage's stand-in art.
      scene: offer.trained ? { title: t("home.pick_next"), imagePath: null } : null,
      startQuestId: null,
      onPress: () => router.push("/(tabs)/adventures" as never),
    };
  }

  if (offer.kind === "done_today") {
    return {
      // A text link on this stage, not its button: the hero who wants more can still pick.
      label: t("home.pick_adventure_label"),
      // No quest to name (a hero who only goes out): the first sentence stands alone.
      subtext: offer.next
        ? t("home.next_session", {
            quest: localizedTitle(offer.next.quest, language),
            duration: formatDurationEstimate(offer.next.seconds, language),
          })
        : "",
      variant: "done",
      scene: { title: t("home.done_today"), imagePath: null },
      startQuestId: null,
      onPress: () => router.push("/(tabs)/adventures" as never),
    };
  }

  const { quest, startable, seconds } = offer;
  const subtext = questSubtext(offer, t);
  const tonight = tonightLine(quest, language);

  return {
    // "Start" when the tap starts, "See the quest" when it only opens the screen that does:
    // one verb per button, and the verb says what the tap does.
    label: startable ? t("home.start") : t("home.see_quest"),
    subtext,
    variant: "quest",
    startQuestId: startable ? quest.id : null,
    scene: {
      title: localizedTitle(quest, language),
      imagePath: quest.imagePath,
      // "Your day" on one of the days the hero chose for their reminder, and only where the scene
      // has no reason of its own to say: the adventure and day one keep theirs.
      kicker:
        offer.kind === "first_day"
          ? t("home.kicker_day_one")
          : yourDay
            ? t("home.kicker_your_day")
            : undefined,
      ...(tonight
        ? { tonight: t("home.tonight_line", { name: tonight.name, value: tonight.label }) }
        : {}),
      meta: [
        t("quests.exercises", {
          count: quest.exercises.length,
        }),
        quest.archetype ? t(`quests.archetype_${questType(quest.archetype)}`) : null,
        t("quests.estimate", {
          duration: formatDurationEstimate(seconds, language),
        }),
      ]
        .filter(Boolean)
        .join(" · "),
    },
    onPress: () => router.push(`/quests/${quest.id}` as never, { withAnchor: true }),
  };
}

/**
 * Tonight's scene, or null when the read was abandoned.
 *
 * Outside the hook on purpose: the React Compiler cannot lower a `try` that holds `?.`, `??` or a
 * `finally`, and it used to skip the whole hook over this one. The caller owns the error path.
 */
async function decideAction(
  t: TFunction,
  language: AppLanguage,
  router: Router,
  isCancelled: () => boolean,
): Promise<SmartActionConfig | null> {
  const [offer, days, pause] = await Promise.all([
    decideHomeOffer(language, isCancelled),
    getReminderDays(),
    getActivePause(),
  ]);
  // No reminder goes out during a pause (`src/reminders.ts`), so Home does not call it "your day".
  const yourDay = !pause && days[WEEKDAYS[new Date().getDay()] as Weekday] !== undefined;
  return offer && !isCancelled() ? stageFor(offer, t, language, router, yourDay) : null;
}

export function useSmartAction() {
  const router = useRouter();
  const { t } = useTranslation();
  const language = useSettingsStore((s) => s.language);
  const [config, setConfig] = useState<SmartActionConfig | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const determineAction = useCallback(
    (isCancelled: () => boolean) =>
      decideAction(t, language, router, isCancelled)
        .then((next) => {
          if (next && !isCancelled()) setConfig(next);
        })
        // A failure keeps the stage's default config; `useReloadOnChange` reports it and tries
        // again on the next focus.
        .finally(() => {
          if (!isCancelled()) setIsLoading(false);
        }),
    [router, t, language],
  );

  // Reload on focus: coming back from a finished session must not leave a stale step count.
  // Only when something was written since, see `useReloadOnChange`.
  useReloadOnChange("home.smartAction", determineAction);

  return { config, isLoading };
}
