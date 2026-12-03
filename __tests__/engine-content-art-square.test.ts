/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as node from "@/content/village/generated/index.node";
import {
  checkAnchor as checkAnchorErrors,
  checkEarnedSlots as checkEarnedSlotsErrors,
  checkOwner as checkOwnerErrors,
} from "@/tools/engine/art-check";
import {
  checkAnchor,
  checkEarnedSlots,
  checkOwner,
  type EarnedSlot,
  type SquareArt,
  squareArt,
  webpSize,
} from "@/tools/engine/generate";
import { squareRequires } from "@/tools/engine/generate-app";
import { footprintCells, type LayoutData } from "@/tools/engine/places-check";

const ROOT = join(__dirname, "..");
const GEN = join(ROOT, "content/village/generated");
const I = "assets/images/village/iso";
const EXPORTS = ["earnedSlots", "rampart", "statue", "vocation", "water"] as const;
const accessors = node as unknown as Record<`${(typeof EXPORTS)[number]}Config`, () => unknown>;
const sq = Object.fromEntries(EXPORTS.map((e) => [e, accessors[`${e}Config`]()])) as SquareArt;

const read = (f: string) => readFileSync(join(GEN, f), "utf8");
// Evaluates one `const <name> = {...} as const;` of a generated app or dev index.
function exported(text: string, name: string): unknown {
  const start = text.indexOf(`\nconst ${name} =`) + 1;
  const next = text.slice(start + 1).search(/\n(?:export )?const /);
  const body = text
    .slice(start, next < 0 ? undefined : start + 1 + next)
    .replace(`const ${name} =`, "return")
    .replace(/as const;\s*$/, "");
  return new Function("require", body)((p: string) => p);
}
// Walks a dotted path through an evaluated export.
const at = (v: unknown, path: string): unknown =>
  path.split(".").reduce((o, k) => (o as Record<string, unknown> | undefined)?.[k], v);
const size = (key: string) => webpSize(key, readFileSync(join(ROOT, key)));
const layer = (key: string) => size(`${I}/${key}`);
const both = (anchor: [number, number], day: string, night: string = day) => ({
  anchor,
  day: layer(day),
  night: layer(night),
  production: true,
});

const PIECES = ["corner", "end", "end_mgx", "end_mgy", "end_pgy", "run_gx", "run_gy"];
const ANIMALS = {
  bear: "ours",
  boar: "sanglier",
  ermine: "hermine",
  horse: "cheval",
  salmon: "saumon",
  stag: "cerf",
};
const SLOTS: Record<string, EarnedSlot> = {
  ages: {
    kind: "monument",
    cells: [
      [13, 17],
      [16, 17],
      [17, 17],
    ],
    from: 6,
  },
  bossStatues: {
    kind: "monument",
    cells: [
      [8, 8],
      [9, 8],
      [10, 8],
    ],
    from: 1,
  },
  rampartStones: {
    kind: "monument",
    cells: [
      [17, 14],
      [8, 16], // e66cd2852: the south wall opened in front of the fountain, [9, 16] is no wall cell any more
      [14, 16],
    ],
    from: 6,
  },
  seasonBanners: {
    kind: "trophy",
    cells: [
      [8, 11],
      [14, 13], // G8L-26: [13, 14] -> [14, 13], banner follows the layout
    ],
    from: 1,
  },
  trophies: {
    kind: "trophy",
    cells: [
      [12, 9],
      [13, 9],
    ],
    from: 1,
  },
};
const VOCATION = {
  banners: {
    cloth: { h: 52, w: 30 },
    feet: [
      [10.95, 8.8],
      [9.8, 9.95],
    ],
    pole: 96,
  },
  fills: {
    day: {
      dark: "isoPierreChaudeSombre",
      earth: "isoVocationTerre",
      light: "isoJourLavis",
      stone: "isoPierreChaudeClair",
      wood: "isoVocationBois",
    },
    night: {
      dark: "isoPaveSombreNuit",
      earth: "isoVocationTerreNuit",
      light: "isoPaveClairNuit",
      stone: "isoPierreChaudeSombre",
      wood: "isoTronc",
    },
  },
  ground: { radius: 2.3 },
  objects: {
    box: { bottom: 20, left: 46, right: 46, top: 82 },
    cells: [
      [13, 11],
      [11, 12],
    ],
  },
  practices: {
    calisthenics: {
      cloth: "isoQuartierEntrainement",
      dashed: false,
      emblem: "rings",
      ground: "sandYard",
      objects: ["pullUpFrame", "parallelBars"],
    },
    ride: {
      cloth: "isoChampOcre",
      dashed: false,
      emblem: "wheel",
      ground: "paddock",
      objects: ["hitchingPost", "trough"],
    },
    run: {
      cloth: "isoFanion",
      dashed: true,
      emblem: "wingedBoot",
      ground: "track",
      objects: ["startArch", "milestone"],
    },
    strength: {
      cloth: "isoQuartierArtisans",
      dashed: false,
      emblem: "barbell",
      ground: "plateYard",
      objects: ["rack", "liftingStones"],
    },
    yoga: {
      cloth: "isoQuartierCalme",
      dashed: false,
      emblem: "lotus",
      ground: "rakedCircle",
      objects: ["matsAndLantern", "rolledMat"],
    },
  },
};

const SQUARE = squareArt();

describe("square art in the node index", () => {
  test("the five square exports exist", () => {
    for (const e of EXPORTS) expect(Object.keys(sq[e] ?? {}).length).toBeGreaterThan(0);
  });

  test("the rampart is owned by the castle wall and maps every stage to a stretch", () => {
    expect(sq.rampart.owner).toBe("building:castle_wall");
    expect(sq.rampart.stretches).toEqual({
      grand: "solid",
      legendary: "high", // G8L-77b: the high stretch for the two top stages
      mythic: "high",
      rough: "rough",
      solid: "solid",
    });
  });

  test("every rampart piece is a 512x640 painting", () => {
    for (const set of Object.values(sq.rampart.pieces))
      for (const p of Object.values(set))
        for (const l of [p.day, p.night]) expect({ w: l.w, h: l.h }).toEqual({ w: 512, h: 640 });
  });

  test("each rampart stretch holds the six painted pieces, anchored at [256, 576]", () => {
    expect(Object.keys(sq.rampart.pieces)).toEqual(["high", "rough", "solid"]);
    for (const set of ["rough", "solid", "high"]) {
      expect(Object.keys(sq.rampart.pieces[set] ?? {})).toEqual(PIECES);
      for (const p of PIECES)
        expect(sq.rampart.pieces[set]?.[p]).toEqual({
          anchor: [256, 576],
          day: {
            key: `content/village/generated/lit/rampart/${set}_${p}.jour.webp`,
            w: 512,
            h: 640,
          },
          night: {
            key: `content/village/generated/lit/rampart/${set}_${p}.nuit.webp`,
            w: 512,
            h: 640,
          },
          production: true,
        });
    }
    expect(sq.rampart.pieces.rough?.corner?.day.key).toBe(
      "content/village/generated/lit/rampart/rough_corner.jour.webp",
    );
  });

  test("a statue is one painting per crest animal anchored at [130, 225]", () => {
    expect(Object.keys(sq.statue.animals)).toEqual(Object.keys(ANIMALS));
    for (const [a, f] of Object.entries(ANIMALS)) {
      const l = { key: `${I}/pieces/statue_${f}.webp`, w: 259, h: 279 };
      expect(sq.statue.animals[a]).toEqual({
        anchor: [130, 225],
        day: l,
        night: l,
        production: true,
      });
    }
  });

  test("the statue materials, plinth scale and empty plinth; the anchor replaces foot", () => {
    expect(sq.statue.materials).toEqual({
      adult: { drawing: 1, tint: null },
      legendary: { drawing: 0.45, tint: "resourceGold" },
      venerable: { drawing: 0.5, tint: "isoStatueBronze" },
      young: { drawing: 0.5, tint: "isoStatueBois" },
    });
    expect(sq.statue.plinth).toEqual({ adult: 1.1, legendary: 1.3, venerable: 1.2, young: 1 });
    expect(sq.statue).not.toHaveProperty("foot");
    expect(sq.statue.empty).toEqual({ h: 6, w: 24 });
  });

  test("the vocation holds its five practices, objects, ground, banners and fills", () => {
    expect(sq.vocation).toEqual(VOCATION);
  });

  test("water carries the bridge, the waterfall pieces and the ribbon", () => {
    const w = sq.water as unknown as {
      pieces: unknown;
      ribbon: unknown;
      core: number;
      bridges: unknown[];
    };
    expect(w.pieces).toEqual({
      bridge: both([256, 704], "pieces/eau_canal_pont.jour.webp", "pieces/eau_canal_pont.webp"),
      waterfall: {
        edge: both([256, 704], "pieces/eau_cascade_bord.webp"),
        fall: both([384, 384], "pieces/eau_cascade_chute.webp"),
      },
    });
    expect(w.ribbon).toEqual({
      amplitude: 0.55,
      fade: 2,
      half: 0.2,
      paintedHalf: 0.36,
      period: 9,
      seed: 13,
      waver: 0.03,
      waverPeriod: 4.3,
    });
    // The rest of water.json is still there.
    expect(w.core).toBe(0.08);
    expect(w.bridges).toEqual([
      [2, 2],
      [2, 10],
    ]);
  });

  test("earnedSlots is the places.json list", () => {
    expect(sq.earnedSlots).toEqual(SLOTS);
  });

  test("squareArt() returns what the node index exports", () => {
    expect(SQUARE).toEqual(Object.fromEntries(EXPORTS.map((e) => [e, sq[e]])));
  });

  test("the node exports are in sorted key order", () => {
    const text = read("kinds/index.ts");
    const at = EXPORTS.map((e) => text.search(new RegExp(`^export function ${e}Config\\b`, "m")));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
});

describe("app and dev indexes carry the square art", () => {
  const rel = (f: string) => `../../../${I}/${f}`;
  // the rampart ships its toned copies under generated/lit (trophy-light), one name per light
  const lit = (f: string) => `./lit/rampart/${f}`;
  const img = (anchor: [number, number], day: string, night: string, w: number, h: number) => ({
    anchor,
    day: { h, src: rel(day), w },
    night: { h, src: rel(night), w },
  });

  for (const file of ["index.app.ts", "index.dev.ts"]) {
    test(`${file} exports the five with a require in place of each key`, () => {
      const text = read(file);
      for (const e of EXPORTS) expect(text).toContain(`\nconst ${e} =`);
      const corner = at(exported(text, "rampart"), "pieces.rough.corner");
      expect(corner).toEqual({
        anchor: [256, 576],
        day: { h: 640, src: lit("rough_corner.jour.webp"), w: 512 },
        night: { h: 640, src: lit("rough_corner.nuit.webp"), w: 512 },
      });
      expect(at(exported(text, "statue"), "animals.bear")).toEqual(
        img([130, 225], "pieces/statue_ours.webp", "pieces/statue_ours.webp", 259, 279),
      );
      const water = exported(text, "water");
      expect(at(water, "pieces.bridge.day.src")).toBe(rel("pieces/eau_canal_pont.jour.webp"));
      expect(at(water, "pieces.waterfall.fall.night.src")).toBe(
        rel("pieces/eau_cascade_chute.webp"),
      );
      expect(at(water, "ribbon.seed")).toBe(13);
      expect(exported(text, "vocation")).toEqual(VOCATION);
      expect(exported(text, "earnedSlots")).toEqual(SLOTS);
    });
  }

  test("an app image entry is {anchor, day, night} without production", () => {
    const app = exported(read("index.app.ts"), "rampart");
    expect(Object.keys(at(app, "pieces.solid") as object)).toEqual(PIECES);
    expect(at(app, "pieces.solid.run_gx.day.src")).toBe(lit("solid_run_gx.jour.webp"));
    expect(Object.keys(at(app, "pieces.solid.run_gx") as object)).toEqual([
      "anchor",
      "day",
      "night",
    ]);
  });
});

describe("checkEarnedSlots", () => {
  const map = (f: string) => JSON.parse(readFileSync(join(ROOT, "content/village/map", f), "utf8"));
  const layout = map("layout.json") as LayoutData;
  const decor = map("decor.json") as Parameters<typeof checkEarnedSlots>[2];
  const statue = map("places.json").statue as number[];
  const cells = map("places.json").cells as Parameters<typeof checkEarnedSlots>[0]["cells"];
  const vocationCells = map("square.json").vocation.objects.cells as number[][];
  const slot = (cells: EarnedSlot["cells"], from = 1, kind: EarnedSlot["kind"] = "trophy") => ({
    kind,
    cells,
    from,
  });
  const check = (earnedSlots: Record<string, EarnedSlot>) =>
    checkEarnedSlots({ cells, earnedSlots, statue }, layout, decor, vocationCells);

  test("the slots the content names are all free of footprints, decor, statue and vocation", () => {
    expect(() => check(SLOTS)).not.toThrow();
    expect(statue).toEqual([13, 12]);
    expect(vocationCells).toEqual([
      [13, 11],
      [11, 12],
    ]);
  });

  test("a cell off the island at its from level throws slot.index and the level", () => {
    expect(() =>
      check({
        ages: slot(
          [
            [13, 17],
            [-9, -9],
          ],
          6,
          "monument",
        ),
      }),
    ).toThrow(
      "places.earnedSlots.ages.cells.1: expected a free island cell, found off the island at 6",
    );
  });

  test("a cell on a building footprint throws the building", () => {
    const cell = footprintCells(layout, "heroes_hall")[0];
    if (!cell) throw new Error("heroes_hall has no footprint");
    expect(() => check({ trophies: slot([cell]) })).toThrow(
      "places.earnedSlots.trophies.cells.0: expected a free island cell, found on the footprint of heroes_hall",
    );
  });

  test("a cell on a decor prop throws the prop id", () => {
    expect(() => check({ trophies: slot([[9, 11]]) })).toThrow(
      "places.earnedSlots.trophies.cells.0: expected a free island cell, found on decor decor:lanterne_1@9,11",
    );
  });

  test("a cell on a decor edge cell throws the edge id", () => {
    expect(() => check({ ages: slot([[18, 10]], 12, "monument") })).toThrow(
      "places.earnedSlots.ages.cells.0: expected a free island cell, found on decor decor:rochers_a@18,10",
    );
  });

  test("a cell on the statue throws on the statue", () => {
    expect(() => check({ trophies: slot([[13, 12]]) })).toThrow(
      "places.earnedSlots.trophies.cells.0: expected a free island cell, found on the statue",
    );
  });

  test("a cell on a vocation object throws on a vocation object", () => {
    expect(() => check({ trophies: slot([[11, 12]]) })).toThrow(
      "places.earnedSlots.trophies.cells.0: expected a free island cell, found on a vocation object",
    );
  });

  test("a cell held by two slots throws at the later slot and names the first", () => {
    expect(() => check({ trophies: slot([[12, 9]]), seasonBanners: slot([[12, 9]], 3) })).toThrow(
      "places.earnedSlots.seasonBanners.cells.0: expected a free island cell, found shared with places.earnedSlots.trophies.cells.0",
    );
  });

  test("a rampartStones cell that is not a wall cell throws", () => {
    expect(() =>
      check({
        rampartStones: slot(
          [
            [17, 14],
            [12, 9],
          ],
          6,
          "monument",
        ),
      }),
    ).toThrow(
      "places.earnedSlots.rampartStones.cells.1: expected a free island cell, found not a wall cell",
    );
  });
});

describe("checkAnchor", () => {
  test("an anchor inside or on the border of the image passes", () => {
    expect(() => checkAnchor("p", [0, 0], 512, 640)).not.toThrow();
    expect(() => checkAnchor("p", [256, 576], 512, 640)).not.toThrow();
    expect(() => checkAnchor("p", [512, 640], 512, 640)).not.toThrow();
  });

  test("an anchor outside the image throws its path and the size", () => {
    expect(() => checkAnchor("rampart.pieces.rough.corner", [256, 641], 512, 640)).toThrow(
      "rampart.pieces.rough.corner.anchor: expected inside 512x640, found [256,641]",
    );
    expect(() => checkAnchor("statue", [-1, 5], 259, 279)).toThrow(
      "statue.anchor: expected inside 259x279, found [-1,5]",
    );
  });
});

describe("checkOwner", () => {
  test("the castle wall is a building", () => {
    expect(() => checkOwner("building:castle_wall")).not.toThrow();
  });

  test("an owner naming no building folder throws", () => {
    expect(() => checkOwner("building:no_such_wall")).toThrow(
      'square.rampart.owner: expected building:<id> of a building folder, found "building:no_such_wall"',
    );
  });
});

describe("squareRequires", () => {
  // 6288e6149: the generator reads each painting's bytes (one require per distinct image), so the keys are real files
  const NAMES: Record<string, string> = {
    a: "decor_arbre_a",
    b: "decor_lanterne",
    c: "decor_rochers_a",
    d: "eau_canal_angle",
  };
  const png = (n: string) => ({ key: `${I}/pieces/${NAMES[n]}.webp`, w: 10, h: 20 });
  const tree = {
    kept: { anchor: [1, 2], day: png("a"), night: png("b"), production: true },
    unshipped: { anchor: [3, 4], day: png("c"), night: png("d"), production: false },
    number: 5,
  };
  const out = (mode: "app" | "dev") => {
    const srcs: string[] = [];
    const value = squareRequires(tree, mode, srcs, "content/village/generated/index.app.ts");
    return { value, srcs };
  };
  const rel = (n: string) => `../../../${I}/pieces/${NAMES[n]}.webp`;

  test("app drops a production:false entry and the entry drops production", () => {
    expect(out("app")).toEqual({
      value: {
        kept: {
          anchor: [1, 2],
          day: { h: 20, src: "@0@", w: 10 },
          night: { h: 20, src: "@1@", w: 10 },
        },
        number: 5,
      },
      srcs: [rel("a"), rel("b")],
    });
  });

  test("dev keeps the production:false entry", () => {
    expect(out("dev")).toEqual({
      value: {
        kept: {
          anchor: [1, 2],
          day: { h: 20, src: "@0@", w: 10 },
          night: { h: 20, src: "@1@", w: 10 },
        },
        number: 5,
        unshipped: {
          anchor: [3, 4],
          day: { h: 20, src: "@2@", w: 10 },
          night: { h: 20, src: "@3@", w: 10 },
        },
      },
      srcs: [rel("a"), rel("b"), rel("c"), rel("d")],
    });
  });
});

describe("generated app and dev index export order", () => {
  for (const file of ["index.app.ts", "index.dev.ts"]) {
    test(`${file} has its const names in sorted order, then export const art`, () => {
      const text = read(file);
      const names = [...text.matchAll(/^const (\w+) =/gm)].map((m) => m[1]);
      expect(names.length).toBeGreaterThan(5);
      expect(names).toEqual([...names].sort());
      expect([...text.matchAll(/^export const (\w+) =/gm)].map((m) => m[1])).toEqual([
        "imageFingerprint",
        "art",
      ]);
      expect(text.lastIndexOf("\nexport const art =")).toBeGreaterThan(
        text.lastIndexOf("\nconst "),
      );
    });
  }
});

// art-check.ts returns ContentError[] and never throws. Shape: { path: dotted path into the file, expected, found:
// JSON.stringify of the value or the phrase found }; the generator throws `${path}: expected ${expected}, found ${found}`.
describe("art-check returned errors", () => {
  const map = (f: string) => JSON.parse(readFileSync(join(ROOT, "content/village/map", f), "utf8"));
  const places = map("places.json") as Parameters<typeof checkEarnedSlotsErrors>[0];
  const layout = map("layout.json") as LayoutData;
  const decor = map("decor.json") as Parameters<typeof checkEarnedSlotsErrors>[2];
  const vocationCells = map("square.json").vocation.objects.cells as number[][];
  const slot = (cells: EarnedSlot["cells"], from = 1, kind: EarnedSlot["kind"] = "trophy") => ({
    kind,
    cells,
    from,
  });
  const check = (earnedSlots: Record<string, EarnedSlot>, cells = places.cells) =>
    checkEarnedSlotsErrors(
      { cells, earnedSlots, statue: places.statue },
      layout,
      decor,
      vocationCells,
    );
  const err = (slot: string, i: number, found: string) => ({
    path: `places.earnedSlots.${slot}.cells.${i}`,
    expected: "a free island cell",
    found,
  });

  test("the slots the content names give no error", () => {
    expect(check(places.earnedSlots)).toEqual([]);
  });

  test("every old checkEarnedSlots rule is an error with a path into places.json", () => {
    const cell = footprintCells(layout, "heroes_hall")[0] ?? [0, 0];
    expect(
      check({
        ages: slot(
          [
            [13, 17],
            [-9, -9],
          ],
          6,
          "monument",
        ),
      }),
    ).toEqual([err("ages", 1, "off the island at 6")]);
    expect(check({ trophies: slot([cell]) })).toEqual([
      err("trophies", 0, "on the footprint of heroes_hall"),
    ]);
    expect(check({ trophies: slot([[9, 11]]) })).toEqual([
      err("trophies", 0, "on decor decor:lanterne_1@9,11"),
    ]);
    expect(check({ trophies: slot([[13, 12]]) })).toEqual([err("trophies", 0, "on the statue")]);
    expect(check({ trophies: slot([[11, 12]]) })).toEqual([
      err("trophies", 0, "on a vocation object"),
    ]);
    expect(check({ trophies: slot([[12, 9]]), seasonBanners: slot([[12, 9]], 3) })).toEqual([
      err("seasonBanners", 0, "shared with places.earnedSlots.trophies.cells.0"),
    ]);
    expect(
      check({
        rampartStones: slot(
          [
            [17, 14],
            [12, 9],
          ],
          6,
          "monument",
        ),
      }),
    ).toEqual([err("rampartStones", 1, "not a wall cell")]);
  });

  test("a slot other than rampartStones on a wall cell is refused", () => {
    expect(check({ trophies: slot([[17, 14]], 6) })).toEqual([
      err("trophies", 0, "on a wall cell"),
    ]);
    expect(check({ bossStatues: slot([[17, 14]], 6) })).toEqual([
      err("bossStatues", 0, "on a wall cell"),
    ]);
  });

  test("rampartStones on a wall cell stays allowed", () => {
    expect(check({ rampartStones: slot([[17, 14]], 6, "monument") })).toEqual([]);
  });

  test("any slot on a places.json cell is refused, naming the place", () => {
    // G8L-18b: [-5,-5] is the arena's place now ([8,17] before)
    expect(check({ ages: slot([[-5, -5]], 12, "monument") })).toEqual([
      err("ages", 0, "on place champion_arena"),
    ]);
    // rampartStones too: here the wall cell [17,14] is declared a place cell
    expect(
      check({ rampartStones: slot([[17, 14]], 6, "monument") }, { gate_x: { cells: [[17, 14]] } }),
    ).toEqual([err("rampartStones", 0, "on place gate_x")]);
  });

  test("checkAnchor returns one error with the path and the size, none on the border", () => {
    expect(checkAnchorErrors("p", [512, 640], 512, 640)).toEqual([]);
    expect(checkAnchorErrors("rampart.pieces.rough.corner", [256, 641], 512, 640)).toEqual([
      {
        path: "rampart.pieces.rough.corner.anchor",
        expected: "inside 512x640",
        found: "[256,641]",
      },
    ]);
    expect(checkAnchorErrors("statue", [-1, 5], 259, 279)).toEqual([
      { path: "statue.anchor", expected: "inside 259x279", found: "[-1,5]" },
    ]);
  });

  test("checkOwner returns the rampart.owner error for a missing building", () => {
    expect(checkOwnerErrors("building:castle_wall")).toEqual([]);
    expect(checkOwnerErrors("building:no_such_wall")).toEqual([
      {
        path: "square.rampart.owner",
        expected: "building:<id> of a building folder",
        found: '"building:no_such_wall"',
      },
    ]);
  });
});
