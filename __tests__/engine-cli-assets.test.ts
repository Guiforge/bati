/** @jest-environment node */
import {
  type AssetInput,
  checkAssets,
  productionGaps,
  readAssetInput,
} from "@/tools/engine/assets";
import { run } from "@/tools/engine/run";

const img = (key: string, w = 10, h = 10) => ({ key, w, h });
const A = "content/village/a.webp";
const B = "content/village/b.webp";
const C = "content/village/c.webp";

const stage = { visual: "v", anchor: [2, 3], status: "judged", production: true };
const building = (over: Record<string, unknown> = {}) => ({
  ladder: [{ stage: 1 }],
  images: { v: { day: img(A), night: img(B) } },
  stages: { 1: stage },
  ...over,
});

const input = (over: Partial<AssetInput> = {}): AssetInput => ({
  index: {
    buildings: { farm: building() },
    decor: { tree: { day: img(C), anchor: [5, 10] } },
  },
  devRequires: [],
  appRequires: [A, B, C],
  files: [A, B, C],
  exists: () => true,
  ledger: {
    [A]: { model: "gpt-image-1" },
    [B]: { model: "gpt-image-2" },
    [C]: { derived_from: A },
  },
  licences: { providers: { openai: { match: "gpt-image" } } },
  ...over,
});
const only = (over: Partial<AssetInput>) => checkAssets(input(over));

describe("checkAssets", () => {
  test("a consistent fixture has no error", () => {
    expect(checkAssets(input())).toEqual([]);
  });

  test("a key with no file is missing, by dotted path or as a require", () => {
    expect(only({ exists: (k) => k !== C, appRequires: [A, B, C] })).toEqual([
      { path: "decor.tree.day", expected: "an image file", found: C },
      { path: "requires", expected: "an image file", found: C },
    ]);
  });

  test("an image file no content names is an orphan", () => {
    const stray = "content/village/stray.webp";
    expect(only({ files: [A, B, C, stray] })).toEqual([
      { path: "orphans", expected: "an image named by content", found: stray },
    ]);
  });

  test("a painting an engine entry derives from is a bake source, not an orphan", () => {
    const source = "content/village/buildings/farm/solid.jour.webp";
    const ledger = {
      [A]: { model: "gpt-image-1" },
      [B]: { model: "gpt-image-2" },
      [C]: { provider: "engine", derived_from: [source] },
    };
    expect(only({ files: [A, B, C, source], ledger, appRequires: [A, B] })).toEqual([]);
  });

  test("an anchor outside the canvas is reported with the bound", () => {
    const index = { decor: { tree: { day: img(C), anchor: [11, 4] } } };
    expect(only({ index, appRequires: [C], files: [C] })).toEqual([
      { path: "decor.tree.anchor", expected: "inside 10x10", found: "11,4" },
    ]);
  });

  test("a building stage anchor is bound by its visual's day image", () => {
    const index = {
      buildings: { farm: building({ stages: { 1: { ...stage, anchor: [2, 12] } } }) },
    };
    expect(only({ index, appRequires: [A, B], files: [A, B] })).toEqual([
      { path: "buildings.farm.stages.1.anchor", expected: "inside 10x10", found: "2,12" },
    ]);
  });

  test("a sheet's anchor is bound by its frame", () => {
    const sheet = { day: img(C, 20, 10), frame: [10, 10], columns: 2, rows: 1, frames: 2 };
    const index = { actorSheets: { hen: { ...sheet, anchor: [15, 5] } } };
    expect(only({ index, appRequires: [C], files: [C] })).toEqual([
      { path: "actorSheets.hen.anchor", expected: "inside 10x10", found: "15,5" },
    ]);
  });

  test("a sheet whose image disagrees with frame x columns is reported", () => {
    const index = {
      effectSheets: {
        puff: { day: img(C, 25, 10), frame: [10, 10], columns: 2, rows: 1, frames: 2 },
      },
    };
    expect(only({ index, appRequires: [C], files: [C] })).toEqual([
      { path: "effectSheets.puff", expected: "20x10", found: "25x10" },
    ]);
  });

  test("a sheet with more frames than cells is reported", () => {
    const index = {
      effectSheets: {
        puff: { day: img(C, 20, 10), frame: [10, 10], columns: 2, rows: 1, frames: 3 },
      },
    };
    expect(only({ index, appRequires: [C], files: [C] })).toEqual([
      { path: "effectSheets.puff.frames", expected: "at most 2", found: "3" },
    ]);
  });

  test("an effect hold past the last cell is reported", () => {
    const index = { effects: { glow: { columns: 2, rows: 2, holds: [0, 4, 1] } } };
    expect(only({ index, appRequires: [], files: [] })).toEqual([
      { path: "effects.glow.holds", expected: "frame indices below 4", found: "4" },
    ]);
  });

  test("a ladder stage with no painted day and night is reported", () => {
    const index = {
      buildings: {
        farm: building({
          ladder: [{ stage: 1 }, { stage: 2 }, { stage: 3 }],
          images: { v: { day: img(A) } },
          stages: { 1: stage, 2: { ...stage, visual: "v" } },
        }),
      },
    };
    expect(only({ index, appRequires: [A], files: [A] })).toEqual([
      { path: "buildings.farm.stages.1", expected: "a painted stage", found: null },
      { path: "buildings.farm.stages.2", expected: "a painted stage", found: null },
      { path: "buildings.farm.stages.3", expected: "a painted stage", found: null },
    ]);
  });

  test("provenance resolves through derived_from to a licensed model", () => {
    const ledger = {
      [C]: { derived_from: A },
      [A]: { derived_from: B },
      [B]: { model: "gpt-image-2" },
    };
    const index = { decor: { tree: { day: img(C), anchor: [5, 10] } } };
    expect(only({ index, ledger, appRequires: [C], files: [C] })).toEqual([]);
  });

  test("a key with no ledger entry has no provenance", () => {
    const index = { decor: { tree: { day: img(C), anchor: [5, 10] } } };
    expect(only({ index, ledger: {}, appRequires: [C], files: [C] })).toEqual([
      {
        path: "provenance",
        expected: "an entry whose provider is in content/village/licences.json",
        found: C,
      },
    ]);
  });
});

describe("productionGaps", () => {
  test("lists draft and unproduced stages and sized production:false, not raw effects", () => {
    const index = {
      buildings: {
        farm: {
          stages: {
            1: { status: "draft", production: true },
            2: { status: "judged", production: false },
            3: { status: "judged", production: true },
          },
        },
      },
      decor: { rock: { day: img(A), production: false } },
      effects: { glow: { production: false } },
    };
    const gap = (path: string, found: string) => ({
      path,
      expected: "judged production art",
      found,
    });
    expect(productionGaps(index)).toEqual([
      gap("buildings.farm.stages.1", "draft, production: true"),
      gap("buildings.farm.stages.2", "judged, production: false"),
      gap("decor.rock", "production: false"),
    ]);
  });
});

describe("assets on the real repo", () => {
  test("assets --json is clean", () => {
    expect(run(["assets", "--json"])).toEqual({
      code: 0,
      stdout: '{"ok":true,"errors":[]}\n',
      stderr: "",
    });
  });

  test("assets --production lists the unproduced art, sorted, and exits 0", () => {
    const r = run(["assets", "--production", "--json"]);
    expect(r.code).toBe(0);
    const out = JSON.parse(r.stdout) as {
      ok: boolean;
      production: { path: string; expected: string }[];
    };
    const paths = out.production.map((p) => p.path);
    expect(paths).toContain("animalSheets.hen");
    // G8L-19b: every actor sheet is production, the painted face standing in for the back (the blockout walkBacks before)
    expect(paths.filter((p) => p.startsWith("actorSheets."))).toEqual([]);
    expect(out.production.every((p) => p.expected === "judged production art")).toBe(true);
    expect(paths).toEqual([...new Set(paths)].sort());
    expect(out.ok).toBe(out.production.length === 0);
    // pinned (183 before G8-04 switched 60 painted pieces on): an entry back in production, or a new gap, changes this count (questions/G3-12.md q2 breaks it down)
    // G8L-19b: 118, the five blockout walkBacks painted (123 before)
    // 2026-12-03: 168, by kind below. The 110 buildings, decor and effect gaps did not move; every life sheet is still
    // unproduced (no provenance yet), and the life folder grew from 8 to 58: the guardians (49, with their early and
    // ground spots) and the flock (0726a34d1)
    // 3.0.1: 13 (15 before Tiggy replaced the unsourced cat). Every building stage and every life sheet with a provenance entry is production; left are the seven
    // blockout decor pieces, the blockout reveal burst, the four sheets with no image and the mouse (no provenance)
    const byKind = (k: string) => paths.filter((p) => p.startsWith(`${k}.`)).length;
    expect([byKind("buildings"), byKind("decor"), byKind("effectSheets")]).toEqual([0, 7, 1]);
    expect(paths.filter((p) => p.startsWith("animalSheets."))).toEqual(
      ["dragon", "fireflies", "hen", "hen_barn", "mice"].map((k) => `animalSheets.${k}`),
    );
    expect(paths.length).toBe(13);
  });

  test("assets takes no path: an argument is bad input, not a clean check of it", () => {
    expect(run(["assets", "content/village/buildings/forge", "--json"])).toEqual({
      code: 2,
      stdout: `${JSON.stringify({
        ok: false,
        errors: [
          {
            path: "argument",
            expected: "no argument after assets",
            found: "content/village/buildings/forge",
          },
        ],
      })}\n`,
      stderr: "",
    });
  });

  test("a mistyped flag after assets names both of its flags", () => {
    expect(JSON.parse(run(["assets", "--prod", "--json"]).stdout).errors).toEqual([
      { path: "flag", expected: "--json | --production", found: "--prod" },
    ]);
  });

  test("a dotted effect id's holds are checked (burst.reveal on a shrunk grid)", () => {
    const { index } = readAssetInput();
    const effects = index.effects as Record<string, { holds: number[] }>;
    const holds = effects["burst.reveal"]?.holds ?? [];
    const bad = { ...index, effects: { "burst.reveal": { columns: 2, rows: 2, holds } } };
    expect(
      checkAssets({ ...readAssetInput(), index: bad }).filter((e) => e.path.startsWith("effects.")),
    ).toEqual([
      { path: "effects.burst.reveal.holds", expected: "frame indices below 4", found: "7" },
    ]);
  });

  test("an effect with holds but no grid is not checked", () => {
    const index = { effects: { glow: { holds: [9] } } };
    expect(
      checkAssets({ ...readAssetInput(), index, appRequires: [], devRequires: [], files: [] }),
    ).toEqual([]);
  });

  test("--production on another command is bad input", () => {
    const r = run(["validate", "--production", "--json"]);
    expect(r.code).toBe(2);
    expect(JSON.parse(r.stdout).errors[0].path).toBe("flag");
    expect(JSON.parse(r.stdout).errors[0].found).toBe("--production");
  });

  test("the app requires only content or assets files", () => {
    const { appRequires } = readAssetInput();
    expect(appRequires.length).toBeGreaterThan(0);
    expect(
      appRequires.every((p) => p.startsWith("content/village/") || p.startsWith("assets/")),
    ).toBe(true);
  });
});

// G7-15: an engine raster under content/village/generated/ is valid when its ledger entry names the generator
describe("checkAssets, an image the engine rasterised", () => {
  const S = "content/village/generated/skirts/0123456789abcdef.webp";
  const index = () => ({
    ...input().index,
    skirts: { "skirt:farm@1,2": { day: img(S), night: img(S) } },
  });
  const withEntry = (entry: Record<string, unknown> | undefined, key = S) =>
    checkAssets(
      input({
        index:
          key === S
            ? index()
            : { ...input().index, skirts: { s: { day: img(key), night: img(key) } } },
        appRequires: [A, B, C, key],
        files: [A, B, C, key],
        ledger: { ...input().ledger, ...(entry ? { [key]: entry } : {}) },
      }),
    );
  const engine = {
    provider: "engine",
    model: "generate-skirts",
    derived_from: ["content/village/map/dressing.json", "content/village/buildings/farm"],
  };
  // a generated key is told which entry it lacks, any other key the licensed provider
  const refused = (key = S) => [
    {
      path: "provenance",
      expected: key.startsWith("content/village/generated/")
        ? "an engine generator's entry deriving from content (scripts/provenance.json)"
        : "an entry whose provider is in content/village/licences.json",
      found: key,
    },
  ];

  test("with no entry it fails provenance", () => {
    expect(withEntry(undefined)).toEqual(refused());
  });

  test("with the entry of the generator that wrote it, deriving from content, it passes", () => {
    expect(withEntry(engine)).toEqual([]);
  });

  test("an unknown generator model fails", () => {
    expect(withEntry({ ...engine, model: "generate-anything" })).toEqual(refused());
  });

  test("an engine entry deriving from nothing, or from outside content/village/, fails", () => {
    expect(withEntry({ ...engine, derived_from: [] })).toEqual(refused());
    expect(withEntry({ ...engine, derived_from: ["assets/images/a.webp"] })).toEqual(refused());
  });

  test("an engine entry on a generated key outside its generator's directory fails", () => {
    const stray = "content/village/generated/foo/x.webp";
    expect(withEntry(engine, stray)).toEqual(refused(stray));
  });

  test("an engine entry deriving from a generated file fails", () => {
    expect(
      withEntry({ ...engine, derived_from: ["content/village/generated/skirts/other.webp"] }),
    ).toEqual(refused());
  });

  test("an engine entry on an image outside content/village/generated/ fails", () => {
    const outside = "content/village/engine-made.webp";
    expect(withEntry(engine, outside)).toEqual(refused(outside));
  });
});

describe("readAssetInput", () => {
  test("walks the skirts of the node index so each skirt image is checked to exist", () => {
    const { index } = readAssetInput();
    const skirts = (index as { skirts?: Record<string, unknown> }).skirts;
    // one skirt per building stage and trophy piece (21 at the first bake, 110 once every stage got its own yard),
    // 113 with the great fire's three crowns (e7d2cbf89: great_fire_10, 11 and 12)
    expect(Object.keys(skirts ?? {}).length).toBe(113);
  });
});
