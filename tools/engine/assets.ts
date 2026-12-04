import fs from "node:fs";
import path from "node:path";
import * as nodeIndex from "../../content/village/generated/index.node";
import { ROOT } from "./format";
import { providerOf } from "./provenance";
import type { ContentError } from "./validate";

export type Ledger = Record<
  string,
  { provider?: string | null; model?: string | null; derived_from?: string | string[] | null }
>;
export type Licences = { providers: Record<string, { match: string }> };
export type AssetInput = {
  index: Record<string, unknown>;
  devRequires: readonly string[];
  appRequires: readonly string[];
  files: readonly string[];
  exists: (key: string) => boolean;
  ledger: Ledger;
  licences: Licences;
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null;
const isImage = (v: Obj) => typeof v.key === "string" && "w" in v && "h" in v;
const isNum2 = (v: unknown): v is [number, number] =>
  Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number");
const STAGE = /^buildings\.([^.]+)\.stages\.[^.]+$/;
const SIZED = [
  "decor",
  "camp",
  "forest",
  "fields",
  "world",
  "rampart",
  "statue",
  "vocation",
  "water",
  "actorSheets",
  "animalSheets",
  "effectSheets",
];

function sorted(errors: ContentError[]): ContentError[] {
  const seen = new Set<string>();
  return errors
    .filter((e) => !seen.has(JSON.stringify(e)) && seen.add(JSON.stringify(e)))
    .sort((a, b) =>
      a.path === b.path ? String(a.found).localeCompare(String(b.found)) : a.path < b.path ? -1 : 1,
    );
}

/** Calls fn on every object of the tree with its dotted path. */
function walk(v: unknown, at: string, fn: (o: Obj, at: string) => void): void {
  if (!isObj(v)) return;
  if (!Array.isArray(v)) fn(v, at);
  for (const [k, child] of Object.entries(v)) walk(child, at === "" ? k : `${at}.${k}`, fn);
}

type Err = (path: string, expected: string, found: string | null) => void;

function checkAnchor(o: Obj, at: string, input: AssetInput, err: Err): void {
  if (!isNum2(o.anchor)) return;
  const stage = STAGE.exec(at);
  const building = stage && (input.index.buildings as Obj | undefined)?.[stage[1] as string];
  const visual = isObj(building)
    ? (building.images as Obj | undefined)?.[o.visual as string]
    : undefined;
  const size = isNum2(o.frame) ? o.frame : (stageSize(visual) ?? sizeOf(o.day as Obj | undefined));
  if (!size) return;
  const [x, y] = o.anchor;
  if (x < 0 || y < 0 || x > size[0] || y > size[1])
    err(`${at}.anchor`, `inside ${size[0]}x${size[1]}`, `${x},${y}`);
}

function checkSheet(o: Obj, at: string, err: Err): void {
  const day = o.day as Obj | undefined;
  if (isNum2(o.frame) && day && typeof o.columns === "number" && typeof o.rows === "number") {
    const w = o.frame[0] * o.columns;
    const h = o.frame[1] * o.rows;
    if (day.w !== w || day.h !== h) err(at, `${w}x${h}`, `${day.w}x${day.h}`);
    const cells = o.columns * o.rows;
    if (typeof o.frames === "number" && o.frames > cells)
      err(`${at}.frames`, `at most ${cells}`, String(o.frames));
  }
  // effect ids hold dots (burst.reveal), so the preset is told by its holds, not by its path depth
  if (
    at.startsWith("effects.") &&
    Array.isArray(o.holds) &&
    typeof o.columns === "number" &&
    typeof o.rows === "number"
  ) {
    const cells = o.columns * o.rows;
    const max = Math.max(...(o.holds as number[]));
    if (max >= cells) err(`${at}.holds`, `frame indices below ${cells}`, String(max));
  }
}

function checkLadder(o: Obj, at: string, err: Err): void {
  if (!/^buildings\.[^.]+$/.test(at) || !Array.isArray(o.ladder)) return;
  for (const { stage: n } of o.ladder as { stage: number }[]) {
    const v = ((o.stages as Obj | undefined)?.[n] as Obj | undefined)?.visual;
    const art = (o.images as Obj | undefined)?.[v as string] as Obj | undefined;
    if (!art?.day || !art.night) err(`${at}.stages.${n}`, "a painted stage", null);
  }
}

/** The paintings the engine bakes a shipped image from (trophy-light, G8L-40): the lit copy ships, its source file only feeds the bake. */
function bakeSources(keys: ReadonlySet<string>, ledger: AssetInput["ledger"]): Set<string> {
  const sources = new Set<string>();
  for (const k of keys) {
    const entry = ledger[k];
    if (entry?.provider === "engine" && Array.isArray(entry.derived_from))
      for (const f of entry.derived_from) sources.add(f);
  }
  return sources;
}

export function checkAssets(input: AssetInput): ContentError[] {
  const errors: ContentError[] = [];
  const err: Err = (path, expected, found) => errors.push({ path, expected, found });
  const keys = new Set<string>();
  const image = "an image file";
  walk(input.index, "", (o, at) => {
    if (isImage(o)) {
      keys.add(o.key as string);
      if (!input.exists(o.key as string)) err(at, image, o.key as string);
    }
    checkAnchor(o, at, input, err);
    checkSheet(o, at, err);
    checkLadder(o, at, err);
  });
  for (const k of new Set([...input.devRequires, ...input.appRequires]))
    if (!input.exists(k)) err("requires", image, k);
  const sources = bakeSources(keys, input.ledger);
  for (const f of input.files)
    if (!keys.has(f) && !sources.has(f) && !input.devRequires.includes(f))
      err("orphans", "an image named by content", f);
  for (const k of input.appRequires)
    if (providerOf(k, input.ledger, input.licences) === null)
      err(
        "provenance",
        k.startsWith("content/village/generated/")
          ? "an engine generator's entry deriving from content (scripts/provenance.json)"
          : "an entry whose provider is in content/village/licences.json",
        k,
      );
  return sorted(errors);
}

const sizeOf = (day: Obj | undefined) => (day ? ([day.w, day.h] as [number, number]) : undefined);
const stageSize = (visual: unknown) => sizeOf(isObj(visual) ? (visual.day as Obj) : undefined);

export function productionGaps(index: Record<string, unknown>): ContentError[] {
  const out: ContentError[] = [];
  const gap = (path: string, found: string) =>
    out.push({ path, expected: "judged production art", found });
  walk(index.buildings, "buildings", (o, at) => {
    if (STAGE.test(at) && (o.status !== "judged" || o.production === false))
      gap(at, `${o.status}, production: ${o.production !== false}`);
  });
  const sized = (v: unknown, at: string) => {
    if (!isObj(v) || Array.isArray(v)) return;
    if (v.production === false) return gap(at, "production: false");
    for (const [k, c] of Object.entries(v)) sized(c, `${at}.${k}`);
  };
  for (const k of SIZED) sized(index[k], k);
  return sorted(out);
}

const posix = (p: string) => p.split(path.sep).join("/");

/** The require("...") paths of a generated index, relative to the repo root. */
function requiresOf(file: string): string[] {
  const dir = path.dirname(file);
  const text = fs.readFileSync(path.join(ROOT, file), "utf8");
  return [...text.matchAll(/require\("([^"]+)"\)/g)].map((m) =>
    posix(path.relative(ROOT, path.resolve(ROOT, dir, m[1] as string))),
  );
}

export function readAssetInput(): AssetInput {
  const gen = "content/village/generated";
  const json = (f: string) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
  const files = fs
    .readdirSync(path.join(ROOT, "content/village"), { recursive: true, encoding: "utf8" })
    .map(posix)
    // paint/ holds bake sources, never shipped: ground-paint.ts checks them against map/ground-paint.json
    .filter(
      (f) => /\.(webp|png)$/.test(f) && !f.startsWith("generated/") && !f.startsWith("paint/"),
    )
    .map((f) => `content/village/${f}`);
  return {
    // The tool reads every building whole, not the eager images table.
    index: {
      ...nodeIndex,
      // The tool reads every kind whole too, not one accessor at a time.
      camp: nodeIndex.campConfig(),
      decor: nodeIndex.decorConfig(),
      earnedSlots: nodeIndex.earnedSlotsConfig(),
      fields: nodeIndex.fieldsConfig(),
      forest: nodeIndex.forestConfig(),
      rampart: nodeIndex.rampartConfig(),
      skirts: nodeIndex.skirtsConfig(),
      statue: nodeIndex.statueConfig(),
      vocation: nodeIndex.vocationConfig(),
      water: nodeIndex.waterConfig(),
      world: nodeIndex.worldConfig(),
      actors: nodeIndex.actorsConfig(),
      styles: nodeIndex.stylesConfig(),
      trade: nodeIndex.tradeConfig(),
      inhabitants: nodeIndex.inhabitantsConfig(),
      life: nodeIndex.lifeConfig(),
      effects: nodeIndex.effectsConfig(),
      families: nodeIndex.familiesConfig(),
      actorSheets: nodeIndex.actorSheetsConfig(),
      animalSheets: nodeIndex.animalSheetsConfig(),
      effectSheets: nodeIndex.effectSheetsConfig(),
      buildings: Object.fromEntries(
        nodeIndex.buildingIds.map((id) => [id, nodeIndex.buildingOf(id)]),
      ),
    },
    appRequires: requiresOf(`${gen}/index.app.ts`),
    devRequires: requiresOf(`${gen}/index.dev.ts`),
    files,
    exists: (key) => fs.existsSync(path.join(ROOT, key)),
    ledger: json("scripts/provenance.json"),
    licences: json("content/village/licences.json"),
  };
}
