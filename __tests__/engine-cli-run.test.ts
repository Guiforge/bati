/** @jest-environment node */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkBuildingEffects, checkPresets } from "@/tools/engine/effects-check";
import { run } from "@/tools/engine/run";

const env = (path: string, expected: string, found: string | null) =>
  `${JSON.stringify({ ok: false, errors: [{ path, expected, found }] })}\n`;
const err = (path: string, expected: string, found: string | null) =>
  `${JSON.stringify({ path, expected, found })}\n`;
const KINDS = [
  "actor",
  "ambiances",
  "art",
  "building",
  "decor",
  "dressing",
  "effects",
  "families",
  "ground-paint",
  "hand",
  "layout",
  "legacy-ids",
  "licences",
  "life",
  "placements",
  "places",
  "quality",
  "roads",
  "square",
  "styles",
  "trade",
  "water",
];
const KINDS_OUT = `${JSON.stringify({ kinds: KINDS })}\n`;
const OK = '{"ok":true,"errors":[]}\n';

describe("engine run(), in process", () => {
  test("schema --json prints the twenty-two kinds", () => {
    expect(run(["schema", "--json"])).toEqual({ code: 0, stdout: KINDS_OUT, stderr: "" });
  });

  test("--json schema, flag first, is the same", () => {
    expect(run(["--json", "schema"])).toEqual({ code: 0, stdout: KINDS_OUT, stderr: "" });
  });

  test("schema without --json prints the same", () => {
    expect(run(["schema"])).toEqual({ code: 0, stdout: KINDS_OUT, stderr: "" });
  });

  test("schema forge --json is an unknown kind on stdout", () => {
    expect(run(["schema", "forge", "--json"])).toEqual({
      code: 2,
      stdout: env("kind", KINDS.join(" | "), "forge"),
      stderr: "",
    });
  });

  test("schema forge without --json puts the error line on stderr", () => {
    expect(run(["schema", "forge"])).toEqual({
      code: 2,
      stdout: "",
      stderr: err("kind", KINDS.join(" | "), "forge"),
    });
  });

  test("validate --json is ok", () => {
    expect(run(["validate", "--json"])).toEqual({ code: 0, stdout: OK, stderr: "" });
  });

  test("validate with no argument reads licences.json and the map files, not generated/", () => {
    const read = jest.spyOn(fs, "readFileSync");
    try {
      run(["validate", "--json"]);
      const paths = read.mock.calls.map((c) => String(c[0]));
      expect(paths).toContain("content/village/licences.json");
      expect(paths).toContain("content/village/map/places.json");
      expect(paths.some((p) => p.includes("/generated/"))).toBe(false);
    } finally {
      read.mockRestore();
    }
  });

  test("validate of a file whose name is no kind exits 2", () => {
    const r = run(["validate", "package.json", "--json"]);
    expect(r.code).toBe(2);
    expect(JSON.parse(r.stdout)).toEqual(expect.objectContaining({ ok: false }));
  });

  // Chosen: a folder with no file named after a kind has nothing to validate by kind, so it is bad input.
  test("validate of a folder holding no content kind file exits 2", () => {
    const r = run(["validate", "tools"]);
    expect(r.code).toBe(2);
    expect(r.stderr).not.toBe("");
  });

  test("validate of a missing path exits 2 with the envelope under --json", () => {
    expect(run(["validate", "content/nonexistent", "--json"])).toEqual({
      code: 2,
      stdout: env("path", "an existing file or folder", "content/nonexistent"),
      stderr: "",
    });
  });

  test("validate of a missing path without --json writes stderr", () => {
    expect(run(["validate", "content/nonexistent"])).toEqual({
      code: 2,
      stdout: "",
      stderr: err("path", "an existing file or folder", "content/nonexistent"),
    });
  });

  test("an unknown flag stays machine-readable with --json", () => {
    expect(run(["schema", "--jsn", "--json"])).toEqual({
      code: 2,
      stdout: env("flag", "--json", "--jsn"),
      stderr: "",
    });
  });

  test("an unknown flag without --json is still an envelope on stdout", () => {
    expect(run(["validate", "-x"])).toEqual({
      code: 2,
      stdout: env("flag", "--json", "-x"),
      stderr: "",
    });
  });

  test("an extra positional argument exits 2, with and without --json", () => {
    const expected = "at most one argument after the command";
    expect(run(["validate", ".", "extra", "--json"])).toEqual({
      code: 2,
      stdout: env("argument", expected, "extra"),
      stderr: "",
    });
    expect(run(["validate", ".", "extra"])).toEqual({
      code: 2,
      stdout: "",
      stderr: err("argument", expected, "extra"),
    });
  });

  test("an unknown command exits 2, with and without --json", () => {
    expect(run(["nosuch", "--json"])).toEqual({
      code: 2,
      stdout: env(
        "command",
        "agree | assets | budget | check | diff | film | inspect | life | new | place | png | profile | render | roads | scene | schema | sheet | validate | wave",
        "nosuch",
      ),
      stderr: "",
    });
    expect(run(["nosuch"])).toEqual({
      code: 2,
      stdout: "",
      stderr: err(
        "command",
        "agree | assets | budget | check | diff | film | inspect | life | new | place | png | profile | render | roads | scene | schema | sheet | validate | wave",
        "nosuch",
      ),
    });
  });

  test("no command at all exits 2 with found null", () => {
    expect(run([])).toEqual({
      code: 2,
      stdout: "",
      stderr: err(
        "command",
        "agree | assets | budget | check | diff | film | inspect | life | new | place | png | profile | render | roads | scene | schema | sheet | validate | wave",
        null,
      ),
    });
    expect(run(["--json"])).toEqual({
      code: 2,
      stdout: env(
        "command",
        "agree | assets | budget | check | diff | film | inspect | life | new | place | png | profile | render | roads | scene | schema | sheet | validate | wave",
        null,
      ),
      stderr: "",
    });
  });
});

// C2 step 5: the twenty-two kinds, the schema output and the cross-file place checks.
const FIX = "__tests__/fixtures/engine/content";
type Envelope = { ok: boolean; errors: { path: string; expected: string; found: string | null }[] };
const envelope = (argv: string[]) => {
  const r = run(argv);
  return { code: r.code, body: JSON.parse(r.stdout) as Envelope };
};

describe("engine run(): schema and validate over the twenty-two kinds", () => {
  test("schema --json lists the twenty-two kinds, sorted", () => {
    expect(run(["schema", "--json"])).toEqual({
      code: 0,
      stdout: `${JSON.stringify({ kinds: KINDS })}\n`,
      stderr: "",
    });
  });

  test("schema roads --json prints a JSON schema object, the same bytes twice", () => {
    const a = run(["schema", "roads", "--json"]);
    const b = run(["schema", "roads", "--json"]);
    expect(a.code).toBe(0);
    const schema = JSON.parse(a.stdout) as Record<string, unknown>;
    expect("type" in schema || "properties" in schema).toBe(true);
    expect(b.stdout).toBe(a.stdout);
  });

  // validate --json on the repo is already green against the C1 stub (the existing test above); a
  // folder of fixtures holding invalid ones is what only a real validator turns red.
  test("validate of a folder holding invalid fixtures exits 1", () => {
    const { code, body } = envelope(["validate", FIX, "--json"]);
    expect(code).toBe(1);
    expect(body.errors.map((e) => e.path)).toContain("roads.kinds.earth.width");
  });

  test("a bad road width exits 1 at roads.kinds.earth.width", () => {
    const { code, body } = envelope(["validate", `${FIX}/roads.bad-width.json`, "--json"]);
    expect(code).toBe(1);
    expect(body.ok).toBe(false);
    expect(body.errors.map((e) => e.path)).toContain("roads.kinds.earth.width");
  });

  test("the kind of a file is its name before the first dot", () => {
    const { code, body } = envelope(["validate", `${FIX}/water.bad-core.json`, "--json"]);
    expect(code).toBe(1);
    expect(body.errors.map((e) => e.path)).toEqual(["water.core"]);
  });

  test("a file whose name is no kind exits 2", () => {
    expect(envelope(["validate", "package.json", "--json"]).code).toBe(2);
  });

  test("a place cell above the island at its from level exits 1, naming place and cell", () => {
    const { code, body } = envelope(["validate", `${FIX}/places.off-island.json`, "--json"]);
    expect(code).toBe(1);
    expect(body.errors).toEqual([
      expect.objectContaining({ path: "places.cells.gate.cells.0", found: "[18,10]" }),
      expect.objectContaining({ path: "places.cells.gate.cells.1", found: "[19,10]" }),
    ]);
  });

  test("a walk target cut off for walkers exits 1, naming the place", () => {
    const { code, body } = envelope(["validate", `${FIX}/places.unreachable.json`, "--json"]);
    expect(code).toBe(1);
    expect(body.errors.length).toBeGreaterThan(0);
    expect(body.errors.every((e) => e.path.startsWith("places.cells.gate"))).toBe(true);
  });
});

// C3a: validate runs the building rules over a building.json and the hand.json beside it.
describe("engine run(): validate runs checkBuilding on a building folder", () => {
  const FORGE = "content/village/buildings/forge";
  const folder = (
    mutate?: (hand: { points: Record<string, number[]> }) => void,
    skipHand = false,
  ) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bati-forge-"));
    fs.copyFileSync(`${FORGE}/building.json`, path.join(dir, "building.json"));
    if (!skipHand) {
      const hand = JSON.parse(fs.readFileSync(`${FORGE}/hand.json`, "utf8"));
      mutate?.(hand);
      fs.writeFileSync(path.join(dir, "hand.json"), JSON.stringify(hand));
    }
    return path.join(dir, "building.json");
  };

  test("the real forge folder is clean", () => {
    expect(envelope(["validate", FORGE, "--json"])).toMatchObject({ code: 0, body: { ok: true } });
  });

  test("a hand point off the canvas fails the building file's rules", () => {
    const r = envelope(["validate", folder((h) => (h.points.gagSlot = [9999, 10])), "--json"]);
    expect(r.code).toBe(1);
    expect(r.body.errors.map((e) => e.path)).toEqual(["hand.points.gagSlot"]);
  });

  test("a building with no hand.json beside it is reported", () => {
    const r = envelope(["validate", folder(undefined, true), "--json"]);
    expect(r.code).toBe(1);
    expect(r.body.errors[0]?.path).toBe("hand");
  });

  test("a malformed hand.json leaves its own errors to its own validation", () => {
    const building = folder((h) => (h.points.gagSlot = [1]));
    expect(envelope(["validate", building, "--json"]).code).toBe(0);
    const r = envelope(["validate", path.join(path.dirname(building), "hand.json"), "--json"]);
    expect(r.code).toBe(1);
    expect(r.body.errors.map((e) => e.path)).toEqual(["hand.points.gagSlot"]);
  });
});

// G3-02: effects presets and families, kind taken from the folder.
describe("engine run(): effects", () => {
  const EFFECTS = "content/village/effects";
  const FORGE = "content/village/buildings/forge";
  const effectsDir = (presets: Record<string, unknown>) => {
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bati-fx-")), "effects");
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, "presets.json"), JSON.stringify(presets));
    return path.join(dir, "presets.json");
  };
  const spark = {
    kind: "particles",
    particle: "spark",
    count: 3,
    size: 8,
    family: "signal",
  };
  const forgeWith = (mutate: (b: { effects: { use: string }[] }) => void) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bati-forge-"));
    const b = JSON.parse(fs.readFileSync(`${FORGE}/building.json`, "utf8"));
    mutate(b);
    fs.writeFileSync(path.join(dir, "building.json"), JSON.stringify(b));
    fs.copyFileSync(`${FORGE}/hand.json`, path.join(dir, "hand.json"));
    return path.join(dir, "building.json");
  };

  test("presets.json and families.json are ok, their kind taken from the folder", () => {
    for (const f of ["presets.json", "families.json"]) {
      expect(envelope(["validate", `${EFFECTS}/${f}`, "--json"])).toMatchObject({
        code: 0,
        body: { ok: true, errors: [] },
      });
    }
  });

  test("a preset of an unknown kind exits 1 at effects.<id>.kind", () => {
    const { code, body } = envelope(["validate", `${FIX}/effects.bad-unknown-kind.json`, "--json"]);
    expect(code).toBe(1);
    expect(body.errors.map((e) => e.path)).toEqual(["effects.boom.kind"]);
  });

  test("schema families prints a JSON schema object", () => {
    const r = run(["schema", "families", "--json"]);
    expect(r.code).toBe(0);
    const schema = JSON.parse(r.stdout) as Record<string, unknown>;
    expect("type" in schema || "properties" in schema).toBe(true);
    expect(Object.keys((schema.properties ?? {}) as object)).toEqual(
      expect.arrayContaining(["seats", "rotation"]),
    );
  });

  test("a preset whose family is not in families.json exits 1 at effects.<id>.family", () => {
    const { code, body } = envelope([
      "validate",
      effectsDir({ x: { ...spark, family: "nosuch" } }),
      "--json",
    ]);
    expect(code).toBe(1);
    expect(body.errors.map((e) => e.path)).toEqual(["effects.x.family"]);
  });

  // G8L-28: a preset carries no cost (the per-kind copy nothing read); one that still does is off the schema
  test("a preset with a cost exits 1 at effects.<id>", () => {
    const { code, body } = envelope([
      "validate",
      effectsDir({ x: { ...spark, cost: 1 } }),
      "--json",
    ]);
    expect(code).toBe(1);
    expect(body.errors.map((e) => e.path)).toEqual(["effects.x"]);
  });

  test("a building effect using a missing preset exits 1 at building.effects.0.use", () => {
    const { code, body } = envelope([
      "validate",
      forgeWith((b) => {
        const first = b.effects[0];
        if (first) first.use = "nosuch";
      }),
      "--json",
    ]);
    expect(code).toBe(1);
    // G8L-27: the mask rule reads the preset to excuse a smoke point over the roof, so with no preset the first
    // effect's point (the chimney's, over the roof) is outside the silhouette too
    expect(body.errors).toEqual([
      expect.objectContaining({ path: "hand.points.sign_smoke_chimney_rough" }),
      expect.objectContaining({ path: "building.effects.0.use", found: '"nosuch"' }),
    ]);
  });

  test("the real forge stays clean and every real building validates ok", () => {
    expect(envelope(["validate", FORGE, "--json"])).toMatchObject({ code: 0, body: { ok: true } });
    const dirs = fs.readdirSync("content/village/buildings", { withFileTypes: true });
    for (const d of dirs.filter((e) => e.isDirectory())) {
      const r = envelope(["validate", `content/village/buildings/${d.name}`, "--json"]);
      expect({ dir: d.name, code: r.code }).toEqual({ dir: d.name, code: 0 });
    }
    // the effects folder must exist for the presets the forge uses
    expect(fs.existsSync(`${EFFECTS}/presets.json`)).toBe(true);
  });

  test("validate with no argument reads effects/families.json", () => {
    const read = jest.spyOn(fs, "readFileSync");
    try {
      const r = run(["validate", "--json"]);
      expect(r.code).toBe(0);
      expect(read.mock.calls.map((c) => String(c[0]))).toContain(`${EFFECTS}/families.json`);
    } finally {
      read.mockRestore();
    }
  });
});

// G3-02 audit round 1.
describe("engine run(): effects audit", () => {
  const spark = {
    kind: "particles",
    particle: "spark",
    count: 3,
    size: 8,
    family: "signal",
  };
  const tempEffects = (files: Record<string, string>) => {
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bati-fx-")), "effects");
    fs.mkdirSync(dir);
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
    return dir;
  };
  const building = (use: string, light = "fire") => ({
    effects: [{ use }],
    lights: [{ kind: light }],
  });

  // The second argument (new, optional, defaults to the repo presets) is the preset table to check against.
  test("a light whose light.<kind> preset is not a glow errors at building.lights.0.kind", () => {
    const errors = checkBuildingEffects(building("sparks"), {
      "light.fire": { kind: "particles" },
      sparks: { kind: "particles" },
    });
    expect(errors).toEqual([expect.objectContaining({ path: "building.lights.0.kind" })]);
  });

  test.each(["constructor", "toString"])("use %s is not a preset", (use) => {
    expect(checkBuildingEffects(building(use))).toEqual([
      expect.objectContaining({ path: "building.effects.0.use", found: JSON.stringify(use) }),
    ]);
  });

  test("unreadable repo presets leave the building rules to that file's own errors", () => {
    expect(checkBuildingEffects(building("nosuch"), null)).toEqual([]);
  });

  test("a preset file in a missing folder has no neighbour to clash with", () => {
    expect(
      checkPresets(path.join(os.tmpdir(), "bati-none", "effects", "x.json"), {
        x: { ...spark, kind: "particles" as const },
      }),
    ).toEqual([]);
  });

  test("two files of one effects folder declaring one id error at effects.x in each", () => {
    const one = JSON.stringify({ x: spark });
    const dir = tempEffects({ "a.json": one, "b.json": one });
    const { code, body } = envelope(["validate", dir, "--json"]);
    expect(code).toBe(1);
    expect(body.errors.map((e) => e.path)).toEqual(["effects.x", "effects.x"]);
  });

  test("an exact copy of the real presets.json has no false duplicate", () => {
    const dir = tempEffects({
      "presets.json": fs.readFileSync("content/village/effects/presets.json", "utf8"),
    });
    expect(envelope(["validate", path.join(dir, "presets.json"), "--json"])).toMatchObject({
      code: 0,
      body: { ok: true },
    });
  });

  test("a presets.json that is not JSON exits 1 with a valid JSON error, no throw", () => {
    const dir = tempEffects({ "presets.json": "{" });
    const { code, body } = envelope(["validate", dir, "--json"]);
    expect(code).toBe(1);
    expect(body.errors).toEqual([expect.objectContaining({ expected: "valid JSON" })]);
  });
});

// G3-03: actors, styles and trade, kind taken from the folder or the basename.
describe("engine run(): actors", () => {
  const ACTORS = "content/village/actors";
  const FIXA = "__tests__/fixtures/engine/content/actors";
  const paths = (argv: string[]) => envelope(argv).body.errors.map((e) => e.path);
  const smith = () => JSON.parse(fs.readFileSync(`${FIXA}/smith.json`, "utf8"));
  /** An actors folder in tmp: the files given, plus the fixture styles.json unless one is given. */
  const actorsDir = (files: Record<string, unknown>, styles?: string | null) => {
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bati-act-")), "actors");
    fs.mkdirSync(dir);
    if (styles === undefined) fs.copyFileSync(`${FIXA}/styles.json`, path.join(dir, "styles.json"));
    else if (styles !== null) fs.writeFileSync(path.join(dir, "styles.json"), styles);
    for (const [n, d] of Object.entries(files))
      fs.writeFileSync(path.join(dir, n), JSON.stringify(d));
    return dir;
  };

  test("the good fixture actor and styles validate ok, the kind taken from the folder", () => {
    for (const f of ["smith.json", "styles.json"]) {
      expect(envelope(["validate", `${FIXA}/${f}`, "--json"])).toMatchObject({
        code: 0,
        body: { ok: true },
      });
    }
  });

  test("the real actors, styles and trade validate ok", () => {
    for (const f of [
      ...fs.readdirSync(ACTORS).map((n) => `${ACTORS}/${n}`),
      "content/village/behaviours/trade.json",
    ]) {
      expect({ f, code: envelope(["validate", f, "--json"]).code }).toEqual({ f, code: 0 });
    }
  });

  test("a place: home exits 1 at actor.home", () => {
    const r = envelope(["validate", `${FIXA}/smith.bad-home.json`, "--json"]);
    expect(r.code).toBe(1);
    expect(r.body.errors.map((e) => e.path)).toEqual(["actor.home"]);
  });

  test("a style unknown to the styles.json beside exits 1 at actor.styles.1", () => {
    const r = envelope(["validate", `${FIXA}/smith.bad-style.json`, "--json"]);
    expect(r.code).toBe(1);
    expect(r.body.errors).toEqual([
      expect.objectContaining({ path: "actor.styles.1", found: '"nosuch"' }),
    ]);
  });

  test("a building that does not exist exits 1 at actor.places.1", () => {
    const r = envelope(["validate", `${FIXA}/smith.bad-building.json`, "--json"]);
    expect(r.code).toBe(1);
    expect(r.body.errors).toEqual([expect.objectContaining({ path: "actor.places.1" })]);
  });

  test("a pause with min above max exits 1 at styles.styles.chatty.pause", () => {
    const r = envelope(["validate", `${FIXA}/styles.bad-pause.json`, "--json"]);
    expect(r.code).toBe(1);
    expect(r.body.errors.map((e) => e.path)).toEqual(["styles.styles.chatty.pause"]);
  });

  test("a place that is not a walk target exits 1 at actor.places.1", () => {
    const f = path.join(
      actorsDir({ "smith.json": { ...smith(), places: ["building:forge", "place:fountain"] } }),
      "smith.json",
    );
    expect(paths(["validate", f, "--json"])).toEqual(["actor.places.1"]);
  });

  test("an id that is not the basename up to its first dot exits 1 at actor.id", () => {
    const f = path.join(actorsDir({ "farmer.json": smith() }), "farmer.json");
    expect(paths(["validate", f, "--json"])).toEqual(["actor.id"]);
  });

  test("lines other than villagers.<id> exits 1 at actor.lines", () => {
    const f = path.join(
      actorsDir({ "smith.json": { ...smith(), lines: "villagers.sage" } }),
      "smith.json",
    );
    expect(paths(["validate", f, "--json"])).toEqual(["actor.lines"]);
  });

  test("a practice used by another actor file of the folder exits 1 at actor.practice", () => {
    const dir = actorsDir({
      "smith.json": { ...smith(), practice: "strength" },
      "smith.twin.json": { ...smith(), practice: "strength" },
    });
    expect(paths(["validate", path.join(dir, "smith.json"), "--json"])).toEqual(["actor.practice"]);
  });

  test("an off-schema neighbour does not count against a practice", () => {
    const dir = actorsDir({
      "smith.json": { ...smith(), practice: "strength" },
      "smith.twin.json": { ...smith(), practice: "strength", extra: 1 },
    });
    expect(envelope(["validate", path.join(dir, "smith.json"), "--json"]).code).toBe(0);
  });

  test("a home building with no building.json exits 1 at actor.home", () => {
    const f = path.join(
      actorsDir({ "smith.json": { ...smith(), home: "building:nosuch" } }),
      "smith.json",
    );
    expect(paths(["validate", f, "--json"])).toEqual(["actor.home"]);
  });

  test("a building place that is not a walkTarget cell exits 1 at actor.places.1", () => {
    const f = path.join(
      actorsDir({ "smith.json": { ...smith(), places: ["place:square", "building:castle_wall"] } }),
      "smith.json",
    );
    expect(paths(["validate", f, "--json"])).toEqual(["actor.places.1"]);
  });

  test("a neighbour that is not JSON does not count against a practice", () => {
    const dir = actorsDir({ "smith.json": { ...smith(), practice: "strength" } });
    fs.writeFileSync(path.join(dir, "smith.twin.json"), "{not json");
    expect(envelope(["validate", path.join(dir, "smith.json"), "--json"]).code).toBe(0);
  });

  test("with no styles.json beside, style refs are not checked", () => {
    const f = path.join(
      actorsDir({ "smith.json": { ...smith(), styles: ["brisk", "nosuch"] } }, null),
      "smith.json",
    );
    expect(envelope(["validate", f, "--json"])).toMatchObject({ code: 0, body: { ok: true } });
  });

  test("with a broken styles.json beside, style refs are not checked, no fallback to the repo's", () => {
    const f = path.join(
      actorsDir({ "smith.json": { ...smith(), styles: ["brisk", "nosuch"] } }, "{not json"),
      "smith.json",
    );
    expect(envelope(["validate", f, "--json"])).toMatchObject({ code: 0, body: { ok: true } });
  });

  test("a locale that cannot be read exits 1 at actor.lines", () => {
    const f = path.join(actorsDir({ "smith.json": smith() }), "smith.json");
    const real = fs.readFileSync;
    const read = jest.spyOn(fs, "readFileSync").mockImplementation(((
      file: fs.PathOrFileDescriptor,
      ...rest: unknown[]
    ) => {
      if (String(file) === "locales/zh.json") throw new Error("EACCES");
      return (real as (...a: unknown[]) => unknown)(file, ...rest);
    }) as typeof fs.readFileSync);
    try {
      expect(paths(["validate", f, "--json"])).toEqual(["actor.lines"]);
    } finally {
      read.mockRestore();
    }
  });

  test("an off-schema styles.json is picked up as kind styles from its basename", () => {
    const dir = actorsDir(
      {},
      JSON.stringify({ styles: { a: { speed: 0, pause: [1, 2], stop: 0 } } }),
    );
    const r = envelope(["validate", path.join(dir, "styles.json"), "--json"]);
    expect(r.code).toBe(1);
    expect(r.body.errors.map((e) => e.path)).toEqual(["styles.styles.a.speed"]);
  });

  test("validate with no argument reads the seven actors, the styles and trade.json", () => {
    const read = jest.spyOn(fs, "readFileSync");
    try {
      const r = run(["validate", "--json"]);
      expect(r.code).toBe(0);
      const files = read.mock.calls.map((c) => String(c[0]));
      const actors = ["champion", "farmer", "herbalist", "minstrel", "sage", "smith", "watcher"];
      for (const f of [
        ...actors.map((a) => `${ACTORS}/${a}.json`),
        `${ACTORS}/styles.json`,
        "content/village/behaviours/trade.json",
      ])
        expect(files).toContain(f);
    } finally {
      read.mockRestore();
    }
  });
});

// G3-04: placements, kind taken from the folder or the basename, cross-file refs.
describe("engine run(): placements", () => {
  const REAL = "content/village/placements/inhabitants.json";
  const real = () => JSON.parse(fs.readFileSync(REAL, "utf8"));
  /** A placements folder in tmp holding one file, named so only its folder says its kind. */
  const placed = (data: unknown) => {
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bati-plc-")), "placements");
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, "town.json"), JSON.stringify(data));
    return path.join(dir, "town.json");
  };
  const paths = (data: unknown) => {
    const r = envelope(["validate", placed(data), "--json"]);
    expect(r.code).toBe(1);
    return r.body.errors.map((e) => e.path);
  };

  test("the real inhabitants.json and the fixture folder validate ok, the kind taken from the folder", () => {
    for (const t of [
      REAL,
      "content/village/placements",
      `${FIX}/placements`,
      `${FIX}/placements/town.json`,
    ])
      expect({ t, r: run(["validate", t, "--json"]) }).toEqual({
        t,
        r: { code: 0, stdout: OK, stderr: "" },
      });
  });

  test("a file in a placements folder off its schema exits 1 at a placements path", () => {
    expect(paths({ ...real(), cover: { ...real().cover, max: 30 } })).toEqual([
      "placements.cover.max",
    ]);
  });

  test("the planted bad-cover fixture exits 1 at placements.cover.max, its kind from the basename", () => {
    const r = envelope(["validate", `${FIX}/placements.bad-cover.json`, "--json"]);
    expect(r).toEqual({
      code: 1,
      body: {
        ok: false,
        errors: [
          {
            path: "placements.cover.max",
            expected: "Too big: expected number to be <1",
            found: "30",
          },
        ],
      },
    });
  });

  test("a place or building that does not exist exits 1 at its ref", () => {
    const p = real();
    expect(paths({ ...p, groups: ["place:square", "place:nosuch"] })).toEqual([
      "placements.groups.1",
    ]);
    expect(paths({ ...p, groundPlaces: ["building:nosuch"] })).toEqual([
      "placements.groundPlaces.0",
    ]);
    expect(paths({ ...p, vocation: { ...p.vocation, near: "building:nosuch" } })).toEqual([
      "placements.vocation.near",
    ]);
    expect(
      paths({ ...p, poses: [{ ...p.poses[0], at: ["anyBuilding", "place:nosuch"] }], stories: [] }),
    ).toEqual(["placements.poses.0.at.1"]);
    expect(
      paths({ ...p, stories: [{ ...p.stories[0], when: "building:nosuch", at: "place:nosuch" }] }),
    ).toEqual(["placements.stories.0.when", "placements.stories.0.at"]);
  });

  test("a trade of a building that does not exist exits 1 at tradeOfBuilding", () => {
    expect(paths({ ...real(), tradeOfBuilding: { "building:nosuch": "smith" } })).toEqual([
      "placements.tradeOfBuilding.building:nosuch",
    ]);
  });

  test("a moment for no actor, an actor with no moment, a moment no locale has: each exits 1", () => {
    const { champion: _, ...lineMoments } = real().lineMoments;
    expect(
      paths({
        ...real(),
        lineMoments: { ...lineMoments, champion: "boss_defeated", ghost: "rest" },
      }),
    ).toEqual(["placements.lineMoments.ghost"]);
    const {
      "building:champion_arena": _a,
      "building:heroes_hall": _h,
      ...tradeOfBuilding
    } = real().tradeOfBuilding;
    expect(paths({ ...real(), lineMoments, tradeOfBuilding })).toEqual(["placements.lineMoments"]);
    const r = envelope([
      "validate",
      placed({ ...real(), lineMoments: { ...lineMoments, champion: "rest" } }),
      "--json",
    ]);
    expect(r.body.errors).toEqual([
      {
        path: "placements.lineMoments.champion",
        expected: "villagers.champion.rest in every locale",
        found: '"rest"',
      },
    ]);
  });

  test("validate with no argument reads inhabitants.json", () => {
    const read = jest.spyOn(fs, "readFileSync");
    try {
      expect(run(["validate", "--json"]).code).toBe(0);
      expect(read.mock.calls.map((c) => String(c[0]))).toContain(REAL);
    } finally {
      read.mockRestore();
    }
  });
});

// G3-05: life, kind taken from the folder or the basename, cross-file refs.
describe("engine run(): life", () => {
  const HEN = `${FIX}/life/hen.json`;
  const hen = () => JSON.parse(fs.readFileSync(HEN, "utf8"));
  /** A life folder in tmp holding one file named after its id. */
  const lived = (data: { id: string }) => {
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bati-life-")), "life");
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, `${data.id}.json`), JSON.stringify(data));
    return path.join(dir, `${data.id}.json`);
  };
  const paths = (data: { id: string }) => {
    const r = envelope(["validate", lived(data), "--json"]);
    expect(r.code).toBe(1);
    return r.body.errors.map((e) => e.path);
  };
  const REAL = "content/village/life";
  const realLife = (n: string) => JSON.parse(fs.readFileSync(`${REAL}/${n}.json`, "utf8"));

  test("the real life folder, the fixture folder and the whole repo validate ok", () => {
    for (const t of [REAL, `${FIX}/life`, HEN, undefined])
      expect({ t, r: run(t ? ["validate", t, "--json"] : ["validate", "--json"]) }).toEqual({
        t,
        r: { code: 0, stdout: OK, stderr: "" },
      });
  });

  test("a tmp folder named life takes the kind life: the hen as x is ok, off-schema is a life path", () => {
    expect(envelope(["validate", lived({ ...hen(), id: "x" }), "--json"])).toEqual({
      code: 0,
      body: { ok: true, errors: [] },
    });
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bati-life-")), "life");
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, "x.json"), JSON.stringify({ ...hen(), id: "x", count: 0 }));
    const r = envelope(["validate", path.join(dir, "x.json"), "--json"]);
    expect(r.code).toBe(1);
    expect(r.body.errors.map((e) => e.path)).toEqual(["life.count"]);
  });

  test("the planted bad-rare-act fixture exits 1 at life.poses.4.rare, its kind from the basename", () => {
    expect(envelope(["validate", `${FIX}/life.bad-rare-act.json`, "--json"])).toEqual({
      code: 1,
      body: {
        ok: false,
        errors: [
          {
            path: "life.poses.4.rare",
            expected: "a rare act some other pose leads to",
            found: "true",
          },
        ],
      },
    });
  });

  test("an id that is not the file name up to its first dot exits 1 at life.id", () => {
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bati-life-")), "life");
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, "other.json"), JSON.stringify(hen()));
    const r = envelope(["validate", path.join(dir, "other.json"), "--json"]);
    expect(r.code).toBe(1);
    expect(r.body.errors.map((e) => e.path)).toEqual(["life.id"]);
  });

  test("a home building or place that does not exist exits 1 at life.home", () => {
    expect(paths({ ...hen(), home: "building:nosuch" })).toEqual(["life.home"]);
    expect(paths({ ...hen(), home: "place:nosuch" })).toEqual(["life.home"]);
  });

  test("a stage the home building lacks, or a stage on a place home, exits 1 at life.stage", () => {
    expect(paths({ ...realLife("dragon"), id: "dragon", stage: "legendary" })).toEqual([
      "life.stage",
    ]);
    expect(paths({ ...realLife("fireflies"), id: "fireflies", stage: "solid" })).toEqual([
      "life.stage",
    ]);
  });

  test("a stage on perches exits 1 at life.stage", () => {
    expect(paths({ ...realLife("birds"), id: "birds", stage: "solid" })).toEqual(["life.stage"]);
  });

  test("perches with no building marked perch: true exits 1 at life.home", () => {
    const list = jest.spyOn(fs, "readdirSync");
    list.mockImplementation(((dir: fs.PathLike) =>
      String(dir) === "content/village/buildings"
        ? []
        : jest.requireActual("node:fs").readdirSync(dir)) as typeof fs.readdirSync);
    try {
      expect(envelope(["validate", `${REAL}/birds.json`, "--json"])).toEqual({
        code: 1,
        body: {
          ok: false,
          errors: [
            { path: "life.home", expected: "a building with perch: true", found: '"perches"' },
          ],
        },
      });
    } finally {
      list.mockRestore();
    }
  });

  test("validate with no argument reads the six life files", () => {
    const read = jest.spyOn(fs, "readFileSync");
    try {
      expect(run(["validate", "--json"]).code).toBe(0);
      const files = read.mock.calls.map((c) => String(c[0]));
      for (const n of ["hen", "mice", "cat", "birds", "fireflies", "dragon"])
        expect(files).toContain(`${REAL}/${n}.json`);
    } finally {
      read.mockRestore();
    }
  });
});

// Cross-file art rules (tools/engine/art-check.ts) run by `validate`, not only by the generator.
// Error shape: { path: dotted path into the validated file, expected, found: JSON.stringify of the value or the phrase }.
describe("engine run(): validate runs the cross-file art rules", () => {
  const MAP = "content/village/map";
  const tmpWith = <T>(name: string, from: string, edit: (d: T) => void) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bati-art-"));
    const data = JSON.parse(fs.readFileSync(from, "utf8")) as T;
    edit(data);
    const file = path.join(dir, name);
    fs.writeFileSync(file, JSON.stringify(data));
    return file;
  };

  test("an earned slot on the statue cell exits 1 at places.earnedSlots.trophies.cells.0", () => {
    expect(envelope(["validate", `${FIX}/places.bad-slot-on-statue.json`, "--json"])).toEqual({
      code: 1,
      body: {
        ok: false,
        errors: [
          {
            path: "places.earnedSlots.trophies.cells.0",
            expected: "a free island cell",
            found: "on the statue",
          },
        ],
      },
    });
  });

  test("a rampart owner naming no building exits 1 at square.rampart.owner", () => {
    expect(envelope(["validate", `${FIX}/square.bad-owner.json`, "--json"])).toEqual({
      code: 1,
      body: {
        ok: false,
        errors: [
          {
            path: "square.rampart.owner",
            expected: "building:<id> of a building folder",
            found: '"building:no_such_wall"',
          },
        ],
      },
    });
  });

  test("a decor prop with no art entry exits 1 at decor.props.0.name", () => {
    expect(envelope(["validate", `${FIX}/decor.bad-art-name.json`, "--json"])).toEqual({
      code: 1,
      body: {
        ok: false,
        errors: [
          {
            path: "decor.props.0.name",
            expected: "a name in art.json camp | decor",
            found: '"licorne_9"',
          },
        ],
      },
    });
  });

  test("an art file is checked against decor.json: a name it drops has no art entry", () => {
    const file = tmpWith<{ camp: Record<string, unknown> }>(
      "art.json",
      `${MAP}/art.json`,
      (a) => delete a.camp.lanterne_1,
    );
    const { code, body } = envelope(["validate", file, "--json"]);
    expect(code).toBe(1);
    expect(body.errors).toContainEqual({
      path: "decor.props.0.name",
      expected: "a name in art.json camp | decor",
      found: '"lanterne_1"',
    });
  });

  test("a square anchor outside its canvas exits 1, once for the entry, at its anchor", () => {
    const file = tmpWith<{ rampart: { pieces: { rough: { corner: { anchor: number[] } } } } }>(
      "square.json",
      `${MAP}/square.json`,
      (s) => {
        s.rampart.pieces.rough.corner.anchor = [256, 641];
      },
    );
    expect(envelope(["validate", file, "--json"])).toEqual({
      code: 1,
      body: {
        ok: false,
        errors: [
          {
            path: "square.rampart.pieces.rough.corner.anchor",
            expected: "inside 512x640",
            found: "[256,641]",
          },
        ],
      },
    });
  });

  test("a water piece anchor outside its canvas exits 1 at water.pieces.bridge.anchor", () => {
    const file = tmpWith<{ pieces: { bridge: { anchor: number[] } } }>(
      "water.json",
      `${MAP}/water.json`,
      (w) => {
        w.pieces.bridge.anchor = [256, 769];
      },
    );
    expect(envelope(["validate", file, "--json"])).toEqual({
      code: 1,
      body: {
        ok: false,
        errors: [
          { path: "water.pieces.bridge.anchor", expected: "inside 512x768", found: "[256,769]" },
        ],
      },
    });
  });

  test("a stage visual with no night painting exits 1 at building.stages.rough.visual", () => {
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bati-paint-")), "forge");
    fs.cpSync("content/village/buildings/forge", dir, { recursive: true });
    expect(envelope(["validate", path.join(dir, "building.json"), "--json"]).code).toBe(0);
    fs.rmSync(path.join(dir, "rough.nuit.webp"));
    const { code, body } = envelope(["validate", path.join(dir, "building.json"), "--json"]);
    expect(code).toBe(1);
    expect(body.errors).toContainEqual({
      path: "building.stages.rough.visual",
      expected: "a night painting",
      found: '"rough"',
    });
  });

  test("a square piece naming a missing webp exits 1 at its day key", () => {
    const missing = "assets/images/village/iso/rempart/no_such_piece.webp";
    const file = tmpWith<{ rampart: { pieces: { rough: { corner: { day: string } } } } }>(
      "square.json",
      `${MAP}/square.json`,
      (s) => {
        s.rampart.pieces.rough.corner.day = missing;
      },
    );
    expect(envelope(["validate", file, "--json"])).toEqual({
      code: 1,
      body: {
        ok: false,
        errors: [
          {
            path: "square.rampart.pieces.rough.corner.day",
            expected: "an existing webp",
            found: JSON.stringify(missing),
          },
        ],
      },
    });
  });

  // A folder under content/village/buildings is always checked for paintings; not pinned here because writing a
  // folder into content/ races the suites that scan it (engine-content-fresh regenerates from it).
  test("a tmp copy of a building with no painting at all is skipped by the painting rule", () => {
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bati-nopaint-")), "forge");
    fs.mkdirSync(dir);
    for (const f of ["building.json", "hand.json"])
      fs.copyFileSync(path.resolve("content/village/buildings/forge", f), path.join(dir, f));
    expect(envelope(["validate", path.join(dir, "building.json"), "--json"])).toEqual({
      code: 0,
      body: { ok: true, errors: [] },
    });
  });

  // The repo branch, without writing into content/: the forge's paintings are hidden by mocking walkImages.
  test("a building folder of the repo is checked for paintings even when it holds none", () => {
    jest.isolateModules(() => {
      jest.doMock("@/tools/engine/generate", () => ({
        ...jest.requireActual("@/tools/engine/generate"),
        walkImages: () => ({}),
      }));
      const { run: isolated } =
        require("@/tools/engine/run") as typeof import("@/tools/engine/run");
      const r = isolated(["validate", "content/village/buildings/forge/building.json", "--json"]);
      expect(r.code).toBe(1);
      expect(JSON.parse(r.stdout).errors).toContainEqual({
        path: "building.stages.rough.visual",
        expected: "a day painting",
        found: '"rough"',
      });
    });
    jest.dontMock("@/tools/engine/generate");
  });
});
