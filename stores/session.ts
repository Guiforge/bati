import { differenceInCalendarDays, parseISO, startOfWeek } from "date-fns";
import { create } from "zustand";
import { subscribeWithSelector } from "zustand/middleware";
import { getWeekStart } from "@/constants/dateFormatters";
import { type BuzzEvery, defaultsOf, type OutingDisplay, viewOf } from "@/constants/outingDisplay";
import { rawColors } from "@/constants/rawColors";
import {
  buildWarmup,
  PREP_SECONDS,
  transitionSeconds,
  type WarmupQuest,
  type WarmupStep,
} from "@/constants/warmup";
import { completeAdventureRunStep, getAdventureIdForRunStep } from "@/db";
import { checkForNewAchievements, type NewAchievementResult } from "@/db/achievements";
import {
  type BossFight,
  computeDamage,
  type DamageResult,
  finishBossFight,
  getOrCreateBossFight,
  hpTaken,
  type PendingHit,
  persistSessionDamage,
  TRIUMPH_XP_BONUS,
} from "@/db/bossFights";
import { type CapOffer, checkCapOffers } from "@/db/capOffer";
import {
  addBonusXpToSession,
  type CompletedExerciseInput,
  createCompletedSession,
  deleteSession,
  getSessionAggregates,
  markSessionWithNewRecords,
  outingSecondsToday,
  UNTRACED_PAID_SECONDS_PER_DAY,
  untracedSecondsToday,
} from "@/db/completed";
import { type Crest, getCrest } from "@/db/crest";
import {
  type CrestEvents,
  type CrestReveal,
  crestEvents,
  crestReveal,
  legendaryNews,
  NO_CREST_EVENTS,
  type RareCoatNews,
  rareCoatNews,
} from "@/db/crestEvents";
import type { Animal } from "@/db/crestRules";
import { countsAsDeed } from "@/db/deed";
import { estimateQuestSeconds } from "@/db/estimate";
import {
  checkForNewRungs,
  type Exercise,
  unavailableMovements,
  type VariationStep,
} from "@/db/exercises";
import {
  displayLocomotion,
  isMountedOuting,
  isOutdoors,
  isOutingSession,
  isWalkRunSession,
  outingLocomotion,
  pricedLocomotion,
} from "@/db/expeditions";
import { deletePoints } from "@/db/gps";
import {
  checkOathFulfilled,
  getOath,
  OATH_XP_BONUS,
  type OathProgress,
  oathWeekStart,
} from "@/db/oaths";
import {
  checkForNewRecords,
  getSessionStanding,
  type NewRecordResult,
  type SessionStanding,
} from "@/db/personalRecords";
import type { DistanceUnit } from "@/db/preferences";
import { preferences } from "@/db/preferences";
import { clearShortLivedQueries } from "@/db/queryCache";
import { dropSlotSwap } from "@/db/questConfig";
import { invalidateQuestTemplates, type Quest, type QuestExercise } from "@/db/quests";
import type {
  DifficultyCode,
  ExerciseStyle,
  FeedbackCode,
  Locomotion,
  MuscleCode,
  QuestTargetType,
  StopReason,
} from "@/db/schema";
import {
  countSessionsSince,
  getFlameLevel,
  getStreakInfo,
  type StreakInfo,
  updateStreakAfterSession,
} from "@/db/streaks";
import type { Target } from "@/db/targets";
import {
  isSuspiciousHold,
  prescribedValue,
  REST_RANGE,
  retargetForMovement,
  targetRangeFor,
} from "@/db/targets";
import { calculateLevelFromXp, getTotalXp } from "@/db/userLevel";
import { uuidv7 } from "@/db/uuid";
import {
  claimStage,
  diffVillageGrowth,
  diffVillageTier,
  getClaimedStages,
  getVillageBuildings,
  markNewBuilt,
  type VillageBuilding,
  type VillageGrowth,
  type VillageTierUp,
} from "@/db/village";
import { readVillageNews } from "@/db/villageNews";
import type { AgeNews, AnniversaryNews } from "@/db/villageNewsRules";
import { NON_REP_STYLE } from "@/db/workUnits";
import {
  computeSessionXp,
  MAX_SESSION_XP,
  type OutingLeg,
  outingEffortSeconds,
  type XpSet,
} from "@/db/xp";
import { i18n } from "@/i18n";
import type { StartOptions } from "@/modules/bati-location";
import { DEFAULT_LIVE_VIEW, type LiveView } from "@/src/gps/liveFigures";
import type { OutingGoal } from "@/src/gps/track";
import { credited } from "@/src/gps/track";
import { resolveAppLanguage } from "@/src/i18n/deviceLanguage";
import { localizedTitle } from "@/src/i18n/localized";
import { keepAwakeSet } from "@/src/outingKeepAwake";
import {
  canExtendSide,
  perSideClockSeconds,
  SIDE_EXTENSION_SECONDS,
  SIDE_SWITCH_SECONDS,
  sideLength,
} from "@/src/perSide";
import { reportError } from "@/src/reportError";
import { requestWidgetsUpdate } from "@/src/widget";
import { bindSession, isExpedition, useExpeditionStore } from "@/stores/expedition";
import { useSettingsStore } from "@/stores/settings";

/** Whether a session is under way: the one test for it, here and wherever a screen must not disturb it. */
export const isSessionLive = (status: SessionStatus) => status !== "idle" && status !== "finished";

export type SessionStatus =
  "idle" | "warmup" | "countdown" | "running" | "resting" | "paused" | "finished";

/**
 * Onto a warm-up movement that follows another one: through the gap the hero chose in Settings
 * (`warmupTransition`), time to change position (issue #198), or straight onto its clock when
 * the gap is off. The ten-second wait used to sit here and was taken out in #154: a get-ready
 * countdown long enough to read added minutes of standing around, and the description is on
 * screen during the movement anyway.
 */
function toStep(step: WarmupStep | undefined, sessionsBefore: number) {
  const transition = useSettingsStore.getState().warmupTransition;
  if (transition === "off") {
    return {
      warmupPrep: false,
      timerStartTimestamp: Date.now(),
      timerDuration: step?.seconds ?? 0,
    };
  }
  if (transition === "tap")
    return { warmupPrep: true, timerStartTimestamp: null, timerDuration: 0 };
  return {
    warmupPrep: true,
    timerStartTimestamp: Date.now(),
    timerDuration: transitionSeconds(transition, sessionsBefore),
  };
}

/**
 * The clock of a wait before a session's first movement: `PREP_SECONDS` running on their own, or
 * no clock at all until the hero taps GO. The one writer of it, for the warm-up's first movement
 * and for the screen before the first exercise, which are the same wait under the same setting.
 *
 * A null start is what "waiting for GO" is to the rest of the session: `useSessionTimer` reads it
 * as idle, `resumeSession` carries it through a pause untouched, and the views advance on a clock
 * reaching zero only when there is a clock.
 */
function prepTimer(forceTap = false): {
  timerStartTimestamp: number | null;
  timerDuration: number;
} {
  return forceTap || useSettingsStore.getState().prepMode === "tap"
    ? { timerStartTimestamp: null, timerDuration: 0 }
    : { timerStartTimestamp: Date.now(), timerDuration: PREP_SECONDS };
}

/**
 * How much standing still an outing may still count as being out for.
 *
 * A walk has red lights, a gate, a conversation. Twenty minutes of them is generous and still
 * finite, so a session left open on the sofa stops accruing a journal duration long before it
 * takes the "longest session" record. XP is bounded separately and more tightly, by moving
 * seconds alone.
 */
const OUTING_STOPPAGE_ALLOWANCE_SECONDS = 20 * 60;

/**
 * How long a walk with no witness at all may claim to have lasted.
 *
 * No fix ever locked, so nothing but the hero's word says this happened: a refused permission, a
 * phone under trees, a receiver that never saw the sky. The word is taken. This is a solo app and
 * nobody cheats themselves, so the bound is not there to catch a liar, it is there so a phone left
 * on a table overnight does not journal nine hours, take the "longest session" record and unlock
 * two achievements on the way past. A quest bounds the same case against its own estimate; an
 * outing has no estimate worth bounding against, which is the whole reason this constant exists.
 *
 * ponytail: bounds one session and not the day. Six declarations of four hours is twenty-four
 *           hours of walking nobody did and about 2100 XP, because the day decay
 *           (`creditedOutingSeconds`, `db/xp.ts`) never reaches zero. That is the ceiling of a
 *           declaration and the same class as typing 999 reps, and it is already down from
 *           ~2000 *per session* before the rate existed. The fix, if anyone is ever seen doing
 *           it, is a daily cap on outings with no trace - not a smaller number here, which would
 *           only shorten the honest walk under trees this constant was written for.
 */
const UNWITNESSED_OUTING_MAX_SECONDS = 4 * 3600;

/**
 * The ceiling on one outing's recorded seconds, which is a walk's rather than a hold's.
 *
 * `TIME_TARGET_MAX` is an hour, and it is right for the thing it was written for: nobody planks
 * for an hour, and a set that claims to would be a typo or a phone left face-up. Applied to an
 * expedition it silently halved a two-hour ride, and XP is paid on what is recorded, so the
 * longest outings were the worst paid. Nothing else is at risk from a large number here: an
 * expedition converts to zero work units (`db/workUnits.ts`), so muscle volume, boss damage and
 * the village cannot be inflated by it, and the "longest outing" record counts metres. Twelve
 * hours is past any outing a person walks back from, and still short of a forgotten phone.
 */
const OUTING_RESULT_MAX_SECONDS = 12 * 3600;

/**
 * What one set may claim.
 *
 * The database only demands `> 0`, so an absurd value used to flow straight into muscle volume,
 * the village's building levels, the journal's balance card and the personal records — none of
 * which `MAX_SESSION_XP` covers, because that caps XP and nothing else. Clamped here, where the
 * `max(1, ...)` guard the DB constraints already required lives, so every consumer of a result is
 * bounded by construction rather than by each caller remembering.
 */
function clampResultValue(
  resultValue: number,
  type: QuestTargetType,
  style?: ExerciseStyle,
): number {
  if (!Number.isFinite(resultValue)) return 1;

  // Bounded by what the movement is, not only by what it counts: an hour is the ceiling of a
  // hold, and a walk is not a hold. See `OUTING_RESULT_MAX_SECONDS`.
  const ceiling =
    style === NON_REP_STYLE && type === "time"
      ? OUTING_RESULT_MAX_SECONDS
      : targetRangeFor(type).max;
  return Math.min(ceiling, Math.max(1, Math.floor(resultValue)));
}

/**
 * The set just logged, when it is a hold so long it is probably a clock left running and the
 * hero has not said otherwise. The rest screen asks about it; `skipRest` settles it, or
 * `completeExercise` when no rest follows. Outings are timed by their trace and never asked.
 */
export function holdNeedingAnswer(
  state: Pick<SessionState, "results" | "lastSetSkipped" | "longHoldKept">,
): CompletedExerciseInput | null {
  const last = state.results[state.results.length - 1];
  if (!last || state.lastSetSkipped || state.longHoldKept) return null;
  if (last.result.type !== "time" || last.target?.type !== "time") return null;
  if (isOutdoors(last.pricing?.style)) return null;
  // A per-side hold logs the average past its target, so a second side left running for minutes
  // is halved before the check sees it. Asked about the second side itself, rebuilt from the two.
  const held = last.pricing?.perSide
    ? 2 * last.result.value - last.target.value
    : last.result.value;
  return isSuspiciousHold(held, last.target.value) ? last : null;
}

/** What `saveSession` returns, and what the big feast reads back while the session is finished. */
export type SaveResult = {
  sessionId: number;
  xpEarned: number;
  newRecords: NewRecordResult[];
  /**
   * What this session was best at, when it broke nothing. Null whenever `newRecords` is not
   * empty: a night that set a record has already been paid, and a second-best set printed
   * beside a record is the clutter, not the reward.
   */
  standing: SessionStanding | null;
  newRungs: VariationStep[];
  /** Slots that held the cap for three sessions, with the rung above on offer (`db/capOffer`). */
  capOffers: CapOffer[];
  newAchievements: NewAchievementResult[];
  fulfilledOath: OathProgress | null;
  oathBonusXp: number;
  /** Of `xpEarned`, how much came from beating targets rather than meeting them. */
  overshootXp: number;
  /**
   * The ground this session covered and what it was worth, or null when it never left the
   * walls. `effortSeconds` is already decayed by whatever the day had paid for, so the victory
   * screen can show the conversion that actually happened rather than the tariff.
   */
  outing: {
    seconds: number;
    effortSeconds: number;
    locomotion: Locomotion;
    /** False when no GPS timed the ground, so `seconds` is the clock and nothing was seen moving. */
    measured: boolean;
    /** The outing's clock before the daily allowance for unmeasured time capped `seconds`. */
    clockSeconds: number;
    /** On a measured outing, what moved; `seconds` adds the paid silence to it. */
    movingSeconds: number;
    /** Seconds of GPS silence paid as unmeasured time (R-02), already inside `seconds`. */
    gapSeconds: number;
  } | null;
  campaign: {
    adventureId: number;
    runId: number;
    isFinished: boolean;
    nextRunStepId: number | null;
    nextQuestId: number | null;
  } | null;
  levelUp: { oldLevel: number; newLevel: number } | null;
  /** Total XP around the save, so the victory screen can animate the hero's level bar. */
  heroXp: { before: number; after: number };
  tierUp: VillageTierUp | null;
  villageGrowth: VillageGrowth[];
  /**
   * Set when this is the first session after at least a week without one: the days since the last
   * one, and its date (what `comebackGreetedAfter` is keyed on, so a remounted victory screen does
   * not greet twice). Null for a hero who trained this week, for a first session, and when the
   * flame could not be read. The victory screen says a line about the session, never the absence.
   */
  returningAfter: { days: number; since: string } | null;
  /** The days the flame stands at now, when this session lit a flame that was banked; else null. */
  flameRelit: number | null;
  /** True when this session is the one that brought the week's sessions up to the quota. */
  weekKept: boolean;
  /** What this session changed on the crest, read before and after the write; empty when unreadable. */
  crestEvents: CrestEvents;
  /** The crest's reveal when it exists now and this phone has not shown it; null when either read failed. */
  crestReveal: CrestReveal | null;
  /** The legendary animals on the crest this phone has not shown yet; empty when either read failed. */
  crestLegendary: CrestEvents["stageUp"];
  /** The rare coat's card, when the hero has won the coat and this phone has not shown it. */
  rareCoat: RareCoatNews | null;
  /** The newest Age the hero has reached, when this phone has not shown it; null when unreadable too. */
  age: AgeNews | null;
  /** The village's anniversary, when this phone has not shown that year's; null when unreadable too. */
  anniversary: AnniversaryNews | null;
  /** The big feasts this phone has shown; undefined when the key could not be read. */
  bigFeastsShown: string[] | undefined;
};

interface SessionState {
  // Static Data
  quest: Quest | null;
  userLevel: DifficultyCode;
  adventureRunStepId: number | null;

  // Boss Fight Data
  bossFight: BossFight | null;
  lastDamageResult: DamageResult | null;
  /** Set once the hero keeps a suspiciously long hold; cleared by the next logged set. */
  longHoldKept: boolean;
  /**
   * How long the first side of a per-side hold lasted, when the hero cut it short with "Next
   * side" (`nextSide`). Null while it runs its course; every new set clears it (`setTimer`).
   */
  firstSideSeconds: number | null;
  /**
   * Hits landed this session, not yet in the database.
   *
   * Damage used to be written the instant an exercise was completed, which made the boss's HP
   * a fact before the session that caused it existed. Two things fell out of that: replaying a
   * round re-applied damage the hero had already dealt, and quitting before the victory screen
   * kept the damage with no session to account for it — a boss could be worn down by starting
   * and abandoning sessions. Hits are accumulated here and persisted once, in `saveSession`,
   * where they can also be tagged with the session that earned them.
   */
  pendingDamage: PendingHit[];
  /**
   * The boss's HP when this session began. A boss is a campaign-length pool — seeded so it falls
   * on the campaign's last step — so a single session takes off ~1/steps of it, and a bar drawn
   * against `totalHp` alone looks untouched for the whole workout. This is what the arena
   * measures today's damage against.
   */
  bossStartHp: number | null;
  /**
   * Whether *this* save felled the boss with the final blow — the campaign ended and whatever HP
   * survived the last step fell with it — rather than the pacing draining it to zero. The victory
   * screen narrates the difference: "defeated at 300 HP" is the design, and it should read as the
   * killing stroke it is, not as a bug.
   */
  felledByFinalBlow: boolean;

  // Dynamic State
  status: SessionStatus;
  prePauseStatus: SessionStatus | null;
  /**
   * The warm-up this quest gets, built once at `startSession` from what it is about to load
   * (`buildWarmup`). Held in state rather than recomputed per render so the sequence cannot
   * change under the hero mid-warm-up.
   */
  warmupSequence: WarmupStep[];
  /** Index into `warmupSequence` while `status === "warmup"`. */
  warmupIndex: number;
  /**
   * Whether the warm-up is showing `warmupIndex` before its clock runs, rather than running it.
   *
   * Every movement is a wait, then the movement: the name, the picture and the whole description
   * come first, and the thirty seconds only start once they have been on screen. A sub-state of
   * `warmup` rather than a status of its own, because nothing outside the warm-up screen needs to
   * tell the two apart: the timer, the pause and the recovery all treat them the same way.
   */
  warmupPrep: boolean;
  /**
   * The hero's session count when this one started, which is what an `"auto"` transition is
   * long or short by (`transitionSeconds`). Held, not re-read, so a warm-up cannot change its
   * gaps halfway, and in the snapshot so a recovered one keeps them.
   */
  warmupSessionsBefore: number;
  currentRoundIndex: number; // 0-based
  currentExerciseIndex: number; // 0-based

  // Timing
  startTime: number | null; // Date.now() when session started
  /**
   * `Date.now()` when the session became "finished", null until then. The clock stops there: the
   * victory screen and the journal both read this instant, where each used to read its own
   * `Date.now()`, and under two minutes the save waits for the answer to "that was short", so the
   * journal counted the seconds spent reading a question.
   */
  endTime: number | null;
  totalPausedTime: number; // Accumulator for pause duration
  lastPauseTimestamp: number | null; // Date.now() when pause started
  /**
   * Rest actually taken between sets, in seconds — banked when the rest screen is left.
   *
   * XP is paid for effort, and the ceiling that bounds a session's claimed effort is the window
   * in which effort could have happened. Rest is not that window: leaving it in would let a hero
   * camp the rest screen to inflate the very ceiling fabricated results then fill, which is the
   * original bug wearing a different hat.
   *
   * Measured, never prescribed. Subtracting the configured rest instead would push a hero who
   * skips their rests below their own effort and floor them for training harder.
   */
  restTakenSeconds: number;
  /**
   * Rests between exercises the hero left well before the quest's own number: what makes the
   * victory screen offer the rest setting (`src/restOffer.ts`). In memory only: a session resumed
   * after a kill counts again from zero, and at worst the offer waits for another night.
   */
  restsCutShort: number;

  // Active Timer (for Time-based exercises or Rest)
  timerStartTimestamp: number | null; // Date.now() when current timer started
  timerDuration: number; // Target duration in seconds

  // Results Accumulator
  results: CompletedExerciseInput[];
  /**
   * Whether the set just left behind was skipped rather than logged.
   *
   * A skipped set writes no row, so `results[results.length - 1]` is a set from an earlier round —
   * and the rest screen's "adjust the last one" stepper edits exactly that. Without this flag it
   * would silently correct a set the hero is not looking at.
   */
  lastSetSkipped: boolean;

  /**
   * The row `saveSession` created, once it has. Held so a retry after a partial failure
   * resumes that session instead of banking a second one.
   */
  /**
   * The name this session has from its first second, before anything is written.
   *
   * `createCompletedSession` used to mint it at save time, which is fine until something has to
   * refer to a session that has not ended: an expedition writes a GPS point every second, and
   * `gps_points.sessionId` is this. In `SavedSessionState` too, so a resumed session keeps the
   * name its points were filed under — the Pick makes forgetting that a compile error.
   */
  sessionUuid: string | null;
  /**
   * The distance the hero set out to cover, when they chose one on the quest screen.
   *
   * In state, and in `SavedSessionState`, for one reason: a session resumed after the OS killed
   * the app restarts its tracking, and a goal held only in `startSession`'s arguments would have
   * come back as "whatever the slots add up to" — a walk that buzzes at the wrong distance, or
   * never.
   *
   * It holds the goal itself rather than the metres it might be built from, and that is the whole
   * of "free outing": `null` here *is* a hero who set out without a number, an answer the type
   * carries everywhere it goes. Written first as a metre count beside a `free` boolean, which was
   * two notions and a function to reconcile them for one idea, in the one store whose state has
   * to survive being rebuilt from disk.
   */
  goal: OutingGoal | null;
  /**
   * Whether this outing is measured by GPS. False when the hero chose to go out without it: no
   * permission was asked, nothing is tracked, and the outing is timed by the clock alone.
   *
   * In state, and in `SavedSessionState`, so a session resumed after the OS killed the app keeps
   * the choice it began with and not the preference the hero may have flipped since (it would ask
   * a permission nobody wanted, or leave a tracked outing untracked). True for every workout.
   */
  gps: boolean;
  savedSessionId: number | null;
  /**
   * The crest as the FIRST pass of `saveSession` read it, before the row existed. A retry finds
   * the row already written, so a fresh read would already hold this session and the second
   * animal's and the stage's cards would be lost. Wrapped so "not read yet" (null) differs from
   * "read, no crest" (null inside) and "unreadable" (undefined inside). Not persisted, like
   * `savedSessionId`.
   */
  crestSeenBefore: { crest: Crest | null | undefined } | null;
  /**
   * The flame as the FIRST pass of `saveSession` read it, before the row existed, for the same
   * reason as `crestSeenBefore`: a retry would read a day that already holds this session and
   * find the hero never away. Wrapped like `crestSeenBefore`: `seen` is null when the first read
   * failed (reported), and stays unknown on a retry, so the welcome is simply not said. Inside,
   * `lastWorkoutDate` is null for a first session. Not persisted.
   */
  streakSeenBefore: { seen: FlameBefore | null } | null;
  /**
   * What the last `saveSession` returned, for the screens that open over the victory screen (the
   * big feast reads its facts here, never from a link). Cleared with the session.
   */
  savedResult: SaveResult | null;
  /**
   * Whether this session already paid the Triumph bonus.
   *
   * Not derivable from the boss: by the time the bonus is paid the pool is already empty in the
   * database, so a retry re-reading the fight sees exactly what the first pass saw and pays again.
   * The only fact that distinguishes them is this one, and it lives beside `savedSessionId`
   * because it answers the same question about a different write.
   */
  triumphBonusPaid: boolean;
  /** "I'm stopping, it hurts" (`stopForPain`). In memory until the save: a finished session has no snapshot. */
  stopReason: StopReason | null;

  // Actions
  startSession: (
    quest: Quest,
    userLevel: DifficultyCode,
    options?: {
      adventureRunStepId?: number | null;
      adventureId?: number | null;
      /**
       * What the hero set out to do, or `null` for a walk with no number on it.
       *
       * Derived by the caller, not here: the prepared door reads the config it has just let the
       * hero edit (`outingGoal(quest, config.distanceM)`), and the quick door passes `null`
       * because that is the whole of what it means. Absent means `null` too, which is right for
       * every workout indoors and is the one thing to remember when a third door is written.
       */
      goal?: OutingGoal | null;
      /** False to go out without GPS (`outing_gps`, the door reads the hero's last choice). */
      gps?: boolean;
    },
  ) => Promise<void>;
  /** From a movement's wait to the movement: GO, or the wait's clock running out. */
  startWarmupMove: () => void;
  nextWarmupStep: () => void;
  previousWarmupStep: () => void;
  dropWarmupSteps: (names: ReadonlySet<string>) => void;
  skipWarmup: () => void;
  finishCountdown: () => void;
  pauseSession: () => void;
  resumeSession: () => void;
  restartRound: () => void;
  quitSession: () => void;

  // Progression
  /**
   * `sidesWorked`: a per-side hold stopped before its second side is paid for one side
   * (`perSideSet`). Omitted, a per-side set is paid for both: a counted one has no clock to tell.
   */
  completeExercise: (resultValue: number, sidesWorked?: 1 | 2) => void;
  /**
   * Ends an outing from outside any view. See the implementation for why it exists.
   * `lastedSeconds`: the length the hero gives an outing without GPS; only a shorter one is taken.
   */
  completeOuting: (lastedSeconds?: number) => void;
  skipExercise: () => void;
  /** Ends the session here, on the hero's word, with the sets done so far (`0083`). */
  stopForPain: () => void;
  swapCurrentExercise: (exercise: Exercise) => void;
  /** "Too easy?": the slot at `index` moves up to its rung above (`QuestExercise.climb`). */
  climbSlot: (index: number) => void;
  updateLastResult: (resultValue: number) => void;
  skipRest: () => void;
  /** The hero answered "keep it" to the rest screen's question about a very long hold. */
  keepLongHold: () => void;
  /**
   * The first side of a per-side hold is over before its target: remember how long it lasted and
   * go straight to the switch, as if its clock had run out.
   */
  nextSide: () => void;
  /** "+10s" on the first side of a per-side hold: both sides get longer (`src/perSide.ts`). */
  extendSide: () => void;
  addRestTime: (seconds: number) => void;

  // DB
  saveSession: (feedback?: FeedbackCode | null) => Promise<SaveResult>;
}

/** The crest as the journal reads it now, or undefined when it cannot be read (reported, never thrown). */
async function readCrest() {
  try {
    return await getCrest();
  } catch (error) {
    reportError("session.crest", error);
    return undefined;
  }
}

/**
 * A rise the session earns is played by the map from the claimed key: the drawn level is held back to it. A building
 * built before the key knew it has no entry, so it would jump to its new level unplayed. Claim every such building at
 * its level BEFORE the session, so its rise is left to play.
 * A claim never goes down (claimStage keeps the max): a wrong write here is permanent, so this writes only what the
 * key lacks, at a level read before the session row exists, and nothing at all on an empty key (a first visit keeps
 * its full seeding by `amorce`, which stays as the net). A failure is reported and never fails the save.
 */
async function claimLostRises(before: readonly VillageBuilding[], savedSessionId: number | null) {
  // First pass only: past the row, `before` already holds this session.
  if (savedSessionId !== null) return;
  try {
    const claimed = await getClaimedStages();
    if (Object.keys(claimed).length === 0) return;
    const missing = before.filter((b) => b.level > 0 && claimed[b.code] === undefined);
    if (missing.length > 0) await claimStage(missing);
  } catch (error) {
    reportError("session.claimLostRises", error);
  }
}

/**
 * The codes this session took from 0 to 1 are kept for the map's arrival (PR3). Only a built-by-this-session
 * building is a signal: one built and never claimed is not. Reported, never fatal: a missed arrival loses nothing else.
 */
async function markFirstBuilds(
  before: readonly VillageBuilding[],
  after: readonly VillageBuilding[],
) {
  const built = after.filter(
    (a) => a.level > 0 && before.find((b) => b.code === a.code)?.level === 0,
  );
  if (built.length === 0) return;
  try {
    await markNewBuilt(built.map((b) => b.code));
  } catch (error) {
    reportError("session.markNewBuilt", error);
  }
}

/** The crest before this save: read on the first pass, then kept for every retry. */
async function crestSeenOnFirstPass(): Promise<Crest | null | undefined> {
  const kept = useSessionStore.getState().crestSeenBefore;
  if (kept) return kept.crest;
  const crest = await readCrest();
  useSessionStore.setState({ crestSeenBefore: { crest } });
  return crest;
}

/** After this many days without a session, the first one back is welcomed on its victory screen. */
const RETURN_AFTER_DAYS = 7;

type FlameBefore = {
  lastWorkoutDate: string | null;
  dormant: number;
  quota: number;
  /** Sessions in the current calendar week, the week the lore says is kept once; null if unread. */
  weekCount: number | null;
  /** Start of that week (ms), fixed on the first pass so before and after count the same week. */
  weekSince: number | null;
};

/** Where this calendar week starts: the oath's weeks when one is sworn, else the app's own. */
async function weekStartNow(): Promise<number> {
  const language = resolveAppLanguage(await preferences.getLanguage());
  const oath = await getOath();
  const weekStartsOn = oath ? oathWeekStart(oath, language) : getWeekStart(language);
  return startOfWeek(new Date(), { weekStartsOn }).getTime();
}

/** Sessions since `since`; null when unreadable, which is not the same as none. */
async function sessionsSince(since: number): Promise<number | null> {
  try {
    return await countSessionsSince(new Date(since));
  } catch (error) {
    reportError("session.weekCount", error);
    return null;
  }
}

/** The count in the week fixed on the first pass; null when that pass could not fix one. */
async function weekCountAfter(before: FlameBefore | null): Promise<number | null> {
  return before?.weekSince == null ? null : await sessionsSince(before.weekSince);
}

/** The week's start and the count in it, read together. Both null when unreadable. */
async function weekReading(): Promise<Pick<FlameBefore, "weekCount" | "weekSince">> {
  try {
    const weekSince = await weekStartNow();
    return { weekSince, weekCount: await sessionsSince(weekSince) };
  } catch (error) {
    reportError("session.weekStart", error);
    return { weekSince: null, weekCount: null };
  }
}

/** The flame before this save: read on the first pass, then kept for every retry. */
async function streakSeenOnFirstPass(): Promise<FlameBefore | null> {
  const kept = useSessionStore.getState().streakSeenBefore;
  if (kept) return kept.seen;
  let seen: FlameBefore | null = null;
  try {
    const { lastWorkoutDate, dormant, quota } = await getStreakInfo();
    seen = { lastWorkoutDate, dormant, quota, ...(await weekReading()) };
  } catch (error) {
    reportError("session.streakBefore", error);
  }
  useSessionStore.setState({ streakSeenBefore: { seen } });
  return seen;
}

/** What this save did to the flame, from the reading before it and the recount after. */
function flameFacts(
  before: FlameBefore | null,
  after: StreakInfo,
  weekCountAfter: number | null,
): Pick<SaveResult, "returningAfter" | "flameRelit" | "weekKept"> {
  if (!before) return { returningAfter: null, flameRelit: null, weekKept: false };
  const days = before.lastWorkoutDate
    ? differenceInCalendarDays(new Date(), parseISO(before.lastWorkoutDate))
    : 0;
  return {
    returningAfter:
      before.lastWorkoutDate && days >= RETURN_AFTER_DAYS
        ? { days, since: before.lastWorkoutDate }
        : null,
    // The chip says "banked" below level 1, so the line waits for a flame that is lit.
    flameRelit: before.dormant > 0 && getFlameLevel(after.current) >= 1 ? after.current : null,
    weekKept:
      before.weekCount !== null &&
      weekCountAfter !== null &&
      before.quota > 0 &&
      before.weekCount < before.quota &&
      weekCountAfter >= before.quota,
  };
}

async function readBigFeastsShown() {
  try {
    return await preferences.getBigFeastsShown();
  } catch (error) {
    reportError("session.bigFeastsShown", error);
    return undefined;
  }
}

/** The Age and the anniversary, read once the session is saved; unreadable, the village stays quiet. */
async function villageNewsOrNone(shown: string[] | undefined, firstAnimal: Animal | null) {
  // Unread, what is already shown is unknown: a replay would announce a feast a second time.
  if (shown === undefined) return { age: null, anniversary: null };
  try {
    return await readVillageNews(shown, new Date(), firstAnimal);
  } catch (error) {
    reportError("session.villageNews", error);
    return { age: null, anniversary: null };
  }
}

const diffCrest = (before: Crest | null | undefined, after: Crest | null | undefined) =>
  before === undefined || after === undefined ? NO_CREST_EVENTS : crestEvents(before, after);

/**
 * The crash-recovery snapshot: every piece of session state that has to survive the app dying,
 * and nothing else.
 *
 * Derived from `SessionState` rather than written out a second time, because it was written out
 * a second time and the two copies drifted — the writer forgot `warmupIndex`, the reader's type
 * demanded it, and neither ever carried `warmupSequence`, which left a recovered warm-up
 * rendering an empty screen. Adding a field to `SessionState` and persisting it is now one list:
 * name it here and both sides fail to compile until they agree.
 */
export type SavedSessionState = Pick<
  SessionState,
  | "quest"
  | "userLevel"
  | "adventureRunStepId"
  | "bossFight"
  | "bossStartHp"
  | "pendingDamage"
  | "lastDamageResult"
  | "status"
  | "prePauseStatus"
  | "warmupSequence"
  | "warmupIndex"
  | "warmupPrep"
  | "warmupSessionsBefore"
  | "currentRoundIndex"
  | "currentExerciseIndex"
  | "startTime"
  | "endTime"
  | "totalPausedTime"
  | "restTakenSeconds"
  | "timerStartTimestamp"
  | "timerDuration"
  | "results"
  | "lastSetSkipped"
  | "longHoldKept"
  | "firstSideSeconds"
  | "sessionUuid"
  | "goal"
  | "gps"
> & { savedAt: number };

/**
 * Where a session goes once a set is behind it: finished, resting, or straight into the next
 * movement.
 *
 * Shared by `completeExercise` and `skipExercise`, which differ only in whether the set left a
 * result behind. The advance itself is identical, and two copies of it would drift — the rest
 * choice alone carries the `??` that separates "no rest screen between rounds" from "fall back to
 * restSeconds".
 */
/**
 * The rest behind the last set shows no clock (nothing comes after it), but keeps one: a hero who
 * walks away still reaches the summary, which is what saves the session, instead of resting until
 * the recovery snapshot expires. Long enough to correct a count and read the screen. Its seconds
 * leave the session's duration like a pause (`skipRest`).
 */
export const FINAL_REST_SECONDS = 300;

/** How much of a rest has to be left for leaving it to count as cutting it short. */
const REST_CUT_SHORT_SECONDS = 5;

function advanceAfterSet(
  quest: Quest,
  currentRoundIndex: number,
  currentExerciseIndex: number,
  results: CompletedExerciseInput[],
  correctable = false,
): Partial<SessionState> {
  const isLastExerciseInRound = currentExerciseIndex === quest.exercises.length - 1;
  const isLastRound = currentRoundIndex === quest.rounds - 1;

  if (isLastExerciseInRound && isLastRound) {
    // The last set gets the rest screen every other set gets, because that screen is where a
    // count gets corrected: a hero who tapped Done on the last squat went straight to a summary
    // that had already saved the number. The index points past the last movement, which is what
    // tells `RestView` and `skipRest` that nothing comes next. Same `restSeconds > 0` rule as
    // any rest, so a quest built without rests still ends on its last tap.
    if (correctable && quest.restSeconds > 0) {
      return {
        status: "resting",
        results,
        currentExerciseIndex: quest.exercises.length,
        timerStartTimestamp: Date.now(),
        timerDuration: FINAL_REST_SECONDS,
        firstSideSeconds: null,
      };
    }
    return {
      status: "finished",
      endTime: Date.now(),
      results,
      timerStartTimestamp: null,
      timerDuration: 0,
      firstSideSeconds: null,
    };
  }

  const nextRound = isLastExerciseInRound ? currentRoundIndex + 1 : currentRoundIndex;
  const nextExercise = isLastExerciseInRound ? 0 : currentExerciseIndex + 1;

  // The last exercise of a round means the round is over — the last-round case already returned
  // as "finished" above — so the longer round rest applies. `??`, not `||`: a round rest of 0
  // means "no rest screen between rounds", not "fall back to restSeconds".
  const restSeconds = isLastExerciseInRound
    ? (quest.roundRestSeconds ?? quest.restSeconds)
    : quest.restSeconds;

  // The indices point at the *next* movement either way, so the rest screen can say what is
  // coming up.
  if (restSeconds > 0) {
    return {
      status: "resting",
      results,
      currentRoundIndex: nextRound,
      currentExerciseIndex: nextExercise,
      timerStartTimestamp: Date.now(),
      timerDuration: restSeconds,
      // The set it belonged to is over: a rest, or a recovery snapshot of one, carries no side.
      firstSideSeconds: null,
    };
  }

  return {
    status: "running",
    results,
    currentRoundIndex: nextRound,
    currentExerciseIndex: nextExercise,
    ...setTimer(quest.exercises[nextExercise]),
  };
}

/**
 * The clock a set starts with: a hold counts its target down, a counted set runs no clock.
 *
 * A per-side hold (`0068`) runs the target twice, once for each side, with a short switch between
 * them (`src/perSide.ts`). Every door into a set goes through here, so no door can start a side plank on half
 * its time.
 */
function setTimer(slot: { target: Target; exercise: Pick<Exercise, "perSide"> } | undefined) {
  if (slot?.target.type !== "time") {
    return { timerStartTimestamp: null, timerDuration: 0, firstSideSeconds: null };
  }
  return {
    firstSideSeconds: null,
    timerStartTimestamp: Date.now(),
    timerDuration: slot.exercise.perSide
      ? perSideClockSeconds(slot.target.value)
      : slot.target.value,
  };
}

/** The per-side hold whose first side is being held now, or null: what its two buttons act on. */
function firstSideRunning(
  state: Pick<
    SessionState,
    | "quest"
    | "currentExerciseIndex"
    | "status"
    | "timerStartTimestamp"
    | "timerDuration"
    | "firstSideSeconds"
  >,
): { side: number; held: number; target: number } | null {
  const slot = state.quest?.exercises[state.currentExerciseIndex];
  if (state.status !== "running" || state.timerStartTimestamp === null) return null;
  if (!slot?.exercise.perSide || slot.target.type !== "time") return null;

  const side = sideLength(state.timerDuration, state.firstSideSeconds);
  const held = Math.floor((Date.now() - state.timerStartTimestamp) / 1000);
  // Past it, the switch is already here.
  return held < side ? { side, held, target: slot.target.value } : null;
}

/**
 * The session's results paired back with the movements that produced them.
 *
 * `sortOrder` is the slot index `completeExercise` recorded, so the join is exact even when a
 * quest repeats an exercise or a config swapped one out. A result whose slot has vanished is
 * dropped rather than guessed at — it cannot be priced without knowing what was asked.
 */
/**
 * What the reducer credited for this run, or null when the quest never left the walls.
 *
 * Read before `end()`, and read here rather than inline so `saveSession` keeps one shape for
 * both kinds of session. Two numbers come out of it and neither is a sum over `gps_points`:
 *
 * - `leaguesM` is what the road is paid in. The raw sum counts drift while the hero stood still
 *   and counts the length of a teleport the reducer broke the line at, so the village would grow
 *   by a number the recap never drew. See `db/gps.ts`.
 * - `movingSeconds` is what XP is paid in, and it is a witness a windowsill cannot fake: the
 *   auto-pause stops crediting the moment displacement does, so an outing can be paid for the
 *   time it actually took where a hold has to be clamped to its prescription.
 * - `elapsedSeconds` is how long the outing lasted, tap on start to last fix. The session's own clock
 *   cannot answer that for a walk the OS killed: recovery banks the downtime as pause, so the
 *   clock reads the ten minutes since the hero pressed resume while the trace reads the whole
 *   hour. Both halves of `sessionClock` read the trace now. See `src/gps/track.ts`.
 */
function measureGround(
  quest: Quest | null,
  startTime: number | null,
  endTime: number | null,
): Ground {
  if (!isExpedition(quest)) return NO_GROUND;

  // Null from `credited` means the run had no witness at all - no fix ever locked - so the app
  // has no opinion and the clock decides, exactly as it does for a workout. See `src/gps/track`.
  return (
    credited(useExpeditionStore.getState().track, startTime, endTime ?? Date.now()) ?? NO_GROUND
  );
}

const NO_GROUND: Ground = {
  leaguesM: null,
  movingSeconds: null,
  gapSeconds: null,
  elapsedSeconds: null,
  ascentM: null,
};

/** Null in every field when the quest never left the walls, or when no fix ever locked. */
type Ground = {
  leaguesM: number | null;
  movingSeconds: number | null;
  /** Raw seconds of GPS silence over 30 s (R-02); bounded by `payableGapSeconds`. */
  gapSeconds: number | null;
  elapsedSeconds: number | null;
  ascentM: number | null;
};

/**
 * How long this session may claim to have lasted, and how much of that could have been effort.
 *
 * Nothing pauses when the app goes to the background — there is no `AppState` listener in this
 * project — so a session left open overnight measures nine hours, takes the "longest session"
 * record and unlocks both long-session achievements. XP no longer reads the clock as a source,
 * but `checkForNewRecords` and `checkForNewAchievements` still do. Both numbers are therefore
 * bounded, and by different things:
 *
 * A workout is bounded by its own prescription — twice its estimate — and pays for the window
 * left once the rest it actually took comes out. Rest *taken*, not rest prescribed: subtracting
 * the prescription would floor an honest hero who skips their rests. Camping the rest screen
 * would otherwise raise the very ceiling that fabricated results then fill.
 *
 * An outing is bounded by its own witness instead. Twice the estimate is thirty minutes for a
 * default expedition, so a real hour on the road was filed as half of one and the hero's longest
 * walk could never reach their own journal. Its effort ceiling is moving seconds alone, so a run
 * left open on a bus keeps accruing neither.
 *
 * And an outing is *measured* by its witness too, both halves from the same reading: **a walk
 * lasted what its trace says it lasted**, tap on start to last fix, capped by the moving time plus the
 * stops that moving time is allowed to hide. The session's clock is not consulted, because it
 * cannot answer for a walk the OS killed: `useSessionRecovery` banks the whole downtime as pause,
 * so a walk killed at 45 minutes and resumed for 10 measured ten minutes on the clock and 55 on
 * the trace — "Total 10:00" printed above "Moving 45:xx" on the victory screen, ten minutes
 * written to the journal for 5 km, and the effort ceiling reading the other half. One definition,
 * read twice.
 *
 * The two questions take two predicates, and that is the whole point of `isOutingSession` being
 * imported here. *Measuring* asks the generous one (`isExpedition`): a home-made "Walk 5 min +
 * push-ups" has outdoors in it, so its ground is measured. *Bounding the effort* asks the strict
 * one: five minutes of moving time is a ceiling the push-ups never agreed to, and it took ~70 %
 * of that quest's XP away with nothing on screen to explain it. A mixed quest keeps the clock
 * the walk gives it and the workout's own ceiling.
 *
 * ponytail: a real workout that genuinely runs past twice its estimate loses the surplus from its
 *           journal entry only; if anyone ever reports that, the fix is an AppState listener that
 *           banks background time as pause, not a bigger multiplier.
 */
function sessionClock({
  quest,
  ground,
  measuredSeconds,
  restTakenSeconds,
}: {
  quest: Quest;
  ground: Ground;
  measuredSeconds: number;
  restTakenSeconds: number;
}): { durationSeconds: number; effortCeilingSeconds: number } {
  const moving = ground.movingSeconds;
  const onTheRoad = ground.elapsedSeconds;
  const gaps = payableGapSeconds(quest, ground, measuredSeconds);
  const durationSeconds =
    moving !== null && onTheRoad !== null
      ? // The trace ends at its last fix; a walk finished inside the building lasted past it by
        // the silence it was paid for, which the clock has already bounded (R-02).
        Math.min(
          Math.max(onTheRoad, moving + gaps),
          moving + gaps + OUTING_STOPPAGE_ALLOWANCE_SECONDS,
        )
      : isOutingSession(quest)
        ? // No fix ever locked. A quest is bounded by twice its own estimate, which for an outing
          // is a suggestion nobody chose: it turned a 45-minute walk against a 15-minute slot into
          // half an hour. A walk with no witness keeps its clock, bounded by the forgotten phone.
          Math.min(measuredSeconds, UNWITNESSED_OUTING_MAX_SECONDS)
        : Math.min(measuredSeconds, estimateQuestSeconds(quest) * 2);

  if (moving !== null && isOutingSession(quest)) {
    return { durationSeconds, effortCeilingSeconds: moving };
  }

  const awakeSeconds = Math.max(0, measuredSeconds - restTakenSeconds);
  return {
    durationSeconds,
    // Rest comes out of the clock, never out of `durationSeconds`: that one is already cut at twice
    // the estimate, and taking the rest from it paid 10 XP for a whole session with long rests.
    effortCeilingSeconds: isOutingSession(quest)
      ? Math.min(awakeSeconds, durationSeconds)
      : Math.min(awakeSeconds, estimateQuestSeconds(quest) * 2),
  };
}

/** The seconds on the session's clock, pauses out: up to now, or to the end once it has one. */
function clockSeconds(startTime: number, endTime: number | null, totalPausedTime: number): number {
  return Math.floor(((endTime ?? Date.now()) - startTime - totalPausedTime) / 1000);
}

/**
 * What the journal is about to record for the session in progress.
 *
 * Exported so the victory screen shows the duration that gets written rather than the raw clock:
 * a walk of 12 moving minutes with 40 minutes of stops said 52 min on the victory screen and
 * 32 min in the journal, for the same session, on two consecutive screens. One rule, two readers.
 */
export function recordedDurationSeconds(): number {
  const { quest, startTime, endTime, totalPausedTime, restTakenSeconds } =
    useSessionStore.getState();
  if (!quest || !startTime) return 0;

  return sessionClock({
    quest,
    ground: measureGround(quest, startTime, endTime),
    measuredSeconds: clockSeconds(startTime, endTime, totalPausedTime),
    restTakenSeconds,
  }).durationSeconds;
}

/**
 * A logged set, priced by the movement it was done on rather than the one the slot now holds.
 *
 * `r.pricing` before `slot.exercise`, for the same reason `r.target` comes before `slot.target`:
 * a slot can change mid-session, and a set is priced by what it was. Without this, swapping to a
 * `hard` movement on the last round re-prices every set already logged.
 */
function pricedSets(
  quest: Quest,
  results: CompletedExerciseInput[],
): { exercise: XpSet["exercise"]; target: Target; result: Target }[] {
  return results.flatMap((r) => {
    const slot = quest.exercises[r.sortOrder];
    if (!slot) return [];

    // Priced against what the app prescribed (`0070`): a stepper raised to 100 does not lift the
    // overshoot allowance, and one lowered to 5 does not shrink the pay for twelve honest reps.
    const target = r.target ?? slot.target;
    return [
      {
        exercise: r.pricing ?? slot.exercise,
        target: r.prescribed === undefined ? target : { ...target, value: r.prescribed },
        result: r.result,
      },
    ];
  });
}

/** The sets XP prices one at a time. Ground is not among them — see `outingLegSeconds`. */
function toXpSets(quest: Quest, results: CompletedExerciseInput[]): XpSet[] {
  return pricedSets(quest, results).filter((set) => set.exercise.style !== NON_REP_STYLE);
}

/**
 * The GPS silence this session may be paid for, before the day's cap (R-02).
 *
 * A pure outing only: a mixed quest's push-ups done indoors are a gap too, and they are already
 * paid as sets. Bounded by the session's own clock less what moved, which leaves out a manual
 * pause, the downtime of a walk the OS killed and a clock that jumped forward: none of them is on
 * the clock, so none of them is paid, exactly as for a walk with the GPS off.
 */
function payableGapSeconds(quest: Quest, ground: Ground, measuredSeconds: number): number {
  if (!isOutingSession(quest) || ground.movingSeconds === null || !ground.gapSeconds) return 0;
  return Math.min(ground.gapSeconds, Math.max(0, measuredSeconds - ground.movingSeconds));
}

/**
 * How many seconds of ground this session may claim: what its outdoor slots recorded, bounded by
 * what moved.
 *
 * One number for the whole session, not one per slot. Per slot, a quest with six outdoor slots
 * or six rounds priced each leg against a fresh day and paid 1800 for six hours worth 750 — the
 * editor allows both shapes, so it was reachable without writing a line of code.
 *
 * The trace is the answer, not a bound on one. A recorded outdoor result is the *view's*
 * stopwatch (`ActiveExerciseView` records elapsed seconds), which counts a bus and a bench;
 * `movingSeconds` is the reducer's, which counts neither. So when there is a witness the witness
 * is what is paid, and the hero's slots are not consulted at all.
 */
function outingLegSeconds(
  quest: Quest,
  results: CompletedExerciseInput[],
  movingSeconds: number | null,
  effortCeilingSeconds: number,
): number {
  if (movingSeconds !== null) return Math.max(0, movingSeconds);

  // No fix ever locked, so there is no witness and what the hero's slots recorded is what there
  // is — a declaration, like a rep count, bounded by a clock `sessionClock` has already capped at
  // four hours. It is paid at a quarter of a minute of effort, which is what the declaration is
  // worth without anything to check it against.
  const declared = pricedSets(quest, results)
    .filter((set) => set.exercise.style === NON_REP_STYLE)
    .reduce((sum, set) => sum + Math.max(0, set.result.value), 0);

  return Math.min(declared, Math.max(0, effortCeilingSeconds));
}

/**
 * Everything the ledger needs to know about this session's ground: what it covered, what it was
 * asked to cover, and what the day had already paid for.
 *
 * Assembled here rather than inline in `saveSession` because it is three questions with one
 * answer between them, and because `saveSession` is already at the complexity ceiling.
 */
async function outingLedger(
  quest: Quest,
  results: CompletedExerciseInput[],
  ground: Ground,
  effortCeilingSeconds: number,
  measuredSeconds: number,
  savedSessionId: number | null,
): Promise<{
  outing: OutingLeg | null;
  atTarget: OutingLeg | null;
  prior: number;
  /** Seconds of GPS silence this session was paid, under the day's cap (R-02); null for none. */
  untracedSeconds: number | null;
  /** The same leg with what it was actually worth, for the victory screen's conversion line. */
  priced:
    | (OutingLeg & {
        effortSeconds: number;
        measured: boolean;
        clockSeconds: number;
        /** What moved, apart from the paid silence `seconds` also holds. */
        movingSeconds: number;
        gapSeconds: number;
      })
    | null;
}> {
  const locomotion = pricedLocomotion(quest);
  if (locomotion === null) {
    return { outing: null, atTarget: null, prior: 0, untracedSeconds: null, priced: null };
  }

  const outing: OutingLeg = {
    seconds: outingLegSeconds(quest, results, ground.movingSeconds, effortCeilingSeconds),
    locomotion,
  };
  // Excludes this session: a retry finds the row the first attempt wrote, and would otherwise
  // read it as its own predecessor and pay the second band for the first band's work.
  const prior = await outingSecondsToday(savedSessionId);
  const clockSeconds = outing.seconds;
  // Time nothing witnessed (no GPS, or no fix ever locked) is paid up to two hours a day. Going
  // out without GPS is a button now; a timer left running on a table must not pay four hours.
  // The silences of a GPS outing (R-02) are the same time and share the same two hours: keeping
  // the GPS on must never pay less than switching it off.
  const movingSeconds = outing.seconds;
  const gap = payableGapSeconds(quest, ground, measuredSeconds);
  let paidGapSeconds = 0;
  if (ground.movingSeconds === null || gap > 0) {
    const room = Math.max(
      0,
      UNTRACED_PAID_SECONDS_PER_DAY - (await untracedSecondsToday(savedSessionId)),
    );
    if (ground.movingSeconds === null) outing.seconds = Math.min(outing.seconds, room);
    else {
      paidGapSeconds = Math.min(gap, room);
      outing.seconds += paidGapSeconds;
    }
  }

  return {
    outing,
    atTarget: { seconds: outingGoalSeconds(quest), locomotion },
    prior,
    untracedSeconds: paidGapSeconds > 0 ? paidGapSeconds : null,
    priced: {
      ...outing,
      effortSeconds: Math.round(outingEffortSeconds(outing, prior)),
      measured: ground.movingSeconds !== null,
      clockSeconds,
      movingSeconds,
      gapSeconds: paidGapSeconds,
    },
  };
}

/**
 * What the outing was *asked* for — the suggested duration, summed over the outdoor slots.
 *
 * The victory screen's "for beating your targets" line is the difference between what the
 * session paid and what it would have paid at its targets, and on an outing the target is a
 * suggestion the session screen shows no countdown for. Quoting the recorded ground on both
 * sides would make that difference zero and hide the one number the line exists to show.
 */
function outingGoalSeconds(quest: Quest): number {
  return quest.exercises
    .filter((slot) => slot.exercise.style === NON_REP_STYLE && slot.target.type === "time")
    .reduce((sum, slot) => sum + Math.max(0, slot.target.value), 0);
}

/**
 * The row for this save, created once however many times `saveSession` runs.
 *
 * `saveSession` is a dozen awaits long and is not one transaction, so a failure halfway through
 * leaves the session row written and the rest undone — and the victory screen offers a retry
 * button for exactly that case. Reusing the row the first attempt created is what stops the retry
 * banking the workout twice. Everything after it either recomputes from database state (streak,
 * records, achievements) or is a documented no-op once done (the oath bonus), so a second pass
 * settles rather than double-counting.
 *
 * ponytail: idempotent, not atomic. A partial save still leaves progression half-applied until
 *           the retry lands. Threading one transaction through ten db modules is the real fix,
 *           and a much larger one — do it if a half-saved session is ever seen in the wild.
 */
async function ensureSessionRow(
  input: Parameters<typeof createCompletedSession>[0],
): Promise<number> {
  const existing = useSessionStore.getState().savedSessionId;
  if (existing !== null) return existing;

  const sessionId = await createCompletedSession(input);
  useSessionStore.setState({ savedSessionId: sessionId });
  return sessionId;
}

/**
 * Write the hits a session banked, then drop them.
 *
 * Clearing is the point: the victory screen retries `saveSession` on failure, and hits that
 * survived a retry would land on the boss twice. But clear only what was actually written — a
 * throw already keeps them for the retry, and `persistSessionDamage` also drops hits *without*
 * throwing when the fight row is gone or the boss is already dead. Clearing on that is how a
 * session's work disappears with no log row and nothing to find weeks later.
 */
async function commitPendingDamage(
  bossFight: BossFight | null,
  pendingDamage: PendingHit[],
  sessionId: number,
): Promise<void> {
  if (!bossFight || pendingDamage.length === 0) return;

  const written = await persistSessionDamage(bossFight.id, pendingDamage, sessionId);
  if (!written) {
    reportError(
      "session.commitPendingDamage",
      new Error(
        `Boss fight ${bossFight.id} refused ${pendingDamage.length} hit(s) from session ${sessionId}: missing or already defeated.`,
      ),
    );
    return;
  }

  useSessionStore.setState({ pendingDamage: [] });
}

/**
 * The fight this session is actually in, or null.
 *
 * A boss killed on an earlier step stays killed — the remaining sessions of the campaign are
 * ordinary training, not a fight against a corpse. Carrying the dead fight in put a 0-HP arena on
 * every one of those screens, taunts included; with no fight in state, the arena, the crit hint,
 * the screen colour and the victory variant all revert on their own.
 */
async function loadLiveBossFight(
  adventureId: number | null,
  userLevel: DifficultyCode,
): Promise<BossFight | null> {
  if (!adventureId) return null;
  const fight = await getOrCreateBossFight(adventureId, userLevel);
  if (!fight || fight.defeatedAt || fight.currentHp <= 0) return null;
  return fight;
}

/**
 * The Triumph: the hero's own damage emptied the pool — the final blow had nothing left to do.
 * This is what HP are *for*: meet targets, push past them for crits, land the weakness, and the
 * killing session pays TRIUMPH_XP_BONUS. `bossFight` non-null already means the boss was alive
 * when the session began (a corpse is dropped at load), so a zero here is a kill this session
 * earned. Returns the bonus paid, so the caller can fold it into the session's XP.
 */
async function payTriumphBonus(
  bossFight: BossFight | null,
  finalBlow: boolean,
  sessionId: number,
): Promise<number> {
  // The hero's own adventures pay their sessions and nothing more (R1).
  if (!bossFight || !countsAsDeed(bossFight) || bossFight.currentHp > 0 || finalBlow) return 0;
  // `saveSession` is a dozen awaits long and the victory screen retries it on failure. Every
  // condition above is unchanged between attempts — the pool is empty in the database by then —
  // so without this flag a retry pays the Triumph a second time.
  if (useSessionStore.getState().triumphBonusPaid) return 0;

  await addBonusXpToSession(sessionId, TRIUMPH_XP_BONUS);
  useSessionStore.setState({ triumphBonusPaid: true });
  return TRIUMPH_XP_BONUS;
}

/**
 * The campaign is over, so the boss is: the final blow.
 *
 * The pacing is tuned to fell it ~90 % through the last step for a hero who meets every target,
 * but a hero who trains under target must not finish the whole campaign to a victory screen and a
 * monster that no remaining step can ever kill. finishBossFight decides against the stored row
 * (false when the pacing already did the job); the in-memory fight follows so the victory screen
 * shows the kill it just guaranteed.
 */
async function dealFinalBlow(
  campaign: { isFinished: boolean } | null,
  bossFight: BossFight | null,
  sessionId: number,
): Promise<boolean> {
  if (!campaign?.isFinished || !bossFight) return false;

  const felled = await finishBossFight(bossFight.id, sessionId);
  if (felled) {
    useSessionStore.setState({
      bossFight: { ...bossFight, currentHp: 0, defeatedAt: new Date() },
      felledByFinalBlow: true,
    });
  }
  return felled;
}

/**
 * Start measuring the ground, if there is ground to measure.
 *
 * Its own function because setting up a session and starting a foreground service are two
 * different jobs, and because the notification's six strings are localized here: the native
 * half owns no words at all, which is what lets it follow the app's language without knowing
 * one exists.
 *
 * Exported for the one other place a session begins: `useSessionRecovery` resuming a walk the OS
 * killed. It was the only path that never started the tracking, so a resumed outing measured
 * nothing for the rest of the way. The store folds the points already on disk back into the
 * reading, so the same uuid picks up the same total.
 */
/**
 * The state a session is in the moment it starts running, timer and all.
 *
 * Two doors reach it now, and they must not drift: the 3..2..1 that a workout counts down, and an
 * outing, which has none. Three seconds to get into position before a set of squats is the whole
 * point of that countdown; three seconds before walking is ceremony at the door, so a walk goes
 * straight to running. Written as a flag on `startSession` first, which repeated something the
 * quest already knows, and a flag that repeats a fact is a flag that can contradict it.
 *
 * The timer matters as much as the status: without it `useSessionTimer` returns its idle state,
 * and the view then hands `completeExercise` a single second.
 */
function runningFrom(quest: Quest, currentExerciseIndex: number) {
  return {
    status: "running" as const,
    ...setTimer(quest.exercises[currentExerciseIndex]),
  };
}

/**
 * How a session opens: what it is doing, and what its timer is counting.
 *
 * A walk starts by walking. `buildWarmup` already returns nothing for an outing, so the only
 * ceremony left to remove was the start screen, and it goes for both doors: the hero who set a
 * distance on the quest screen is no more in need of getting into position than the one who
 * tapped a tile. Written first as a flag on `startSession`, which repeated something the quest
 * already knows, and a flag that repeats a fact is a flag that can contradict it.
 *
 * Everything else opens on a wait. It used to open on the first warm-up movement's thirty
 * seconds, running from the tap on Start, so a hero who did not know the movement spent its
 * clock finding out what it was.
 */
function openingState(quest: Quest, warmupFirst: boolean, firstEver: boolean) {
  if (isOutingSession(quest)) return runningFrom(quest, 0);

  return {
    status: warmupFirst ? ("warmup" as const) : ("countdown" as const),
    // The hero's very first warm-up waits for GO whatever the setting says: a ten-second wait on
    // a movement nobody has read yet started the clock before the hero knew what it was.
    ...prepTimer(warmupFirst && firstEver),
  };
}

/**
 * Everything a warm-up needs that is about the hero rather than about the quest.
 *
 * Read apart from `buildWarmup` because it is the expensive half and the quest cannot move it:
 * three reads, 16 ms on the five-year audit journal. The quest screen rebuilds its preview
 * whenever the hero taps a level, and each tap was paying for all three again.
 */
export async function loadWarmupContext(): Promise<{
  /** False when the hero switched warm-ups off: `buildWarmup` is not called at all. */
  enabled: boolean;
  totalSessions: number;
  unavailable: ReadonlySet<string>;
}> {
  // The warm-up runs first unless the hero switched it off; skipping it is always one tap away,
  // so the preference only exists to save that tap for people who never want it.
  const enabled = await preferences.getWarmupEnabled().catch(() => true);
  if (!enabled) return { enabled, totalSessions: 0, unavailable: new Set() };
  // Rotates which movement fills each phase, so the warm-up is not the same four every
  // session. A failed read costs variety, never the warm-up itself. Not the count the jump
  // filter below reads, on purpose: a rotation should move with tonight's session, and "is this
  // hero starting out" must not change its answer in the middle of a day.
  const { totalSessions } = await getSessionAggregates().catch(() => ({ totalSessions: 0 }));
  // What the hero said they do not own. A failed read costs the filter, never the warm-up: an
  // unfiltered warm-up is the old behaviour, and no warm-up is a worse answer than a scapular
  // pull-up someone skips.
  const unavailable = await unavailableMovements().catch(() => new Set<string>());
  return { enabled, totalSessions, unavailable };
}

/**
 * The warm-up a quest gets if it starts now, or nothing if the hero switched warm-ups off.
 *
 * `startSession` and the quest screen's preview both end up here, so the list a hero reads before
 * starting is the list that plays: same preference, same session count, same kit. The quest
 * screen passes the quest as configured, swaps and all, because that is what `startSession`
 * receives from it, and holds `loadWarmupContext` apart so a level tap costs no read.
 */
export async function loadWarmup(
  quest: WarmupQuest,
): Promise<{ steps: WarmupStep[]; totalSessions: number }> {
  const { enabled, totalSessions, unavailable } = await loadWarmupContext();
  if (!enabled) return { steps: [], totalSessions };
  return { steps: buildWarmup(quest, totalSessions, unavailable), totalSessions };
}

/**
 * One movement, one round, all of it outdoors: the shape every seeded outing ships with.
 *
 * The three walks, runs and rides in the catalogue are this, and it is the only shape whose
 * duration the trace can answer for on its own. The editor lets a hero write a two-leg outing or
 * a walk over three rounds; both are outings by style, and neither can have its legs told apart
 * by a single line drawn on a map.
 */
export function isTheWholeWalk(quest: Quest): boolean {
  return isOutingSession(quest) && quest.exercises.length === 1 && Math.round(quest.rounds) === 1;
}

/**
 * What a finished set writes down: the number, and the number it was measured against.
 *
 * **The result of an outing is not the stopwatch on screen.** The view hands over
 * `useSessionTimer`'s elapsed seconds, and recovery pushes `timerStartTimestamp` forward by the
 * whole downtime — an outing writes its snapshot once, at the start, so the downtime *is* the
 * walk. A walk killed at 45 minutes and resumed came back reading one, and one is what got
 * written down and paid. The journal already knows better: it times a walk by its trace
 * (`sessionClock`). One rule, and now three readers.
 *
 * **A walk with no number on it writes no target.** The slot still carries one, the seed draws
 * fifteen minutes at medium, but it is a suggestion the hero never saw, let alone chose, and the
 * journal renders a target as a thing that was met or missed: it would tick green on a walk that
 * had nothing to meet. The column is nullable and the journal already reads it as optional, so
 * the honest row is the one that says only what was done.
 */
function recordOf(
  quest: Quest,
  goal: OutingGoal | null,
  slot: Pick<QuestExercise, "target" | "exercise" | "prescribed">,
  resultValue: number,
): Pick<CompletedExerciseInput, "result" | "target" | "prescribed"> {
  // Not "is this an outing" but "is this walk the whole session".
  //
  // `recordedDurationSeconds()` times the session, which is the walk itself only when the walk is
  // all there is. A mixed quest would hand the walk slot the push-ups' minutes; a two-leg outing,
  // or one walked over three rounds, would hand *every* leg the whole duration and bill the hero
  // three times for one hour. The editor allows both shapes, so the question has to be asked of
  // the shape rather than of the style.
  //
  // ponytail: those shapes therefore keep the view's stopwatch, which reads near zero after the
  // OS kills and the hero resumes. The real fix is a per-slot span read off the trace, and
  // nothing measures one today. Worth building when a hero actually writes such a quest.
  const outing = isTheWholeWalk(quest);
  const measured =
    slot.target.type === "time" && outing ? Math.max(1, recordedDurationSeconds()) : resultValue;

  return {
    result: {
      type: slot.target.type,
      // DB constraints (see migrations) require resultValue > 0. Guards accidental 0/NaN when
      // users tap "DONE" immediately on time-based exercises, and the ceiling above.
      value: clampResultValue(measured, slot.target.type, slot.exercise.style),
    },
    target:
      goal === null && outing ? undefined : { type: slot.target.type, value: slot.target.value },
    // Nothing prescribes ground: an outing's number is a goal the hero set, or none at all.
    prescribed: isOutdoors(slot.exercise.style) ? undefined : prescribedValue(slot),
  };
}

/**
 * The round a slot's movement first came in, when the hero swapped it in mid-session, for
 * `ladderNeutralSets`: due from that round, not from round one and not from its first row, since
 * swapped in and skipped it was still due then. Undefined for the movement the quest handed
 * over, swapped away from and back to or not: that one was due from the start.
 */
function arrivalOf(slot: QuestExercise): number | undefined {
  if (!slot.swaps || slot.exercise.id === slot.swaps.handedOver) return undefined;
  return slot.swaps.arrivals[slot.exercise.id];
}

/**
 * The hero asked for a movement above their rung, then skipped it or swapped away from it: the
 * pin goes, so the quest serves their own rung again next time instead of the same wall. Their
 * rows for it tonight are judged by nobody (`ladderNeutralSets`), so one clean round before the
 * skip does not bring the movement back through the ladder either.
 *
 * Not awaited: a pin that failed to drop costs one tap on the quest screen, and a set in
 * progress must not wait on a preference write.
 */
/** Reps or seconds over what was asked that say a first set was too easy: about five in reserve. */
const CLIMB_SPARE = { reps: 3, time: 10 } as const;

/**
 * "Too easy?": whether the rest after this set offers the slot's rung above. Only after the slot's
 * first set tonight (so it is offered once and never comes back), only on a rung the ladder served
 * in the written movement's place, and only when the set met what the app asked with reps to
 * spare, or met it at the top of the band. The hero's corrected count decides, as they type it.
 * Never a max: the research frames intensity in reps in reserve (bodyweight-app-research.md §4).
 */
export function offersClimb(
  slot: QuestExercise | undefined,
  result: CompletedExerciseInput | undefined,
  results: readonly CompletedExerciseInput[],
  rounds: number,
): boolean {
  // One round: the slot never comes back, so there is nothing to move up to.
  if (rounds <= 1) return false;
  if (!slot?.climb || !result || slot.pinnedOver || result.exerciseId !== slot.exercise.id) {
    return false;
  }
  if (result.result.type !== slot.target.type) return false;
  const first = results.find((r) => r.sortOrder === result.sortOrder);
  if (first !== result) return false;
  const asked = prescribedValue(slot);
  const done = result.result.value;
  if (done < asked) return false;
  const top = slot.climb.top;
  return done >= asked + CLIMB_SPARE[slot.target.type] || (top !== undefined && asked >= top);
}

/**
 * The quest's slots with the one at `index` running `exercise` from round `round` on: the swap
 * sheet on the current slot, or "Too easy?" on the slot just done. `preset` is the app's own
 * target for a movement the slot has not run yet tonight (`QuestExercise.climb`).
 */
function swappedSlots(
  quest: Quest,
  index: number,
  slot: QuestExercise,
  exercise: Exercise,
  round: number,
  userLevel: SessionState["userLevel"],
  preset?: Target,
): { exercises: QuestExercise[]; target: Target } {
  const handedOver = slot.swaps?.handedOver ?? slot.exercise.id;
  const arrivals = {
    ...slot.swaps?.arrivals,
    [exercise.id]: slot.swaps?.arrivals[exercise.id] ?? round,
  };
  const written = slot.substitutedFor;
  const targets: NonNullable<QuestExercise["swaps"]>["targets"] = {
    // The movement the quest wrote, when the ladder served a rung in its place: what the
    // quest wrote for it. Remembered at the first swap, which is where the slot stops
    // saying it. Through the retarget it was the unit's default, nothing prescribed beside.
    ...(written?.target && !written.setAside ? { [written.id]: { target: written.target } } : {}),
    ...slot.swaps?.targets,
    // And the movement being left: its target and what the app prescribed under it.
    [slot.exercise.id]: { target: slot.target, prescribed: slot.prescribed },
  };
  // Coming back to a movement gives it back its own target, the same answer "Do X instead"
  // gives on the quest screen for the written one, however many swaps came between.
  const known = targets[exercise.id] ?? (preset ? { target: preset } : undefined);

  // The slot's target, unless the movement is measured the other way — same call
  // `applyQuestConfig` makes. Results already logged keep their own `exerciseId` and
  // `pricing`: they are true.
  //
  // ponytail: no progression here (`progressiveTarget`), and no ghost: nothing is queried
  // mid-session, by design. Ceiling: a hero who swaps mid-session every time gets the
  // slot's number and no "last time" on the new movement. Fix: load the catalogue's ghosts
  // with the quest.
  const target =
    known?.target ?? retargetForMovement(slot.target, slot.exercise, exercise, userLevel);
  const exercises = quest.exercises.map((qex, i) =>
    i === index
      ? {
          ...qex,
          exercise,
          target,
          // The quest's art is of the movement that used to be here, and the caption named a
          // rung the hero has just overruled.
          images: [],
          ghost: undefined,
          // The old movement's reason for its number does not explain the new one's.
          targetWhy: undefined,
          substitutedFor: undefined,
          setAsideServed: undefined,
          // The hero's own number travels with the target when the swap kept it (same unit),
          // and so must what the app had prescribed under it: dropped, a target lowered to 1
          // became "what was asked" on the new movement, and one rep earned its rung. A swap
          // that changed the unit generated a fresh target, which is the app's own again.
          // Carried onto a movement it was not written for, on purpose: nothing says what
          // the app would have asked of the new one in this slot. A lowered number then
          // makes the new movement's sets neutral for its ladder unless they reach the old
          // prescription, which is the cautious side of the two this could err on.
          prescribed: known
            ? known.prescribed
            : target.type === slot.target.type
              ? slot.prescribed
              : undefined,
          // The pin was on the old movement.
          pinnedOver: undefined,
          climb: undefined,
          swaps: { handedOver, arrivals, targets },
        }
      : qex,
  );
  return { exercises, target };
}

function giveUpPin(quest: Quest, slot: QuestExercise): void {
  if (!slot.pinnedOver) return;
  dropSlotSwap(quest.id, slot.id).catch((e) => reportError("session.giveUpPin", e));
}

/**
 * Whether a set is paid for both sides (`0068`): XP (`pricing.perSide`) and the blow read this one
 * flag. Only when both were worked; a counted per-side set has no clock to say, so it is.
 */
function paysBothSides(exercise: Pick<Exercise, "perSide">, sidesWorked?: 1 | 2): boolean {
  return exercise.perSide && sidesWorked !== 1;
}

export function beginTrackingIfOuting(
  quest: Quest,
  sessionUuid: string | null,
  goal: OutingGoal | null,
  gps = true,
): void {
  if (!isExpedition(quest)) return;

  // Before any await: the panel, the screen lock and the pocket guard must never read the last
  // outing's view. `begin` only writes the real one after two SQLite reads and an `end()`, and
  // `end()` leaves the old view in place. This one has the screen going off (the safe side, for
  // the length of two reads) and the right walk-run flag, so no pace shows on a walk-run.
  const locomotion = displayLocomotion(quest);
  // A mount buzzes every fifth league unless the hero said otherwise: the original behaviour.
  // ponytail: a walk-and-ride quest reads the Walk tab but is mounted, so choosing "every league"
  // there equals the tab default and is not stored; it keeps buzzing every fifth. Store buzz
  // verbatim if a hero asks.
  const mountedBuzz: BuzzEvery = isMountedOuting(quest) ? 5 : 1;
  useExpeditionStore.setState({
    view: {
      ...DEFAULT_LIVE_VIEW,
      ...defaultsOf(locomotion),
      buzzEvery: mountedBuzz,
      locomotion,
      walkRun: isWalkRunSession(quest, goal),
    },
  });
  if (sessionUuid === null) return;

  // Fire and forget: the permission dialog and the service start are the expedition store's
  // business, and a session must not wait on a system prompt before its own screen appears.
  // A refusal lands in that store's `error`, which the panel reads.
  //
  // The unit and the haptics preference are resolved here rather than inside that store, and
  // only once the quest is known to be an outing: the store has no business importing settings,
  // which would pull the whole `db` barrel into a module the session screen mounts.
  // Typed as what the service reads rather than as what the expedition store declares: that
  // store retypes these strings as its own `Notification`, which does not name the button, and
  // an object literal carrying a field its target has never heard of is an error. Named here,
  // the label is simply carried through - one hop, no second copy of six keys to keep in step.
  const notification: StartOptions["notification"] = {
    // The quest, not the app: this notification is the only screen an hour of walking has,
    // and it spent that hour saying the name of the app the hero is already using.
    title: localizedTitle(quest, resolveAppLanguage(i18n.language)),
    // The same three keys the panel's status pill reads. They were a second set with the
    // same values, one for the notification and one for the screen, which is one reword
    // away from the notification and the panel describing the walk differently.
    acquiring: i18n.t("session.expedition_status_acquiring"),
    tracking: i18n.t("session.expedition_status_moving"),
    paused: i18n.t("session.expedition_status_paused"),
    gpsOff: i18n.t("session.expedition_gps_off"),
    reached: i18n.t("session.expedition_reached"),
    // The one way out of a walk that survives a locked screen.
    finish: i18n.t("session.expedition_notification_finish"),
    // The channel's own name, the same for every quest: the title above is a notification's, and
    // Settings used to list the channel under whatever the last outing was called.
    channel: i18n.t("session.expedition_notification_channel"),
    color: rawColors.primary,
  };

  Promise.all([
    preferences.getDistanceUnit().catch((): DistanceUnit => "metric"),
    preferences.getHapticsEnabled().catch(() => true),
    // A hero who cannot be read gets today's panel: the original is always a safe answer.
    preferences.getOutingDisplay().catch((): OutingDisplay => ({})),
    keepAwakeSet(),
  ])
    .then(([unit, haptics, display, keepAwake]) => {
      const view: LiveView = {
        ...viewOf(display, locomotion),
        buzzEvery: display[locomotion]?.buzzEvery ?? mountedBuzz,
        locomotion,
        walkRun: isWalkRunSession(quest, goal),
        keepAwake: keepAwake.includes(locomotion),
      };
      return useExpeditionStore
        .getState()
        .begin(sessionUuid, notification, isMountedOuting(quest), unit, goal, haptics, view, gps);
    })
    .catch((error: unknown) => reportError("session.beginTracking", error));
}

export const useSessionStore = create<SessionState>()(
  subscribeWithSelector((set, get) => ({
    quest: null,
    userLevel: "medium",
    sessionUuid: null,
    adventureRunStepId: null,
    bossFight: null,
    bossStartHp: null,
    felledByFinalBlow: false,
    pendingDamage: [],
    lastDamageResult: null,
    longHoldKept: false,
    firstSideSeconds: null,
    status: "idle",
    prePauseStatus: null,
    warmupSequence: [],
    warmupIndex: 0,
    warmupPrep: false,
    warmupSessionsBefore: 0,
    currentRoundIndex: 0,
    currentExerciseIndex: 0,
    startTime: null,
    endTime: null,
    totalPausedTime: 0,
    restTakenSeconds: 0,
    restsCutShort: 0,
    lastPauseTimestamp: null,
    timerStartTimestamp: null,
    timerDuration: 0,
    results: [],
    lastSetSkipped: false,
    goal: null,
    gps: true,
    savedSessionId: null,
    crestSeenBefore: null,
    streakSeenBefore: null,
    savedResult: null,
    triumphBonusPaid: false,
    stopReason: null,

    startSession: async (quest, userLevel, options) => {
      /**
       * Never over a live one.
       *
       * A session that is neither idle nor finished holds a `sessionUuid`, and on an outing that
       * name is what every GPS fix written so far is filed under. Overwriting it mints a fresh
       * uuid and orphans the lot, which is a walk deleted without being asked.
       *
       * The guard used to live in `OutsideBand`, on the one-tap door only, with the reason
       * written next to it. The other door, "Set up", went through the quest screen instead,
       * whose only guard is against a double tap, so the hero most likely to have a walk paused,
       * the one going back to change its goal, was the one who lost it. It belongs here, where
       * every caller routes through.
       *
       * Returning without touching the store is the whole refusal: each caller pushes
       * `/session` next, which is where a live session already is.
       */
      if (isSessionLive(get().status)) return;

      // Load boss fight if this is a boss adventure. Callers only ever hold the run step id —
      // it is what the adventure screen puts in the URL and what the victory screen chains to —
      // so resolve the adventure here rather than threading a second param through three
      // screens that can drift apart. getOrCreateBossFight returns null unless kind === "boss".
      const adventureId =
        options?.adventureId ??
        (options?.adventureRunStepId != null
          ? await getAdventureIdForRunStep(options.adventureRunStepId).catch(() => null)
          : null);

      const bossFight = await loadLiveBossFight(adventureId, userLevel);

      const { steps: warmupSequence, totalSessions } = await loadWarmup(quest);
      const warmupFirst = warmupSequence.length > 0;

      const opening = openingState(quest, warmupFirst, totalSessions === 0);

      set({
        quest,
        userLevel,
        adventureRunStepId: options?.adventureRunStepId ?? null,
        bossFight,
        bossStartHp: bossFight?.currentHp ?? null,
        felledByFinalBlow: false,
        pendingDamage: [],
        lastDamageResult: null,
        ...opening,
        prePauseStatus: null,
        warmupSequence,
        warmupIndex: 0,
        warmupPrep: warmupFirst,
        warmupSessionsBefore: totalSessions,
        currentRoundIndex: 0,
        currentExerciseIndex: 0,
        startTime: Date.now(),
        endTime: null,
        // Minted here, not at save time: an expedition files a GPS point every second and needs
        // a name for them long before there is a row to point at.
        sessionUuid: uuidv7(),
        totalPausedTime: 0,
        restTakenSeconds: 0,
        restsCutShort: 0,
        lastPauseTimestamp: null,
        results: [],
        lastSetSkipped: false,
        goal: options?.goal ?? null,
        gps: options?.gps ?? true,
        savedSessionId: null,
        crestSeenBefore: null,
        streakSeenBefore: null,
        savedResult: null,
        triumphBonusPaid: false,
        stopReason: null,
      });

      // An outing measures ground; a workout in a room does not. Called after the state is set
      // so the uuid the points are filed under is already the one the session will keep.
      beginTrackingIfOuting(quest, get().sessionUuid, options?.goal ?? null, get().gps);
    },

    startWarmupMove: () => {
      const { status, warmupPrep, warmupIndex, warmupSequence } = get();
      if (status !== "warmup" || !warmupPrep) return;

      set({
        warmupPrep: false,
        timerStartTimestamp: Date.now(),
        timerDuration: warmupSequence[warmupIndex]?.seconds ?? 0,
      });
    },

    /**
     * To the next movement, from its wait or from the movement itself: the end of a movement's
     * clock, or Next. It opens on its transition (`toStep`). Past the last one, the start screen.
     */
    nextWarmupStep: () => {
      const { status, warmupIndex, warmupSequence } = get();
      if (status !== "warmup") return;

      const next = warmupIndex + 1;
      if (next >= warmupSequence.length) {
        get().skipWarmup();
        return;
      }

      set({ warmupIndex: next, ...toStep(warmupSequence[next], get().warmupSessionsBefore) });
    },

    /**
     * To the movement behind this one, through its transition, the first one included: the
     * first movement's longer wait was for reading it, and the hero has read it.
     * Stops at the first: nothing is before it.
     */
    previousWarmupStep: () => {
      const { status, warmupIndex } = get();
      if (status !== "warmup" || warmupIndex === 0) return;

      set({
        warmupIndex: warmupIndex - 1,
        ...toStep(get().warmupSequence[warmupIndex - 1], get().warmupSessionsBefore),
      });
    },

    /**
     * Take these movements out of what is left of the warm-up, then open the transition of
     * whatever now stands at this step. "Not for me" (issue #145): the movement was just set
     * aside, and the jumps with it when the hero said so.
     *
     * ponytail: drops without refilling, so this warm-up runs shorter. The next one is built
     * with the set-aside list and fills from `NO_IMPACT`; rebuilding mid-warm-up would reshuffle
     * steps the hero has already seen coming.
     */
    dropWarmupSteps: (names) => {
      const { status, warmupIndex, warmupSequence } = get();
      if (status !== "warmup") return;

      // The steps already behind the hero too, so Previous cannot walk back onto one; the index
      // moves down by however many of them went.
      const keep = (s: WarmupStep) => !names.has(s.exerciseName);
      const kept = warmupSequence.filter(keep);
      const index = warmupSequence.slice(0, warmupIndex).filter(keep).length;
      if (index >= kept.length) {
        set({ warmupSequence: kept, warmupIndex: index });
        get().skipWarmup();
        return;
      }
      // One `set`: the snapshot subscriber writes on every one, and a kill between two would
      // recover the new step under the old step's clock. A new first movement has not been
      // read, so it gets the first wait rather than a transition.
      set({
        warmupSequence: kept,
        warmupIndex: index,
        ...(index === 0
          ? { warmupPrep: true, ...prepTimer() }
          : toStep(kept[index], get().warmupSessionsBefore)),
      });
    },

    /** Leave the warm-up for the start screen. Nothing is journaled: a warm-up is not work. */
    skipWarmup: () => {
      if (get().status !== "warmup") return;

      set({ status: "countdown", warmupPrep: false, ...prepTimer() });
    },

    finishCountdown: () => {
      const { quest, currentExerciseIndex } = get();
      if (!quest) return;

      set(runningFrom(quest, currentExerciseIndex));
    },

    pauseSession: () => {
      const { status } = get();
      if (status === "paused" || status === "idle" || status === "finished") return;

      set({
        status: "paused",
        prePauseStatus: status,
        lastPauseTimestamp: Date.now(),
      });
    },

    resumeSession: () => {
      const { status, lastPauseTimestamp, totalPausedTime, timerStartTimestamp, prePauseStatus } =
        get();
      if (status !== "paused") return;

      const now = Date.now();
      const pauseDuration = lastPauseTimestamp ? now - lastPauseTimestamp : 0;
      const newTimerStart = timerStartTimestamp ? timerStartTimestamp + pauseDuration : null;

      set({
        status: prePauseStatus || "running",
        prePauseStatus: null,
        totalPausedTime: totalPausedTime + pauseDuration,
        lastPauseTimestamp: null,
        timerStartTimestamp: newTimerStart,
      });
    },

    restartRound: () => {
      const { quest, currentRoundIndex, results, pendingDamage, bossFight } = get();
      if (!quest) return;

      // Remove results from the current round (keep only prior rounds)
      const resultsForPriorRounds = results.filter(
        (r) => r.roundIndex !== undefined && r.roundIndex < currentRoundIndex,
      );

      // Give the boss back what this round took off. The hits were never written, so undoing
      // them is just dropping them — but the fight held in memory has to be walked back too,
      // or the arena keeps showing damage the hero is about to deal a second time.
      const keptDamage = pendingDamage.filter((hit) => hit.roundIndex < currentRoundIndex);
      const refunded = pendingDamage
        .filter((hit) => hit.roundIndex >= currentRoundIndex)
        .reduce((sum, hit) => sum + hpTaken(hit), 0);

      // `refunded > 0` also keeps a boss that was already dead when the session opened dead:
      // no hit was ever computed against it, so there is nothing to undo.
      const restoredFight =
        bossFight && refunded > 0
          ? {
              ...bossFight,
              currentHp: Math.min(bossFight.totalHp, bossFight.currentHp + refunded),
              defeatedAt: null,
            }
          : bossFight;

      set({
        status: "running",
        prePauseStatus: null,
        currentExerciseIndex: 0,
        ...setTimer(quest.exercises[0]),
        results: resultsForPriorRounds,
        pendingDamage: keptDamage,
        bossFight: restoredFight,
        lastDamageResult: null,
      });
    },

    quitSession: () => {
      // A discarded run leaves no ground behind. `savedSessionId` is the whole test: it is set the
      // moment the session row exists, so null means nothing reached the journal and these points
      // name a session that never happened. They would sit in `gps_points` until some later home
      // mount happened to sweep them, and until then they were leagues in the village for a walk
      // the hero threw away. The recovery banner's own discard already did this; the victory
      // screen's did not.
      const { sessionUuid, savedSessionId } = get();
      const discardedUuid = sessionUuid !== null && savedSessionId === null ? sessionUuid : null;

      set({
        quest: null,
        status: "idle",
        adventureRunStepId: null,
        bossFight: null,
        bossStartHp: null,
        felledByFinalBlow: false,
        // Abandoning a session takes its damage with it — none of it was ever written.
        pendingDamage: [],
        lastDamageResult: null,
        prePauseStatus: null,
        warmupSequence: [],
        warmupIndex: 0,
        warmupPrep: false,
        currentRoundIndex: 0,
        currentExerciseIndex: 0,
        startTime: null,
        endTime: null,
        totalPausedTime: 0,
        restTakenSeconds: 0,
        restsCutShort: 0,
        lastPauseTimestamp: null,
        timerStartTimestamp: null,
        timerDuration: 0,
        results: [],
        lastSetSkipped: false,
        sessionUuid: null,
        goal: null,
        savedSessionId: null,
        crestSeenBefore: null,
        streakSeenBefore: null,
        savedResult: null,
        triumphBonusPaid: false,
        stopReason: null,
      });
      // Whether the hero quit or the session ended, the service must let go: it holds a wake
      // lock and a permanent notification, and nothing else will stop it.
      // The delete waits for end(): it flushes the buffered fixes, and a delete that ran first
      // left up to four points for the uuid just discarded.
      useExpeditionStore
        .getState()
        .end()
        .catch((e) => reportError("session.stopExpedition", e))
        .then(() => {
          if (discardedUuid !== null) {
            return deletePoints(discardedUuid).catch((e) =>
              reportError("session.discardPoints", e),
            );
          }
        });
    },

    completeExercise: (resultValue, sidesWorked) => {
      const { quest, currentRoundIndex, currentExerciseIndex, results, bossFight, goal } = get();
      if (!quest) return;

      const currentEx = quest.exercises[currentExerciseIndex];
      if (!currentEx) return;

      const bothSides = paysBothSides(currentEx.exercise, sidesWorked);

      const { result, target, prescribed } = recordOf(quest, goal, currentEx, resultValue);
      const safeResultValue = result.value;

      // Land the hit on the fight we hold, and bank it. Nothing reaches the database until
      // saveSession: see `pendingDamage`. This is pure maths now, so there is no failure to
      // swallow and no await between the read and the write of `bossFight`.
      if (bossFight && !bossFight.defeatedAt) {
        const primaryMuscle = currentEx.exercise.muscles[0] as MuscleCode | undefined;

        const damageResult = computeDamage(bossFight, {
          resultValue: safeResultValue,
          targetValue: currentEx.target.value,
          prescribedValue: prescribed,
          muscle: primaryMuscle,
          targetType: currentEx.target.type,
          style: currentEx.exercise.style,
          perSide: bothSides,
        });

        set({
          bossFight: {
            ...bossFight,
            currentHp: damageResult.newHp,
            defeatedAt: damageResult.defeated ? new Date() : null,
          },
          lastDamageResult: damageResult,
          pendingDamage: [
            ...get().pendingDamage,
            {
              roundIndex: currentRoundIndex,
              exerciseId: currentEx.exercise.id,
              damage: damageResult.damage,
              isCritical: damageResult.isCritical,
              muscle: primaryMuscle ?? null,
              style: currentEx.exercise.style,
              removed: bossFight.currentHp - damageResult.newHp,
            },
          ],
        });
      }

      // Record result
      const newResult: CompletedExerciseInput = {
        exerciseId: currentEx.exercise.id,
        roundIndex: currentRoundIndex,
        sortOrder: currentExerciseIndex,
        result,
        target,
        prescribed,
        swappedIn: arrivalOf(currentEx),
        pricing: {
          secondsPerRep: currentEx.exercise.secondsPerRep,
          difficulty: currentEx.exercise.difficulty,
          style: currentEx.exercise.style,
          perSide: bothSides,
        },
        performedAt: new Date(),
      };

      set({
        // An outdoor slot is timed by its trace, not by a number anyone could correct.
        ...advanceAfterSet(
          quest,
          currentRoundIndex,
          currentExerciseIndex,
          [...results, newResult],
          !isOutdoors(currentEx.exercise.style),
        ),
        lastSetSkipped: false,
        longHoldKept: false,
      });

      // No rest screen to ask on (a quest without rests): log the target, as an unanswered rest
      // does in `skipRest`.
      const unanswered = get().status === "resting" ? null : holdNeedingAnswer(get());
      if (unanswered?.target) get().updateLastResult(unanswered.target.value);
    },

    /**
     * End the walk from somewhere that has no view: the notification's "Finish" action.
     *
     * It is the same ending, not a second one. `recordOf` already times an outing by its trace
     * and ignores whatever number the screen hands over, so this is `completeExercise` with the
     * duration the journal was going to write anyway - one writer of a walk's length, which is
     * the rule that survived the OS killing a session at 45 minutes.
     *
     * Deaf to anything that is not a walk under way. The service is a broadcast receiver that
     * can outlive the session it was started for, and a stale tap must not end a workout indoors
     * or wake an idle store into writing a row.
     *
     * Paused counts as under way, and that is not a technicality: standing still and then ending
     * from the notification is what a hero does at their front door, and the recovery card
     * concludes a killed walk from exactly that state. Only `idle`, `finished` and the two
     * pre-start statuses are refused, which is the whole of what the guard was written for.
     */
    completeOuting: (lastedSeconds) => {
      const { quest, status } = get();
      const underWay = status === "running" || status === "paused";
      // The same shape `recordOf` reads a trace for. On a two-leg outing this would advance to
      // the next leg rather than end anything, which is not what a button called Finish on a
      // lock screen can mean.
      if (!quest || !underWay || !isTheWholeWalk(quest)) return;

      // Finished while paused: the open pause was not walked, and a clock-timed outing would
      // count it (`endTime` stops the clock, it does not bank the pause).
      const { lastPauseTimestamp, totalPausedTime } = get();
      if (status === "paused" && lastPauseTimestamp !== null) {
        set({
          totalPausedTime: totalPausedTime + (Date.now() - lastPauseTimestamp),
          lastPauseTimestamp: null,
        });
      }
      // The time the hero takes off is a pause nobody pressed, so every reader of the clock follows.
      // Off the raw clock and not the recorded length, which is already cut at four hours. No
      // number makes this NaN, which is not above zero.
      const { startTime, totalPausedTime: banked, gps } = get();
      const extraMs = Date.now() - (startTime ?? 0) - banked - Number(lastedSeconds) * 1000;
      if (!gps && startTime && extraMs > 0) set({ totalPausedTime: banked + extraMs });

      get().completeExercise(Math.max(1, recordedDurationSeconds()));
    },

    /**
     * Change the movement in front of the hero, mid-set.
     *
     * The swap sheet existed already, but only on the quest screen — before starting, which is
     * not when a hero discovers a movement is out of reach (issue #33). Reaching it from here is
     * what lets them log what they actually did instead of typing the lowest number the field
     * accepts.
     *
     * Reachable from the rest too (P-05): it refuses a `paused` session, so the rest screen, which
     * pauses the clock while its sheet is open, resumes before it swaps. `skipRest` reads the quest
     * when the rest ends, so a swap made at rest is the movement that starts next.
     */
    climbSlot: (index) => {
      const { quest, currentExerciseIndex, currentRoundIndex, status, userLevel } = get();
      const slot = quest?.exercises[index];
      if (!quest || !slot?.climb || status !== "resting") return;
      // At a rest the index already points at the movement about to start. A slot behind it in
      // this round comes back next round; one at or past it (the round just rolled over) comes
      // back in the round already counted. Its sets are due from there (`ladderNeutralSets`).
      const round = index < currentExerciseIndex ? currentRoundIndex + 1 : currentRoundIndex;
      const { exercises } = swappedSlots(
        quest,
        index,
        slot,
        slot.climb.exercise,
        round,
        userLevel,
        slot.climb.target,
      );
      set({ quest: { ...quest, exercises } });
    },

    swapCurrentExercise: (exercise) => {
      const { quest, currentExerciseIndex, currentRoundIndex, status } = get();
      if (!quest || (status !== "running" && status !== "resting")) return;

      const slot = quest.exercises[currentExerciseIndex];
      if (!slot || slot.exercise.id === exercise.id) return;
      // What the session remembers of this slot (`QuestExercise.swaps`): which movement the
      // quest handed over, the round each other one first came in, and what each was asked.
      const { exercises, target } = swappedSlots(
        quest,
        currentExerciseIndex,
        slot,
        exercise,
        currentRoundIndex,
        get().userLevel,
      );
      giveUpPin(quest, slot);

      // Every other entry into a movement sets this pair, and the two units are not
      // interchangeable: a hold timer left running on a rep movement counts nothing down, and reps
      // arrived at with no timer would show seconds that never started.
      set({
        quest: { ...quest, exercises },
        ...(status === "running" ? setTimer({ target, exercise }) : {}),
      });

      // Deliberately not written to the quest's saved config, unlike the same sheet on the quest
      // screen. That one is configuration — posted cold, before starting, because the hero has no
      // parallel bars at home. This one is a correction for tonight, made mid-set on the movement
      // that just turned out to be out of reach, and reading a standing preference out of it pins
      // the slot: `applyQuestConfig` swaps before `currentRungFor` ever runs, so the progression
      // substitution issue #33 exists for stops applying to the one slot the hero struggled on.
      // Costing them a tap next session is the cheaper mistake; the quest screen still pins.
    },

    /**
     * The hero could not do this movement, and says so instead of typing a number.
     *
     * Writes nothing. `CHECK (resultValue > 0)` made "1" the only way past a movement out of
     * reach, and that 1 then fed muscle volume, the weak-area read and the targets it generates —
     * issue #33's second half, where the app taught its own journal a lie. A set that left no row
     * is counted by nothing, with no reader having to remember to filter it out.
     */
    skipExercise: () => {
      const { quest, currentRoundIndex, currentExerciseIndex, results } = get();
      if (!quest) return;

      // A session with nothing in it cannot be written — `createCompletedSession` refuses, and
      // the victory screen would sit on a retry button that can never succeed. So the last
      // remaining set is not skippable: the way out of a workout the hero cannot do is Quit,
      // which the pause overlay already offers with a confirmation.
      const isLastSet =
        currentExerciseIndex === quest.exercises.length - 1 &&
        currentRoundIndex === quest.rounds - 1;
      if (isLastSet && results.length === 0) return;

      const skipped = quest.exercises[currentExerciseIndex];
      if (skipped) giveUpPin(quest, skipped);

      set({
        ...advanceAfterSet(quest, currentRoundIndex, currentExerciseIndex, results),
        lastSetSkipped: true,
      });
    },

    /**
     * Not a quit: `quitSession` throws the sets away, and a hero who stops because it hurts loses
     * nothing. Nor a skip, which goes on to the next set. The session ends where it stands, the set
     * under way leaving no row, like a skip, and `saveSession` writes what is there as it would any
     * session, `ladderNeutralSets` keeping the missing rounds off the ladder.
     */
    stopForPain: () => {
      const { quest, status, prePauseStatus, lastPauseTimestamp, timerStartTimestamp } = get();
      if (!quest || status === "idle" || status === "finished") return;

      // As at every other way out of a rest: a very long hold nobody answered logs its target.
      const unanswered = holdNeedingAnswer(get());
      if (unanswered?.target) get().updateLastResult(unanswered.target.value);

      // A pause running now is not the session's: `resumeSession` is what would have counted it.
      const endTime = lastPauseTimestamp ?? Date.now();
      const resting = (status === "paused" ? prePauseStatus : status) === "resting";
      const restTaken = resting && timerStartTimestamp ? (endTime - timerStartTimestamp) / 1000 : 0;

      set({
        status: "finished",
        prePauseStatus: null,
        lastPauseTimestamp: null,
        endTime,
        restTakenSeconds: get().restTakenSeconds + Math.max(0, restTaken),
        timerStartTimestamp: null,
        timerDuration: 0,
        firstSideSeconds: null,
        stopReason: "pain",
      });
    },

    keepLongHold: () => set({ longHoldKept: true }),

    nextSide: () => {
      const running = firstSideRunning(get());
      if (!running) return;
      const { side, held } = running;

      // Moving the start back puts the clock exactly at the end of the first side, so the switch,
      // its cues and the second side all run as they do when the side is held to the end. The
      // second side is as long as the first one was: past that, the weaker side is all that
      // counts (`perSideSet`), so a longer clock would only ask for seconds nothing records.
      const first = Math.max(1, held);
      set({
        firstSideSeconds: first,
        timerStartTimestamp: Date.now() - side * 1000,
        timerDuration: side + SIDE_SWITCH_SECONDS + first,
      });
    },

    extendSide: () => {
      const running = firstSideRunning(get());
      if (!running || !canExtendSide(running.side, running.target)) return;
      // The clock alone: the slot's target stays what the next rounds, the fight and the XP read.
      set({ timerDuration: get().timerDuration + 2 * SIDE_EXTENSION_SECONDS });
    },

    skipRest: () => {
      const { status, quest, currentExerciseIndex, timerStartTimestamp, restTakenSeconds } = get();
      if (status !== "resting" || !quest) return;

      // Every way out of the rest lands here, so a very long hold the hero never answered about
      // is settled here: the target is logged, through the same action the stepper uses, which
      // also re-lands the set's banked boss hit at that value.
      const unanswered = holdNeedingAnswer(get());
      if (unanswered?.target) get().updateLastResult(unanswered.target.value);

      const nextExDef = quest.exercises[currentExerciseIndex];

      // The single exit from `resting` — the skip button and RestView's auto-advance at 0:00 both
      // land here — so it is the one place rest gets measured. `timerStartTimestamp` is pushed
      // forward by `resumeSession`, so a pause taken mid-rest is already excluded and cannot be
      // subtracted twice.
      const restTaken = timerStartTimestamp
        ? Math.max(0, (Date.now() - timerStartTimestamp) / 1000)
        : 0;

      // Nothing after it: the rest behind the last set, or a snapshot restored against a quest
      // edited shorter since. The session ends here, and the seconds spent correcting the last
      // count are not part of it, so they leave the clock the way a pause does.
      if (!nextExDef) {
        set({
          status: "finished",
          endTime: Date.now(),
          totalPausedTime: get().totalPausedTime + restTaken * 1000,
          timerStartTimestamp: null,
          timerDuration: 0,
        });
        return;
      }

      // Against the quest's number, not the clock's: "+30 s" then leaving early can still be a full
      // rest. Index 0 is the rest between rounds, which the setting does not move.
      const cutShort =
        currentExerciseIndex > 0 && quest.restSeconds - restTaken >= REST_CUT_SHORT_SECONDS;

      set({
        status: "running",
        restTakenSeconds: restTakenSeconds + restTaken,
        restsCutShort: get().restsCutShort + (cutShort ? 1 : 0),
        ...setTimer(nextExDef),
      });
    },

    addRestTime: (seconds) => {
      const { status, timerDuration } = get();
      if (status !== "resting") return;
      // Same ceiling the quest editor and the config card enforce. Without it "+30s" stacked
      // forever and the rest screen had no way out but the skip button.
      set({ timerDuration: Math.min(REST_RANGE.max, timerDuration + seconds) });
    },

    updateLastResult: (resultValue) => {
      const { results, bossFight, pendingDamage } = get();
      const last = results[results.length - 1];
      if (!last) return;

      // DB constraints require resultValue > 0.
      const safeResultValue = clampResultValue(resultValue, last.result.type, last.pricing?.style);
      const updated = {
        ...last,
        result: { ...last.result, value: safeResultValue },
      };

      set({
        results: [...results.slice(0, -1), updated],
      });

      // The hit banked for this set was computed from the pre-correction value; without this,
      // the journal recorded the corrected reps while the boss took damage for the original
      // ones. Rewind the HP the old hit removed, re-land it at the new value — same crit, so
      // the outcome the screen already celebrated only changes magnitude.
      const lastHit = pendingDamage[pendingDamage.length - 1];
      if (
        bossFight &&
        lastHit &&
        last.target &&
        lastHit.exerciseId === last.exerciseId &&
        lastHit.roundIndex === last.roundIndex
      ) {
        const rewound = {
          ...bossFight,
          currentHp: Math.min(bossFight.totalHp, bossFight.currentHp + hpTaken(lastHit)),
          defeatedAt: null,
        };
        const damageResult = computeDamage(rewound, {
          resultValue: safeResultValue,
          targetValue: last.target.value,
          prescribedValue: last.prescribed,
          muscle: lastHit.muscle ?? undefined,
          targetType: last.target.type,
          style: lastHit.style,
          perSide: last.pricing?.perSide,
          forcedCritical: lastHit.isCritical,
        });
        set({
          bossFight: {
            ...rewound,
            currentHp: damageResult.newHp,
            defeatedAt: damageResult.defeated ? new Date() : null,
          },
          lastDamageResult: damageResult,
          pendingDamage: [
            ...pendingDamage.slice(0, -1),
            {
              ...lastHit,
              damage: damageResult.damage,
              isCritical: damageResult.isCritical,
              removed: rewound.currentHp - damageResult.newHp,
            },
          ],
        });
      }
    },

    saveSession: async (feedback) => {
      // What the reducer credited, read before `end()` and before anything else can touch it.
      // This, not a sum over `gps_points`, is what the road is paid in: the raw sum counts drift
      // while the hero stood still and counts the length of a teleport the reducer broke the line
      // at, so the village would grow by a number the recap never showed. See `db/gps.ts`.
      const ground = measureGround(get().quest, get().startTime, get().endTime);

      // The ground stopped being covered when the session ended, which is earlier than this: the
      // subscriber at the bottom of this file ends the tracking the moment `status` becomes
      // "finished", because a save that sits behind the "too short to be a session?" question
      // may never be reached at all. This is the belt: `end()` is idempotent, the victory screen
      // retries `saveSession` on failure, and the flush it performs must have happened before
      // the row below claims the run.
      //
      // What it is guarding against, historically: `end()` used to live only in `quitSession`,
      // and finishing a session does not go through it, so between DONE and Continue the service
      // kept its wake lock and its 1 Hz GPS and every fix in that window was written under the
      // finished session's uuid — the recap drew the walk home as part of the outing, and
      // `durationSeconds` and the map disagreed about the same run.
      await useExpeditionStore
        .getState()
        .end()
        .catch((error: unknown) => reportError("session.endTracking", error));

      const {
        quest,
        userLevel,
        sessionUuid,
        startTime,
        endTime,
        totalPausedTime,
        restTakenSeconds,
        results,
        adventureRunStepId,
        bossFight,
        pendingDamage,
      } = get();
      if (!quest || !startTime) throw new Error("No active session");

      const measuredSeconds = clockSeconds(startTime, endTime, totalPausedTime);
      const { durationSeconds, effortCeilingSeconds } = sessionClock({
        quest,
        ground,
        measuredSeconds,
        restTakenSeconds,
      });

      const sets = toXpSets(quest, results);

      // The ground, priced once for the whole session and against what the day already paid for.
      const { outing, atTarget, prior, priced, untracedSeconds } = await outingLedger(
        quest,
        results,
        ground,
        effortCeilingSeconds,
        measuredSeconds,
        get().savedSessionId,
      );

      let xpEarned = computeSessionXp({
        sets,
        effortCeilingSeconds,
        outing,
        priorOutingSecondsToday: prior,
        userLevel,
      });

      // What the same session would have paid for hitting every target exactly. The difference is
      // the reward for going past them — surfaced on the victory screen, because an allowance the
      // hero cannot see reads as a ceiling that ate their last few reps.
      const xpAtTarget = computeSessionXp({
        sets: sets.map((set) => ({ ...set, result: set.target })),
        effortCeilingSeconds,
        outing: atTarget,
        // Undecayed on purpose: this is what the quest asked for, whatever the hero walked this
        // morning. The one thing it costs is the "beat your targets" line on a second
        // outing of the same day, which then reads zero rather than a number measured against a
        // baseline the hero never saw.
        priorOutingSecondsToday: 0,
        userLevel,
      });
      let overshootXp = Math.max(0, xpEarned - xpAtTarget);

      // Snapshot before this session's exercises land, so the village-growth diff at the
      // end reflects exactly what this save changed.
      const beforeBuildings = await getVillageBuildings();
      await claimLostRises(beforeBuildings, get().savedSessionId);
      // Read-only, and never allowed to block the save: no crest read, no crest event. Kept from
      // the first pass: a retry would read a crest that already holds this session.
      // ponytail: beforeBuildings and oldTotalXp have the same defect on a retry (read again after
      // the row is written, so the diff and the XP "before" lose what pass one wrote); fix them
      // the way crestSeenBefore is, if a retried save is ever seen with a wrong growth card.
      const crestBefore = await crestSeenOnFirstPass();
      // Same rule for the flame: before the row is written and the streak recounted, kept on retry.
      const flameBefore = await streakSeenOnFirstPass();

      // Calculate level before saving (current state)
      const oldTotalXp = await getTotalXp();
      const oldLevel = calculateLevelFromXp(oldTotalXp);

      const sessionId = await ensureSessionRow({
        questId: quest.id,
        lightened: quest.lightened === true,
        userLevel,
        // The name the session has carried since its first second. Without it the row would be
        // minted a second one at save time, and the GPS points filed under the first would
        // belong to a session that, as far as any query is concerned, never happened.
        uuid: sessionUuid ?? undefined,
        leaguesM: ground.leaguesM,
        // Beside the ground, and for the same reason: the recap replayed the fixes to time the
        // walk, and a flush that failed leaves up to thirty of them out of the table — the
        // distance still holds them, the replayed clock does not, and the pace between the two
        // is wrong with nothing on screen saying so. One writer, at save, like `leaguesM`.
        movingSeconds: ground.movingSeconds,
        // The silence the day paid (R-02), so the next outing sees the cap and the decay it spent.
        untracedSeconds,
        // Beside them, from the same reading: what the recap and the journal print for the climb.
        ascentM: ground.ascentM,
        // Which kind of session this was, decided here because here is the last place the quest
        // exists. `leaguesM` was the nearest thing to this before 0049 and it answered a
        // different question: a walk whose service never started has no ground and is still a
        // walk, and a mixed quest has ground and is still a workout.
        outing: outingLocomotion(quest),
        durationSeconds,
        xpEarned,
        feedback,
        exercises: results,
        rounds: quest.rounds,
        performedAt: new Date(startTime),
        stopReason: get().stopReason,
      });

      // The session exists now, so the hits it earned can be written and attributed to it. This
      // runs before the campaign step below, which reads the fight to decide whether the run is
      // over — the boss has to be at its true HP by then.
      await commitPendingDamage(bossFight, pendingDamage, sessionId);

      const campaign =
        adventureRunStepId != null
          ? await completeAdventureRunStep({
              runStepId: adventureRunStepId,
              completedSessionId: sessionId,
              questId: quest.id,
            })
          : null;

      const finalBlow = await dealFinalBlow(campaign, bossFight, sessionId);

      // Check for personal records
      const newRecords = await checkForNewRecords(sessionId);

      // Mark session as having new records if any were set, and say which ones: the badge in
      // the journal could only ever show that *a* record fell, never which, and this is the one
      // moment the answer exists.
      if (newRecords.length > 0) {
        await markSessionWithNewRecords(
          sessionId,
          newRecords.map((record) =>
            record.exerciseId == null
              ? { t: record.recordType }
              : { t: record.recordType, e: record.exerciseId },
          ),
        );
      }

      // What the session was best at, for the nights that broke nothing. `newRecords` is passed
      // rather than branched on here: "a record already fell" is one of that function's four
      // honesty gates, and they are worth reading in one place.
      const standing = await getSessionStanding(sessionId, newRecords);

      // The variations tonight's sets just unlocked. Same question as the records above — what
      // did *this* session change — so it is answered in the same place, from the journal.
      const newRungs = await checkForNewRungs(sessionId);
      // And the slots that held the cap for three sessions: the rung above, one tap away.
      // Never fails a logged session: a quest that cannot be read just offers nothing.
      const capOffers = await checkCapOffers(quest.id, quest.exercises, userLevel).catch(
        (e: unknown) => {
          reportError("session.capOffers", e);
          return [];
        },
      );

      // Update streak cache
      const streakAfter = await updateStreakAfterSession();

      // The widgets read straight from the DB, but only on an OS-driven tick or a poke —
      // a finished session is one of the moments their numbers can move.
      // Non-blocking: never fail a logged session over a widget redraw.
      requestWidgetsUpdate().catch((e) => reportError("widget.update", e));
      // Check for new achievements (on the base session XP, before the oath bonus).
      // `startTime`, not `new Date()`: the session row is written with the start too, and the
      // time-of-day achievements read the hour off this. A workout begun at 06:40 and finished
      // at 07:05 is an early bird; reading the clock at save time said otherwise.
      const newAchievements = await checkForNewAchievements({
        durationSeconds,
        xpEarned,
        performedAt: new Date(startTime),
        questId: quest?.id ?? null,
        // The same marker the row carries. Two of the badges are about a *workout* lasting an
        // hour, and an hour of walking was unlocking them.
        outing: outingLocomotion(quest),
      });

      // Oath progress is derived; this only catches the moment it tips over. The bonus
      // credit runs inside checkOathFulfilled's own transaction, atomically with marking
      // the oath fulfilled — a crash between the two would otherwise lose the bonus for
      // good, since a fulfilled oath is a no-op on every later call.
      // Once a week: a second oath kept the same week is fulfilled and this is never called.
      let oathBonusXp = 0;
      const fulfilledOath = await checkOathFulfilled((tx) => {
        // What the ceiling leaves room for: the row is clamped (`addBonusXpToSession`), and the
        // oath's card must say what the row received, not what the rule promised.
        // ponytail: a session already at the ceiling credits 0 and the card then reads "already
        // earned this week". No training reaches 2000; give it its own line if one ever does.
        oathBonusXp = Math.min(OATH_XP_BONUS, MAX_SESSION_XP - xpEarned);
        return addBonusXpToSession(sessionId, OATH_XP_BONUS, tx);
      });

      // A fulfilled oath pays a mini-boss-sized bonus. Added to the tip-over session row so
      // total XP (a SUM over sessions) and the level below pick it up with no extra state.
      if (oathBonusXp > 0) {
        xpEarned += oathBonusXp;
      }

      // The Triumph pays the same way the oath does: onto the killing session's row, so total XP
      // and the level pick it up with no extra state.
      xpEarned += await payTriumphBonus(bossFight, finalBlow, sessionId);

      // The ceiling belongs here, not inside `computeSessionXp`: the two flat bonuses land
      // after it, and a cap applied before them capped nothing — the old `min(5000)`
      // let a session reach 7850. Everything that can add XP has now been added.
      xpEarned = Math.min(MAX_SESSION_XP, xpEarned);
      overshootXp = Math.min(overshootXp, xpEarned);

      // Level after all XP (base + any oath bonus) is settled.
      const newTotalXp = oldTotalXp + xpEarned;
      const newLevel = calculateLevelFromXp(newTotalXp);
      const levelUp = newLevel > oldLevel ? { oldLevel, newLevel } : null;

      // The village's own "grand moment": crossing a tier is bigger than any one
      // building leveling up, but the per-building diff below can't see it.
      const tierUp = diffVillageTier(oldLevel, newLevel);

      // Everything that could move a building's level (volume, boss count, village tier)
      // is settled now, so this is the one honest "after" snapshot for the diff.
      //
      // The short-lived memos have to go first. They hold aggregates like the hero's level (the
      // village tier and the campfire) for 5 s on the assumption that nothing changes them
      // faster than that — true everywhere except right here, where a whole session lands
      // between two reads seconds apart. Without this, "after" once replayed the pre-session
      // volumes and no muscle-driven building ever appeared to grow on the victory screen.
      clearShortLivedQueries();

      // A different cache, and a different reason. `getQuestById` memoizes a resolved quest per
      // (id, level) with no TTL, and what it resolves now depends on the journal: the third
      // on-target session earns a rung, which is exactly when a slot should stop being substituted
      // down (issue #33). Without this the hero climbs and keeps being handed the easier movement
      // until the app restarts.
      invalidateQuestTemplates();

      const afterBuildings = await getVillageBuildings();
      const villageGrowth = diffVillageGrowth(beforeBuildings, afterBuildings);
      await markFirstBuilds(beforeBuildings, afterBuildings);
      const crestAfter = await readCrest();
      const shown = await readBigFeastsShown();
      const saved: SaveResult = {
        sessionId,
        xpEarned,
        outing: priced,
        newRecords,
        standing,
        newRungs,
        capOffers,
        newAchievements,
        fulfilledOath,
        oathBonusXp,
        overshootXp,
        campaign,
        levelUp,
        heroXp: { before: oldTotalXp, after: newTotalXp },
        tierUp,
        villageGrowth,
        ...flameFacts(flameBefore, streakAfter, await weekCountAfter(flameBefore)),
        crestEvents: diffCrest(crestBefore, crestAfter),
        crestReveal: crestReveal(crestAfter, shown),
        crestLegendary: legendaryNews(crestAfter, shown),
        rareCoat: rareCoatNews(crestAfter, shown),
        ...(await villageNewsOrNone(shown, crestAfter?.animal ?? null)),
        bigFeastsShown: shown,
      };
      set({ savedResult: saved });
      return saved;
    },
  })),
);

// The expedition store cannot import this one (this one imports it: a require cycle), so this is
// where it learns how long the hero has been out and who concludes an outing from the notification.
bindSession({
  recordedSeconds: recordedDurationSeconds,
  completeOuting: () => useSessionStore.getState().completeOuting(),
});

/**
 * Take a logged session back out of the journal, from any screen that offers it.
 *
 * The one door for both: the history's delete and the victory screen's "don't keep it". The row
 * and what it stored are undone by `deleteSession`; this is the rest of what `saveSession` touched
 * on the way out, so the streak, the quest resolutions and the widgets stop counting it too.
 */
export async function forgetSession(sessionId: number): Promise<"deleted" | "locked"> {
  const outcome = await deleteSession(sessionId);
  if (outcome === "locked") return outcome;
  clearShortLivedQueries();
  invalidateQuestTemplates();
  await updateStreakAfterSession();
  requestWidgetsUpdate().catch((e) => reportError("widget.update", e));
  return outcome;
}

/**
 * The first second of a session, which counts as progress.
 *
 * Everything else the subscriber watches is a *change* to a session already written down, so a
 * run that never reached its second exercise was never written down at all: an expedition is one
 * round of one movement with no rest, nothing else ever moves, and a walk the app was killed
 * during could not be resumed — its trace, having no snapshot to name it, swept as an orphan by
 * the very hook that exists to save it. Strength quests had the same hole for their opening set.
 *
 * Every door into running counts, not only the countdown. An outing goes straight from `idle`,
 * having no countdown to leave, and a session started from Home while the victory screen is
 * still up goes from `finished`.
 */
function justStarted(curr: SessionStatus, prev: SessionStatus): boolean {
  return curr === "running" && (prev === "idle" || prev === "finished" || prev === "countdown");
}

/**
 * "+10s" on a side or on a rest, which moves the clock and nothing else. Within one status: a clock
 * that changes with it is the next step starting.
 */
function clockExtended(
  curr: Pick<SessionState, "status" | "timerDuration">,
  prev: Pick<SessionState, "status" | "timerDuration">,
): boolean {
  return curr.status === prev.status && curr.timerDuration !== prev.timerDuration;
}

/** "Not for me" took steps out of a running warm-up, which moves no index the save watches. */
function warmupShortened(
  curr: { status: SessionStatus; warmupLength: number },
  prev: { warmupLength: number },
): boolean {
  return curr.status === "warmup" && curr.warmupLength < prev.warmupLength;
}

// Subscribe to session state changes and auto-save for crash recovery
useSessionStore.subscribe(
  (state) => ({
    status: state.status,
    currentRoundIndex: state.currentRoundIndex,
    currentExerciseIndex: state.currentExerciseIndex,
    resultsCount: state.results.length,
    // A mid-session swap moves none of the above, and a recovery that missed it hands the hero
    // back the movement they just refused.
    exerciseIds: state.quest?.exercises.map((qex) => qex.exercise.id),
    // "Not for me" shortens the warm-up and moves nothing else; a recovery that missed it plays
    // the movement the hero just set aside.
    warmupLength: state.warmupSequence.length,
    // "Keep it" on a long hold moves nothing above, and a recovered rest would log the target.
    longHoldKept: state.longHoldKept,
    // "Next side" moves nothing above either, and a recovery that missed it would credit a
    // first side the hero cut short.
    firstSideSeconds: state.firstSideSeconds,
    // Nor does "+10s" on a side or on a rest: only the clock gets longer.
    timerDuration: state.timerDuration,
  }),
  async (curr, prev) => {
    const state = useSessionStore.getState();

    // Clear saved session when session ends or is idle
    if (curr.status === "idle" || curr.status === "finished") {
      if (prev.status !== "idle" && prev.status !== "finished") {
        // The service, the wake lock and the 1 Hz GPS stop when the session is over, not when
        // the victory screen's question is answered. `saveSession` used to be the only end of
        // that road, and it sits behind the "too short to be a session?" prompt: a hero who
        // abandoned after 30 s, tapped DONE and backgrounded the app without answering kept a
        // permanent notification and a live trace until the process died, and "Keep" twenty
        // minutes later credited the walk home.
        await useExpeditionStore
          .getState()
          .end()
          .catch((error: unknown) => reportError("session.endTracking", error));
        try {
          await preferences.clearSavedSession();
        } catch (error) {
          // A slot that will not clear offers the hero a session they already finished.
          reportError("session.clearSavedSession", error);
        }
      }
      return;
    }

    // Save session state on meaningful changes
    if (
      !state.quest ||
      !state.startTime ||
      curr.status === "countdown" // Don't save during countdown
    ) {
      return;
    }

    // Debounce saves - only save when exercise/round changes or on pause
    const hasProgressed =
      justStarted(curr.status, prev.status) ||
      curr.currentRoundIndex !== prev.currentRoundIndex ||
      curr.currentExerciseIndex !== prev.currentExerciseIndex ||
      curr.resultsCount !== prev.resultsCount ||
      // A movement swapped mid-session — a quest *arriving* is not progress, its start is.
      (prev.exerciseIds !== undefined && String(curr.exerciseIds) !== String(prev.exerciseIds)) ||
      warmupShortened(curr, prev) ||
      curr.longHoldKept !== prev.longHoldKept ||
      curr.firstSideSeconds !== prev.firstSideSeconds ||
      clockExtended(curr, prev) ||
      curr.status === "paused" ||
      // Leaving the pause too: a recovery reads a paused snapshot as a session still paused.
      prev.status === "paused";

    if (hasProgressed) {
      try {
        // Typed, so a field added to SavedSessionState fails to compile until it is written here.
        const savedState: SavedSessionState = {
          quest: state.quest,
          userLevel: state.userLevel,
          sessionUuid: state.sessionUuid,
          adventureRunStepId: state.adventureRunStepId,
          bossFight: state.bossFight,
          bossStartHp: state.bossStartHp,
          pendingDamage: state.pendingDamage,
          lastDamageResult: state.lastDamageResult,
          status: state.status,
          prePauseStatus: state.prePauseStatus,
          warmupSequence: state.warmupSequence,
          warmupIndex: state.warmupIndex,
          warmupPrep: state.warmupPrep,
          warmupSessionsBefore: state.warmupSessionsBefore,
          currentRoundIndex: state.currentRoundIndex,
          currentExerciseIndex: state.currentExerciseIndex,
          startTime: state.startTime,
          endTime: state.endTime,
          totalPausedTime: state.totalPausedTime,
          restTakenSeconds: state.restTakenSeconds,
          timerStartTimestamp: state.timerStartTimestamp,
          timerDuration: state.timerDuration,
          results: state.results,
          lastSetSkipped: state.lastSetSkipped,
          longHoldKept: state.longHoldKept,
          firstSideSeconds: state.firstSideSeconds,
          goal: state.goal,
          gps: state.gps,
          savedAt: Date.now(),
        };
        await preferences.setSavedSession(JSON.stringify(savedState));
      } catch (error) {
        // This is the whole crash-recovery safety net. If it stops writing, nothing looks
        // wrong until the app dies mid-session and the workout is gone.
        reportError("session.saveSnapshot", error);
      }
    }
  },
  { equalityFn: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
);
