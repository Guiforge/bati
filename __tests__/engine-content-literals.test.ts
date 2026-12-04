/** @jest-environment node */
import fs from "node:fs";
import path from "node:path";
import { parse } from "@babel/parser";

// SPEC.md, Places and Import rules: no content id as a literal under src/engine or
// components/village/engine. The id sets come from content, so a new building is covered.
const root = process.cwd();
const content = path.join(root, "content/village");

const buildings = fs
  .readdirSync(path.join(content, "buildings"), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);
const actors = fs
  .readdirSync(path.join(content, "actors"))
  .filter((f) => f.endsWith(".json") && f !== "styles.json")
  .map((f) => {
    const { id } = JSON.parse(fs.readFileSync(path.join(content, "actors", f), "utf8"));
    if (typeof id !== "string") throw new Error(`actors/${f} has no string id`);
    return id;
  });
const placesJson = JSON.parse(fs.readFileSync(path.join(content, "map/places.json"), "utf8"));
const places = [...Object.keys(placesJson), ...Object.keys(placesJson.cells)];

// Place keys (statue, fire, square, ...) are also kind names, so they count only prefixed.
const bare = new Set([...buildings, ...actors]);
const ids = [...new Set([...buildings, ...actors, ...places])].sort((a, b) => b.length - a.length);
const escaped = ids.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const prefixed = new RegExp(`(?<![\\w])(?:building|actor|place):(?:${escaped.join("|")})(?![\\w])`);

type Node = { type: string; [k: string]: unknown };
const isNode = (v: unknown): v is Node =>
  typeof v === "object" && v !== null && typeof (v as Node).type === "string";

/** The text of a forbidden string or template literal, `…` standing for each `${}`. */
function forbidden(n: Node): string | null {
  if (n.type === "StringLiteral") {
    const s = n.value as string;
    return bare.has(s) || prefixed.test(s) ? s : null;
  }
  if (n.type !== "TemplateLiteral") return null;
  const quasis = (n.quasis as { value: { cooked: string | null } }[]).map(
    (q) => q.value.cooked ?? "",
  );
  const whole = quasis.join("…");
  const hit = (quasis.length === 1 && bare.has(whole)) || quasis.some((q) => prefixed.test(q));
  return hit ? whole : null;
}

/** Every forbidden literal of one source, as `line: text`. */
function offenders(source: string, tsx: boolean): string[] {
  const ast = parse(source, {
    sourceType: "module",
    plugins: tsx ? ["typescript", "jsx"] : ["typescript"],
  });
  const found: string[] = [];
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) {
      v.forEach(walk);
      return;
    }
    if (!isNode(v)) return;
    const text = forbidden(v);
    if (text !== null) found.push(`${(v.loc as { start: { line: number } }).start.line}: ${text}`);
    for (const [k, child] of Object.entries(v)) if (k !== "loc") walk(child);
  };
  walk(ast.program);
  return found;
}

function files(dir: string, ext: RegExp): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { recursive: true, encoding: "utf8" })
    .map((f) => path.join(dir, f))
    .filter((p) => ext.test(p) && fs.statSync(p).isFile())
    .sort();
}

const rel = (p: string) => path.relative(root, p).split(path.sep).join("/");

test("the id sets are read from content", () => {
  expect(buildings).toContain("forge");
  expect(actors).toContain("smith");
  expect(places).toEqual(expect.arrayContaining(["statue", "fire", "square", "gate", "terrain"]));
});

test("no content id is a literal under src/engine or components/village/engine", () => {
  const scanned = [
    ...files(path.join(root, "src/engine"), /\.tsx?$/),
    ...files(path.join(root, "components/village/engine"), /\.tsx?$/),
  ];
  expect(scanned).toContain(path.join(root, "src/engine/core/grid.ts"));
  const found = scanned.flatMap((p) =>
    offenders(fs.readFileSync(p, "utf8"), p.endsWith(".tsx")).map((o) => `${rel(p)}:${o}`),
  );
  expect(found).toEqual([]);
});

test("a missing folder scans as empty", () => {
  expect(files(path.join(root, "components/village/engine-missing"), /\.tsx?$/)).toEqual([]);
});

const fixtures = path.join(root, "__tests__/fixtures/engine/literals");
const fixture = (name: string) =>
  offenders(fs.readFileSync(path.join(fixtures, name), "utf8"), false);

test.each([
  ["bare-building.ts.txt", ["1: forge"]],
  ["bare-building-template.ts.txt", ["1: windmill"]],
  ["bare-actor.ts.txt", ["1: smith"]],
  ["prefix-building.ts.txt", ["1: building:forge/sails"]],
  ["prefix-building-template.ts.txt", ["1: building:well@…,4"]],
  ["prefix-actor.ts.txt", ["1: actor:farmer"]],
  ["prefix-place.ts.txt", ["1: place:statue"]],
])("%s is flagged", (name, expected) => {
  expect(fixture(name)).toEqual(expected);
});

test("statue and fire as kind names, and ids built at run time, are not flagged", () => {
  expect(fixture("clean.ts.txt")).toEqual([]);
});

test("every planted fixture is checked", () => {
  expect(files(fixtures, /\.ts\.txt$/).map((p) => path.basename(p))).toEqual([
    "bare-actor.ts.txt",
    "bare-building-template.ts.txt",
    "bare-building.ts.txt",
    "clean.ts.txt",
    "prefix-actor.ts.txt",
    "prefix-building-template.ts.txt",
    "prefix-building.ts.txt",
    "prefix-place.ts.txt",
  ]);
});
