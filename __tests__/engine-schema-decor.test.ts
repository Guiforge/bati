/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateContent } from "@/tools/engine/validate";

// `found` is the JSON text of the offending value, null when the key is missing.
const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, "fixtures/engine/content", name), "utf8"));
const errorsOf = (name: string) => validateContent("decor", fixture(name));

describe("decor.json schema", () => {
  test("a well-formed decor file has no error", () => {
    const valid = fixture("decor.json") as {
      edge: unknown[];
      props: unknown[];
      forestMasses: string[];
      forestBorders: string[];
    };
    // Guards against a pass on an empty fixture.
    expect(valid.edge).toHaveLength(2);
    expect(valid.props).toHaveLength(4);
    expect(valid.forestMasses).toHaveLength(4);
    expect(valid.forestBorders).toHaveLength(2);
    expect(errorsOf("decor.json")).toEqual([]);
  });

  test("an id that does not match its name and cell is reported at the id", () => {
    expect(errorsOf("decor.bad-id.json")).toEqual([
      expect.objectContaining({ path: "decor.edge.1.id", found: '"decor:arbre_a@0,0"' }),
    ]);
  });

  test("a duplicate id is reported at the second occurrence", () => {
    expect(errorsOf("decor.duplicate-id.json")).toEqual([
      expect.objectContaining({ path: "decor.props.1.id", found: '"decor:lanterne_1@9,11"' }),
    ]);
  });

  test("a cell that is not a pair of integers is reported at its coordinate", () => {
    expect(errorsOf("decor.bad-cell.json")).toEqual([
      expect.objectContaining({ path: "decor.props.0.cell.1", found: "11.5" }),
    ]);
  });

  test("a from outside 1..12 is reported at its prop", () => {
    expect(errorsOf("decor.from-range.json")).toEqual([
      expect.objectContaining({ path: "decor.props.0.from", found: "13" }),
    ]);
  });

  test("an until that is not greater than from is reported at until", () => {
    expect(errorsOf("decor.until-not-after-from.json")).toEqual([
      expect.objectContaining({ path: "decor.props.3.until", found: "6" }),
    ]);
  });

  test("a footprint other than [1, 1] is reported at its coordinate", () => {
    expect(errorsOf("decor.bad-footprint.json")).toEqual([
      expect.objectContaining({ path: "decor.props.0.footprint.1", found: "2" }),
    ]);
  });

  test("a missing key is reported at its path with found null", () => {
    expect(errorsOf("decor.missing-key.json")).toEqual([
      expect.objectContaining({ path: "decor.props.0.foot", found: null }),
    ]);
  });

  // The schema is strict: an unknown top-level key is reported at the file, found being the whole file.
  test("an unknown top-level key is reported at the file", () => {
    expect(errorsOf("decor.unknown-key.json")).toEqual([
      expect.objectContaining({
        path: "decor",
        found: JSON.stringify(fixture("decor.unknown-key.json")),
      }),
    ]);
  });
});
