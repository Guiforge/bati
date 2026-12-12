jest.mock("../db/client", () => ({ db: {}, schema: {}, transactionOrFallback: jest.fn() }));

import { TRIUMPH_XP_BONUS } from "../db/bossFights";
import { UNTRACED_PAID_SECONDS_PER_DAY } from "../db/completed";
import { HAND_PAID_MAX } from "../db/handEntryRules";
import { OATH_XP_BONUS } from "../db/oaths";
import type { DifficultyCode, ExerciseStyle } from "../db/schema";
import {
  computeSessionXp,
  HAND_ENTRY_XP,
  MAX_SESSION_XP,
  OVERSHOOT_ALLOWANCE,
  SPEED_ALLOWANCE,
} from "../db/xp";
import de from "../locales/de.json";
import en from "../locales/en.json";
import es from "../locales/es.json";
import fr from "../locales/fr.json";
import ru from "../locales/ru.json";
import zh from "../locales/zh.json";

// The page where the hero reads how XP is counted. It said "capped at four hours" for months while
// the app paid two: nothing tied the sentence to the code. The figures below come out of the
// formula itself, so moving a weight turns the copy red in the six languages.

/** What 100 sets of 10 reps at 3 s are worth, in XP per rep of a medium exercise. */
function rate(
  difficulty: DifficultyCode = "medium",
  userLevel: DifficultyCode = "medium",
  style: ExerciseStyle = "strength",
): number {
  const set = {
    exercise: { secondsPerRep: 3, difficulty, style },
    target: { type: "reps" as const, value: 10 },
    result: { type: "reps" as const, value: 10 },
  };
  const sets = Array.from({ length: 50 }, () => set);
  return (
    computeSessionXp({ sets, effortCeilingSeconds: Number.POSITIVE_INFINITY, userLevel }) / 500
  );
}

const FIGURES: [keyof typeof en.xp, () => number[]][] = [
  ["unit_body", () => [3 * 12 * rate(), 20 * rate()]],
  ["promise_body", () => [Math.round((OVERSHOOT_ALLOWANCE - 1) * 100)]],
  ["speed_body", () => [SPEED_ALLOWANCE]],
  ["rest_body", () => [UNTRACED_PAID_SECONDS_PER_DAY / 3600]],
  [
    "movement_body",
    () => [rate("easy"), rate("hard"), rate("medium", "easy"), rate("medium", "hard")],
  ],
  ["hand_title", () => [HAND_ENTRY_XP]],
  ["hand_body", () => [HAND_PAID_MAX]],
  ["bonus_body", () => [OATH_XP_BONUS, TRIUMPH_XP_BONUS, MAX_SESSION_XP]],
  ["ceiling_title", () => [MAX_SESSION_XP]],
];

/** Every figure in a sentence, whatever the language puts in it: "2 000", "2,000", "0,8". */
const figuresOf = (text: string): number[] =>
  (text.replace(/(\d)[\s.,](?=\d{3}\b)/g, "$1").match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) =>
    Number(n.replace(",", ".")),
  );

describe.each([
  ["de", de],
  ["en", en],
  ["es", es],
  ["fr", fr],
  ["ru", ru],
  ["zh", zh],
])("the XP page in %s", (_lang, locale) => {
  test.each(FIGURES)("%s carries the figures the code uses", (key, figures) => {
    expect(figuresOf(locale.xp[key])).toEqual(expect.arrayContaining(figures()));
  });
});

test("stretches and yoga count for half, as the page says", () => {
  expect(rate("medium", "medium", "yoga")).toBe(0.5);
});
