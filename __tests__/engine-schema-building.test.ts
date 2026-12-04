/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { run } from "@/tools/engine/run";
import { building } from "@/tools/engine/schema/building";

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, "fixtures/engine/content", name), "utf8"));
const paths = (name: string): string[] => {
  const r = building.safeParse(fixture(name));
  return r.success
    ? []
    : r.error.issues.map((i) => (i.code === "unrecognized_keys" ? "!unknown" : i.path.join(".")));
};

// One invalid fixture per schema rule: [fixture, the path the one error is reported at].
// "!unknown" is an unrecognized key; a path matches by prefix (a record reports the key it rejects below it).
const INVALID: [string, string, string][] = [
  ["strict keys", "building.unknown-key.json", "!unknown"],
  ["id grammar", "building.bad-id.json", "id"],
  ["stage status is judged or draft", "building.bad-status.json", "stages.rough.status"],
  ["stage visual is one of the five", "building.bad-visual.json", "stages.rough.visual"],
  ["stage anchor is a pair", "building.bad-anchor.json", "stages.rough.anchor"],
  ["stage anchor is required", "building.missing-anchor.json", "stages.solid.anchor"],
  ["stage production is a boolean", "building.bad-production.json", "stages.rough.production"],
  ["at least one stage", "building.no-stage.json", "stages"],
  ["a stage key is one of the five", "building.unknown-stage.json", "stages"],
  ["district is crafts, training or calm", "building.bad-district.json", "district"],
  ["footprint is positive", "building.bad-footprint.json", "footprint.0"],
  ["scale is positive", "building.bad-scale.json", "scale"],
  ["a light's at is a hand: reference", "building.light-not-hand.json", "lights.0.at"],
  ["a gate's rank is not negative", "building.light-negative-rank.json", "lights.0.from.rank"],
  ["an effect's at is a hand: reference", "building.effect-not-hand.json", "effects.0.at"],
  ["a sound's volume is at most 1", "building.bad-volume.json", "sounds.0.maxVolume"],
  ["perch is a boolean", "building.bad-perch.json", "perch"],
];

// G7-17, SPEC Building: the smallest valid building is id, footprint and stages.
const DEFAULTS = {
  addOns: [],
  anchors: [],
  banner: true,
  clanMark: null,
  crowns: [], // the keep's crown entries (G8L-77 to 82): none by default
  district: null,
  effects: [],
  gag: { beats: [], slot: null },
  guardian: null,
  lights: [],
  magic: null,
  nightSprites: [],
  passable: [],
  perch: false,
  sails: [],
  scale: 1,
  seasonDecor: { roofMask: null },
  site: {},
  sounds: [],
  teasers: [],
};

describe("building.json schema", () => {
  test("a well-formed building has no error", () => {
    const valid = fixture("building.json") as { stages: object; lights: unknown[] };
    // Guards against a pass on an empty fixture.
    expect(Object.keys(valid.stages)).toEqual(["rough", "solid", "grand", "legendary", "mythic"]);
    expect(valid.lights).toHaveLength(2);
    expect(building.safeParse(valid).success).toBe(true);
  });

  test("a building.json with a plot is rejected as an unknown key", () => {
    const valid = fixture("building.json") as object;
    const r = building.safeParse({ ...valid, plot: [12, 7] });
    expect(r.success ? [] : r.error.issues.map((i) => i.code)).toEqual(["unrecognized_keys"]);
  });

  // G7-11: `passable` is relative to the footprint corner, so an absolute cell is rejected where it sits.
  test("a passable cell outside the footprint is reported at passable.0", () => {
    const valid = fixture("building.json") as object;
    const r = building.safeParse({ ...valid, footprint: [1, 3], passable: [[17, 10]] });
    expect(r.success ? [] : r.error.issues.map((i) => i.path.join("."))).toEqual(["passable.0"]);
  });

  test("the castle wall's gate [0, 1] is not passable: it stays closed (SPEC Building)", () => {
    const wall = JSON.parse(
      readFileSync(
        join(__dirname, "../content/village/buildings/castle_wall/building.json"),
        "utf8",
      ),
    );
    // Parsed: castle_wall leaves `passable` to its default (G7-17).
    expect(building.parse(wall).passable).not.toContainEqual([0, 1]);
  });

  // In a folder of its own with no hand.json: run.ts hands a building beside a hand.json to the
  // effects check raw, which a file without effects crashes (questions/G7-17.md).
  test("a building of id, footprint and stages parses to the one that states every default by hand", () => {
    const smallest = fixture("smallest/building.json") as object;
    const stated = fixture("smallest/building.stated.json") as object;
    expect(Object.keys(smallest).sort()).toEqual(["footprint", "id", "stages"]);
    expect(building.parse(smallest)).toEqual(building.parse(stated));
    expect(building.parse(smallest)).toEqual({ ...DEFAULTS, ...smallest });
  });

  test("a missing banner defaults to true (it was required before G7-17)", () => {
    expect(paths("building.missing-banner.json")).toEqual([]);
    expect(building.parse(fixture("building.missing-banner.json"))).toMatchObject({ banner: true });
  });

  test("`schema building` shows every default to an agent", () => {
    const shown = JSON.parse(run(["schema", "building", "--json"]).stdout) as {
      properties: Record<string, { default?: unknown }>;
    };
    expect(
      Object.fromEntries(
        Object.entries(shown.properties).flatMap(([k, v]) =>
          "default" in v ? [[k, v.default]] : [],
        ),
      ),
    ).toEqual(DEFAULTS);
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
