// `new building|actor|animal <id>`: folders, files and stub copy (G3-15).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { type BuildingCode, buildingCodes } from "../../db/schema";
import { formatWithBiome } from "./format";
import { reachedStages } from "./stages";
import type { ContentError } from "./validate";

export const STUB = "TODO: write this copy";
export const STUB_EXPECTED = "written copy";

export type ScaffoldKind = "building" | "actor" | "animal";

type Tree = { [k: string]: unknown };
// src/i18n/deviceLanguage.ts imports expo-localization, which tools/engine must not; sorted as the tests expect.
const LANGS = ["de", "en", "es", "fr", "ru", "zh"];
const ID = /^[a-z][a-z0-9_]*$/;
const bad = (path: string, expected: string, found: string | null) => ({
  error: { path, expected, found },
});
const get = (tree: Tree, dotted: string) =>
  dotted.split(".").reduce<unknown>((o, k) => (o as Tree | undefined)?.[k], tree);
const localeFile = (root: string, lang: string) => join(root, `locales/${lang}.json`);
const readLocale = (root: string, lang: string) =>
  JSON.parse(readFileSync(localeFile(root, lang), "utf8")) as Tree;

/** The copy each kind owns, and the keys that must be free (the value key and its parent); an animal has none. */
function copyOf(kind: ScaffoldKind, id: string): { values: [string, unknown][]; roots: string[] } {
  if (kind === "building")
    return {
      values: [
        [`village.buildings.${id}`, STUB],
        ...["rough", "solid", "grand"].map((s): [string, unknown] => [
          `village.iso.legende.${id}.${s}`,
          STUB,
        ]),
      ],
      roots: [`village.buildings.${id}`, `village.iso.legende.${id}`],
    };
  if (kind === "actor")
    return {
      values: [
        [`villagers.names.${id}`, STUB],
        [`villagers.${id}.rest`, [STUB]],
      ],
      roots: [`villagers.names.${id}`, `villagers.${id}`],
    };
  return { values: [], roots: [] };
}

function takenKey(trees: Tree[], roots: string[]): ContentError | undefined {
  for (const [i, tree] of trees.entries())
    for (const k of roots) {
      const found = get(tree, k);
      if (found !== undefined)
        return bad(
          `locales.${LANGS[i]}.${k}`,
          "a key no locale has",
          typeof found === "string" ? found : JSON.stringify(found),
        ).error;
    }
}

function withValues(tree: Tree, values: [string, unknown][]): Tree {
  for (const [k, v] of values) {
    const parts = k.split(".");
    const leaf = parts.pop() ?? "";
    const parent = parts.reduce((o, p) => {
      o[p] ??= {};
      return o[p] as Tree;
    }, tree);
    parent[leaf] = v;
  }
  return tree;
}

/**
 * The smallest building.json: id, footprint and a draft stage per stage the ladder reaches; every
 * other field is the schema's default. `effects` and `lights` are stated because tools/engine/run.ts
 * hands the raw file to checkBuildingEffects (questions/G7-17.md).
 */
const smallestBuilding = (id: BuildingCode) => ({
  effects: [],
  footprint: [1, 1],
  id,
  lights: [],
  stages: Object.fromEntries(
    reachedStages(id).map((s) => [
      s,
      { anchor: [0, 0], production: false, status: "draft", visual: s },
    ]),
  ),
});

type Plan = { files: Record<string, string> } | { error: ContentError };

/** Every file `scaffold` would write, or why it would not; touches nothing. */
function plan(root: string, kind: ScaffoldKind, id: string | undefined): Plan {
  if (id === undefined) return bad("id", "a lowercase id", null);
  if (!ID.test(id)) return bad("id", ID.source, id);
  if (kind === "building" && !(buildingCodes as readonly string[]).includes(id))
    return bad("id", "a building code", id);
  const base = `content/village/${{ building: "buildings", actor: "actors", animal: "life" }[kind]}`;
  const dir = `${base}/${id}`;
  if (existsSync(join(root, dir))) return bad("id", "a folder that does not exist", id);
  const { values, roots } = copyOf(kind, id);
  const trees = LANGS.map((l) => readLocale(root, l));
  const taken = takenKey(trees, roots);
  if (taken) return { error: taken };
  if (existsSync(join(root, `${dir}.json`))) return bad("id", "an id no content file has", id);

  // every text is final before the first write, so a refusal or a formatting failure writes nothing (the writes themselves are not atomic)
  const files: Record<string, string> = { [`${dir}/provenance.json`]: "{}\n" };
  if (kind === "building") {
    files[`${dir}/hand.json`] = '{"offsets":{},"points":{}}\n';
    files[`${dir}/building.json`] = formatWithBiome(
      `${dir}/building.json`,
      JSON.stringify(smallestBuilding(id as BuildingCode)),
    );
  }
  if (values.length > 0)
    for (const [i, tree] of trees.entries())
      files[`locales/${LANGS[i]}.json`] = formatWithBiome(
        `locales/${LANGS[i]}.json`,
        JSON.stringify(withValues(tree, values), null, 2),
      );
  return { files };
}

function write(root: string, files: Record<string, string>): { created: string[] } {
  for (const [f, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, f)), { recursive: true });
    writeFileSync(join(root, f), text);
  }
  return { created: Object.keys(files).sort() };
}

/** Writes under `root` (the working directory); on bad input writes nothing and says why. */
export function scaffold(
  root: string,
  kind: ScaffoldKind,
  id: string | undefined,
): { created: string[] } | { error: ContentError } {
  const p = plan(root, kind, id);
  return "error" in p ? p : write(root, p.files);
}

const PLACEMENTS = "content/village/placements/inhabitants.json";
const SHEET = { frames: 1, fps: 8, day: null, night: null, anchor: [0, 0], production: false };
const pose = (id: string, next: string[], o: Record<string, unknown>) => ({
  id,
  weight: 1,
  duration: [3000, 6000],
  frames: [0],
  next,
  opens: false,
  rare: false,
  walk: false,
  ...o,
});

/** `new villager <id> --as trade|inhabitant|animal`: the actor or life kind's scaffold plus its content files; refuses before any write. */
export function scaffoldVillager(
  root: string,
  id: string | undefined,
  as: "trade" | "inhabitant" | "animal",
): { created: string[] } | { error: ContentError } {
  if (id === undefined) return bad("id", "a lowercase id", null);
  const p = plan(root, as === "animal" ? "animal" : "actor", id);
  if ("error" in p) return p;
  const { files } = p;
  // the other kind's file would make `${id}` two things
  if (["actors", "life"].some((d) => existsSync(join(root, `content/village/${d}/${id}.json`))))
    return bad("id", "an id no content file has", id);
  if (as === "animal") {
    const f = `content/village/life/${id}.json`;
    files[f] = formatWithBiome(
      f,
      JSON.stringify({
        id,
        system: "life",
        home: "place:square",
        stage: null,
        light: "any",
        count: 1,
        perWave: { max: 1, more: 0 },
        presence: 0.5,
        sheet: { id, ...SHEET },
        rest: [0],
        rare: { chance: 0.1, window: 5 },
        walk: { speed: 0.5, reach: 2 },
        poses: [
          pose("idle", ["walk", "act"], { opens: true }),
          pose("walk", ["idle"], { duration: [9000, 12000], walk: true }),
          pose("act", ["idle"], { rare: true }),
        ],
      }),
    );
    return write(root, files);
  }
  const placements = JSON.parse(readFileSync(join(root, PLACEMENTS), "utf8")) as Tree & {
    roles: string[];
    lineMoments: Record<string, string>;
  };
  if (placements.roles.includes(id) || id in placements.lineMoments)
    return bad("id", "an id placements does not name", id);
  const f = `content/village/actors/${id}.json`;
  files[f] = formatWithBiome(
    f,
    JSON.stringify({
      id,
      system: "trade",
      home: "building:well",
      places: ["building:well", "place:square"],
      styles: ["brisk", "stroller"],
      sheets: { walk: SHEET, walkBack: SHEET, idle: SHEET },
      gesture: "nod",
      practice: null,
      lines: `villagers.${id}`,
      looks: [],
    }),
  );
  if (as === "inhabitant") placements.roles.push(id);
  placements.lineMoments = Object.fromEntries(
    Object.entries({ ...placements.lineMoments, [id]: "rest" }).sort(([a], [b]) =>
      a < b ? -1 : 1,
    ),
  );
  files[PLACEMENTS] = formatWithBiome(PLACEMENTS, JSON.stringify(placements, null, 2));
  return write(root, files);
}

/** Every locale string equal to STUB, as `locales.<lang>.<dotted.key>`, sorted. */
export function stubErrors(root: string): ContentError[] {
  const out: ContentError[] = [];
  const walk = (node: unknown, path: string) => {
    if (node === STUB) out.push({ path, expected: STUB_EXPECTED, found: STUB });
    else if (node !== null && typeof node === "object")
      for (const [k, v] of Object.entries(node)) walk(v, `${path}.${k}`);
  };
  for (const l of LANGS.filter((x) => existsSync(localeFile(root, x))))
    walk(readLocale(root, l), `locales.${l}`);
  return out.sort((a, b) => (a.path < b.path ? -1 : 1));
}
