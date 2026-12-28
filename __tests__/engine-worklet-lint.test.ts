/** @jest-environment node */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { parse } from "@babel/parser";
import { type Read, resolveFile } from "@/tools/engine/imports";

const root = process.cwd();
const fixtures = path.join(root, "__tests__/fixtures/engine/worklet");

// The builder uses this exact text in .biome/plugins/noWorkletAllocation.grit.
const PLUGIN_MESSAGE =
  'a "worklet" function must not allocate: no array or object literal, .map, .join or template string (an allocation per frame on the UI thread)';
// Whatever the wording, a negative test looks for this: the plugin firing at all.
const FIRED = "must not allocate";

const rel = (p: string) => path.relative(root, p).split(path.sep).join("/");
const fixture = (name: string) => fs.readFileSync(path.join(fixtures, name), "utf8");

function tsFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { recursive: true, encoding: "utf8" }).flatMap((f) => {
    const p = path.join(dir, f);
    return /\.tsx?$/.test(p) && fs.statSync(p).isFile() ? [p] : [];
  });
}

// ---- Part 2: every function a UI-thread hook callback calls is a worklet ----
// Same-file callees (function declaration, or const arrow / function expression) and imported
// callees (relative or `@/` path, one hop, the exported function) are checked.
// shortcut: a callee reached through a member call, a re-export chain, a destructure or a second
// hop is not followed; upgrade when a hook under components/village/engine needs one.
type N = { type: string; [k: string]: unknown };
const isNode = (v: unknown): v is N =>
  typeof v === "object" && v !== null && typeof (v as N).type === "string";
const children = (n: N): N[] =>
  Object.values(n).flatMap((v) => (Array.isArray(v) ? v.filter(isNode) : isNode(v) ? [v] : []));
function walk(n: N, visit: (n: N) => void) {
  visit(n);
  for (const c of children(n)) walk(c, visit);
}
const parseSrc = (src: string) =>
  parse(src, { sourceType: "module", plugins: ["typescript", "jsx"] }).program as unknown as N;
const isFn = (n: unknown): n is N =>
  isNode(n) &&
  ["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"].includes(n.type);
const hasWorklet = (fn: N): boolean => {
  const body = fn.body;
  const dirs = isNode(body) ? (body.directives as N[] | undefined) : undefined;
  return (dirs ?? []).some((d) => (d.value as N).value === "worklet");
};
// The functions one statement or declarator declares, with their names.
function declaredFunctions(s: N): [string, N][] {
  if (s.type === "FunctionDeclaration") return [[(s.id as N).name as string, s]];
  if (s.type === "VariableDeclarator" && isFn(s.init) && isNode(s.id))
    return [[s.id.name as string, s.init]];
  if (s.type !== "VariableDeclaration") return [];
  return (s.declarations as N[]).flatMap(declaredFunctions);
}
function topFunctions(program: N): Map<string, N> {
  return new Map(
    (program.body as N[]).flatMap((s) =>
      declaredFunctions(s.type.startsWith("Export") && isNode(s.declaration) ? s.declaration : s),
    ),
  );
}

function importedNames(program: N): Map<string, [string, string]> {
  const imports = new Map<string, [string, string]>(); // local name -> [source, imported name]
  for (const s of program.body as N[]) {
    if (s.type !== "ImportDeclaration") continue;
    for (const sp of s.specifiers as N[])
      if (sp.type === "ImportSpecifier")
        imports.set((sp.local as N).name as string, [
          (s.source as N).value as string,
          (sp.imported as N).name as string,
        ]);
  }
  return imports;
}

// Reanimated and worklets entry points that run their callback on the UI thread.
const HOOKS = new Set([
  "useAnimatedStyle",
  "useAnimatedReaction",
  "useDerivedValue",
  "useAnimatedProps",
  "useFrameCallback",
  "runOnUI",
  "scheduleOnUI",
]);
const isHookCall = (n: N) =>
  n.type === "CallExpression" && isNode(n.callee) && HOOKS.has(n.callee.name as string);

function calledNames(root: N): string[] {
  const out: string[] = [];
  walk(root, (n) => {
    const callee = n.callee;
    if (n.type === "CallExpression" && isNode(callee) && callee.type === "Identifier")
      out.push(callee.name as string);
  });
  return out;
}

// Every function of the file by name, nested ones too (a const inside a hook body counts).
// shortcut: two functions of one name in different scopes shadow each other; upgrade on a real clash.
function allFunctions(program: N): Map<string, N> {
  const out = new Map<string, N>();
  walk(program, (n) => {
    for (const [name, fn] of declaredFunctions(n)) out.set(name, fn);
  });
  return out;
}

function hookCalls(program: N): N[] {
  const out: N[] = [];
  walk(program, (n) => {
    if (isHookCall(n)) out.push(n);
  });
  return out;
}

// Names run on the UI thread: callees of an inline callback, a callback passed by name, and
// (transitively) what a same-file function among them calls.
function calledInHooks(program: N, local: Map<string, N>): string[] {
  const queue = hookCalls(program).flatMap((call) =>
    (call.arguments as N[]).flatMap((a) =>
      a.type === "Identifier" ? [a.name as string] : isFn(a) ? calledNames(a) : [],
    ),
  );
  const seen = new Set<string>();
  for (let name = queue.pop(); name !== undefined; name = queue.pop()) {
    if (seen.has(name)) continue;
    seen.add(name);
    const fn = local.get(name);
    if (fn) queue.push(...calledNames(fn));
  }
  return [...seen].sort();
}

// The imported callee, when it resolves to a function that lacks the directive.
function unmarkedImport(imp: [string, string] | undefined, file: string, read: Read) {
  const target = imp ? resolveFile(read, file, imp[0]) : null;
  const text = target ? read(target) : null;
  const remote = text ? topFunctions(parseSrc(text)).get(imp?.[1] ?? "") : undefined;
  return target && remote && !hasWorklet(remote) ? target : null;
}

function unmarkedWorkletCalls(src: string, file: string, read: Read = () => null): string[] {
  const program = parseSrc(src);
  const local = allFunctions(program);
  const imports = importedNames(program);
  return calledInHooks(program, local).flatMap((name) => {
    const fn = local.get(name);
    if (fn) return hasWorklet(fn) ? [] : [`${file} -> ${name}`];
    const target = unmarkedImport(imports.get(name), file, read);
    return target ? [`${file} -> ${name} (${target})`] : [];
  });
}

const fromGraph = (name: string) => {
  const dir = path.join(fixtures, name);
  // Fixture files end in .ts.txt; tsFiles wants .ts, so read them by hand.
  const files: Record<string, string> = {};
  for (const f of fs.readdirSync(dir, { recursive: true, encoding: "utf8" }))
    if (f.endsWith(".ts.txt")) files[f.slice(0, -4)] = fs.readFileSync(path.join(dir, f), "utf8");
  const read: Read = (r) => files[r] ?? null;
  const entry = "components/village/engine/useX.ts";
  return unmarkedWorkletCalls(files[entry] ?? "", entry, read);
};

const readReal: Read = (r) => {
  const p = path.join(root, r);
  return fs.existsSync(p) && fs.statSync(p).isFile() ? fs.readFileSync(p, "utf8") : null;
};

test("a hook calling only worklet functions has no unmarked call", () => {
  expect(unmarkedWorkletCalls(fixture("unmarked-good.ts.txt"), "good.ts")).toEqual([]);
});

test("a style and a reaction calling plain functions report each of them", () => {
  expect(unmarkedWorkletCalls(fixture("unmarked-bad-local.ts.txt"), "bad.ts")).toEqual([
    "bad.ts -> alsoPlain",
    "bad.ts -> plain",
  ]);
});

test("useDerivedValue, useAnimatedProps, useFrameCallback, runOnUI and scheduleOnUI callbacks are read", () => {
  expect(unmarkedWorkletCalls(fixture("unmarked-hooks-bad.ts.txt"), "f.ts")).toEqual([
    "f.ts -> fromDerived",
    "f.ts -> fromFrame",
    "f.ts -> fromProps",
    "f.ts -> fromRunOnUI",
    "f.ts -> fromScheduled",
  ]);
});

test("a callback passed by name and its callees must carry the directive", () => {
  expect(unmarkedWorkletCalls(fixture("unmarked-named-bad.ts.txt"), "f.ts")).toEqual([
    "f.ts -> helper",
    "f.ts -> styleFn",
  ]);
  expect(unmarkedWorkletCalls(fixture("unmarked-named-good.ts.txt"), "f.ts")).toEqual([]);
});

test("callees declared inside the hook body are checked, not only top-level ones", () => {
  expect(unmarkedWorkletCalls(fixture("unmarked-scope.ts.txt"), "f.ts")).toEqual([
    "f.ts -> plainDecl",
    "f.ts -> plainLocal",
  ]);
});

test("an imported callee without the directive is reported with its resolved file", () => {
  expect(fromGraph("imported-bad")).toEqual([
    "components/village/engine/useX.ts -> ease (src/engine/core/helper.ts)",
  ]);
});

test("an imported callee that is a worklet passes", () => {
  expect(fromGraph("imported-good")).toEqual([]);
});

// It bites from G5-06 on: today components/village/engine holds only content.ts, so it sees 0 hook
// calls. The count is asserted so a hook that arrives unnoticed (or a parser that stops seeing
// them) changes this number on purpose, in the commit that adds it.
test("every function called from a UI-thread hook under components/village/engine is a worklet", () => {
  const files = tsFiles(path.join(root, "components/village/engine")).map(rel);
  expect(files.length).toBeGreaterThan(0);
  const srcs = files.map((f) => fs.readFileSync(path.join(root, f), "utf8"));
  expect({
    hookCalls: srcs.flatMap((src) => hookCalls(parseSrc(src))).length,
    unmarked: files.flatMap((f, i) => unmarkedWorkletCalls(srcs[i] ?? "", f, readReal)),
  }).toEqual({ hookCalls: 50, unmarked: [] }); // 50 with the knight's painted poses (Effects.tsx PosesPart); 49 since 2026-12-28: the tug of war's lean and the drawn walk's slide (Actor.tsx). G8L-25b: a rig part reads rigPose once per field; wave 6: 33 with the living village's effects and the ritual, Flow gone (22 before); phase 4: 42 with the overlay's coins, medals, pins, rings and columns (each a useAnimatedStyle, the plaque two since the tick arc, 9de541b41) and the camera's reactions; 47 with the vignette (5fc4af5e7), the breath (6bd725bf9), the facing walkers (d6738d572), the flowing stream (77950a409) and the swaying flame (bcd14ad55)
});

// ---- Part 1: the GritQL plugin, one biome run over every probe ----
const ENGINE = "src/engine/core";
const VILLAGE = "components/village/engine";
const OUTSIDE = "components/village/legacy";
const BAD: [string, string, string][] = [
  ["an array literal", "w-array.ts.txt", ENGINE],
  ["an object literal", "w-object.ts.txt", ENGINE],
  ["a .map call", "w-map.ts.txt", ENGINE],
  ["a .join call", "w-join.ts.txt", ENGINE],
  ["a template string without substitution", "w-template-plain.ts.txt", ENGINE],
  ["a template string with a substitution", "w-template-subst.ts.txt", ENGINE],
  ["an arrow worklet", "w-arrow.ts.txt", ENGINE],
  ["a function expression worklet", "w-function-expression.ts.txt", ENGINE],
  ["a method worklet", "w-method.ts.txt", ENGINE],
  ["an array nested in an if and a for", "w-nested.ts.txt", ENGINE],
  ["an array literal under components/village/engine", "w-array.ts.txt", VILLAGE],
  ["a template string under components/village/engine", "w-template-subst.ts.txt", VILLAGE],
  ["an arrow worklet under components/village/engine", "w-arrow.ts.txt", VILLAGE],
];
// Audit round 1: [name, fixture, where, exact plugin error count]. They fail until the plugin follows.
const BAD_COUNTED: [string, string, string, number][] = [
  ["a useAnimatedReaction callback without the directive", "w-hook-reaction.ts.txt", VILLAGE, 2],
  [
    "useAnimatedStyle, useDerivedValue, useAnimatedProps and useFrameCallback callbacks without the directive",
    "w-hook-others.ts.txt",
    VILLAGE,
    4,
  ],
  ["a block-bodied helper nested in a worklet", "w-nested-helper.ts.txt", ENGINE, 1],
  ["a comment before the directive", "w-comment-before-directive.ts.txt", ENGINE, 2],
  ['"use strict" before the directive', "w-use-strict.ts.txt", ENGINE, 1],
  ["optional-chained .map and .join", "w-optional-chain.ts.txt", ENGINE, 2],
];
// Audit round 2: a style callback may return its style object, nothing else may allocate.
const BAD_STYLE: [string, string, string, number][] = [
  [
    "a style callback that returns a style and also builds an array and a template string",
    "w-style-return-plus-alloc.ts.txt",
    VILLAGE,
    2,
  ],
  ["allocations in runOnUI and scheduleOnUI callbacks", "w-run-on-ui.ts.txt", VILLAGE, 2],
];
const CLEAN_STYLE: [string, string, string][] = [
  [
    "the style object a useAnimatedStyle or useAnimatedProps callback returns",
    "w-clean-style-return.ts.txt",
    VILLAGE,
  ],
];
const CLEAN: [string, string, string][] = [
  [
    "an allocation in a plain function wrapping a worklet",
    "w-clean-wrapping-worklet.ts.txt",
    ENGINE,
  ],
  ["a worklet doing only arithmetic", "w-clean-arithmetic.ts.txt", ENGINE],
  ["a function that is not a worklet", "w-clean-not-worklet.ts.txt", ENGINE],
  [
    "a function whose worklet string is not a directive",
    "w-clean-string-not-directive.ts.txt",
    ENGINE,
  ],
  ["a non-worklet under components/village/engine", "w-clean-not-worklet.ts.txt", VILLAGE],
  ["a worklet that allocates outside both folders", "w-array.ts.txt", OUTSIDE],
  ["a template worklet that allocates outside both folders", "w-template-subst.ts.txt", OUTSIDE],
];
const PROBES: [string, string][] = [
  ...BAD,
  ...BAD_COUNTED,
  ...BAD_STYLE,
  ...CLEAN_STYLE,
  ...CLEAN,
].map(([, f, w]) => [f, w]);

// `fired` counts the plugin's error diagnostics; `out` holds every diagnostic's message.
type Lint = { fired: number; out: string };
let run = "";
const linted = new Map<string, Lint>();
const probePath = (f: string, where: string) =>
  `${rel(run)}/${where}/${f.slice(0, -".txt".length)}`;
const REAL_TIME = "src/engine/core/time.ts";

// Biome panics outside the repo root, so the copies live in a throwaway directory at the root.
// Measured: an override `src/engine/**` does NOT match `<run>/src/engine/...` (anchored at biome.json);
// the override must use `**/src/engine/**` and `**/components/village/engine/**`.
beforeAll(() => {
  run = fs.mkdtempSync(path.join(root, ".tmp-engine-worklet-"));
  const copies: [string, string][] = PROBES.map(([f, w]) => [
    path.join(fixtures, f),
    probePath(f, w),
  ]);
  copies.push([path.join(root, REAL_TIME), `${rel(run)}/${REAL_TIME}`]);
  for (const [from, to] of copies) {
    const target = path.join(root, to);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(from, target);
    linted.set(to, { fired: 0, out: "" });
  }
  const r = spawnSync(
    path.join(root, "node_modules/.bin/biome"),
    ["lint", "--reporter=json", "--max-diagnostics=none", rel(run)],
    { cwd: root, encoding: "utf8" },
  );
  if (!r.stdout.trim()) throw new Error(`biome lint printed no report: ${r.stderr}`);
  const report: {
    summary: { changed: number; unchanged: number; diagnosticsNotPrinted: number };
    diagnostics: {
      category: string;
      severity: string;
      message: string;
      location: { path: string };
    }[];
  } = JSON.parse(r.stdout);
  const { changed, unchanged, diagnosticsNotPrinted } = report.summary;
  if (changed + unchanged !== copies.length || diagnosticsNotPrinted !== 0)
    throw new Error(`biome did not lint and report every probe: ${JSON.stringify(report.summary)}`);
  for (const d of report.diagnostics) {
    const l = linted.get(d.location.path);
    if (!l) throw new Error(`biome reported a file that is no probe: ${d.location.path}`);
    if (d.category === "plugin" && d.severity === "error" && d.message.includes(FIRED)) l.fired++;
    l.out += `${d.message}\n`;
  }
}, 60_000);

afterAll(() => {
  if (run) fs.rmSync(run, { recursive: true, force: true });
});

function lintCopy(f: string, where: string): Lint {
  const l = linted.get(probePath(f, where));
  if (!l) throw new Error(`${where}/${f} is missing from PROBES`);
  return l;
}

// They fail until the plugin exists: the first assertion reads the rejected probe.
test.each(BAD)("the worklet plugin rejects %s", (_name, f, where) => {
  const r = lintCopy(f, where);
  expect(r.fired).toBe(1);
  expect(r.out).toContain(PLUGIN_MESSAGE);
});

test.each(BAD_COUNTED)("the worklet plugin rejects %s", (_name, f, where, count) => {
  const r = lintCopy(f, where);
  expect(r.fired).toBe(count);
  expect(r.out).toContain(PLUGIN_MESSAGE);
});

test.each(BAD_STYLE)("the worklet plugin rejects %s", (_name, f, where, count) => {
  const r = lintCopy(f, where);
  expect(r.fired).toBe(count);
  expect(r.out).toContain(PLUGIN_MESSAGE);
});

test.each(CLEAN_STYLE)("the worklet plugin lets %s through", (_name, f, where) => {
  const r = lintCopy(f, where);
  expect(r.fired).toBe(0);
  expect(r.out).not.toContain(FIRED);
});

test.each(CLEAN)("the worklet plugin lets %s through", (_name, f, where) => {
  const r = lintCopy(f, where);
  expect(r.fired).toBe(0);
  expect(r.out).not.toContain(FIRED);
});

// The one scope sanity the clean probes lean on: the plugin fires in both folders, and on the
// real time.ts copy it stays quiet.
test("the worklet plugin fires on an array in both folders and not on the real time.ts", () => {
  const l = linted.get(`${rel(run)}/${REAL_TIME}`);
  assert(l);
  expect(l.fired).toBe(0);
  expect([
    lintCopy("w-array.ts.txt", ENGINE).fired,
    lintCopy("w-array.ts.txt", VILLAGE).fired,
    lintCopy("w-array.ts.txt", OUTSIDE).fired,
  ]).toEqual([1, 1, 0]);
});
