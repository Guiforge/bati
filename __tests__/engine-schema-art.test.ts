/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateContent } from "@/tools/engine/validate";

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, "fixtures/engine/content/map", name), "utf8"));
const errorsOf = (name: string) => validateContent("art", fixture(name));

describe("art.json schema", () => {
  test("a well-formed art file has no error", () => {
    const valid = fixture("art.json") as Record<string, Record<string, unknown>>;
    // Guards against a pass on an empty fixture.
    expect(Object.keys(valid)).toEqual(["camp", "decor", "fields", "forest", "world"]);
    expect(Object.keys(valid.decor ?? {})).toEqual(["arbre_a", "charrette_1"]);
    expect(errorsOf("art.json")).toEqual([]);
  });

  test("a path that is not a webp under the iso folder is reported at its side", () => {
    expect(errorsOf("art.bad-path.json")).toEqual([
      expect.objectContaining({
        path: "art.fields.ble.day",
        found: '"assets/images/village/iso/champs/ble.png"',
      }),
    ]);
  });

  test("a production entry that points under blockout is reported at production", () => {
    expect(errorsOf("art.blockout-production.json")).toEqual([
      expect.objectContaining({ path: "art.decor.arbre_a.production", found: "true" }),
    ]);
  });

  test("an unknown key in an entry is reported at the entry", () => {
    expect(errorsOf("art.unknown-key.json")).toEqual([
      expect.objectContaining({
        path: "art.forest.feuillus",
        found: JSON.stringify(
          (fixture("art.unknown-key.json") as { forest: { feuillus: unknown } }).forest.feuillus,
        ),
      }),
    ]);
  });

  test("a missing group is reported at its path with found null", () => {
    expect(errorsOf("art.missing-group.json")).toEqual([
      expect.objectContaining({ path: "art.world", found: null }),
    ]);
  });

  test("an unknown top-level group is reported at its exact path", () => {
    expect(errorsOf("art.unknown-group.json").map((e) => e.path)).toEqual(["art"]);
  });

  test("an empty entry name is reported at its exact path", () => {
    expect(errorsOf("art.empty-name.json").map((e) => e.path)).toEqual(["art.camp."]);
  });

  test("production true with only night under blockout is reported at production", () => {
    expect(errorsOf("art.night-blockout-production.json")).toEqual([
      expect.objectContaining({ path: "art.decor.charrette_1.production", found: "true" }),
    ]);
  });

  test("a path containing .. is reported at its side", () => {
    expect(errorsOf("art.dotdot-path.json")).toEqual([
      expect.objectContaining({ path: "art.fields.ble.day" }),
    ]);
  });
});
