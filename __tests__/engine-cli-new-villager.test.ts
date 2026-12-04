/** @jest-environment node */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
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

const get = (obj: Json, dotted: string) =>
  dotted.split(".").reduce<unknown>((o, k) => (o as Json | undefined)?.[k], obj);
const villager = (root: string, id: string, as: string | null) =>
  runIn(root, ["new", "villager", id, ...(as === null ? [] : ["--as", as]), "--json"]);
const AS = "trade | inhabitant | animal";
const PLACEMENTS = "content/village/placements/inhabitants.json";
const actorPaths = (id: string) => [
  `content/village/actors/${id}.json`,
  `content/village/actors/${id}/provenance.json`,
  ...LANGS.map((l) => `locales/${l}.json`),
];
const stubs = (id: string) =>
  LANGS.flatMap((l) => [
    `locales.${l}.villagers.names.${id}`,
    `locales.${l}.villagers.${id}.rest.0`,
  ])
    .sort()
    .map((p) => ({ path: p, expected: STUB_EXPECTED, found: STUB }));
const sheet = {
  frames: 1,
  fps: 8,
  day: null,
  night: null,
  anchor: [0, 0],
  production: false,
};
const herald = {
  id: "herald",
  system: "trade",
  home: "building:well",
  places: ["building:well", "place:square"],
  styles: ["brisk", "stroller"],
  sheets: { walk: sheet, walkBack: sheet, idle: sheet },
  gesture: "nod",
  practice: null,
  lines: "villagers.herald",
  looks: [],
};
const writeCopy = (root: string) => {
  for (const l of LANGS) {
    const file = path.join(root, `locales/${l}.json`);
    fs.writeFileSync(file, fs.readFileSync(file, "utf8").replaceAll(STUB, `Written ${l}`));
  }
};
const validate = (root: string) => {
  const r = runIn(root, ["validate", "--json"]);
  return { code: r.code, body: JSON.parse(r.stdout) as { ok: boolean; errors: unknown[] } };
};

describe("engine run(): new villager", () => {
  test("--as trade writes the actor, its provenance, the copy and a rest line moment", () => {
    const root = tempRoot();
    const before = snapshot(root);
    const placements = JSON.parse(text(root, PLACEMENTS)) as Json;
    expect(villager(root, "herald", "trade")).toEqual({
      code: 0,
      stdout: `${JSON.stringify({ ok: true, created: [...actorPaths("herald"), PLACEMENTS].sort() })}\n`,
      stderr: "",
    });
    expect(JSON.parse(text(root, "content/village/actors/herald.json"))).toEqual(herald);
    expect(text(root, "content/village/actors/herald/provenance.json")).toBe("{}\n");
    expect(JSON.parse(text(root, PLACEMENTS))).toEqual({
      ...placements,
      lineMoments: { ...(placements.lineMoments as Json), herald: "rest" },
    });
    for (const l of LANGS) {
      const after = locale(root, l);
      expect(get(after, "villagers.names.herald")).toBe(STUB);
      expect(get(after, "villagers.herald")).toEqual({ rest: [STUB] });
    }
    const after = snapshot(root);
    expect(
      Object.keys(after)
        .filter((k) => after[k] !== before[k] || !(k in before))
        .sort(),
    ).toEqual([...actorPaths("herald"), PLACEMENTS].sort());
  });

  test("--as inhabitant writes what trade writes and appends the id to roles", () => {
    const root = tempRoot();
    const placements = JSON.parse(text(root, PLACEMENTS)) as Json;
    const r = villager(root, "herald", "inhabitant");
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual({
      ok: true,
      created: [...actorPaths("herald"), PLACEMENTS].sort(),
    });
    expect(JSON.parse(text(root, "content/village/actors/herald.json"))).toEqual(herald);
    // equal to the original plus the two entries: no absolute cell was added
    expect(JSON.parse(text(root, PLACEMENTS))).toEqual({
      ...placements,
      roles: [...(placements.roles as string[]), "herald"],
      lineMoments: { ...(placements.lineMoments as Json), herald: "rest" },
    });
  });

  test("--as animal writes life/<id>.json and its provenance and no copy", () => {
    const root = tempRoot();
    const before = snapshot(root);
    expect(villager(root, "goat", "animal")).toEqual({
      code: 0,
      stdout: `${JSON.stringify({
        ok: true,
        created: ["content/village/life/goat.json", "content/village/life/goat/provenance.json"],
      })}\n`,
      stderr: "",
    });
    const life = JSON.parse(text(root, "content/village/life/goat.json")) as Json & {
      poses: { id: string; opens: boolean; rare: boolean; walk: boolean; next: string[] }[];
    };
    const { poses, ...rest } = life;
    expect(rest).toEqual({
      id: "goat",
      system: "life",
      home: "place:square",
      stage: null,
      light: "any",
      count: 1,
      perWave: { max: 1, more: 0 },
      presence: 0.5,
      sheet: { id: "goat", ...sheet },
      rest: [0],
      rare: { chance: 0.1, window: 5 },
      walk: { speed: 0.5, reach: 2 },
    });
    expect(poses.map((p) => [p.id, p.opens, p.rare, p.walk])).toEqual([
      ["idle", true, false, false],
      ["walk", false, false, true],
      ["act", false, true, false],
    ]);
    expect(poses.map((p) => p.next)).toEqual([["walk", "act"], ["idle"], ["idle"]]);
    expect(poses[1]).toMatchObject({ duration: [9000, 12000] });
    expect(text(root, "content/village/life/goat/provenance.json")).toBe("{}\n");
    expect(snapshot(root)).toEqual({
      ...before,
      "content/village/life/goat.json": text(root, "content/village/life/goat.json"),
      "content/village/life/goat/provenance.json": "{}\n",
    });
    expect(validate(root)).toEqual({ code: 0, body: { ok: true, errors: [] } });
  });

  test.each(["trade", "inhabitant"])(
    "--as %s fails validate on exactly the twelve stub errors, and passes once the copy is written",
    (as) => {
      const root = tempRoot();
      villager(root, "herald", as);
      expect(stubErrors(root)).toEqual(stubs("herald"));
      const r = validate(root);
      expect(r.code).toBe(1);
      expect(r.body.errors).toEqual(stubs("herald"));
      writeCopy(root);
      expect(validate(root)).toEqual({ code: 0, body: { ok: true, errors: [] } });
    },
  );

  test.each([
    ["herald", "trade"],
    ["herald", "inhabitant"],
    ["goat", "animal"],
  ])("a second `new villager %s --as %s` exits 2 and changes no file", (id, as) => {
    const root = tempRoot();
    expect(villager(root, id, as).code).toBe(0);
    const before = snapshot(root);
    const r = villager(root, id, as);
    expect(r.code).toBe(2);
    expect(r.stderr).toBe("");
    expect(r).toEqual(bad("id", "a folder that does not exist", id));
    expect(snapshot(root)).toEqual(before);
  });

  test.each([
    [
      "smith",
      "trade",
      bad("locales.de.villagers.names.smith", "a key no locale has", "Der Schmied"),
    ],
    ["cat", "animal", bad("id", "an id no content file has", "cat")],
    ["smith", "animal", bad("id", "an id no content file has", "smith")],
    ["cat", "trade", bad("id", "an id no content file has", "cat")],
  ])(
    "an id already taken across kinds (%s --as %s) exits 2 and writes nothing",
    (id, as, expected) => {
      const root = tempRoot();
      const before = snapshot(root);
      expect(villager(root, id, as)).toEqual(expected);
      expect(snapshot(root)).toEqual(before);
    },
  );

  test("a villager animal over an existing life file names the id, not the kind", () => {
    const root = tempRoot();
    const before = snapshot(root);
    expect(villager(root, "cat", "animal")).toEqual(bad("id", "an id no content file has", "cat"));
    expect(snapshot(root)).toEqual(before);
  });

  test.each([
    [["new", "villager", "herald", "--json"], bad("as", AS, null)],
    [["new", "villager", "herald", "--as", "wizard", "--json"], bad("as", AS, "wizard")],
    [["new", "villager", "--as", "trade", "--json"], bad("id", "a lowercase id", null)],
    [
      ["new", "villager", "Herald", "--as", "trade", "--json"],
      bad("id", "^[a-z][a-z0-9_]*$", "Herald"),
    ],
  ])("%j exits 2 and writes nothing", (argv, expected) => {
    const root = tempRoot();
    const before = snapshot(root);
    expect(runIn(root, argv)).toEqual(expected);
    expect(snapshot(root)).toEqual(before);
  });

  test("`--as` with no value names the missing value, not the next flag", () => {
    const root = tempRoot();
    const before = snapshot(root);
    expect(runIn(root, ["new", "villager", "herald", "--as", "--json"])).toEqual(
      bad("as", AS, null),
    );
    expect(snapshot(root)).toEqual(before);
  });

  test("a stray argument after the id exits 2 and writes nothing", () => {
    const root = tempRoot();
    const before = snapshot(root);
    expect(runIn(root, ["new", "villager", "herald", "--as", "trade", "x", "--json"])).toEqual(
      bad("argument", "a kind and an id, nothing after", "x"),
    );
    expect(snapshot(root)).toEqual(before);
  });

  test("`new actor` still refuses --as as an unknown flag", () => {
    const root = tempRoot();
    const before = snapshot(root);
    expect(runIn(root, ["new", "actor", "herald", "--as", "trade", "--json"])).toEqual(
      bad("flag", "--json", "--as"),
    );
    expect(snapshot(root)).toEqual(before);
  });

  test.each([
    ["inhabitant", { roles: ["herald"], lineMoments: { herald: "rest" } }],
    ["trade", { lineMoments: { herald: "rest" } }],
  ])("--as %s refuses an id placements already names and writes nothing", (as, extra) => {
    const root = tempRoot();
    const file = path.join(root, PLACEMENTS);
    const p = JSON.parse(fs.readFileSync(file, "utf8")) as Json;
    const merge = (k: string, add: unknown) =>
      Array.isArray(add)
        ? [...(p[k] as string[]), ...add]
        : { ...(p[k] as Json), ...(add as Json) };
    fs.writeFileSync(
      file,
      `${JSON.stringify({ ...p, ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, merge(k, v)])) })}\n`,
    );
    const before = snapshot(root);
    expect(villager(root, "herald", as)).toEqual(
      bad("id", "an id placements does not name", "herald"),
    );
    expect(snapshot(root)).toEqual(before);
  });

  test("the unknown kind error now lists villager", () => {
    const root = tempRoot();
    expect(runIn(root, ["new", "castle", "x", "--json"])).toEqual(
      bad("kind", "building | actor | animal | villager", "castle"),
    );
  });
});
