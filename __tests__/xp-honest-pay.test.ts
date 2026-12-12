import assert from "node:assert/strict";
import type { Quest } from "@/db/quests";
import type { DifficultyCode } from "@/db/schema";
import { GOLDEN_NOW, pinClock } from "./helpers/goldenHero";
import { clientMock, createTestDb } from "./helpers/testDb";

jest.mock("@/src/widget", () => ({ requestWidgetsUpdate: jest.fn().mockResolvedValue(undefined) }));

/**
 * Waiting earns nothing, rest costs nothing, and the work done is paid.
 *
 * The clock bounds XP so that a session tapped through is not paid as training. That bound was
 * only ever tested from the cheater's side, with the formula stubbed in the store's own suite, and
 * it took XP from honest heroes for months: a fast one lost a sixth of a quest, and one who rested
 * three minutes between sets was paid 10 XP for a whole session. So both sides live here, on the
 * real store, the real database and the real formula: tightening one breaks the other.
 */
type Played = { quest: Quest; level: DifficultyCode };
type Pace = {
  secondsPerRep: (catalogue: number) => number;
  rest: (prescribed: number) => number;
  hold?: number;
};

const FAST_LONG_RESTS: Pace = { secondsPerRep: () => 1, rest: () => 300 };
const AS_WRITTEN: Pace = { secondsPerRep: (s) => s, rest: (s) => s };

const t = createTestDb();
let now = GOLDEN_NOW;
const played: Played[] = [];

const store = () =>
  (require("../stores/session") as typeof import("../stores/session")).useSessionStore;
const xp = () => require("../db/xp") as typeof import("../db/xp");

function pass(seconds: number) {
  now += seconds * 1000;
  jest.setSystemTime(now);
}

/** The seconds one set takes at this pace. */
function setSeconds({ exercise, target }: Quest["exercises"][number], pace: Pace): number {
  const perUnit = target.type === "time" ? 1 : pace.secondsPerRep(exercise.secondsPerRep);
  return target.value * (exercise.perSide ? 2 : 1) * perUnit * (pace.hold ?? 1);
}

/** One step of the session: the start screen, a rest, or a set done at its target. */
function advance(pace: Pace) {
  const s = store().getState();
  if (s.status === "countdown") return s.finishCountdown();
  if (s.status === "resting") {
    pass(pace.rest(s.timerDuration));
    return s.skipRest();
  }
  const slot = s.quest?.exercises[s.currentExerciseIndex];
  if (s.status !== "running" || !slot) throw new Error(`unexpected status ${s.status}`);
  pass(setSeconds(slot, pace));
  s.completeExercise(slot.target.value);
}

/** Plays a quest to the end at its targets, through the store's own actions, and saves it. */
async function play({ quest, level }: Played, pace: Pace) {
  const S = store();
  await S.getState().startSession(quest, level);
  for (let step = 0; S.getState().status !== "finished"; step++) {
    assert(step < 1000, "the session never ended");
    advance(pace);
  }
  const saved = await S.getState().saveSession(null);
  const { getCompletedSessionById } =
    require("../db/completed") as typeof import("../db/completed");
  const row = await getCompletedSessionById(saved.sessionId);
  return { victory: saved.xpEarned, journal: row?.xpEarned };
}

/** What the sets of a quest are worth when no clock has a say. */
function worth({ quest, level }: Played): number {
  return xp().computeSessionXp({
    sets: Array.from({ length: quest.rounds }, () =>
      quest.exercises.map(({ exercise, target }) => ({ exercise, target, result: target })),
    ).flat(),
    effortCeilingSeconds: Number.POSITIVE_INFINITY,
    userLevel: level,
  });
}

async function underpaid(pace: Pace): Promise<string[]> {
  const out: string[] = [];
  for (const p of played) {
    const { victory, journal } = await play(p, pace);
    const expected = worth(p);
    if (victory !== expected || journal !== expected) {
      out.push(
        `${p.quest.enTitle} (${p.level}): ${expected} due, ${victory} paid, ${journal} kept`,
      );
    }
  }
  return out;
}

beforeAll(async () => {
  jest.resetModules();
  jest.doMock("../db/client", () => clientMock(t));
  pinClock();
  const { preferences } = require("../db/preferences") as typeof import("../db/preferences");
  // Off: the warm-up's minutes are on the clock, and they hid the fast hero's loss.
  await preferences.setWarmupEnabled(false);
  const { getQuestById, listQuestTemplates } =
    require("../db/quests") as typeof import("../db/quests");
  // Read before anything is played, so no session moves the next one's targets.
  for (const template of await listQuestTemplates()) {
    for (const level of ["easy", "medium", "hard"] as const) {
      const quest = await getQuestById(template.id, level);
      assert(quest);
      // Ground is paid by its trace, not by its targets: `db-expeditions` and `store-session`.
      if (quest.exercises.every((slot) => slot.exercise.style !== "expedition")) {
        played.push({ quest, level });
      }
    }
  }
});

afterAll(() => {
  jest.useRealTimers();
  t.close();
});

test("every seeded workout pays its targets in full at one second a rep and five minutes of rest", async () => {
  expect(played.length).toBeGreaterThan(90);
  expect(await underpaid(FAST_LONG_RESTS)).toEqual([]);
}, 60_000);

test("every seeded workout pays its targets in full at the catalogue's tempo", async () => {
  expect(await underpaid(AS_WRITTEN)).toEqual([]);
}, 60_000);

test("waiting pays nothing more, and tapping through pays next to nothing", async () => {
  const quest = played.reduce((best, p) => (worth(p) > worth(best) ? p : best));
  const hours = await play(quest, { ...AS_WRITTEN, rest: () => 3 * 60 * 60 });
  expect(hours.victory).toBe(worth(quest));

  const tapped = await play(quest, { secondsPerRep: () => 1, rest: () => 1, hold: 0.02 });
  expect(tapped.victory).toBeLessThan(worth(quest) / 5);
});
