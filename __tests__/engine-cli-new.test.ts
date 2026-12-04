/** @jest-environment node */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { formatWithBiome } from "@/tools/engine/format";
import { run } from "@/tools/engine/run";
import { STUB, STUB_EXPECTED, stubErrors } from "@/tools/engine/scaffold";

const LANGS = ["de", "en", "es", "fr", "ru", "zh"];
const REPO = process.cwd();
const cwd0 = process.cwd();
afterEach(() => process.chdir(cwd0));

const env = (p: string, expected: string, found: string | null) =>
  `${JSON.stringify({ ok: false, errors: [{ path: p, expected, found }] })}\n`;
const bad = (p: string, expected: string, found: string | null) => ({
  code: 2,
  stdout: env(p, expected, found),
  stderr: "",
});
type Json = Record<string, unknown>;

/** A temp root with the repo's locales and content/village (no images, no generated/). */
function tempRoot(): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bati-new-"));
  fs.cpSync(path.join(REPO, "locales"), path.join(tmp, "locales"), { recursive: true });
  fs.cpSync(path.join(REPO, "content/village"), path.join(tmp, "content/village"), {
    recursive: true,
    filter: (src) => !src.endsWith(".webp") && !src.split(path.sep).includes("generated"),
  });
  return tmp;
}
const locale = (root: string, lang: string) =>
  JSON.parse(fs.readFileSync(path.join(root, `locales/${lang}.json`), "utf8")) as Json;
/** Every file under root with its bytes, to prove nothing was written. */
const snapshot = (root: string) =>
  Object.fromEntries(
    fs
      .readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((f) => fs.statSync(path.join(root, f)).isFile())
      .sort()
      .map((f) => [f, fs.readFileSync(path.join(root, f), "utf8")]),
  );
const runIn = (root: string, argv: string[]) => {
  process.chdir(root);
  return run(argv);
};
const text = (root: string, rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

/** Remove a dotted key (and emptied parents) from a parsed locale. */
function without(obj: Json, dotted: string): Json {
  const copy = structuredClone(obj);
  const parts = dotted.split(".");
  const chain: Json[] = [copy];
  for (const p of parts.slice(0, -1)) chain.push(chain[chain.length - 1]?.[p] as Json);
  delete chain[chain.length - 1]?.[parts[parts.length - 1] ?? ""];
  for (let i = parts.length - 1; i > 0; i--)
    if (Object.keys(chain[i] ?? {}).length === 0) delete chain[i - 1]?.[parts[i - 1] ?? ""];
  return copy;
}

const ENTRIES = (id: string) => [
  `village.buildings.${id}`,
  `village.iso.legende.${id}.rough`,
  `village.iso.legende.${id}.solid`,
  `village.iso.legende.${id}.grand`,
];
const get = (obj: Json, dotted: string) =>
  dotted.split(".").reduce<unknown>((o, k) => (o as Json | undefined)?.[k], obj);
/** The locales of a root with the given dotted keys removed, per language. */
const stripped = (root: string, keys: string[]) =>
  LANGS.map((l) => keys.reduce((o, k) => without(o, k), locale(root, l)));
/** A temp root where building `code` has no folder and no copy, so `new building` may take it. */
function freed(code: string): string {
  const root = tempRoot();
  fs.rmSync(path.join(root, `content/village/buildings/${code}`), { recursive: true });
  for (const l of LANGS) {
    const file = path.join(root, `locales/${l}.json`);
    const cleaned = ENTRIES(code).reduce((o, k) => without(o, k), locale(root, l));
    fs.writeFileSync(file, formatWithBiome("locales/x.json", JSON.stringify(cleaned, null, 2)));
  }
  return root;
}
const stubPaths = (keys: string[]) =>
  LANGS.flatMap((l) => keys.map((k) => `locales.${l}.${k}`)).sort();

describe("engine run(): new", () => {
  test("new building writes hand.json and provenance.json and lists them sorted", () => {
    const root = freed("tent");
    expect(runIn(root, ["new", "building", "tent", "--json"])).toEqual({
      code: 0,
      stdout: `${JSON.stringify({
        ok: true,
        created: [
          "content/village/buildings/tent/building.json",
          "content/village/buildings/tent/hand.json",
          "content/village/buildings/tent/provenance.json",
          ...LANGS.map((l) => `locales/${l}.json`),
        ].sort(),
      })}\n`,
      stderr: "",
    });
    const hand = text(root, "content/village/buildings/tent/hand.json");
    const prov = text(root, "content/village/buildings/tent/provenance.json");
    expect(JSON.parse(hand)).toEqual({ offsets: {}, points: {} });
    expect(JSON.parse(prov)).toEqual({});
    expect(hand.endsWith("\n")).toBe(true);
    expect(prov.endsWith("\n")).toBe(true);
    // G7-17: the smallest building.json, a draft stage per stage the tent's ladder reaches; effects
    // and lights only because run.ts hands the raw file to the effects check (questions/G7-17.md).
    const draft = (visual: string) => ({
      anchor: [0, 0],
      production: false,
      status: "draft",
      visual,
    });
    expect(JSON.parse(text(root, "content/village/buildings/tent/building.json"))).toEqual({
      effects: [],
      footprint: [1, 1],
      id: "tent",
      lights: [],
      stages: Object.fromEntries(
        ["rough", "solid", "grand", "legendary", "mythic"].map((s) => [s, draft(s)]),
      ),
    });
  });

  test("new building adds four stub keys to every locale and touches nothing else", () => {
    const root = freed("tent");
    const before = LANGS.map((l) => locale(root, l));
    runIn(root, ["new", "building", "tent", "--json"]);
    LANGS.forEach((l, i) => {
      const after = locale(root, l);
      for (const k of ENTRIES("tent")) expect(get(after, k)).toBe(STUB);
      expect(stripped(root, ENTRIES("tent"))[i]).toEqual(before[i]);
      const file = text(root, `locales/${l}.json`);
      expect(formatWithBiome(`locales/${l}.json`, file)).toBe(file);
    });
  });

  test("new actor writes its provenance.json, the name and one rest line, in all six locales", () => {
    const root = tempRoot();
    const before = LANGS.map((l) => locale(root, l));
    const r = runIn(root, ["new", "actor", "herald", "--json"]);
    expect(r).toEqual({
      code: 0,
      stdout: `${JSON.stringify({
        ok: true,
        created: [
          "content/village/actors/herald/provenance.json",
          ...LANGS.map((l) => `locales/${l}.json`),
        ].sort(),
      })}\n`,
      stderr: "",
    });
    expect(text(root, "content/village/actors/herald/provenance.json")).toBe("{}\n");
    const keys = ["villagers.herald.rest"];
    LANGS.forEach((l, i) => {
      const after = locale(root, l);
      expect(get(after, "villagers.names.herald")).toBe(STUB);
      expect(get(after, "villagers.herald")).toEqual({ rest: [STUB] });
      expect(stripped(root, ["villagers.names.herald", ...keys])[i]).toEqual(before[i]);
    });
  });

  test("new actor keeps every other line of each locale, commas aside, adding only its lines", () => {
    const root = tempRoot();
    const before = LANGS.map((l) => text(root, `locales/${l}.json`));
    runIn(root, ["new", "actor", "herald", "--json"]);
    // commas move when a key becomes the last of its object: compare lines without them
    const norm = (t: string) => t.split("\n").map((x) => x.replace(/,$/, ""));
    const nameLine = `"herald": ${JSON.stringify(STUB)}`;
    // Biome keeps a one-line array on one line, as the shipped pools are
    const block = ['"herald": {', `"rest": [${JSON.stringify(STUB)}]`, "}"];
    LANGS.forEach((l, i) => {
      const lines = norm(text(root, `locales/${l}.json`));
      const trimmed = lines.map((x) => x.trim());
      const nameAt = trimmed.indexOf(nameLine);
      expect(nameAt).toBeGreaterThan(-1);
      lines.splice(nameAt, 1);
      const at = lines.map((x) => x.trim()).indexOf(block[0] ?? "");
      expect(lines.slice(at, at + 3).map((x) => x.trim())).toEqual(block);
      lines.splice(at, 3);
      expect(lines).toEqual(norm(before[i] ?? ""));
    });
  });

  test("new animal writes only provenance.json and leaves the locales as they were", () => {
    const root = tempRoot();
    const before = snapshot(root);
    expect(runIn(root, ["new", "animal", "goat", "--json"])).toEqual({
      code: 0,
      stdout: `${JSON.stringify({ ok: true, created: ["content/village/life/goat/provenance.json"] })}\n`,
      stderr: "",
    });
    expect(JSON.parse(text(root, "content/village/life/goat/provenance.json"))).toEqual({});
    expect(text(root, "content/village/life/goat/provenance.json").endsWith("\n")).toBe(true);
    expect(snapshot(root)).toEqual({
      ...before,
      "content/village/life/goat/provenance.json": "{}\n",
    });
  });

  test.each([
    [["new", "--json"], bad("kind", "building | actor | animal | villager", null)],
    [
      ["new", "castle", "x", "--json"],
      bad("kind", "building | actor | animal | villager", "castle"),
    ],
    [["new", "building", "--json"], bad("id", "a lowercase id", null)],
    [["new", "actor", "Herald", "--json"], bad("id", "^[a-z][a-z0-9_]*$", "Herald")],
    [["new", "actor", "1st", "--json"], bad("id", "^[a-z][a-z0-9_]*$", "1st")],
    [["new", "animal", "a-b", "--json"], bad("id", "^[a-z][a-z0-9_]*$", "a-b")],
    [["new", "building", "castle", "--json"], bad("id", "a building code", "castle")],
  ])("%j exits 2 and writes nothing", (argv, expected) => {
    const root = tempRoot();
    const before = snapshot(root);
    expect(runIn(root, argv)).toEqual(expected);
    expect(snapshot(root)).toEqual(before);
  });

  test("an existing building folder exits 2 and writes nothing", () => {
    const root = tempRoot();
    const before = snapshot(root);
    expect(runIn(root, ["new", "building", "forge", "--json"])).toEqual(
      bad("id", "a folder that does not exist", "forge"),
    );
    expect(snapshot(root)).toEqual(before);
  });

  test("a key already in one locale exits 2 and writes nothing", () => {
    const root = freed("tent");
    const file = path.join(root, "locales/en.json");
    const en = locale(root, "en");
    (((en.village as Json).buildings as Json).tent as unknown) = "Tent";
    fs.writeFileSync(file, formatWithBiome("locales/en.json", JSON.stringify(en, null, 2)));
    const before = snapshot(root);
    const r = runIn(root, ["new", "building", "tent", "--json"]);
    expect(r.code).toBe(2);
    expect(JSON.parse(r.stdout)).toEqual({
      ok: false,
      errors: [
        {
          path: "locales.en.village.buildings.tent",
          expected: "a key no locale has",
          found: "Tent",
        },
      ],
    });
    expect(snapshot(root)).toEqual(before);
  });

  test("an actor whose name is already a villager exits 2 with the first locale's value", () => {
    const root = tempRoot();
    const before = snapshot(root);
    const de = (locale(root, "de").villagers as Json).names as Json;
    expect(runIn(root, ["new", "actor", "smith", "--json"])).toEqual(
      bad("locales.de.villagers.names.smith", "a key no locale has", String(de.smith)),
    );
    expect(snapshot(root)).toEqual(before);
  });

  test("an actor id that is a villagers string or the names table exits 2, writing nothing", () => {
    const root = tempRoot();
    const before = snapshot(root);
    const villagers = locale(root, "de").villagers as Json;
    expect(runIn(root, ["new", "actor", "send_away", "--json"])).toEqual(
      bad("locales.de.villagers.send_away", "a key no locale has", String(villagers.send_away)),
    );
    expect(runIn(root, ["new", "actor", "names", "--json"])).toEqual(
      bad("locales.de.villagers.names", "a key no locale has", JSON.stringify(villagers.names)),
    );
    expect(snapshot(root)).toEqual(before);
  });

  test("a building whose legende parent already exists in a locale exits 2, writing nothing", () => {
    const root = freed("tent");
    const en = locale(root, "en");
    (((en.village as Json).iso as Json).legende as Json).tent = { other: "x" };
    fs.writeFileSync(
      path.join(root, "locales/en.json"),
      formatWithBiome("locales/en.json", JSON.stringify(en, null, 2)),
    );
    const before = snapshot(root);
    expect(runIn(root, ["new", "building", "tent", "--json"])).toEqual(
      bad("locales.en.village.iso.legende.tent", "a key no locale has", '{"other":"x"}'),
    );
    expect(snapshot(root)).toEqual(before);
  });

  test("an animal with a life/<id>.json already exits 2 at id, writing nothing", () => {
    const root = tempRoot();
    const before = snapshot(root);
    expect(runIn(root, ["new", "animal", "cat", "--json"])).toEqual(
      bad("id", "an id no content file has", "cat"),
    );
    expect(snapshot(root)).toEqual(before);
  });

  test("an actor with an actors/<id>.json already exits 2 at id, writing nothing", () => {
    const root = tempRoot();
    for (const l of LANGS) {
      const file = path.join(root, `locales/${l}.json`);
      const cleaned = without(
        without(locale(root, l), "villagers.names.farmer"),
        "villagers.farmer",
      );
      fs.writeFileSync(file, formatWithBiome("locales/x.json", JSON.stringify(cleaned, null, 2)));
    }
    const before = snapshot(root);
    expect(runIn(root, ["new", "actor", "farmer", "--json"])).toEqual(
      bad("id", "an id no content file has", "farmer"),
    );
    expect(snapshot(root)).toEqual(before);
  });

  test("an extra argument after the id exits 2 at argument, found the extra one", () => {
    const root = freed("tent");
    const before = snapshot(root);
    expect(runIn(root, ["new", "building", "tent", "extra", "--json"])).toEqual(
      bad("argument", "a kind and an id, nothing after", "extra"),
    );
    expect(snapshot(root)).toEqual(before);
  });
});

describe("engine run(): scaffolded copy fails validate until written", () => {
  test("validate exits 1, its locale errors are exactly the stub errors, and stubErrors lists them sorted", () => {
    const root = freed("tent");
    runIn(root, ["new", "building", "tent", "--json"]);
    const expected = stubPaths(ENTRIES("tent")).map((p) => ({
      path: p,
      expected: STUB_EXPECTED,
      found: STUB,
    }));
    expect(stubErrors(root)).toEqual(expected);
    const r = runIn(root, ["validate", "--json"]);
    const body = JSON.parse(r.stdout) as { ok: boolean; errors: { path: string }[] };
    expect(r.code).toBe(1);
    expect(body.errors.filter((e) => e.path.startsWith("locales."))).toEqual(expected);
  });

  test("a new actor leaves twelve stub errors: its name and rest line in six locales, sorted", () => {
    const root = tempRoot();
    runIn(root, ["new", "actor", "herald", "--json"]);
    const paths = LANGS.flatMap((l) => [
      `locales.${l}.villagers.names.herald`,
      `locales.${l}.villagers.herald.rest.0`,
    ]).sort();
    expect(paths).toHaveLength(12);
    expect(stubErrors(root)).toEqual(
      paths.map((p) => ({ path: p, expected: STUB_EXPECTED, found: STUB })),
    );
  });

  test("fr is a stub too, and writing the copy in all six languages clears every stub error", () => {
    const root = freed("tent");
    runIn(root, ["new", "building", "tent", "--json"]);
    expect(stubErrors(root).filter((e) => e.path.startsWith("locales.fr."))).toHaveLength(4);
    for (const l of LANGS) {
      const file = path.join(root, `locales/${l}.json`);
      fs.writeFileSync(file, fs.readFileSync(file, "utf8").replaceAll(STUB, `Written ${l}`));
    }
    expect(stubErrors(root)).toEqual([]);
    const body = JSON.parse(runIn(root, ["validate", "--json"]).stdout) as {
      errors: { path: string }[];
    };
    expect(body.errors.filter((e) => e.path.startsWith("locales."))).toEqual([]);
  });

  test("the shipped locales hold no stub and validate stays ok", () => {
    expect(stubErrors(REPO)).toEqual([]);
    expect(run(["validate", "--json"])).toEqual({
      code: 0,
      stdout: '{"ok":true,"errors":[]}\n',
      stderr: "",
    });
  });
});
