/**
 * @jest-environment node
 */
// G7-11: a definition holds no position. No JSON under the six definition folders carries an absolute
// grid cell; the cells live in content/village/map/. A cell is told from an art-px pair (anchor, offset,
// frame, duration) BY THE KEY the schemas give it, never by the shape of the value.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { checkPlaces } from "@/tools/engine/places-check";
import { SCHEMAS } from "@/tools/engine/schema";

const ROOT = join(__dirname, "..");
const FOLDERS = ["buildings", "actors", "behaviours", "placements", "life", "effects"];

// Keys that hold absolute grid cells, with the schema under tools/engine/schema/ that says so.
// `passable` is exempt on purpose: it is relative to the footprint corner (SPEC Building).
const CELL_KEYS = new Set([
  "plot", // building.ts (the key G7-11 removes)
  "plots", // layout.ts (the record G7-11 replaces)
  "placements", // layout.ts (the new [{ building, at }] list: map only)
  "seats", // placements.ts (the story seats G7-11 moves to places.json)
  "cells", // places.ts, square.ts, water.ts
  "cell", // decor.ts
  "gate", // layout.ts grandRoute.gate
  "statue", // places.ts
  "roadRank", // places.ts
  "roadEnds", // places.ts
  "bridges", // water.ts
  "water", // water.ts
  "waterfalls", // water.ts
]);
// Keys that are a position by their name whatever they hold; the others need a [int, int] pair inside.
// `seats` is a cell list in placements.ts but a count in families.ts (effects): only an array is flagged.
const ALWAYS = new Set(["plot", "plots", "placements"]);

const isCell = (v: unknown): boolean =>
  Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n));
const holdsCell = (v: unknown): boolean =>
  isCell(v) ||
  (Array.isArray(v) ? v : v && typeof v === "object" ? Object.values(v) : []).some(holdsCell);

/** The JSON paths of every absolute-cell key in `value`. */
function coordinatePaths(value: unknown, at = ""): string[] {
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([k, v]) => {
    const here = Array.isArray(value) ? `${at}[${k}]` : at ? `${at}.${k}` : k;
    const own =
      CELL_KEYS.has(k) &&
      !Array.isArray(value) &&
      (ALWAYS.has(k) || holdsCell(v) || (k === "seats" && Array.isArray(v)));
    return [...(own ? [here] : []), ...coordinatePaths(v, here)];
  });
}

const jsonFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? jsonFiles(p) : p.endsWith(".json") ? [p] : [];
  });
const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, "fixtures/engine/no-coordinate", name), "utf8"));

describe("the scanner, on planted fixtures", () => {
  test("a building with a plot is flagged at plot", () => {
    expect(coordinatePaths(fixture("building-with-plot.json.txt"))).toEqual(["plot"]);
  });

  test("an inhabitant story with seats is flagged at its seats", () => {
    expect(coordinatePaths(fixture("inhabitant-with-seats.json.txt"))).toEqual([
      "stories[0].seats",
    ]);
  });

  test("an actor sheet anchor pair is not flagged", () => {
    expect(coordinatePaths(fixture("actor-with-anchor.json.txt"))).toEqual([]);
  });

  test("a building's passable cells (footprint-relative) are not flagged", () => {
    expect(coordinatePaths(fixture("building-with-passable.json.txt"))).toEqual([]);
  });
});

// The schema side: a cell is a tuple of two `z.int()`. Walk the schemas of the six folders and collect
// every path that is one; the result must equal the allowlist below, so a new int pair in a definition
// fails here until someone says whether it is an absolute cell (forbidden) or not (listed with why).
// Kinds by folder: buildings/ building+hand, actors/ actor+styles, behaviours/ trade, placements/ placements,
// life/ life, effects/ effects+families.
const DEFINITION_KINDS = [
  "actor",
  "building",
  "effects",
  "families",
  "hand",
  "life",
  "placements",
  "styles",
  "trade",
] as const;

type Walkable = {
  _zod: {
    def: {
      type: string;
      format?: string;
      items: Walkable[];
      shape: Record<string, Walkable>;
      element: Walkable;
      valueType: Walkable;
      options: Walkable[];
      in: Walkable;
      innerType: Walkable;
    };
  };
};
const isInt = (x: Walkable) => x._zod.def.type === "number" && x._zod.def.format === "safeint";

/** Paths (`.k` object key, `[]` array element, `{}` record value) of every tuple of two ints in `schema`. */
function intPairPaths(schema: Walkable, at = ""): string[] {
  const d = schema._zod.def;
  const into = (s: Walkable, p: string) => intPairPaths(s, p);
  switch (d.type) {
    case "tuple":
      return d.items.length === 2 && d.items.every(isInt)
        ? [at]
        : d.items.flatMap((s, i) => into(s, `${at}.${i}`));
    case "object":
      return Object.entries(d.shape).flatMap(([k, s]) => into(s, at ? `${at}.${k}` : k));
    case "array":
      return into(d.element, `${at}[]`);
    case "record":
      return into(d.valueType, `${at}{}`);
    case "union":
      return d.options.flatMap((s) => into(s, at));
    case "pipe":
      return into(d.in, at);
    case "optional":
    case "nullable":
    case "default":
    case "readonly":
    case "catch":
    case "prefault":
    case "nonoptional":
      return into(d.innerType, at);
    default:
      return []; // lazy (z.json) holds nothing typed
  }
}

// Every int pair of the definition schemas that is NOT an absolute grid cell, with its reason.
const NOT_ABSOLUTE = [
  "building.footprint", // [width, depth] in cells: a size
  "building.passable[]", // relative to the footprint corner (SPEC Building)
  "life.poses[].duration", // [min, max] in ms: a range
  "placements.cover.samples", // [min, min] sample counts: a count pair
];

describe("the schema walker", () => {
  test("finds an int-pair field and leaves number pairs and single ints alone", () => {
    const s = z.strictObject({
      door: z.tuple([z.int(), z.int()]),
      doors: z.array(z.tuple([z.int().min(0), z.int().min(0)])).optional(),
      anchor: z.tuple([z.number(), z.number()]),
      count: z.int(),
    });
    expect(intPairPaths(s as unknown as Walkable)).toEqual(["door", "doors[]"]);
  });
});

describe("the schemas of the definition kinds", () => {
  test("hold no int pair but the listed non-absolute ones", () => {
    const found = DEFINITION_KINDS.flatMap((kind) =>
      intPairPaths(SCHEMAS[kind] as unknown as Walkable).map((p) => `${kind}.${p}`),
    );
    expect(found.sort()).toEqual([...NOT_ABSOLUTE].sort());
  });
});

describe("the real content", () => {
  test("no absolute grid cell under the six definition folders", () => {
    const found = FOLDERS.flatMap((f) =>
      jsonFiles(join(ROOT, "content/village", f)).flatMap((file) =>
        coordinatePaths(JSON.parse(readFileSync(file, "utf8"))).map(
          (p) => `${file.slice(ROOT.length + 1)}: ${p}`,
        ),
      ),
    );
    expect(found).toEqual([]);
  });
});

describe("a story's seats live in places.json, keyed by a story id", () => {
  const real = JSON.parse(readFileSync(join(ROOT, "content/village/map/places.json"), "utf8"));
  const seatErrors = (places: Parameters<typeof checkPlaces>[0]) =>
    checkPlaces(places).filter((e) => e.path.startsWith("places.seats"));

  test("the shipped seats name a story of inhabitants.json", () => {
    // the table grew with the stories (454f19515 and later) and its cells follow the layout (14eb98f95 moved the old
    // man's one cell east with the tent): what holds is that every key is a story with a seat on the map
    expect(Object.keys(real.seats)).toContain("old_man_asleep");
    expect(Object.values(real.seats as Record<string, unknown[]>).every((c) => c.length > 0)).toBe(
      true,
    );
    expect(seatErrors(real)).toEqual([]);
  });

  test("a seats key that is not a story id is reported at its key", () => {
    expect(seatErrors({ ...real, seats: { ghost: [[5, 9]] } })).toEqual([
      {
        path: "places.seats.ghost",
        expected: "a story id of placements/inhabitants.json",
        found: '"ghost"',
      },
    ]);
  });
});
