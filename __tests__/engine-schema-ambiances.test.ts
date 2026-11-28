/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import ambiancesJson from "@/content/village/map/ambiances.json";
import { validateContent } from "@/tools/engine/validate";

// `found` is the JSON text of the offending value, null when the key is missing.
const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, "fixtures/engine/content", name), "utf8"));
const errorsOf = (name: string) => validateContent("ambiances", fixture(name));

describe("ambiances.json schema", () => {
  test("a well-formed ambiances file has no error", () => {
    const valid = fixture("ambiances.json") as {
      allowed: string[];
      dayHours: number[];
      night: { veil: string };
      life: Record<string, unknown>;
      biomes: { default: Record<string, Record<string, unknown>> };
    };
    // Guards against a pass on an empty fixture.
    expect(valid.allowed).toEqual(["night", "day"]);
    expect(valid.dayHours).toEqual([7, 20]);
    // The night veil is a reference into the biome, never a second copy of the colour.
    expect(valid.night.veil).toBe("biome:world.colours.veil");
    expect(Object.keys(valid.life)).toEqual(["day", "night"]);
    expect(Object.keys(valid.biomes.default.ground ?? {})).toHaveLength(14);
    expect(errorsOf("ambiances.json")).toEqual([]);
  });

  test("a colour that is not a token name is reported at its key (Default 2)", () => {
    expect(errorsOf("ambiances.bad-colour.json")).toEqual([
      expect.objectContaining({ path: "ambiances.day.vignette", found: '"#F2E2B4"' }),
    ]);
  });

  test("a washOpacity outside 0..1 is reported at its key", () => {
    expect(errorsOf("ambiances.bad-wash-opacity.json")).toEqual([
      expect.objectContaining({ path: "ambiances.day.washOpacity", found: "1.5" }),
    ]);
  });

  test("dayHours with from >= to is reported at the pair", () => {
    expect(errorsOf("ambiances.hours-reversed.json")).toEqual([
      expect.objectContaining({ path: "ambiances.dayHours", found: "[20,7]" }),
    ]);
  });

  test("a dayHours bound outside 0..24 is reported at that bound", () => {
    expect(errorsOf("ambiances.hours-range.json")).toEqual([
      expect.objectContaining({ path: "ambiances.dayHours.1", found: "25" }),
    ]);
  });

  test("an allowed light other than night or day is reported at its index", () => {
    expect(errorsOf("ambiances.bad-allowed.json")).toEqual([
      expect.objectContaining({ path: "ambiances.allowed.1", found: '"dusk"' }),
    ]);
  });

  test("a missing key is reported at its path with found null", () => {
    expect(errorsOf("ambiances.missing-key.json")).toEqual([
      expect.objectContaining({ path: "ambiances.day.wash", found: null }),
    ]);
  });

  // The schema is strict: an unknown top-level key is reported at the file, found being the whole file.
  test("an unknown top-level key is reported at the file", () => {
    expect(errorsOf("ambiances.unknown-key.json")).toEqual([
      expect.objectContaining({
        path: "ambiances",
        found: JSON.stringify(fixture("ambiances.unknown-key.json")),
      }),
    ]);
  });

  test("the real ambiances.json holds the fire, pride and smallLife blocks and validates", () => {
    const { fire, pride, smallLife } = ambiancesJson.biomes.default as Record<string, unknown>;
    expect({ fire, pride, smallLife }).toEqual({
      fire: {
        core: "isoFlammeCoeur",
        flame: "isoFlamme",
        glow: "isoLueur",
        ink: "isoInk",
        smoke: "isoFumee",
      },
      pride: {
        cloth: "isoBanniere",
        glint: "isoEclat",
        ink: "isoInk",
        pole: "isoTronc",
        trim: "resourceGold",
        window: "isoLueur",
      },
      smallLife: { firefly: "isoLuciole" },
    });
    expect(validateContent("ambiances", ambiancesJson)).toEqual([]);
  });

  test("a file whose default biome has no fire block is reported at that path", () => {
    const real = JSON.parse(JSON.stringify(ambiancesJson));
    delete real.biomes.default.fire;
    expect(validateContent("ambiances", real)).toEqual([
      expect.objectContaining({ path: "ambiances.biomes.default.fire", found: null }),
    ]);
  });
});
