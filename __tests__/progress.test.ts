import {
  behindOnAnyBranch,
  isOldRecord,
  ladderPosition,
  PROGRESSION_SESSIONS_REQUIRED,
  rungProgress,
  STALE_RECORD_DAYS,
  targetToBeat,
  toBeat,
} from "../db/progress";

const DAY = 24 * 60 * 60 * 1000;
const now = new Date("2026-10-16T12:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * DAY);

describe("toBeat", () => {
  test("a movement never logged is beaten by one", () => {
    expect(toBeat({ best: null, last: null, seasonBest: null, recordAt: null }, now)).toBe(1);
    expect(targetToBeat(null)).toBe(1);
  });

  test("a recent record is beaten by one more", () => {
    expect(toBeat({ best: 20, last: 12, seasonBest: 20, recordAt: daysAgo(10) }, now)).toBe(21);
  });

  test("an old record not matched this season gives the season's best", () => {
    expect(toBeat({ best: 60, last: 30, seasonBest: 45, recordAt: daysAgo(300) }, now)).toBe(46);
  });

  test("an old record with no season gives the last result", () => {
    expect(toBeat({ best: 60, last: 30, seasonBest: null, recordAt: daysAgo(300) }, now)).toBe(31);
  });
});

test("a record is old only past STALE_RECORD_DAYS", () => {
  const at = (d: number) => ({ best: 9, last: 9, seasonBest: null, recordAt: daysAgo(d) });
  expect(isOldRecord(at(STALE_RECORD_DAYS), now)).toBe(false);
  expect(isOldRecord(at(STALE_RECORD_DAYS + 1), now)).toBe(true);
});

test("rungProgress: three of the last five sessions earn the rung", () => {
  const [o, x] = [true, false];
  expect(rungProgress([])).toBe(0);
  expect(rungProgress([o, o, o])).toBe(3);
  expect(rungProgress([o, x, o, x, o])).toBe(3);
  // The third hit is the sixth session back: too old.
  expect(rungProgress([o, x, o, x, x, o])).toBe(2);
  expect(rungProgress([x, o, o])).toBe(2);
});

test("rungProgress never promises a rung that the sessions left would not earn", () => {
  for (let bits = 0; bits < 2 ** 7; bits++) {
    const flags = Array.from({ length: 7 }, (_, i) => Boolean(bits & (1 << i)));
    const left = PROGRESSION_SESSIONS_REQUIRED - rungProgress(flags);
    const after = (n: number) => rungProgress([...Array<boolean>(n).fill(true), ...flags]);
    expect(after(left)).toBe(PROGRESSION_SESSIONS_REQUIRED);
    // One fewer is not enough. Earned already: there is no "one fewer" to check.
    expect(left === 0 || after(left - 1) < PROGRESSION_SESSIONS_REQUIRED).toBe(true);
  }
});

describe("ladderPosition", () => {
  const chain = [1, 2, 3];
  test("an earned rung puts itself and everything under it behind the hero", () => {
    expect(ladderPosition(chain, new Set([2]), new Map())).toBe(2);
  });
  test("one clean windowed session puts what is under it behind", () => {
    expect(ladderPosition(chain, new Set(), new Map([[3, [false, true]]]))).toBe(2);
  });
  test("nothing means the first rung", () => {
    expect(ladderPosition(chain, new Set(), new Map())).toBe(0);
  });
});

describe("behindOnAnyBranch", () => {
  // 1 -> 2 -> 3 and 1 -> 4: a fork under 1.
  const rows = [
    { id: 1, prerequisiteExerciseId: null },
    { id: 2, prerequisiteExerciseId: 1 },
    { id: 3, prerequisiteExerciseId: 2 },
    { id: 4, prerequisiteExerciseId: 1 },
  ];
  test("an owned rung puts its ancestors behind on every branch, not its siblings", () => {
    expect([...behindOnAnyBranch(rows, new Set([4]), new Map())].sort()).toEqual([1, 4]);
    expect(
      ladderPosition(
        [1, 2, 3],
        new Set(),
        new Map(),
        behindOnAnyBranch(rows, new Set([4]), new Map()),
      ),
    ).toBe(1);
  });
  test("a clean session puts the ancestors behind, not the movement", () => {
    expect([...behindOnAnyBranch(rows, new Set(), new Map([[3, [true]]]))].sort()).toEqual([1, 2]);
  });
});
