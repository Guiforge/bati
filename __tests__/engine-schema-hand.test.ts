/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { hand } from "@/tools/engine/schema/hand";

// The schema is not registered yet (the builder does it), so the schema is called directly.
const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, "fixtures/engine/content", name), "utf8"));
const paths = (name: string): string[] => {
  const r = hand.safeParse(fixture(name));
  return r.success
    ? []
    : r.error.issues.map((i) => (i.code === "unrecognized_keys" ? "!unknown" : i.path.join(".")));
};

// [rule, fixture, the path the one error is reported at]; "!unknown" is an unrecognized key; a path matches by prefix.
const INVALID: [string, string, string][] = [
  ["strict keys", "hand.unknown-key.json", "!unknown"],
  ["offsets is required", "hand.missing-offsets.json", "offsets"],
  ["a point is a pair", "hand.bad-point.json", "points.gagSlot"],
  ["a coordinate is a number", "hand.string-coordinate.json", "points.light0.0"],
  ["a point name is an identifier", "hand.bad-name.json", "points"],
  ["an offset is a pair", "hand.bad-offset.json", "offsets.teaserAt"],
];

describe("hand.json schema", () => {
  test("a well-formed hand has no error", () => {
    const valid = fixture("hand.json") as { points: object; offsets: object };
    // Guards against a pass on an empty fixture.
    expect(Object.keys(valid.points)).toContain("gagSlot");
    expect(Object.keys(valid.offsets)).toEqual(["teaserAt"]);
    expect(hand.safeParse(valid).success).toBe(true);
  });

  for (const [rule, file, path] of INVALID) {
    test(`${rule}: ${file} is reported at "${path}"`, () => {
      const found = paths(file);
      expect(found).toHaveLength(1);
      expect(found[0]?.startsWith(path)).toBe(true);
      expect(found[0]).not.toBe("");
    });
  }
});
