/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { validateContent } from "@/tools/engine/validate";
import { WALKERS } from "./helpers/walkingContent";

const real = () => JSON.parse(readFileSync("content/village/behaviours/trade.json", "utf8"));
const errorsOf = (data: unknown) => validateContent("trade", data);
const pathsOf = (data: unknown) => errorsOf(data).map((e) => e.path);
// G8L-19b: maxMovers 4 to 8; G8L-25b: the fire is no longer a shared place
const good = {
  maxMovers: 8,
  horizonMs: 14000,
  favourScale: 0.35,
  maxLegs: 4,
  nudge: 4,
  speedJitter: 0.1,
  headStartMs: 2000,
  rankLeadMs: 120,
  longWalkCells: 4,
  partyHeadStartMs: 1500,
  // 2026-12-27: the well, the gate and the hall too, so a trader whose own places are full or behind a roof has a trip to take
  sharedPlaces: ["place:square", "building:well", "place:gate", "building:heroes_hall"],
  offVeilPlaces: ["place:fire"],
  costs: { road: 1, bridge: 1, grass: 3 },
};
const quality = () => JSON.parse(readFileSync("content/village/map/quality.json", "utf8"));

describe("trade schema", () => {
  test("the real trade.json is valid with the legacy numbers", () => {
    expect(errorsOf(real())).toEqual([]);
    expect(real()).toEqual(good);
  });

  test("the boundary values have no error", () => {
    expect(
      errorsOf({
        ...good,
        favourScale: 1,
        nudge: 0,
        speedJitter: 0,
        headStartMs: 0,
        rankLeadMs: 0,
      }),
    ).toEqual([]);
  });

  test("zero maxMovers is reported at trade.maxMovers", () => {
    expect(pathsOf({ ...good, maxMovers: 0 })).toEqual(["trade.maxMovers"]);
  });

  test("a favourScale of 0 or above 1 is reported at trade.favourScale", () => {
    expect(pathsOf({ ...good, favourScale: 0 })).toEqual(["trade.favourScale"]);
    expect(pathsOf({ ...good, favourScale: 1.5 })).toEqual(["trade.favourScale"]);
  });

  test("a speedJitter of 1 is reported at trade.speedJitter", () => {
    expect(pathsOf({ ...good, speedJitter: 1 })).toEqual(["trade.speedJitter"]);
  });

  test("a negative nudge is reported at trade.nudge", () => {
    expect(pathsOf({ ...good, nudge: -1 })).toEqual(["trade.nudge"]);
  });

  test("a fractional maxLegs is reported at trade.maxLegs", () => {
    expect(pathsOf({ ...good, maxLegs: 2.5 })).toEqual(["trade.maxLegs"]);
  });

  test("a zero grass cost is reported at trade.costs.grass", () => {
    expect(pathsOf({ ...good, costs: { road: 1, bridge: 1, grass: 0 } })).toEqual([
      "trade.costs.grass",
    ]);
  });

  test("an unknown key is reported at trade", () => {
    expect(pathsOf({ ...good, extra: 1 })).toEqual(["trade"]);
  });

  // G8L-28: maxMovers is the planner's own ceiling when walkers are on, the walking fixture's rich count; whether anyone
  // walks is said once, by quality.json's walkersPerWave (0 everywhere until a painted walk cycle, engine-shipped-walkers)
  test("maxMovers is the walking fixture's rich walkersPerWave, at or above the shipped one", () => {
    expect(real().maxMovers).toBe(WALKERS.rich);
    expect(real().maxMovers).toBeGreaterThanOrEqual(quality().rich.walkersPerWave);
  });

  test("longWalkCells must be a positive integer, reported at trade.longWalkCells", () => {
    expect(pathsOf({ ...good, longWalkCells: 0 })).toEqual(["trade.longWalkCells"]);
    expect(pathsOf({ ...good, longWalkCells: 4.5 })).toEqual(["trade.longWalkCells"]);
  });

  test("partyHeadStartMs must be a non-negative integer, reported at trade.partyHeadStartMs", () => {
    expect(pathsOf({ ...good, partyHeadStartMs: -1 })).toEqual(["trade.partyHeadStartMs"]);
    expect(errorsOf({ ...good, partyHeadStartMs: 0 })).toEqual([]);
  });

  test("sharedPlaces needs one place or building ref, reported at trade.sharedPlaces", () => {
    expect(pathsOf({ ...good, sharedPlaces: [] })).toEqual(["trade.sharedPlaces"]);
    expect(pathsOf({ ...good, sharedPlaces: ["place:square", "square"] })).toEqual([
      "trade.sharedPlaces.1",
    ]);
    expect(errorsOf({ ...good, sharedPlaces: ["building:forge"] })).toEqual([]);
  });

  test("a zero bridge cost is reported at trade.costs.bridge", () => {
    expect(pathsOf({ ...good, costs: { road: 1, bridge: 0, grass: 3 } })).toEqual([
      "trade.costs.bridge",
    ]);
  });
});
