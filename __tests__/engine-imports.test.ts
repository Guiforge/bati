/** @jest-environment node */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { forbiddenImports, type Read, valueImports } from "@/tools/engine/imports";

const root = process.cwd();

// The builder uses this exact text in .biome/plugins/engineImports.grit.
const PLUGIN_MESSAGE =
  "src/engine and src/village must not import React, React Native, Expo, db, isoPoc, components, or (from src/engine) src/village";
// Whatever the wording, a negative test looks for this: the plugin firing at all.
const FIRED = "must not import";

function tsFiles(dir: string, ext: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { recursive: true, encoding: "utf8" }).flatMap((f) => {
    const p = path.join(dir, f);
    return ext.some((e) => p.endsWith(e)) && fs.statSync(p).isFile() ? [p] : [];
  });
}

const rel = (p: string) => path.relative(root, p).split(path.sep).join("/");
const readReal: Read = (r) => {
  const p = path.join(root, r);
  return fs.existsSync(p) && fs.statSync(p).isFile() ? fs.readFileSync(p, "utf8") : null;
};
const realEntries = () =>
  [
    ...tsFiles(path.join(root, "src/engine"), [".ts"]),
    ...tsFiles(path.join(root, "src/village"), [".ts"]),
  ].map(rel);

// A fixture graph is a folder of `.ts.txt` files laid out like the repo.
function graph(name: string) {
  const dir = path.join(root, "__tests__/fixtures/engine/graph", name);
  const files = Object.fromEntries(
    tsFiles(dir, [".ts.txt"]).map((p) => [
      rel(p).slice(rel(dir).length + 1, -4),
      fs.readFileSync(p, "utf8"),
    ]),
  );
  const read: Read = (r) => files[r] ?? null;
  return forbiddenImports(
    read,
    Object.keys(files).filter((f) => /^src\/(engine|village)\//.test(f)),
  );
}

// Every GritQL probe, as [fixture, where]. Each is linted at `<where>/<fixture minus .txt>`.
const ENGINE = "src/engine/core";
const VILLAGE = "src/village/core";
const ROUND_1: [string, string, string][] = [
  ["react-native-reanimated", "probe-reanimated.ts.txt", ENGINE],
  ["react-native-worklets", "probe-worklets.ts.txt", ENGINE],
  ["react-native-svg", "probe-svg.ts.txt", ENGINE],
  ["react/jsx-runtime", "probe-jsx-runtime.ts.txt", ENGINE],
  ["a side-effect import of expo-font", "probe-side-effect.ts.txt", ENGINE],
  ["export { x } from react", "probe-reexport.ts.txt", ENGINE],
  ["@/src/village from src/engine", "probe-village-import.ts.txt", ENGINE],
];
const ROUND_2: [string, string, string][] = [
  ["a default plus named import of react", "p2-default-named.ts.txt", ENGINE],
  ["a default plus named import of react-native", "p2-default-rn.ts.txt", ENGINE],
  ["a default plus namespace import of react", "p2-default-ns.ts.txt", ENGINE],
  ["an import with an attribute", "p2-attr.ts.txt", ENGINE],
  ["export * as R from react", "p2-export-ns.ts.txt", ENGINE],
  ["require() of react-native-svg", "p2-require.ts.txt", ENGINE],
  ["dynamic import() of expo-font", "p2-dynamic.ts.txt", ENGINE],
  ["a relative path into db/", "p2-rel-db.ts.txt", ENGINE],
  ["a relative path into components/", "p2-rel-components.ts.txt", ENGINE],
  ["a default plus named import of react under src/village", "p2-default-named.ts.txt", VILLAGE],
  ["require() under src/village", "p2-require.ts.txt", VILLAGE],
  ["dynamic import() under src/village", "p2-dynamic.ts.txt", VILLAGE],
  ["a relative path into db/ under src/village", "p2-rel-db.ts.txt", VILLAGE],
  ["a relative path into components/ under src/village", "p2-rel-components.ts.txt", VILLAGE],
];
// The one door to the generated content (SPEC.md, Import rules): components/village/** reaches
// content/village/generated/index.* only through components/village/engine/content.ts.
const COMPONENT = "components/village/engine/scene";
// The rule covers all of components/village, legacy iso/ included.
const LEGACY = "components/village/iso";
const CONTENT_DOOR_MESSAGE =
  "components/village must not import content/village/generated/index.app, index.dev or index.node: import components/village/engine/content.ts";
const CONTENT_DOOR_REJECTED: [string, string][] = [
  ["index.dev by @/", "content-door/dev-alias.ts.txt"],
  ["index.app by a relative path", "content-door/app-relative.ts.txt"],
  ["index.dev after an import type", "content-door/type-then-value.ts.txt"],
];
const CONTENT_DOOR_ACCEPTED: [string, string][] = [
  ["../content", "content-door/door.ts.txt"],
  ["a type-only import of index.app", "content-door/type-only.ts.txt"],
];
const PROBES: [string, string][] = [
  ["bad-import.ts.txt", ENGINE],
  ["clean-import.ts.txt", ENGINE],
  ["probe-multiline-type.ts.txt", VILLAGE],
  ["p2-dot-village.ts.txt", ENGINE],
  ["bad-import.ts.txt", VILLAGE],
  ...[...ROUND_1, ...ROUND_2].map(([, f, w]): [string, string] => [f, w]),
  ...[...CONTENT_DOOR_REJECTED, ...CONTENT_DOOR_ACCEPTED].map(([, f]): [string, string] => [
    f,
    COMPONENT,
  ]),
  ["content-door/dev-alias.ts.txt", LEGACY],
];

// `errors` counts the plugin's error diagnostics; `out` holds every diagnostic's message.
type Lint = { errors: number; out: string };
let run = "";
const linted = new Map<string, Lint>();
// One copy per (fixture, where): the directory keeps the copies of one fixture apart.
const probePath = (fixture: string, where: string) =>
  `${rel(run)}/${where}/${fixture.slice(0, -".txt".length)}`;

// Biome panics on a path outside the repo root (measured, 2.6.4), so the copies live in a
// throwaway directory at the root instead of os.tmpdir(). One `biome lint` for every probe: a
// spawn per probe cost 1.3 to 2.9 s each.
beforeAll(() => {
  run = fs.mkdtempSync(path.join(root, ".tmp-engine-guard-"));
  for (const [fixture, where] of PROBES) {
    const target = path.join(root, probePath(fixture, where));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(root, "__tests__/fixtures/engine", fixture), target);
    linted.set(probePath(fixture, where), { errors: 0, out: "" });
  }
  // The default stops at 20 diagnostics, which would hide the later probes.
  const r = spawnSync(
    path.join(root, "node_modules/.bin/biome"),
    ["lint", "--reporter=json", "--max-diagnostics=none", rel(run)],
    { cwd: root, encoding: "utf8" },
  );
  // A panic leaves no JSON on stdout: show what Biome said instead of a parse error.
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
  // An ignored probe shows no diagnostic, like a clean one: prove each was linted and shown.
  const { changed, unchanged, diagnosticsNotPrinted } = report.summary;
  if (changed + unchanged !== PROBES.length || diagnosticsNotPrinted !== 0)
    throw new Error(`biome did not lint and report every probe: ${JSON.stringify(report.summary)}`);
  for (const d of report.diagnostics) {
    const l = linted.get(d.location.path);
    if (!l) throw new Error(`biome reported a file that is no probe: ${d.location.path}`);
    if (d.category === "plugin" && d.severity === "error") l.errors++;
    l.out += `${d.message}\n`;
  }
}, 60_000);

afterAll(() => {
  if (run) fs.rmSync(run, { recursive: true, force: true });
});

// A probe's diagnostics; `errors` stands where the exit status of a lone `biome lint` was.
function lintCopy(fixture: string, where = ENGINE): Lint {
  const l = linted.get(probePath(fixture, where));
  if (!l) throw new Error(`${where}/${fixture} is missing from PROBES`);
  return l;
}

// Guards: they pass today and must keep passing.
test("no forbidden value import is reachable from src/engine or src/village", () => {
  expect(forbiddenImports(readReal, realEntries())).toEqual([]);
});

test("no .tsx under src/engine or src/village", () => {
  const found = [
    ...tsFiles(path.join(root, "src/engine"), [".tsx"]),
    ...tsFiles(path.join(root, "src/village"), [".tsx"]),
  ];
  expect(found).toEqual([]);
});

// Round 2: PLUGIN_MESSAGE changed, so the tests asserting it fail until the .grit text follows.
test("the GritQL plugin rejects a React value import under src/engine", () => {
  const r = lintCopy("bad-import.ts.txt");
  expect(r.errors).toBeGreaterThan(0);
  expect(r.out).toContain(PLUGIN_MESSAGE);
});

test("the GritQL plugin lets a clean file through", () => {
  const r = lintCopy("clean-import.ts.txt");
  expect(r.out).not.toContain(FIRED);
  expect(r.out).toBe("");
  // A clean file only proves the plugin if the bad one is rejected too.
  expect(lintCopy("bad-import.ts.txt").out).toContain(PLUGIN_MESSAGE);
});

// The audit found these gaps (SPEC.md, Import rules). They fail today; drop `.failing` as each closes.
test.each(ROUND_1)("the GritQL plugin rejects %s", (_name, fixture, where) => {
  const r = lintCopy(fixture, where);
  expect(r.out).toContain(PLUGIN_MESSAGE);
  expect(r.errors).toBeGreaterThan(0);
});

test("the GritQL plugin lets a multi-line import type from @/db/schema through under src/village", () => {
  const r = lintCopy("probe-multiline-type.ts.txt", VILLAGE);
  expect(r.out).not.toContain(FIRED);
});

test("the walker accepts src/village importing src/engine", () => {
  expect(graph("village-to-engine-ok")).toEqual([]);
});

test.each([
  ["a react-native-* package", "rn-package", ["src/engine/a.ts -> react-native-reanimated"]],
  ["a react/ subpath", "react-subpath", ["src/engine/a.ts -> react/jsx-runtime"]],
  ["require()", "require", ["src/engine/a.ts -> react-native-svg"]],
  ["dynamic import()", "dynamic", ["src/engine/a.ts -> expo-font"]],
  ["a relative path into db/", "relative-db", ["src/engine/a.ts -> ../../db/schema"]],
  [
    "a relative path into components/",
    "relative-components",
    ["src/village/a.ts -> ../../components/Tile"],
  ],
  ["src/engine importing src/village", "engine-to-village", ["src/engine/a.ts -> @/src/village/b"]],
  [
    "src/engine importing src/village by a relative path",
    "engine-to-village-relative",
    ["src/engine/a.ts -> ../village/b"],
  ],
])("the walker flags %s", (_name, dir, expected) => {
  expect(graph(dir)).toEqual(expected);
});

test("the walker allows type-only imports and re-exports under src/village", () => {
  expect([graph("type-db-village"), graph("type-reexport-village")]).toEqual([[], []]);
});

// Audit round 2.
test.each(ROUND_2)("the GritQL plugin rejects %s", (_name, fixture, where) => {
  const r = lintCopy(fixture, where);
  expect(r.out).toContain(FIRED);
  expect(r.errors).toBeGreaterThan(0);
});

// "./village" is src/engine/core/village, not src/village: only `../` can reach it.
test("the GritQL plugin lets ./village through inside src/engine/core", () => {
  expect(lintCopy("p2-dot-village.ts.txt").out).not.toContain(FIRED);
});

test("the plugin message under src/village names src/village", () => {
  const r = lintCopy("bad-import.ts.txt", VILLAGE);
  expect(r.out).toContain(PLUGIN_MESSAGE);
  expect(PLUGIN_MESSAGE).toContain("src/village");
});

test.each(CONTENT_DOOR_REJECTED)(
  "the GritQL plugin rejects a component importing %s",
  (_name, fixture) => {
    const r = lintCopy(fixture, COMPONENT);
    expect(r.out).toContain(CONTENT_DOOR_MESSAGE);
    expect(r.errors).toBeGreaterThan(0);
  },
);

test.each(CONTENT_DOOR_ACCEPTED)(
  "the GritQL plugin lets a component import %s",
  (_name, fixture) => {
    expect(lintCopy(fixture, COMPONENT).out).not.toContain(FIRED);
  },
);

test("the GritQL plugin rejects index.dev under the legacy components/village/iso too", () => {
  const r = lintCopy("content-door/dev-alias.ts.txt", LEGACY);
  expect(r.out).toContain(CONTENT_DOOR_MESSAGE);
  expect(r.errors).toBeGreaterThan(0);
});

// A ratchet: the one exempt file is the door itself.
test("the content door exempts exactly engine/content.ts", () => {
  const grit = fs.readFileSync(path.join(root, ".biome/plugins/engineImports.grit"), "utf8");
  expect(grit.match(/\$filename <: not r"[^"]*"/g)).toEqual([
    '$filename <: not r".*components/village/engine/content\\.ts"',
  ]);
});

// The tools/engine row (src/engine/CLAUDE.md, Import rules): no tools/engine file loads components/ by value.
// Every file is read, so a direct check covers tools reaching components through another tool.
function componentImports(file: string, src: string): string[] {
  return valueImports(src, file).flatMap((spec) => {
    const target = spec.startsWith("@/")
      ? spec.slice(2)
      : spec.startsWith(".")
        ? path.posix.join(path.posix.dirname(file), spec)
        : null;
    return target !== null && /^components(\/|$)/.test(target) ? [`${file} -> ${spec}`] : [];
  });
}

// A ratchet: shrink it, never add to it. Both read db/schema values, which src/village may not import.
const TOOLS_INTO_COMPONENTS = [
  "tools/engine/png/app-ui.ts -> @/components/village/bubbleModel",
  "tools/engine/scene-cmd.ts -> @/components/village/training",
];

test("no tools/engine file imports components/, beyond the ratchet", () => {
  const found = tsFiles(path.join(root, "tools/engine"), [".ts", ".tsx"])
    .map(rel)
    .flatMap((f) => componentImports(f, fs.readFileSync(path.join(root, f), "utf8")));
  expect(found.sort()).toEqual(TOOLS_INTO_COMPONENTS);
});

test.each([
  [
    "an @/ alias",
    'import { x } from "@/components/village/a";',
    ["tools/engine/png/t.ts -> @/components/village/a"],
  ],
  [
    "a relative path",
    'export { x } from "../../../components/a";',
    ["tools/engine/png/t.ts -> ../../../components/a"],
  ],
  [
    "require()",
    'const a = require("@/components/a");',
    ["tools/engine/png/t.ts -> @/components/a"],
  ],
  ["a type-only import", 'import type { X } from "@/components/a";', []],
  ["src/village", 'import { x } from "@/src/village/a";', []],
])("the tools check reads %s", (_name, src, expected) => {
  expect(componentImports("tools/engine/png/t.ts", src)).toEqual(expected);
});
