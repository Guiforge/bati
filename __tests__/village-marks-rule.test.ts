// G8L-90: who wears the opening's roof coins. A coin's colour, figure and what it keeps off are the engine's
// (village-engine-marks-rule).
import { bestOf } from "@/components/village/training";

describe("bestOf, the roof coins' order", () => {
  test("higher rank first, then the fixed order: trained buildings before starters", () => {
    expect(
      bestOf({ tent: 5, druid_grove: 5, windmill: 5, farm: 6, quarry: 4 }).slice(0, 3),
    ).toEqual(["farm", "windmill", "druid_grove"]);
  });

  test("only ten-rank buildings once three stand, every ladder before that (level 1)", () => {
    expect(bestOf({ fountain: 3, heroes_hall: 5, tent: 2, farm: 2, well: 2 })).toEqual([
      "well",
      "farm",
      "tent",
    ]);
    // two ten-rank buildings: the deeds fill in, deeds before starters
    expect(bestOf({ heroes_hall: 1, tent: 1, training_dummy: 1 })).toEqual([
      "heroes_hall",
      "tent",
      "training_dummy",
    ]);
  });

  test("a building held last keeps its coin while it is still tied for third", () => {
    // quarry comes before windmill in the fixed order, yet the windmill was shown and is still tied
    const ranks = { well: 7, farm: 7, quarry: 6, windmill: 6 };
    expect(bestOf(ranks).slice(0, 3)).toEqual(["well", "farm", "quarry"]);
    expect(bestOf(ranks, ["windmill", "well", "farm"]).slice(0, 3)).toEqual([
      "well",
      "farm",
      "windmill",
    ]);
    // overtaken, it gives way
    expect(bestOf({ ...ranks, quarry: 7 }, ["windmill", "well", "farm"]).slice(0, 3)).toEqual([
      "well",
      "farm",
      "quarry",
    ]);
  });

  test("the heart and the unbuilt wear none", () => {
    expect(bestOf({ campfire: 9, tent: 1, forge: 0 })).toEqual(["tent"]);
  });
});
