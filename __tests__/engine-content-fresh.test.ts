/**
 * @jest-environment node
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { groundAt } from "@/content/village/generated/ground";
import { ground as level01 } from "@/content/village/generated/ground/level-01";
import { ground as level02 } from "@/content/village/generated/ground/level-02";
import { ground as level03 } from "@/content/village/generated/ground/level-03";
import { ground as level04 } from "@/content/village/generated/ground/level-04";
import { ground as level05 } from "@/content/village/generated/ground/level-05";
import { ground as level06 } from "@/content/village/generated/ground/level-06";
import { ground as level07 } from "@/content/village/generated/ground/level-07";
import { ground as level08 } from "@/content/village/generated/ground/level-08";
import { ground as level09 } from "@/content/village/generated/ground/level-09";
import { ground as level10 } from "@/content/village/generated/ground/level-10";
import { ground as level11 } from "@/content/village/generated/ground/level-11";
import { ground as level12 } from "@/content/village/generated/ground/level-12";
import { groundRasterAt } from "@/content/village/generated/ground-raster/index.node";
import * as nodeIndex from "@/content/village/generated/index.node";
import { composeScene } from "@/src/engine/scene/compose";
import { buildGround } from "@/src/engine/scene/ground";
import type { SceneInput } from "@/src/engine/scene/types";
import { checkPaintings as checkPaintingsErrors } from "@/tools/engine/art-check";
import { formatWithBiome } from "@/tools/engine/format";
import {
  BUILDINGS_DIR,
  CAST_PATH,
  CONFIG_PATH,
  checkCampProps,
  checkDecorCanvases,
  checkPaintings,
  GENERATED_HEADER,
  generateBuildingModules,
  generateCast,
  generateConfigModule,
  generateKindModules,
  generateMapModules,
  generateNodeIndex,
  KINDS_DIR,
  MAP_DIR,
  webpSize,
} from "@/tools/engine/generate";
import {
  APP_PATH,
  DEV_PATH,
  generateAppIndex,
  generateDevIndex,
} from "@/tools/engine/generate-app";
import { FIELDS_DIR, generateFieldModules } from "@/tools/engine/generate-fields";
import {
  checkDecalShapes,
  DECAL_SHAPES,
  GROUND_DIR,
  generateGroundModules,
} from "@/tools/engine/generate-ground";
import {
  GROUND_RASTER_DIR,
  generateGroundRasterModules,
  groundInputDigest,
} from "@/tools/engine/generate-ground-raster";
import { generateMaskModules, MASKS_DIR } from "@/tools/engine/generate-masks";
import { generateOrderModules, ORDER_DIR } from "@/tools/engine/generate-order";
import { generateRoadModules } from "@/tools/engine/generate-roads";
import { generateShadowModules, SHADOWS_DIR } from "@/tools/engine/generate-shadows";
import { validateContent } from "@/tools/engine/validate";

const ROOT = join(__dirname, "..");
const INDEX = join(ROOT, "content/village/generated/index.node.ts");
const KINDS = ["ambiances", "decor", "dressing", "layout", "places", "quality", "roads", "water"];
const CONFIG = join(ROOT, CONFIG_PATH);
const CONFIG_TEXT = generateConfigModule();
const CAST_TEXT = generateCast();
const APP_TEXT = generateAppIndex();
const DEV_TEXT = generateDevIndex();
const cap = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;

const TYPE_NAMES = [
  "BuildingContent",
  "EffectOf",
  "EffectsContent",
  "Gate",
  "Gated",
  "GroundArt",
  "MapContent",
  "RampartPiece",
  "RoadPiece",
  "SquareArt",
  "SquareEntry",
  "StageShadow",
];
const TYPES_LIST = TYPE_NAMES.map((n) => `  ${n},`).join("\n");
const TYPE_IMPORT = `import type {\n${TYPES_LIST}\n} from "./types";`;
const TYPE_EXPORT = `export type {\n${TYPES_LIST}\n};`;

describe("generated node index", () => {
  test("generateConfigModule() equals the committed config.ts byte for byte", () => {
    expect(CONFIG_TEXT).toBe(readFileSync(CONFIG, "utf8"));
  });

  // G7-15: the skirts accessor joins the index, after ./map in module order
  test("generateNodeIndex() equals the committed index byte for byte and is exactly the config re-export", () => {
    const text = generateNodeIndex();
    expect(text).toBe(readFileSync(INDEX, "utf8"));
    expect(text).toBe(
      `${GENERATED_HEADER}\nexport { buildingOf } from "./buildings";\nexport * from "./config";\nexport { groundRasterAt } from "./ground-raster/index.node";\nexport {\n  actorSheetsConfig,\n  actorsConfig,\n  animalSheetsConfig,\n  campConfig,\n  decorConfig,\n  earnedSlotsConfig,\n  effectSheetsConfig,\n  effectsConfig,\n  familiesConfig,\n  fieldsConfig,\n  forestConfig,\n  inhabitantsConfig,\n  lifeConfig,\n  rampartConfig,\n  statueConfig,\n  stylesConfig,\n  tradeConfig,\n  vocationConfig,\n  waterConfig,\n  worldConfig,\n} from "./kinds";\nexport { mapAt } from "./map";\nexport { skirtsConfig } from "./skirts";\n`,
    );
  });

  test("it has no require( and imports neither zod nor tools/ as values", () => {
    expect(CONFIG_TEXT.length).toBeGreaterThan(100);
    expect(CONFIG_TEXT).not.toContain("require(");
    expect(CONFIG_TEXT.match(/^import [^;]*;/gm)).toEqual([TYPE_IMPORT]);
    expect(CONFIG_TEXT.replace(TYPE_IMPORT, "")).not.toMatch(
      /(from|import)\s*\(?\s*["'](zod|[^"']*tools\/)/,
    );
  });

  test("map/data.ts exports map with the kinds in order, MapContent and one type per kind", () => {
    const text = CONFIG_TEXT;
    const data = generateMapModules()["content/village/generated/map/data.ts"] ?? "";
    const body = data.slice(data.indexOf("export const map: MapContent = {"));
    expect(body.startsWith("export const map: MapContent = {")).toBe(true);
    const order = KINDS.map((k) => body.indexOf(`\n  ${k}:`));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(text).toContain(TYPE_EXPORT);
    for (const k of KINDS) expect(text).toContain(`export type ${cap(k)} = MapContent["${k}"];`);
  });

  test("it has LF endings only", () => {
    expect(CONFIG_TEXT).not.toContain("\r");
  });
});

describe("committed content files", () => {
  test("every committed map file and licences.json is valid and already formatted", () => {
    const paths = [
      ...[...KINDS, "art", "square", "ground-paint"].map((k) => `content/village/map/${k}.json`),
      "content/village/licences.json",
      ...readdirSync(join(ROOT, "content/village/buildings")).flatMap((code) =>
        ["building", "hand"].map((k) => `content/village/buildings/${code}/${k}.json`),
      ),
    ];
    for (const f of paths) {
      const text = readFileSync(join(ROOT, f), "utf8");
      const kind = f.slice(f.lastIndexOf("/") + 1, -".json".length);
      expect({ f, errors: validateContent(kind, JSON.parse(text)) }).toEqual({ f, errors: [] });
      expect({ f, text: formatWithBiome(f, text) }).toEqual({ f, text });
    }
  });

  test("content/village/map holds exactly the map kinds", () => {
    const files = readdirSync(join(ROOT, "content/village/map")).filter((f) => f.endsWith(".json"));
    expect(files.sort()).toEqual(
      [
        "ambiances",
        "art",
        "decor",
        "dressing",
        "ground-paint",
        "layout",
        "places",
        "quality",
        "roads",
        "square",
        "water",
      ].map((k) => `${k}.json`),
    );
  });
});

describe("generated indexes, full content", () => {
  const EXPORTS = ["mapMeta", "buildings"];

  test("config.ts exports mapMeta then buildings, with no require, CR, path or timestamp", () => {
    const text = CONFIG_TEXT;
    const order = EXPORTS.map((k) => text.search(new RegExp(`^export const ${k}[ :]`, "m")));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(text).toContain(TYPE_EXPORT);
    expect(text).not.toContain("require(");
    expect(text).not.toContain("\r");
    expect(text).not.toContain(ROOT);
    expect(text).not.toContain("/home/");
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
  });

  test("generateCast() equals the committed cast.ts byte for byte", () => {
    expect(CAST_TEXT).toBe(readFileSync(join(ROOT, CAST_PATH), "utf8"));
  });

  test("cast.ts exports ACTOR_IDS, ActorId and ACTOR_HOMES with no require, CR, path or timestamp", () => {
    const text = CAST_TEXT;
    expect(text).toContain("export const ACTOR_IDS = [");
    expect(text).toContain("export type ActorId = (typeof ACTOR_IDS)[number];");
    expect(text).toContain("export const ACTOR_HOMES = {");
    expect(text).not.toContain("require(");
    expect(text).not.toContain("\r");
    expect(text).not.toContain(ROOT);
    expect(text).not.toContain("/home/");
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
  });
});

describe("generator guards", () => {
  const header = (chunk: string) => {
    const b = Buffer.alloc(30);
    b.write("RIFF", 0, "latin1");
    b.write("WEBP", 8, "latin1");
    b.write(chunk, 12, "latin1");
    b.writeUIntLE(895, 24, 3);
    b.writeUIntLE(1151, 27, 3);
    return b;
  };

  test("webpSize reads the VP8X canvas size", () => {
    expect(webpSize("a.webp", header("VP8X"))).toEqual({ key: "a.webp", w: 896, h: 1152 });
  });

  // VP8 (lossy): 14 low bits of the LE uint16 at byte 26 (w) and 28 (h), scale bits ignored.
  test("webpSize reads the VP8 frame size, ignoring the scale bits", () => {
    const b = header("VP8 ");
    b.writeUInt16LE(0x4000 | 1656, 26);
    b.writeUInt16LE(0x8000 | 1614, 28);
    expect(webpSize("a.webp", b)).toEqual({ key: "a.webp", w: 1656, h: 1614 });
  });

  // VP8L (lossless): w = 1 + 14 bits from byte 21, h = 1 + the next 14 bits.
  test("webpSize reads the VP8L size", () => {
    const b = header("VP8L");
    b.writeUInt32LE((511 | (767 << 14)) >>> 0, 21);
    expect(webpSize("a.webp", b)).toEqual({ key: "a.webp", w: 512, h: 768 });
  });

  test("webpSize throws on a chunk that is none of VP8X, VP8 and VP8L", () => {
    expect(() => webpSize("a.webp", header("ABCD"))).toThrow(
      "a.webp: not a VP8X, VP8 or VP8L webp",
    );
  });

  test("checkPaintings throws when a stage visual has no night painting", () => {
    const day = { key: "k", w: 1, h: 1 };
    expect(() =>
      checkPaintings("forge", { grand: { visual: "grand" } }, { grand: { day } }),
    ).toThrow('forge: building.stages.grand.visual: expected a night painting, found "grand"');
    expect(() =>
      checkPaintings("forge", { grand: { visual: "grand" } }, { grand: { day, night: day } }),
    ).not.toThrow();
  });

  // art-check.ts: { path: building.stages.STAGE.visual, expected: "a SIDE painting", found: the JSON visual }, one per missing side, never throws.
  test("art-check checkPaintings returns one error per missing painting", () => {
    const day = { key: "k", w: 1, h: 1 };
    const miss = (stage: string, side: string, visual: string) => ({
      path: `building.stages.${stage}.visual`,
      expected: `a ${side} painting`,
      found: JSON.stringify(visual),
    });
    const stages = { grand: { visual: "grand" }, rough: { visual: "rough" } };
    expect(checkPaintingsErrors(stages, { grand: { day, night: day }, rough: { day } })).toEqual([
      miss("rough", "night", "rough"),
    ]);
    expect(checkPaintingsErrors(stages, {})).toEqual([
      miss("grand", "day", "grand"),
      miss("grand", "night", "grand"),
      miss("rough", "day", "rough"),
      miss("rough", "night", "rough"),
    ]);
    expect(checkPaintingsErrors({ grand: stages.grand }, { grand: { day, night: day } })).toEqual(
      [],
    );
  });
});

describe("generated app and dev indexes", () => {
  const files = [
    [APP_PATH, APP_TEXT],
    [DEV_PATH, DEV_TEXT],
  ] as const;

  test("generateAppIndex() and generateDevIndex() equal the committed files byte for byte", () => {
    for (const [path, text] of files) expect(text).toBe(readFileSync(join(ROOT, path), "utf8"));
  });

  test("both have no CR, absolute path or timestamp", () => {
    for (const [, text] of files) {
      expect(text.length).toBeGreaterThan(50);
      expect(text).not.toContain("\r");
      expect(text).not.toContain(ROOT);
      expect(text).not.toContain("/home/");
      expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
    }
  });
});

// G7-15: the skirts module is generated, with no require( and nothing the node index may not import
describe("generated skirts module", () => {
  const text = () => readFileSync(join(ROOT, "content/village/generated/skirts/index.ts"), "utf8");
  const requireOf = (f: string) => readFileSync(join(ROOT, f), "utf8");

  test("index.ts has the generated header, exports skirtsConfig only (no top-level data), and no require(", () => {
    expect(text().startsWith(GENERATED_HEADER)).toBe(true);
    expect(text().slice(GENERATED_HEADER.length)).toMatch(
      /^\n\/\*\* @public[^\n]*\*\/\nexport function skirtsConfig\(\) \{\n {2}return \{[\s\S]*\} as const;\n\}\n$/,
    );
    expect(text().match(/^(export |const |let |function )/gm)).toEqual(["export "]);
    expect(text()).not.toContain("require(");
  });

  test("input.ts holds the freshness digest, out of the app graph", () => {
    const t = requireOf("content/village/generated/skirts/input.ts");
    expect(t.startsWith(GENERATED_HEADER)).toBe(true);
    expect(t).toMatch(/export const input = "[0-9a-f]{16}"/);
  });

  test("the node, app and dev indexes each re-export skirtsConfig from ./skirts", () => {
    for (const f of ["index.node", "index.app", "index.dev"])
      expect(requireOf(`content/village/generated/${f}.ts`)).toContain(
        'export { skirtsConfig } from "./skirts";',
      );
  });
});

describe("generated ground modules", () => {
  const LEVELS = Array.from({ length: 12 }, (_, i) => `level-${String(i + 1).padStart(2, "0")}`);
  const paths = [`${GROUND_DIR}/index.ts`, ...LEVELS.map((l) => `${GROUND_DIR}/${l}.ts`)];
  const read = (p: string): string | null => {
    try {
      return readFileSync(join(ROOT, p), "utf8");
    } catch {
      return null;
    }
  };
  // Pure and deterministic, and every test only reads it: computed once for the describe.
  let out: Record<string, string> = {};
  beforeAll(() => {
    out = generateGroundModules();
  });

  test("generateGroundModules() returns index.ts and level-01..12 equal to the committed files", () => {
    expect(Object.keys(out).sort()).toEqual([...paths].sort());
    for (const p of paths) expect({ p, text: out[p] }).toEqual({ p, text: read(p) });
  });

  test("the ground texts have no CR, path or timestamp; levels no require; index requires each level in groundAt", () => {
    expect(Object.keys(out)).toHaveLength(13);
    for (const [p, text] of Object.entries(out)) {
      expect(text).not.toContain("\r");
      expect(text).not.toContain(ROOT);
      expect(text).not.toContain("/home/");
      expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
      if (p.endsWith("index.ts")) continue;
      expect(text).not.toContain("require(");
    }
    const index = out[`${GROUND_DIR}/index.ts`] ?? "";
    const body = index.slice(index.indexOf("export function groundAt"));
    expect(body.startsWith("export function groundAt")).toBe(true);
    for (const l of LEVELS) expect(body).toContain(`require("./${l}")`);
    expect(CONFIG_TEXT).not.toContain("ground/level");
  });

  test("every level module equals buildGround, and groundAt rejects a level past 12", () => {
    const modules = [
      level01,
      level02,
      level03,
      level04,
      level05,
      level06,
      level07,
      level08,
      level09,
      level10,
      level11,
      level12,
    ];
    modules.forEach((m, i) => {
      expect(m).toEqual(buildGround(nodeIndex, i + 1, DECAL_SHAPES));
    });
    expect(groundAt(6)).toBe(level06);
    expect(() => groundAt(13)).toThrow(RangeError);
  });

  test("groundAt(L) deep-equals buildGround(content, L) for levels 1, 6 and 12", () => {
    for (const level of [1, 6, 12])
      expect(groundAt(level)).toEqual(buildGround(nodeIndex, level, DECAL_SHAPES));
  });

  test("a decal with a weight and no shape stops the generator, a left-out one does not", () => {
    expect(() => checkDecalShapes({ ghost: { weight: 2 } })).toThrow(
      "variants.decals.ghost: weight 2 but no shape",
    );
    expect(() => checkDecalShapes({ bush: { weight: 2 }, ghost: { weight: 0 } })).not.toThrow();
  });
});

describe("generated ground raster modules", () => {
  const LEVELS = Array.from({ length: 12 }, (_, i) => i + 1);
  // the committed hashes, read back through the node accessor
  const baked = () =>
    Object.fromEntries(
      LEVELS.flatMap((l) =>
        (["day", "night"] as const).map((light) => [
          `${String(l).padStart(2, "0")}-${light}`,
          groundRasterAt(l, light).tiles.map((t) => ({
            rect: t.rect,
            size: [...t.size] as [number, number],
            hash: t.key.slice(t.key.lastIndexOf("/") + 1, -".webp".length),
          })),
        ]),
      ),
    );
  const dir = join(ROOT, GROUND_RASTER_DIR);
  // Pure and deterministic, and both tests only read it: generated once for the describe (about 19 s a call).
  let out: Record<string, string> = {};
  beforeAll(() => {
    out = generateGroundRasterModules(baked());
  });

  test("the TS modules equal generateGroundRasterModules() of the committed hashes", () => {
    for (const [p, text] of Object.entries(out))
      expect({ p, text }).toEqual({ p, text: readFileSync(join(ROOT, p), "utf8") });
  });

  test("the directory holds the generated TS and the referenced webp, nothing else", () => {
    const webps = new Set(
      Object.values(baked()).flatMap((ts) => ts.map((t) => `${GROUND_RASTER_DIR}/${t.hash}.webp`)),
    );
    expect(
      readdirSync(dir)
        .map((f) => `${GROUND_RASTER_DIR}/${f}`)
        .sort(),
    ).toEqual([...Object.keys(out), ...webps].sort());
  });
});

describe("ground raster input digests", () => {
  // no renderer needed: the committed `input` says which input the committed webp were baked from
  test("every level module's input equals groundInputDigest(level, light)", () => {
    for (let l = 1; l <= 12; l++)
      for (const light of ["day", "night"] as const) {
        const nn = String(l).padStart(2, "0");
        const m = require(`@/content/village/generated/ground-raster/level-${nn}-${light}`) as {
          input?: string;
        };
        expect({ nn, light, input: m.input }).toEqual({
          nn,
          light,
          input: groundInputDigest(l, light),
        });
      }
  });
});

describe("generated field modules", () => {
  const dir = join(ROOT, FIELDS_DIR);
  const committed = (): Record<string, string> =>
    Object.fromEntries(
      readdirSync(dir).map((f) => [`${FIELDS_DIR}/${f}`, readFileSync(join(dir, f), "utf8")]),
    );

  test("generateFieldModules() equals every committed file, and the directory holds only those", () => {
    const out = generateFieldModules();
    expect(Object.keys(out).length).toBeGreaterThan(1);
    expect(out).toEqual(committed());
  });

  test("the texts have no CR, path or timestamp; levels no require; index requires each level in fieldsAt", () => {
    const out = generateFieldModules();
    const levels = Object.keys(out).filter((p) => !p.endsWith("index.ts"));
    expect(levels.length).toBeGreaterThan(0);
    for (const [p, text] of Object.entries(out)) {
      expect(text).not.toContain("\r");
      expect(text).not.toContain(ROOT);
      expect(text).not.toContain("/home/");
      expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
    }
    for (const p of levels) expect(out[p]).not.toContain("require(");
    const index = out[`${FIELDS_DIR}/index.ts`] ?? "";
    const body = index.slice(index.indexOf("export function fieldsAt"));
    expect(body.startsWith("export function fieldsAt")).toBe(true);
    for (const p of levels)
      expect(body).toContain(`require("./${p.slice(p.lastIndexOf("/") + 1, -3)}")`);
    expect(CONFIG_TEXT).not.toContain("fields/level");
  });
});

describe("generated building modules", () => {
  const dir = join(ROOT, BUILDINGS_DIR);
  const committed = (): Record<string, string> =>
    Object.fromEntries(
      readdirSync(dir).map((f) => [`${BUILDINGS_DIR}/${f}`, readFileSync(join(dir, f), "utf8")]),
    );
  let out: Record<string, string> = {};
  beforeAll(() => {
    out = generateBuildingModules();
  });

  test("generateBuildingModules() equals every committed file, and the directory holds only those", () => {
    expect(Object.keys(out).length).toBeGreaterThan(1);
    expect(out).toEqual(committed());
  });

  test("the texts have no CR, path or timestamp; building modules no require; index requires each inside buildingOf", () => {
    const modules = Object.keys(out).filter((p) => !p.endsWith("index.ts"));
    expect(modules).toContain(`${BUILDINGS_DIR}/forge.ts`);
    for (const text of Object.values(out)) {
      expect(text).not.toContain("\r");
      expect(text).not.toContain(ROOT);
      expect(text).not.toContain("/home/");
      expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
    }
    for (const p of modules) expect(out[p]).not.toContain("require(");
    const index = out[`${BUILDINGS_DIR}/index.ts`] ?? "";
    const body = index.slice(index.indexOf("export function buildingOf"));
    expect(body.startsWith("export function buildingOf")).toBe(true);
    for (const p of modules)
      expect(body).toContain(`require("./${p.slice(p.lastIndexOf("/") + 1, -3)}")`);
  });
});

describe("generated map modules", () => {
  const dir = join(ROOT, MAP_DIR);
  const committed = (): Record<string, string> =>
    Object.fromEntries(
      readdirSync(dir).map((f) => [`${MAP_DIR}/${f}`, readFileSync(join(dir, f), "utf8")]),
    );

  test("generateMapModules() equals every committed file, and the directory holds only those", () => {
    const out = generateMapModules();
    expect(Object.keys(out).sort()).toEqual([`${MAP_DIR}/data.ts`, `${MAP_DIR}/index.ts`]);
    expect(out).toEqual(committed());
  });
});

describe("generated shadow modules", () => {
  const dir = join(ROOT, SHADOWS_DIR);
  const committed = (): Record<string, string> =>
    Object.fromEntries(
      readdirSync(dir).map((f) => [`${SHADOWS_DIR}/${f}`, readFileSync(join(dir, f), "utf8")]),
    );
  let out: Record<string, string> = {};
  beforeAll(() => {
    out = generateShadowModules();
  });

  test("generateShadowModules() equals every committed file, and the directory holds only those", () => {
    expect(Object.keys(out).length).toBeGreaterThan(1);
    expect(out).toEqual(committed());
  });

  test("the texts have no CR, path or timestamp; building modules no require; index requires each inside shadowsOf", () => {
    const modules = Object.keys(out).filter((p) => !p.endsWith("index.ts"));
    expect(modules.length).toBeGreaterThan(0);
    expect(modules).toContain(`${SHADOWS_DIR}/forge.ts`);
    for (const text of Object.values(out)) {
      expect(text).not.toContain("\r");
      expect(text).not.toContain(ROOT);
      expect(text).not.toContain("/home/");
      expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
    }
    for (const p of modules) expect(out[p]).not.toContain("require(");
    const index = out[`${SHADOWS_DIR}/index.ts`] ?? "";
    const body = index.slice(index.indexOf("export function shadowsOf"));
    expect(body.startsWith("export function shadowsOf")).toBe(true);
    for (const p of modules)
      expect(body).toContain(`require("./${p.slice(p.lastIndexOf("/") + 1, -3)}")`);
    expect(CONFIG_TEXT).not.toContain("shadows/");
  });

  // content/village/** imports nothing from src/: StageShadow lives in generated/types.ts.
  test("no generated shadow file reaches into src/, building modules import the type from ../types or nothing", () => {
    expect(Object.keys(out).length).toBeGreaterThan(1);
    for (const [p, text] of Object.entries(out)) {
      expect(text).not.toContain("src/");
      expect(text).not.toContain('from "../../../../');
      for (const m of text.matchAll(/from "([^"]+)"/g)) expect(m[1]).toBe("../types");
      if (p.endsWith("index.ts")) continue;
      expect(text).toContain('import type { StageShadow } from "../types";');
    }
  });
});

describe("generated mask modules", () => {
  const dir = join(ROOT, MASKS_DIR);
  const committed = (): Record<string, string> =>
    Object.fromEntries(
      readdirSync(dir).map((f) => [`${MASKS_DIR}/${f}`, readFileSync(join(dir, f), "utf8")]),
    );
  let out: Record<string, string> = {};
  beforeAll(() => {
    out = generateMaskModules();
  });

  test("generateMaskModules() equals every committed file, and the directory holds only those", () => {
    expect(Object.keys(out).length).toBeGreaterThan(1);
    expect(out).toEqual(committed());
  });

  test("the texts have no CR, path or timestamp; building modules no require; index requires each inside maskOf", () => {
    const modules = Object.keys(out).filter((p) => !p.endsWith("index.ts"));
    expect(modules.length).toBeGreaterThan(0);
    expect(modules).toContain(`${MASKS_DIR}/forge.ts`);
    expect(modules).toContain(`${MASKS_DIR}/farm.ts`);
    for (const text of Object.values(out)) {
      expect(text).not.toContain("\r");
      expect(text).not.toContain(ROOT);
      expect(text).not.toContain("/home/");
      expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
    }
    for (const p of modules) expect(out[p]).not.toContain("require(");
    const index = out[`${MASKS_DIR}/index.ts`] ?? "";
    const body = index.slice(index.indexOf("export function maskOf"));
    expect(body.startsWith("export function maskOf")).toBe(true);
    expect(index.slice(0, index.indexOf("export function maskOf"))).not.toContain("require(");
    for (const p of modules)
      expect(body).toContain(`require("./${p.slice(p.lastIndexOf("/") + 1, -3)}")`);
    expect(CONFIG_TEXT).not.toContain("masks/");
  });
});

describe("generated order modules", () => {
  const dir = join(ROOT, ORDER_DIR);
  const committed = (): Record<string, string> =>
    Object.fromEntries(
      readdirSync(dir).map((f) => [`${ORDER_DIR}/${f}`, readFileSync(join(dir, f), "utf8")]),
    );
  let out: Record<string, string> = {};
  beforeAll(() => {
    out = generateOrderModules();
  });

  test("generateOrderModules() equals every committed file, and the directory holds only global.ts and index.ts", () => {
    expect(Object.keys(out).sort()).toEqual([`${ORDER_DIR}/global.ts`, `${ORDER_DIR}/index.ts`]);
    expect(out).toEqual(committed());
  });

  test("the texts have no CR, path or timestamp; global has no require; index requires ./global inside staticOrder", () => {
    expect(Object.keys(out)).toHaveLength(2);
    for (const text of Object.values(out)) {
      expect(text).not.toContain("\r");
      expect(text).not.toContain(ROOT);
      expect(text).not.toContain("/home/");
      expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
    }
    const global = out[`${ORDER_DIR}/global.ts`] ?? "";
    expect(global).toContain("export const order");
    expect(global).not.toContain("require(");
    const index = out[`${ORDER_DIR}/index.ts`] ?? "";
    const body = index.slice(index.indexOf("export function staticOrder"));
    expect(body.startsWith("export function staticOrder")).toBe(true);
    expect(body).toContain('require("./global")');
    expect(CONFIG_TEXT).not.toContain("order/");
  });

  test("no generated order file reaches into src/, imports only from ../types or nothing", () => {
    expect(Object.keys(out)).toHaveLength(2);
    for (const text of Object.values(out)) {
      expect(text).not.toContain("src/");
      for (const m of text.matchAll(/from "([^"]+)"/g)) expect(m[1]).toBe("../types");
    }
  });

  test("the order has no duplicate id and holds every static objects entity of levels 1 to 12", () => {
    const { staticOrder } = jest.requireActual<typeof import("@/content/village/generated/order")>(
      "@/content/village/generated/order",
    );
    const order = staticOrder();
    // G8-04: 99 buildings, bridges and statues plus 64 skirt pieces, whose decor art is production now; + 10 growth pieces;
    // + 3 skirt pieces since G8L-14 moved four buildings onto open ground
    // G8L-18b: two skirt pieces fewer round the moved plots
    // G8L-21: + 9, two market stalls, four street lanterns and the monument's three stages (174 before)
    // G8L-26: 183 -> 180, final layout drops three static objects
    // G8L-33 and wave 18: the quiet village parks the decor props and every skirt piece (parked.ts), 180 -> 71
    // plaza banners: + 2 red of 10 to 12 at the fire plaza, the gold of 12 back on their own cells (counted, not run: 75)
    expect(order.length).toBe(75);
    expect(order.filter((id, i) => order.indexOf(id) !== i)).toEqual([]);
    const maxed: SceneInput = JSON.parse(
      readFileSync(join(__dirname, "fixtures/engine/scene/every-building-max.json"), "utf8"),
    );
    const known = new Set(order);
    const missing: string[] = [];
    for (let level = 1; level <= 12; level++) {
      const input = { ...maxed, village: { ...maxed.village, villageLevel: level } };
      for (const e of composeScene(input, nodeIndex).layers.objects)
        if (e.rankRule === "static" && !known.has(e.id)) missing.push(`${level} ${e.id}`);
    }
    expect(missing).toEqual([]);
  });
});

describe("camp prop and decor canvas guards", () => {
  type Camp = Parameters<typeof checkCampProps>[0];
  const { decor, layout } = nodeIndex.mapAt(12);
  const real = decor as unknown as Camp & { props: Record<string, unknown>[] };
  const camp = Object.keys(nodeIndex.campConfig());
  const first = real.props.find((p) => camp.includes(p.name as string));
  const run = (change: Record<string, unknown>) =>
    checkCampProps(
      { ...real, props: real.props.map((p) => (p === first ? { ...p, ...change } : p)) } as Camp,
      camp,
      layout as unknown as Parameters<typeof checkCampProps>[2],
    );
  const high = (() => {
    for (const [y, row] of layout.levels.entries())
      for (const [x, v] of row.entries())
        if (v !== null && v > 1) return [x + layout.origin, y + layout.origin];
    return null;
  })();

  test("checkCampProps passes the real content", () => {
    expect(first).toBeDefined();
    expect(() => run({})).not.toThrow();
  });

  test("a camp prop on a cell above level 1, from 2 or with an until is refused", () => {
    expect(high).not.toBeNull();
    const id = first?.id;
    expect(() => run({ cell: high })).toThrow(`${id}: camp prop`);
    expect(() => run({ from: 2 })).toThrow(`${id}: camp prop`);
    expect(() => run({ until: 9 })).toThrow(`${id}: camp prop`);
  });

  test("a camp prop tied to a building, on a roof or off the island is refused", () => {
    const id = first?.id;
    expect(() => run({ building: "farm" })).toThrow(`${id}: camp prop`);
    expect(() => run({ onTop: "farm" })).toThrow(`${id}: camp prop`);
    expect(() => run({ offIsland: true })).toThrow(`${id}: camp prop`);
  });

  const art = () => ({
    camp: structuredClone(nodeIndex.campConfig()) as Parameters<
      typeof checkDecorCanvases
    >[0]["camp"],
    decor: structuredClone(nodeIndex.decorConfig()) as Parameters<
      typeof checkDecorCanvases
    >[0]["decor"],
    forest: structuredClone(nodeIndex.forestConfig()) as Parameters<
      typeof checkDecorCanvases
    >[0]["forest"],
  });
  const edgeName = nodeIndex.mapAt(12).decor.edge[0]?.name ?? "";
  const propName = nodeIndex.mapAt(12).decor.props.find((p) => !camp.includes(p.name))?.name ?? "";
  const campName = camp[0] ?? "";
  const forestName = Object.keys(nodeIndex.forestConfig())[0] ?? "";
  const bad = { w: 100, h: 100 };

  test("checkDecorCanvases passes real content and refuses an image off its canvas", () => {
    const d = nodeIndex.mapAt(12).decor;
    expect(() => checkDecorCanvases(art(), d)).not.toThrow();
    for (const [group, name] of [
      ["decor", edgeName],
      ["decor", propName],
      ["camp", campName],
      ["forest", forestName],
    ] as const) {
      const a = art();
      a[group][name] = { ...a[group][name], day: bad } as never;
      expect(() => checkDecorCanvases(a, d)).toThrow(`${name}: 100x100`);
    }
  });
});

describe("typed content exports and a scene without casts", () => {
  // Scene-only types; a content shape is read through Content, never declared here.
  const SCENE_TYPES = [
    "art.ts:RoadPaint",
    "budget.ts:BudgetLine",
    "budget.ts:BudgetReport",
    "budget.ts:CostSum",
    "budget.ts:RenderEnv",
    // G8L-19: a seated effect as budget reads it
    "budget.ts:Seat",
    "buildings.ts:ArtIndex",
    "buildings.ts:ComposeOptions",
    // G8L-77 to 82: a keep or monument crown entry
    "buildings.ts:Crown",
    "compose.ts:ComposeOptions",
    "costs.ts:PathContent",
    "costs.ts:RenderCost",
    "costs.ts:SvgBox", // 54af171f3: the render audit's real Svg boxes
    "decode.ts:DecodeEnv",
    "decode.ts:DecodeMb",
    "decode.ts:DecodeReport",
    "decode.ts:ImageHost",
    "decode.ts:Size",
    "decor.ts:Ctx",
    "decor.ts:DecorEdge",
    "decor.ts:DecorProp",
    "fields.ts:FieldRect",
    "fields.ts:OnIsland",
    "ground.ts:Art",
    "ground.ts:Ctx",
    "ground.ts:DecalDef",
    "ground.ts:DecalShapes",
    "ground.ts:GroundCell",
    "ground.ts:GroundDecal",
    "ground.ts:GroundLevel",
    "ground.ts:GroundPaint",
    "ground.ts:GroundTile",
    "ground.ts:Layout",
    "ground.ts:OnIsland",
    "ground.ts:Src",
    "ground.ts:Variants",
    "kinds.ts:EntityKind",
    "kinds.ts:KindDef",
    "merge.ts:ActorFootprint",
    "merge.ts:ActorRank",
    // G8L-87 to 93: the overlay's plaque stage and selection
    "overlay.ts:PlaqueStage",
    "overlay.ts:Selection",
    "roads.ts:BandEdge",
    "roads.ts:Bands",
    "roads.ts:Links",
    "roads.ts:SquareConfig",
    "roads.ts:Wander",
    "shadows.ts:ShadowsOf",
    "slots.ts:Ctx",
    "square.ts:Ctx",
    "square.ts:Piece",
    "stream.ts:Stream",
    "types.ts:AmbianceId",
    "types.ts:BiomeId",
    "types.ts:BuildingId",
    "types.ts:ComposePhase",
    "types.ts:ComposeTimer",
    "types.ts:Content",
    "types.ts:Crest",
    "types.ts:DayBand",
    "types.ts:EarnedKind",
    "types.ts:EffectCandidate",
    "types.ts:Entity",
    "types.ts:EntityId",
    "types.ts:EventId",
    "types.ts:GrowthView",
    "types.ts:LayerId",
    "types.ts:LightRef",
    "types.ts:MaskKey",
    "types.ts:Opening",
    "types.ts:Polygon",
    "types.ts:QualityLevel",
    "types.ts:ResidentId",
    "types.ts:Scene",
    "types.ts:SceneInput",
    "types.ts:SeasonId",
    "types.ts:SlotPart",
    "types.ts:VillageState",
    "types.ts:VisualKey",
    "types.ts:VocationId",
    "water.ts:Glint", // 3df8062b9: the stream's glints, one type for the view and its cost
  ];
  const NAMES = ["mapMeta", "buildings"];
  const MOVED = ["decor", "rampart", "water", "vocation", "statue", "earnedSlots", "effects"];
  const tsFiles = (dir: string, deep: boolean): string[] =>
    readdirSync(join(ROOT, dir), { recursive: deep, withFileTypes: false })
      .map(String)
      .filter((f) => f.endsWith(".ts"))
      .map((f) => `${dir}/${f}`)
      .sort();

  test("the typed config exports and kind modules carry a named type and end in }; not } as const;", () => {
    const bad = NAMES.filter((name) => {
      const start = CONFIG_TEXT.search(new RegExp(`^export const ${name}\\b`, "m"));
      if (start < 0) return true;
      const rest = CONFIG_TEXT.slice(start);
      const next = rest.indexOf("\nexport ", 1);
      const block = (next < 0 ? rest : rest.slice(0, next)).trimEnd();
      const typed = new RegExp(`^export const ${name}: [^=]+ = \\{`).test(block);
      return !typed || !block.endsWith("};") || block.endsWith("} as const;");
    });
    const kinds = generateKindModules();
    const badKinds = MOVED.filter((k) => {
      const text = kinds[`${KINDS_DIR}/${k}.ts`] ?? "";
      const block = text.slice(text.search(/^export const config\b/m)).trimEnd();
      return (
        !/^export const config: [^=]+ = \{/.test(block) ||
        !block.endsWith("};") ||
        block.endsWith("} as const;")
      );
    });
    expect(bad).toEqual([]);
    expect(badKinds).toEqual([]);
  });

  test("no src/engine file contains as unknown as", () => {
    const files = tsFiles("src/engine", true).filter((f) =>
      readFileSync(join(ROOT, f), "utf8").includes("as unknown as"),
    );
    expect(files).toEqual([]);
  });

  test("every type a scene file declares is on the pinned list", () => {
    const declared = tsFiles("src/engine/scene", false).flatMap((f) =>
      [
        ...readFileSync(join(ROOT, f), "utf8").matchAll(
          /^(?:export )?(?:declare )?(?:type|interface) (\w+)\b/gm,
        ),
      ].map((m) => `${f.split("/").pop()}:${m[1]}`),
    );
    expect(declared.sort()).toEqual(SCENE_TYPES);
  });
});

describe("layout zoom block", () => {
  const ZOOM = {
    frameMargin: 0.95,
    openingSpan: [291, 342, 402, 472, 477, 518, 562, 562, 578, 578, 578, 578], // G8L-26: [386,386,431,442,480,521,562x6] -> new span, final layout and landmarks
    openingFloor: [0.69, 0.69, 0.69, 0.69, 0.69, 0.69, 0.69, 0.625, 0.615, 0.615, 0.615, 0.615], // 52c3c049d: levels 8 to 12 may pull back further
    openingLift: [30, 0, 0, 0, 0, 0, 8, 14, 25, 25, 25, 25], // lot D, 2026-12-01: a ramp from 7 (the keep extends the town south) to 25 dp at 9, where it saturates; 30 at 1 lifts the camp off the title
    groundPxPerDp: 4,
    steps: [0.6, 1, 1.75, 2.667],
    decode: [0.636, 0.7, 1.75, 2.2], // perf plan, DECISIONS row 10
    hysteresis: 0.06,
    worldDecode: { outer: 0.5, inner: 0.7, innerNight: 0.5 }, // perf plan 1.2, DECISIONS rows 2 and 7
  };
  const LAYOUT = join(ROOT, "content/village/map/layout.json");

  test("content.mapMeta.zoom in the node index is the contract's numbers", () => {
    expect(nodeIndex.mapMeta.zoom).toEqual(ZOOM);
  });

  test("paliers.py --check exits 0 on the committed layout and writes nothing", () => {
    const before = readFileSync(LAYOUT);
    const run = spawnSync("python3", ["scripts/layout/paliers.py", "--check"], {
      cwd: ROOT,
      encoding: "utf8",
    });
    expect({ status: run.status, unchanged: readFileSync(LAYOUT).equals(before) }).toEqual({
      status: 0,
      unchanged: true,
    });
    expect(JSON.parse(before.toString("utf8")).zoom).toEqual(ZOOM);
  }, 60_000);
});

describe("generated road modules", () => {
  test("every road module equals what generateRoadModules() writes, byte for byte", () => {
    const out = generateRoadModules();
    // index + levels 1..9: levels 10 to 12 change no road (G8L-18b: the arena's road at 9 is the last), so they ship no module, and no stale file stays
    expect(Object.keys(out).length).toBe(10);
    expect(
      readdirSync(join(ROOT, "content/village/generated/roads"))
        .map((f) => `content/village/generated/roads/${f}`)
        .sort(),
    ).toEqual(Object.keys(out).sort());
    for (const [path, text] of Object.entries(out))
      expect(readFileSync(join(ROOT, path), "utf8")).toBe(text);
  });
});
