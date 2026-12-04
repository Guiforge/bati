/** @jest-environment node */
// tools/engine/stages.ts: the stage a rank shows, the what-if `--stage-map`, and the rank drawn to show it.
import assert from "node:assert/strict";
import {
  drawnRank,
  OLD_STAGE_MAP,
  reachedStages,
  stageFor,
  stageMapOf,
} from "@/tools/engine/stages";

const need = (raw: string) => {
  const m = stageMapOf(raw);
  assert(m);
  return m;
};
const APP = need("2-4-6-8");
const OLD = need("old");
const LOW = need("1-2-3-4");

describe("stageMapOf", () => {
  test("names the first rank of each stage: the app's map, the map before G8L-77, a tight one", () => {
    expect(APP).toEqual({ rough: 1, solid: 3, grand: 5, legendary: 7, mythic: 9 });
    expect(OLD).toEqual({ rough: 1, solid: 3, grand: 5, legendary: 7, mythic: 10 });
    expect(need(OLD_STAGE_MAP)).toEqual(OLD);
    expect(LOW).toEqual({ rough: 1, solid: 2, grand: 3, legendary: 4, mythic: 5 });
  });

  test.each(["", "x", "2-4-6", "2-4-6-8-9", "4-3-5-6", "2-2-4-6", "0-2-4-6", "2-4-6-10"])(
    "%j is not four rising ranks under 10",
    (raw) => expect(stageMapOf(raw)).toBeNull(),
  );
});

describe("drawnRank", () => {
  test("leaves a rank alone when the what-if map agrees with the app's", () => {
    for (let r = 0; r <= 10; r++) expect(drawnRank("quarry", r, APP)).toBe(r);
  });

  test("a map that lowers the mythic stage draws the app's last rank of the stage it gives", () => {
    // the old map shows rank 9 as legendary, the app shows it as mythic: draw rank 8, the app's legendary
    expect(drawnRank("quarry", 9, OLD)).toBe(8);
    expect(stageFor("quarry", 8)).toBe("legendary");
  });

  test("a map that raises a stage draws the app's first rank of it", () => {
    // rank 4 is legendary on the tight map, solid in the app: draw rank 7, the app's first legendary
    expect(drawnRank("quarry", 4, LOW)).toBe(7);
    expect(stageFor("quarry", 7)).toBe("legendary");
  });

  test("rank 0, an upgrade, a deed and a name that is no building are never moved", () => {
    const map = LOW;
    expect(drawnRank("quarry", 0, map)).toBe(0);
    expect(drawnRank("watchtower", 2, map)).toBe(2);
    expect(drawnRank("dragon_lair", 4, map)).toBe(4);
    expect(drawnRank("monument", 4, map)).toBe(4);
  });
});

describe("reachedStages", () => {
  test("a ten-rank building reaches all five, a deed skips legendary, an upgrade reaches the base's stages", () => {
    expect(reachedStages("quarry")).toEqual(["rough", "solid", "grand", "legendary", "mythic"]);
    expect(reachedStages("dragon_lair")).toEqual(["rough", "solid", "grand", "mythic"]);
    expect(reachedStages("watchtower")).toEqual(["rough", "solid", "grand", "legendary", "mythic"]);
  });

  test("the monument has no ladder", () => {
    expect(reachedStages("monument" as never)).toEqual([]);
  });
});
