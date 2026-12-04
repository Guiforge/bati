/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateContent } from "@/tools/engine/validate";

// `found` is the JSON text of the offending value, null when the key is missing.
const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, "fixtures/engine/content", name), "utf8"));
const errorsOf = (name: string) => validateContent("quality", fixture(name));

describe("quality.json schema", () => {
  test("a well-formed quality file has no error", () => {
    const valid = fixture("quality.json") as Record<"rich" | "lite", { sheetFps: number }>;
    // Guards against a pass on an empty fixture.
    expect(Object.keys(valid).sort()).toEqual(["lite", "rich", "standard"]);
    expect(valid.rich.sheetFps).toBe(8);
    expect(valid.lite.sheetFps).toBe(0);
    expect(errorsOf("quality.json")).toEqual([]);
  });

  test("a missing level is reported at the level with found null", () => {
    expect(errorsOf("quality.missing-level.json")).toEqual([
      expect.objectContaining({ path: "quality.lite", found: null }),
    ]);
  });

  test("a negative budget is reported at its key", () => {
    expect(errorsOf("quality.negative-budget.json")).toEqual([
      expect.objectContaining({ path: "quality.standard.activeAnimatedHosts", found: "-1" }),
    ]);
  });

  test("a count that is not an integer is reported at its key", () => {
    expect(errorsOf("quality.non-integer-count.json")).toEqual([
      expect.objectContaining({ path: "quality.rich.walkersPerWave", found: "2.5" }),
    ]);
  });

  test("a sheetFps above 8 is reported at its key", () => {
    expect(errorsOf("quality.sheet-fps-high.json")).toEqual([
      expect.objectContaining({ path: "quality.rich.sheetFps", found: "9" }),
    ]);
  });

  // The schema is strict: an unknown top-level key is reported at the file, found being the whole file.
  test("an unknown top-level key is reported at the file", () => {
    expect(errorsOf("quality.unknown-key.json")).toEqual([
      expect.objectContaining({
        path: "quality",
        found: JSON.stringify(fixture("quality.unknown-key.json")),
      }),
    ]);
  });
});
