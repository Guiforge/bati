/** @jest-environment node */
// The lazy rule (SPEC.md, Open-time budget): no generated config module and no content data in the
// static import graph from VillageMap.tsx. The graph's size is printed, never asserted.
import fs from "node:fs";
import path from "node:path";
import { parse } from "@babel/parser";
import { type Read, resolveFile } from "@/tools/engine/imports";

const root = process.cwd();
const ENTRY = "components/village/engine/VillageMap.tsx";
const GENERATED = "content/village/generated/";
// index.dev.ts is the same door in dev, .perf and atelier builds: Metro and jest redirect content.ts to it.
const DEV_INDEX = `${GENERATED}index.dev.ts`;
const INDEXES = [`${GENERATED}index.app.ts`, DEV_INDEX];
// cast.ts is the ids module: the actor ids `as const` and each actor's home, which constants/villagers.ts reads.
const IDS_MODULE = `${GENERATED}cast.ts`;

// The only data the eager indexes (and the modules they `export *` from) may export.
const ALLOW: Record<string, string> = {
  buildingIds: "the ids: every building key, which the open level filters",
  art: "the image require() table with sizes and anchors, which the first frame draws",
  buildings: "the eager building entries G5-28 kept: images with their sizes and anchors",
  footprints: "the eager building entries G5-28 kept: each building's size on the grid",
  passable:
    "681bf23a2: the footprint cells walkers cross (the high road's deck), read with the footprints for every plot",
  mapMeta: "G5-29's open scalars: grid size and origin, zoom steps, decode factors",
  imageFingerprint: "one string that keys the image cache",
};

// Which task should have moved a data export behind an accessor, so a red run says where to look.
function owner(where: string): string {
  if (/decor|camp|forest|fields|world|rampart|water|statue|vocation|earnedSlots/i.test(where))
    return "G5-30 missed this kind";
  if (/actor|animal|styles|trade|inhabitants|life|effect|famil|sheets/i.test(where))
    return "G5-32 missed this kind";
  if (/building|shadow|order/.test(where)) return "G5-28 (buildings behind buildingOf) missed it";
  if (/map|ground/.test(where)) return "G5-29 (map behind mapAt) missed it";
  return "a kind no task has moved yet";
}

type Kind = "fn" | "data";
type Module = {
  deps: string[]; // static specs: imports, re-exports and top-level require()
  topRequires: string[];
  exports: Map<string, Kind>; // own exports by value; types are left out
  stars: string[]; // `export * from` specs
};

const FUNCTIONS = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
  "ObjectMethod",
  "ClassMethod",
  "ClassPrivateMethod",
]);
type AnyNode = {
  type?: string;
  callee?: { type?: string; name?: string; body?: unknown };
  arguments?: { type?: string; value?: string }[];
};

function requireSpec(node: AnyNode): string | undefined {
  const first = node.arguments?.[0];
  const isRequire = node.callee?.type === "Identifier" && node.callee.name === "require";
  return node.type === "CallExpression" && isRequire && first?.type === "StringLiteral"
    ? first.value
    : undefined;
}

// Every require("x") outside a function body: a function-scoped one is lazy and not followed.
function topLevelRequires(n: unknown, out: string[] = []): string[] {
  if (Array.isArray(n)) for (const c of n) topLevelRequires(c, out);
  if (!n || typeof n !== "object" || Array.isArray(n)) return out;
  const node: AnyNode = n;
  if (node.type && FUNCTIONS.has(node.type)) return out;
  // An IIFE runs at load: its body is top level.
  if (node.type === "CallExpression" && FUNCTIONS.has(node.callee?.type ?? ""))
    topLevelRequires(node.callee?.body, out);
  const spec = requireSpec(node);
  if (spec !== undefined) out.push(spec);
  for (const [k, v] of Object.entries(node)) if (k !== "loc") topLevelRequires(v, out);
  return out;
}

type Statement = ReturnType<typeof parse>["program"]["body"][number];
type Decl = { type: string; id?: { name?: unknown } | null; declarations?: unknown[] };
type Declarator = { id: { type: string; name?: string }; init?: { type: string } | null };

const isFn = (init: { type: string } | null | undefined) =>
  init?.type === "ArrowFunctionExpression" ||
  init?.type === "FunctionExpression" ||
  init?.type === "FunctionDeclaration";

// The names a top-level declaration binds, each a function or data.
function declared(node: { type: string } | null | undefined): [string, Kind][] {
  if (!node) return [];
  const decl: Decl = node;
  if (decl.type === "VariableDeclaration")
    return (decl.declarations as Declarator[]).flatMap(
      (d): [string, Kind][] =>
        d.id.type === "Identifier" && d.id.name
          ? [[d.id.name, isFn(d.init) ? "fn" : "data"]]
          : [[`a ${d.id.type}`, "data"]], // a destructuring binds data under names we do not chase
    );
  const name = decl.id?.name;
  if (typeof name !== "string") return [];
  if (decl.type === "FunctionDeclaration" || decl.type === "TSDeclareFunction")
    return [[name, "fn"]];
  return decl.type === "ClassDeclaration" ? [[name, "data"]] : [];
}

function exportsOf(s: Statement, locals: Map<string, Kind>, m: Module): void {
  if (s.type === "ExportDefaultDeclaration")
    m.exports.set(
      "default",
      isFn(s.declaration) || declared(s.declaration)[0]?.[1] === "fn" ? "fn" : "data",
    );
  if (s.type !== "ExportNamedDeclaration" || s.exportKind === "type") return;
  for (const [name, kind] of declared(s.declaration)) m.exports.set(name, kind);
  // `export { x } from`: the target is walked and judged on its own.
  if (!s.source)
    for (const [name, local] of localSpecifiers(s))
      m.exports.set(name, locals.get(local) ?? "data");
}

// `export { a as b }` of top-level bindings, as [exported, local] pairs.
function localSpecifiers(s: Statement): [string, string][] {
  if (s.type !== "ExportNamedDeclaration") return [];
  return s.specifiers.flatMap((sp): [string, string][] =>
    sp.type === "ExportSpecifier" && sp.exportKind !== "type"
      ? [
          [
            sp.exported.type === "Identifier" ? sp.exported.name : sp.exported.value,
            sp.local.type === "Identifier" ? sp.local.name : sp.local.value,
          ],
        ]
      : [],
  );
}

function staticSpec(s: Statement): string | undefined {
  const byValue =
    (s.type === "ImportDeclaration" && s.importKind !== "type") ||
    ((s.type === "ExportAllDeclaration" || s.type === "ExportNamedDeclaration") &&
      s.exportKind !== "type");
  return byValue && "source" in s && s.source ? s.source.value : undefined;
}

function analyse(src: string, file: string): Module {
  const { body } = parse(src, {
    sourceType: "module",
    plugins: file.endsWith(".tsx") ? ["typescript", "jsx"] : ["typescript"],
  }).program;
  const locals = new Map(
    body.flatMap((s) => declared(s.type === "ExportNamedDeclaration" ? s.declaration : s)),
  );
  const topRequires = topLevelRequires(body);
  const m: Module = { deps: [...topRequires], topRequires, exports: new Map(), stars: [] };
  for (const s of body) {
    const spec = staticSpec(s);
    if (spec !== undefined) m.deps.push(spec);
    if (spec !== undefined && s.type === "ExportAllDeclaration") m.stars.push(spec);
    exportsOf(s, locals, m);
  }
  return m;
}

const CODE = /\.(tsx?|jsx?|mjs|cjs)$/;

// Follows every static dependency from `entries`; node_modules and image assets are not followed.
function walk(read: Read, entries: string[]) {
  const mods = new Map<string, Module>();
  const reached = new Map<string, number>(); // file to bytes, code and JSON only
  const queue = [...entries];
  for (let f = queue.shift(); f !== undefined; f = queue.shift()) {
    if (reached.has(f) || f.split("/").includes("node_modules")) continue;
    const src = read(f);
    if (src === null || !(CODE.test(f) || f.endsWith(".json"))) continue;
    reached.set(f, Buffer.byteLength(src));
    if (f.endsWith(".json")) continue;
    const m = analyse(src, f);
    mods.set(f, m);
    for (const spec of m.deps) {
      const next = resolveFile(read, f, spec);
      if (next) queue.push(next);
    }
  }
  return { mods, reached };
}

function judge(f: string, m: Module, surface: Set<string>): string[] {
  if (!f.startsWith(GENERATED) || f === IDS_MODULE) return [];
  const isIndex = INDEXES.includes(f);
  const allowed = isIndex || surface.has(f);
  const bad = [...m.exports]
    .filter(([name, kind]) => kind === "data" && !(allowed && name in ALLOW))
    .map(([name]) => `${f}: export ${name} is data (${owner(`${f} ${name}`)})`);
  // An index's top-level require()s are the images of `art`; a module it loads is judged itself.
  if (!isIndex)
    for (const spec of m.topRequires)
      bad.push(`${f}: top-level require("${spec}") (${owner(`${f} ${spec}`)})`);
  return bad;
}

/** Walks the static graph from `entries` and returns the rule's violations and every module reached. */
function lazyRule(read: Read, entries: string[]) {
  const { mods, reached } = walk(read, entries);
  // An index and every module it `export *`s from expose the index's surface: judged by ALLOW.
  const surface = new Set(
    INDEXES.flatMap((idx) =>
      (mods.get(idx)?.stars ?? []).flatMap((spec) => resolveFile(read, idx, spec) ?? []),
    ),
  );
  const json = [...reached.keys()]
    .filter((f) => f.endsWith(".json") && f.startsWith("content/"))
    .map((f) => `${f}: content JSON in the static graph`);
  const bad = [...mods].flatMap(([f, m]) => judge(f, m, surface));
  return { bad: [...json, ...bad].sort(), reached };
}

// A fixture is one `.ts.txt` file holding a small tree, each file after a `// @file <path>` line.
function fixture(name: string) {
  const text = fs.readFileSync(
    path.join(root, "__tests__/fixtures/engine/eager", `${name}.ts.txt`),
    "utf8",
  );
  const files: Record<string, string> = {};
  for (const part of text.split(/^\/\/ @file /m).slice(1)) {
    const nl = part.indexOf("\n");
    files[part.slice(0, nl).trim()] = part.slice(nl + 1);
  }
  const read: Read = (r) => files[r] ?? null;
  return lazyRule(read, [ENTRY]);
}

describe("the walker, on planted fixtures", () => {
  test("a static import of a generated per-level data module is flagged", () => {
    expect(fixture("static-data").bad).toEqual([
      "content/village/generated/ground/level-03.ts: export ground is data (G5-29 (map behind mapAt) missed it)",
    ]);
  });

  test("the same module behind a function-scoped require() is not followed", () => {
    const r = fixture("lazy-data");
    expect(r.bad).toEqual([]);
    expect([...r.reached.keys()]).toEqual([ENTRY]);
  });

  test("an accessor module re-exported by the index with export { shadowsOf } from passes", () => {
    const r = fixture("accessor-reexport");
    expect(r.bad).toEqual([]);
    expect([...r.reached.keys()].sort()).toEqual([
      ENTRY,
      "content/village/generated/index.app.ts",
      "content/village/generated/shadows/index.ts",
    ]);
  });

  test("an accessor module with a top-level require() is flagged, and so is what it loads", () => {
    expect(fixture("accessor-top-require").bad).toEqual([
      "content/village/generated/shadows/forge.ts: export shadows is data (G5-28 (buildings behind buildingOf) missed it)",
      'content/village/generated/shadows/index.ts: top-level require("./forge") (G5-28 (buildings behind buildingOf) missed it)',
    ]);
  });

  test("an accessor module with an export const object literal is flagged, naming the export", () => {
    expect(fixture("accessor-object").bad).toEqual([
      "content/village/generated/kinds/index.ts: export WATER is data (G5-30 missed this kind)",
    ]);
  });

  test("an ids module shaped like cast.ts passes", () => {
    const r = fixture("ids-module");
    expect(r.bad).toEqual([]);
    expect(r.reached.has(IDS_MODULE)).toBe(true);
  });

  test("an index's export const object literal is flagged; an accessor and an allowlisted name pass", () => {
    expect(fixture("index-object").bad).toEqual([
      "content/village/generated/index.app.ts: export trade is data (G5-32 missed this kind)",
      "content/village/generated/index.dev.ts: export trade is data (G5-32 missed this kind)",
    ]);
  });

  test("an index's export * from a data module is judged by the allowlist", () => {
    expect(fixture("index-star").bad).toEqual([
      "content/village/generated/config.ts: export map is data (G5-29 (map behind mapAt) missed it)",
    ]);
  });

  test("a require() inside an IIFE runs at load and is followed", () => {
    expect(fixture("iife-require").bad).toEqual([
      "content/village/generated/order/global.ts: export order is data (G5-28 (buildings behind buildingOf) missed it)",
      'content/village/generated/order/index.ts: top-level require("./global") (G5-28 (buildings behind buildingOf) missed it)',
    ]);
  });

  test("a file under node_modules is not followed", () => {
    const r = fixture("node-modules");
    expect(r.bad).toEqual([]);
    expect([...r.reached.keys()]).toEqual([ENTRY]);
  });

  test("content JSON in the static graph is flagged", () => {
    expect(fixture("content-json").bad).toEqual([
      "content/village/buildings/forge/building.json: content JSON in the static graph",
    ]);
  });
});

describe("the real tree", () => {
  // Only code and JSON are read: an image require() needs to exist, not to be loaded.
  const readReal: Read = (r) => {
    const p = path.join(root, r);
    if (!fs.existsSync(p) || !fs.statSync(p).isFile()) return null;
    return CODE.test(r) || r.endsWith(".json") ? fs.readFileSync(p, "utf8") : "";
  };

  test("no generated config module and no content data in the static graph from VillageMap.tsx", () => {
    expect(lazyRule(readReal, [ENTRY, DEV_INDEX]).bad).toEqual([]);
  });

  test("both eager indexes are reached and checked", () => {
    const { reached } = lazyRule(readReal, [ENTRY, DEV_INDEX]);
    for (const idx of INDEXES) expect(reached.has(idx)).toBe(true);
  });

  test("prints the eager graph's size, never asserting it", () => {
    const { reached } = lazyRule(readReal, [ENTRY]);
    const total = [...reached.values()].reduce((a, b) => a + b, 0);
    const largest = [...reached]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([f, b]) => `  ${b} ${f}`)
      .join("\n");
    console.log(`eager graph from ${ENTRY}: ${reached.size} modules, ${total} bytes\n${largest}`);
    expect(reached.has(ENTRY)).toBe(true);
  });
});
