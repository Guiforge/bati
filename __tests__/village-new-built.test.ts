import type { BuildingId } from "@/src/engine/scene/types";
import { planArrivals } from "@/src/village/newBuilt";

const id = (s: string) => s as BuildingId;
const all = () => true;

describe("planArrivals: a first construction is celebrated on arrival, without a tap", () => {
  test.failing("a code with a plot at the drawn level plays", () => {
    expect(planArrivals([id("forge")], all, false)).toEqual({
      play: ["forge"],
      announce: [],
      forget: ["forge"],
    });
  });

  test.failing("two play at most: the others are announced", () => {
    const r = planArrivals([id("forge"), id("farm"), id("well")], all, false);
    expect(r.play).toEqual(["forge", "farm"]);
    expect(r.announce).toEqual(["well"]);
    expect(r.forget).toEqual(["forge", "farm", "well"]);
  });

  test.failing("a code with no plot at the drawn level is announced, not played", () => {
    const r = planArrivals([id("forge"), id("farm")], (x) => x !== "forge", false);
    expect(r.play).toEqual(["farm"]);
    expect(r.announce).toEqual(["forge"]);
  });

  test.failing("a level celebration due shows the building: no second celebration, the codes are still forgotten", () => {
    expect(planArrivals([id("forge"), id("farm")], all, true)).toEqual({
      play: [],
      announce: [],
      forget: ["forge", "farm"],
    });
  });

  test("nothing built, nothing to do", () => {
    expect(planArrivals([], all, false)).toEqual({ play: [], announce: [], forget: [] });
  });

  test.failing("a repeated code counts once", () => {
    expect(planArrivals([id("forge"), id("forge")], all, false).play).toEqual(["forge"]);
  });
});
