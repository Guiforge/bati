/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateContent } from "@/tools/engine/validate";

// `found` is the JSON text of the offending value, null when the key is missing.
const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, "fixtures/engine/content", name), "utf8"));
const errorsOf = (name: string) => validateContent("roads", fixture(name));

describe("roads.json schema", () => {
  test("a well-formed roads file has no error", () => {
    const valid = fixture("roads.json") as { kinds: Record<string, unknown>; costs: object };
    // Guards against a pass on an empty fixture.
    expect(Object.keys(valid.kinds).sort()).toEqual(["earth", "footpath", "paving", "stones"]);
    expect(Object.keys(valid.costs)).toHaveLength(8);
    expect(errorsOf("roads.json")).toEqual([]);
  });

  test("a negative width is reported at its kind", () => {
    expect(errorsOf("roads.bad-width.json")).toEqual([
      expect.objectContaining({ path: "roads.kinds.earth.width", found: "-1" }),
    ]);
  });

  test("a rank step naming an unknown kind is reported at the step's kind", () => {
    expect(errorsOf("roads.rank-unknown-kind.json")).toEqual([
      expect.objectContaining({ path: "roads.rank.steps.0.1", found: '"marble"' }),
    ]);
  });

  test("rank steps that do not strictly increase are reported at steps", () => {
    expect(errorsOf("roads.steps-not-increasing.json")).toEqual([
      expect.objectContaining({
        path: "roads.rank.steps",
        found: '[[7,"stones"],[3,"paving"]]',
      }),
    ]);
  });

  test("an anchor not shaped place:<name> is reported at the anchor", () => {
    expect(errorsOf("roads.bad-anchor.json")).toEqual([
      expect.objectContaining({ path: "roads.rank.anchor", found: '"roadRank"' }),
    ]);
  });

  // costs is a strict object over the ground kinds: the unknown key is reported at costs, found being the whole object.
  test("a cost for an unknown ground kind is reported at costs", () => {
    expect(errorsOf("roads.unknown-ground.json")).toEqual([
      expect.objectContaining({
        path: "roads.costs",
        found: JSON.stringify((fixture("roads.unknown-ground.json") as { costs: object }).costs),
      }),
    ]);
  });

  test("an unknown closed entry is reported at its index", () => {
    expect(errorsOf("roads.unknown-closed.json")).toEqual([
      expect.objectContaining({ path: "roads.closed.1", found: '"moat"' }),
    ]);
  });

  test("a camp maxCells that is not a positive integer is reported at maxCells", () => {
    expect(errorsOf("roads.bad-max-cells.json")).toEqual([
      expect.objectContaining({ path: "roads.camp.maxCells", found: "0" }),
    ]);
  });

  test("a missing key is reported at its path with found null", () => {
    expect(errorsOf("roads.missing-square.json")).toEqual([
      expect.objectContaining({ path: "roads.square", found: null }),
    ]);
  });

  // The schema is strict: an unknown top-level key is reported at the file, found being the whole file.
  test("an unknown top-level key is reported at the file", () => {
    expect(errorsOf("roads.unknown-key.json")).toEqual([
      expect.objectContaining({
        path: "roads",
        found: JSON.stringify(fixture("roads.unknown-key.json")),
      }),
    ]);
  });
});
