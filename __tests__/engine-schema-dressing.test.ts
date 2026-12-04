/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { run } from "@/tools/engine/run";
import { validateContent } from "@/tools/engine/validate";

const FIX = "__tests__/fixtures/engine/content";
const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, "fixtures/engine/content", name), "utf8"));
const errorsOf = (name: string) => validateContent("dressing", fixture(name));
const shipped = () =>
  JSON.parse(readFileSync("content/village/map/dressing.json", "utf8")) as {
    kits: Record<string, { earth: { look: string; margin: number }; pieces: string[] }>;
  };

describe("dressing.json schema", () => {
  test("the shipped dressing.json has no error and a kit for every ground kind", () => {
    const kits = shipped().kits;
    expect(Object.keys(kits).sort()).toEqual(["bridge", "grass", "path", "tree", "water"]);
    expect(validateContent("dressing", shipped())).toEqual([]);
  });

  test("a well-formed fixture has no error", () => {
    expect(Object.keys((fixture("dressing.json") as { kits: object }).kits)).toHaveLength(5);
    expect(errorsOf("dressing.json")).toEqual([]);
  });

  test("a non-positive density is reported at its kit", () => {
    expect(errorsOf("dressing.bad-density.json")).toEqual([
      expect.objectContaining({ path: "dressing.kits.grass.density", found: "0" }),
    ]);
  });

  test("an unknown key is reported at the root", () => {
    expect(errorsOf("dressing.unknown-key.json")).toEqual([
      expect.objectContaining({ path: "dressing" }),
    ]);
  });

  test("a piece name that is not a string is reported at the piece", () => {
    expect(errorsOf("dressing.bad-piece.json")).toEqual([
      expect.objectContaining({ path: "dressing.kits.grass.pieces.0", found: "3" }),
    ]);
  });
});

describe("engine validate on dressing.json", () => {
  const v = (name: string) => run(["validate", `${FIX}/dressing.${name}.json`, "--json"]);
  const errors = (name: string) => {
    const r = v(name);
    expect(r.code).toBe(1);
    return (JSON.parse(r.stdout) as { errors: { path: string }[] }).errors;
  };

  test("a kit piece that names no art.json decor entry is reported at the piece", () => {
    expect(errors("unknown-piece")).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "dressing.kits.grass.pieces.0", found: '"no_such_rock"' }),
      ]),
    );
  });

  test("a placed building's ground kind with no kit is reported at kits", () => {
    expect(errors("no-grass-kit")).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "dressing.kits.grass" })]),
    );
  });

  test("the shipped files validate clean", () => {
    expect(run(["validate", "--json"]).code).toBe(0);
    expect(shipped().kits.grass?.pieces.length).toBeGreaterThan(0);
  });
});
