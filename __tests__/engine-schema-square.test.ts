/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateContent } from "@/tools/engine/validate";

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, "fixtures/engine/content/map", name), "utf8"));
const errorsOf = (name: string) => validateContent("square", fixture(name));

describe("square.json schema", () => {
  test("a well-formed square file has no error", () => {
    const valid = fixture("square.json") as Record<string, Record<string, unknown>>;
    // Guards against a pass on an empty fixture.
    expect(Object.keys(valid)).toEqual(["rampart", "statue", "vocation"]);
    expect(Object.keys(valid.vocation?.practices ?? {})).toEqual([
      "run",
      "calisthenics",
      "strength",
      "yoga",
      "ride",
    ]);
    expect(errorsOf("square.json")).toEqual([]);
  });

  test("an unknown key is reported at its object", () => {
    expect(errorsOf("square.unknown-key.json")).toEqual([
      expect.objectContaining({
        path: "square.statue",
        found: JSON.stringify((fixture("square.unknown-key.json") as { statue: unknown }).statue),
      }),
    ]);
  });

  test("a missing rampart owner is reported with found null", () => {
    expect(errorsOf("square.missing-owner.json")).toEqual([
      expect.objectContaining({ path: "square.rampart.owner", found: null }),
    ]);
  });

  test("an owner not shaped building:<id> is reported at owner", () => {
    expect(errorsOf("square.bad-owner.json")).toEqual([
      expect.objectContaining({ path: "square.rampart.owner", found: '"tower:castle_wall"' }),
    ]);
  });

  test("a stretch naming no piece set is reported at its stage", () => {
    expect(errorsOf("square.bad-stretch.json")).toEqual([
      expect.objectContaining({ path: "square.rampart.stretches.grand", found: '"polished"' }),
    ]);
  });

  test("a tint that is not a colour token is reported at the tint", () => {
    expect(errorsOf("square.bad-tint.json")).toEqual([
      expect.objectContaining({
        path: "square.statue.materials.young.tint",
        found: '"#9A6A3A"',
      }),
    ]);
  });

  test("a production piece under blockout is reported at production", () => {
    expect(errorsOf("square.blockout-production.json")).toEqual([
      expect.objectContaining({
        path: "square.rampart.pieces.rough.corner.production",
        found: "true",
      }),
    ]);
  });

  test("a missing practice is reported with found null", () => {
    expect(errorsOf("square.missing-practice.json")).toEqual([
      expect.objectContaining({ path: "square.vocation.practices.yoga", found: null }),
    ]);
  });

  test("a rampart piece without an anchor is reported at its anchor with found null", () => {
    expect(errorsOf("square.missing-anchor.json")).toEqual([
      expect.objectContaining({
        path: "square.rampart.pieces.rough.corner.anchor",
        found: null,
      }),
    ]);
  });

  test("three banner feet are reported at feet", () => {
    expect(errorsOf("square.bad-feet.json")).toEqual([
      expect.objectContaining({
        path: "square.vocation.banners.feet",
        found: JSON.stringify(
          (fixture("square.bad-feet.json") as { vocation: { banners: { feet: unknown } } }).vocation
            .banners.feet,
        ),
      }),
    ]);
  });

  test("three vocation object cells are reported at cells", () => {
    expect(errorsOf("square.bad-object-cells.json")).toEqual([
      expect.objectContaining({
        path: "square.vocation.objects.cells",
        found: JSON.stringify([
          [13, 11],
          [11, 12],
          [8, 8],
        ]),
      }),
    ]);
  });
});
