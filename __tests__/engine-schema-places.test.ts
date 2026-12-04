/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateContent } from "@/tools/engine/validate";

// `found` is the JSON text of the offending value, null when the key is missing.
const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, "fixtures/engine/content", name), "utf8"));
const errorsOf = (name: string) => validateContent("places", fixture(name));

describe("places.json schema", () => {
  test("a well-formed places file has no error", () => {
    expect(errorsOf("places.json")).toEqual([]);
  });

  test("a from outside 1..12 is reported at its place", () => {
    expect(errorsOf("places.from-range.json")).toEqual([
      expect.objectContaining({ path: "places.cells.fire.from", found: "13" }),
    ]);
  });

  test("a cell that is not a pair of integers is reported at its coordinate", () => {
    expect(errorsOf("places.bad-cell.json")).toEqual([
      expect.objectContaining({ path: "places.cells.square.cells.1.0", found: "1.5" }),
    ]);
  });

  test("a southRoad point that is not a pair of numbers is reported at its coordinate", () => {
    expect(errorsOf("places.bad-south-point.json")).toEqual([
      expect.objectContaining({ path: "places.southRoad.1.1", found: '"21"' }),
    ]);
  });

  test("a frameAnchor not shaped building:<id> is reported at frameAnchor", () => {
    expect(errorsOf("places.bad-frame-anchor.json")).toEqual([
      expect.objectContaining({ path: "places.frameAnchor", found: '"tower:heroes_hall"' }),
    ]);
  });

  test("a negative terrain width is reported at terrain.w", () => {
    expect(errorsOf("places.negative-terrain.json")).toEqual([
      expect.objectContaining({ path: "places.terrain.w", found: "-5" }),
    ]);
  });

  test("a missing key is reported at its path with found null", () => {
    expect(errorsOf("places.missing-statue.json")).toEqual([
      expect.objectContaining({ path: "places.statue", found: null }),
    ]);
  });

  // The schema is strict: an unknown top-level key is reported at the file, found being the whole file.
  test("an unknown top-level key is reported at the file", () => {
    expect(errorsOf("places.unknown-key.json")).toEqual([
      expect.objectContaining({
        path: "places",
        found: JSON.stringify(fixture("places.unknown-key.json")),
      }),
    ]);
  });
});

describe("places.json earnedSlots", () => {
  const earned = (name: string) =>
    validateContent(
      "places",
      JSON.parse(readFileSync(join(__dirname, "fixtures/engine/content/map", name), "utf8")),
    );

  test("a places file with the five earned slots has no error", () => {
    expect(earned("places.earned.json")).toEqual([]);
  });

  test("a slot kind other than trophy or monument is reported at its kind", () => {
    expect(earned("places.earned-bad-kind.json")).toEqual([
      expect.objectContaining({ path: "places.earnedSlots.ages.kind", found: '"shrine"' }),
    ]);
  });

  test("a slot from outside 1..12 is reported at its from", () => {
    expect(earned("places.earned-from-range.json")).toEqual([
      expect.objectContaining({ path: "places.earnedSlots.trophies.from", found: "13" }),
    ]);
  });

  test("a slot cell that is not a pair of integers is reported at its coordinate", () => {
    expect(earned("places.earned-bad-cell.json")).toEqual([
      expect.objectContaining({ path: "places.earnedSlots.trophies.cells.0.0", found: "12.5" }),
    ]);
  });

  test("a slot name outside the five is reported at earnedSlots", () => {
    expect(earned("places.earned-unknown-slot.json").map((e) => e.path)).toEqual([
      "places.earnedSlots",
    ]);
  });

  test("a missing slot is reported with found null", () => {
    expect(earned("places.earned-missing-slot.json")).toEqual([
      expect.objectContaining({ path: "places.earnedSlots.ages", found: null }),
    ]);
  });
});
