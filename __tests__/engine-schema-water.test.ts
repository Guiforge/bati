/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateContent } from "@/tools/engine/validate";

// `found` is the JSON text of the offending value, null when the key is missing.
const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, "fixtures/engine/content", name), "utf8"));
const errorsOf = (name: string) => validateContent("water", fixture(name));

describe("water.json schema", () => {
  test("a well-formed water file has no error", () => {
    const valid = fixture("water.json") as {
      bank: unknown[];
      bridges: unknown[];
      waterfalls: unknown[];
      water: unknown[];
    };
    // Guards against a pass on an empty fixture.
    expect(valid.bank).toHaveLength(2);
    expect(valid.bridges).toHaveLength(2);
    expect(valid.waterfalls).toHaveLength(1);
    expect(valid.water).toHaveLength(3);
    expect(errorsOf("water.json")).toEqual([]);
  });

  test("a bank opacity outside 0..1 is reported at its band", () => {
    expect(errorsOf("water.bad-opacity.json")).toEqual([
      expect.objectContaining({ path: "water.bank.1.opacity", found: "1.5" }),
    ]);
  });

  test("a core that is not positive is reported at core", () => {
    expect(errorsOf("water.bad-core.json")).toEqual([
      expect.objectContaining({ path: "water.core", found: "0" }),
    ]);
  });

  test("a reflection fraction outside (0, 1] is reported at its key", () => {
    expect(errorsOf("water.bad-fraction.json")).toEqual([
      expect.objectContaining({ path: "water.reflections.course", found: "1.5" }),
    ]);
  });

  test("a cell that is not a pair of integers is reported at its coordinate", () => {
    expect(errorsOf("water.bad-cell.json")).toEqual([
      expect.objectContaining({ path: "water.bridges.0.0", found: "2.5" }),
    ]);
  });

  test("a cell listed twice in one list is reported at the second occurrence", () => {
    expect(errorsOf("water.duplicate-cell.json")).toEqual([
      expect.objectContaining({ path: "water.water.1", found: "[2,-6]" }),
    ]);
  });

  test("a missing key is reported at its path with found null", () => {
    expect(errorsOf("water.missing-key.json")).toEqual([
      expect.objectContaining({ path: "water.step", found: null }),
    ]);
  });

  // The schema is strict: an unknown top-level key is reported at the file, found being the whole file.
  test("an unknown top-level key is reported at the file", () => {
    expect(errorsOf("water.unknown-key.json")).toEqual([
      expect.objectContaining({
        path: "water",
        found: JSON.stringify(fixture("water.unknown-key.json")),
      }),
    ]);
  });
});

describe("water.json pieces and ribbon", () => {
  const ribbon = (name: string) =>
    validateContent(
      "water",
      JSON.parse(readFileSync(join(__dirname, "fixtures/engine/content/map", name), "utf8")),
    );

  test("a water file with the pieces and the ribbon has no error", () => {
    expect(ribbon("water.ribbon.json")).toEqual([]);
  });

  test("a ribbon period that is not positive is reported at period", () => {
    expect(ribbon("water.ribbon-bad-period.json")).toEqual([
      expect.objectContaining({ path: "water.ribbon.period", found: "0" }),
    ]);
  });

  test("a missing ribbon is reported with found null", () => {
    expect(ribbon("water.ribbon-missing.json")).toEqual([
      expect.objectContaining({ path: "water.ribbon", found: null }),
    ]);
  });

  test("a piece path that is not a webp is reported at its side", () => {
    expect(ribbon("water.piece-bad-path.json")).toEqual([
      expect.objectContaining({
        path: "water.pieces.bridge.day",
        found: '"assets/images/village/iso/pieces/eau_canal_pont.png"',
      }),
    ]);
  });

  test("a production piece under blockout is reported at production", () => {
    expect(ribbon("water.piece-blockout-production.json")).toEqual([
      expect.objectContaining({
        path: "water.pieces.waterfall.fall.production",
        found: "true",
      }),
    ]);
  });

  test("a missing waterfall fall is reported with found null", () => {
    expect(ribbon("water.piece-missing-fall.json")).toEqual([
      expect.objectContaining({ path: "water.pieces.waterfall.fall", found: null }),
    ]);
  });
});
