/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { validateContent } from "@/tools/engine/validate";

const readReal = () => JSON.parse(readFileSync("content/village/effects/families.json", "utf8"));
const errorsOf = (data: unknown) => validateContent("families", data);
const good = {
  families: ["a", "b", "c", "d"],
  seats: 3,
  always: ["a", "b"],
  rotation: ["c"],
  growth: "d",
};

describe("families.json schema", () => {
  test("the real families.json has no error and holds the thirteen families", () => {
    const real = readReal();
    expect(errorsOf(real)).toEqual([]);
    expect(new Set(real.families)).toEqual(
      new Set([
        "water",
        "fire",
        "smoke",
        "villagers",
        "animals",
        "birds",
        "fireflies",
        "lights",
        "signal",
        "mill",
        "wind",
        "growth",
        // G8L-27: the cottages' smoke, its own family so lite can drop it before an earned building's
        "scenery",
      ]),
    );
    expect(real.seats).toBe(10);
    expect(real.rotation).toEqual(["signal", "fireflies", "mill"]);
    expect(real.growth).toBe("growth");
  });

  test("a well-formed small file has no error", () => {
    expect(errorsOf(good)).toEqual([]);
  });

  test("a family missing from the partition is reported", () => {
    expect(errorsOf({ ...good, always: ["a"], seats: 2 })).toEqual([expect.anything()]);
  });

  test("a duplicate family is reported", () => {
    expect(errorsOf({ ...good, families: ["a", "b", "c", "d", "d"] })).toEqual([expect.anything()]);
  });

  test("seats not equal to always plus one is reported", () => {
    expect(errorsOf({ ...good, seats: 4 })).toEqual([expect.anything()]);
  });

  test("a family missing from the partition is reported at families, as a partition", () => {
    expect(errorsOf({ ...good, always: ["a"], seats: 2 })).toEqual([
      expect.objectContaining({
        path: "families.families",
        expected: expect.stringContaining("partition"),
      }),
    ]);
  });

  test("a duplicate family is reported at families, as a duplicate", () => {
    expect(errorsOf({ ...good, families: ["a", "b", "c", "d", "d"] })).toEqual([
      expect.objectContaining({
        path: "families.families",
        expected: expect.stringContaining("duplicate"),
      }),
    ]);
  });

  test("seats 4 against 2 always families is reported at families.seats", () => {
    expect(errorsOf({ ...good, seats: 4 })).toEqual([
      expect.objectContaining({ path: "families.seats" }),
    ]);
  });

  test("an empty rotation is reported at families.rotation, as at least one", () => {
    expect(
      errorsOf({
        families: ["a", "b", "c"],
        seats: 3,
        always: ["a", "b"],
        rotation: [],
        growth: "c",
      }),
    ).toEqual([
      expect.objectContaining({
        path: "families.rotation",
        expected: expect.stringContaining("at least one"),
      }),
    ]);
  });
});
