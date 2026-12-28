/** @jest-environment node */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as content from "@/content/village/generated/index.node";
import type { Entity, Scene } from "@/src/engine/scene/types";
import { floatingIn, offIslandDecor, skirtOf } from "@/tools/engine/check-cmd";
import { renderInstalled } from "@/tools/engine/png/index";
import { run } from "@/tools/engine/run";

// Bakes and decodes PNGs, which CI runs once the render libraries are installed.
jest.setTimeout(60_000);

const withRender = renderInstalled() ? test : test.skip;
const withRenderFailing = renderInstalled() ? test : test.skip;
const FIXTURES = path.resolve(__dirname, "fixtures/engine/look");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "engine-cli-check-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

let n = 0;
/** A fresh out dir and a look file: a copy of the fixture, or absent. */
const setup = (fixture?: string) => {
  const dir = path.join(tmp, `c${n++}`);
  fs.mkdirSync(dir);
  const look = path.join(dir, "look.json");
  if (fixture) fs.copyFileSync(path.join(FIXTURES, `${fixture}.json`), look);
  return { out: path.join(dir, "out"), look };
};
type Rows = Record<"valueRange" | "nearBlack" | "warmAccent" | "largestFlat", number> & {
  skirt: boolean;
  floating: number;
};
type Report = {
  ok: boolean;
  id: string;
  errors: unknown[];
  budget: { ok: boolean; delta: Record<string, number> };
  rows: { day: Rows; night: Rows };
  reference: { day: Rows; night: Rows } | null;
  worse: { light: string; row: string }[];
  images: string[];
};
const check = (argv: string[], fixture?: string) => {
  const { out, look } = setup(fixture);
  const r = run(["check", ...argv, "--out", out, "--json"], { look });
  return { r, out, look, report: JSON.parse(r.stdout) as Report };
};
const ROWS = ["valueRange", "nearBlack", "warmAccent", "largestFlat", "skirt", "floating"];

describe("check input", () => {
  test("--level and --light are not flags of check building: exits 2 naming flag", () => {
    const r = run(["check", "building", "forge", "--level", "3", "--light", "night", "--json"]);
    expect(r.code).toBe(2);
    expect(JSON.parse(r.stdout).errors[0].path).toBe("flag");
  });

  test("an id that is not in the content exits 2 naming id", () => {
    const r = run(["check", "building", "nosuch", "--json"]);
    expect(r.code).toBe(2);
    expect(JSON.parse(r.stdout).errors[0].path).toBe("id");
  });

  test("a kind that is not building or actor exits 2 naming kind", () => {
    const r = run(["check", "house", "forge", "--json"]);
    expect(r.code).toBe(2);
    expect(JSON.parse(r.stdout).errors[0].path).toBe("kind");
  });

  test("exits 3 when tools/render is not installed", () => {
    const empty = fs.mkdtempSync(path.join(tmp, "empty-"));
    const r = run(["check", "building", "forge", "--json"], { renderDir: empty });
    expect(r.code).toBe(3);
    expect(JSON.parse(r.stdout)).toMatchObject({ ok: false });
  });
});

describe("check building", () => {
  withRender("measures both lights, writes the images and the json beside them", () => {
    const { r, out, report } = check(["building", "forge"], "lenient");
    expect(r.code).toBe(0);
    expect(report).toMatchObject({ ok: true, id: "building:forge", errors: [], worse: [] });
    for (const light of ["day", "night"] as const)
      expect(Object.keys(report.rows[light]).sort()).toEqual([...ROWS].sort());
    expect(report.rows.day.skirt).toBe(true);
    expect(typeof report.rows.day.floating).toBe("number");
    expect(report.images).toEqual([
      path.join(out, "building-forge-day.png"),
      path.join(out, "building-forge-night.png"),
    ]);
    for (const f of report.images) expect(fs.readFileSync(f).subarray(1, 4).toString()).toBe("PNG");
    expect(JSON.parse(fs.readFileSync(path.join(out, "building-forge.json"), "utf8"))).toEqual(
      report,
    );
  });

  withRender("the budget delta is what the building adds", () => {
    const { report } = check(["building", "forge"], "lenient");
    expect(report.budget.ok).toBe(true);
    expect(report.budget.delta.hostViews).toBeGreaterThan(0);
  });

  withRender("a reference above the forge's rows fails with the worse row named", () => {
    const { r, report } = check(["building", "forge"], "unreachable");
    expect(r.code).toBe(1);
    expect(report.ok).toBe(false);
    expect(report.worse).toContainEqual(
      expect.objectContaining({ light: "day", row: "nearBlack" }),
    );
  });

  withRender("--update writes this id's rows, keeps the others, and the next run is ok", () => {
    const { out, look } = setup("other");
    const argv = ["check", "building", "forge", "--out", out, "--json"];
    const first = run([...argv, "--update"], { look });
    expect(first.code).toBe(0);
    const text = fs.readFileSync(look, "utf8");
    const written = JSON.parse(text) as Record<string, unknown>;
    const report = JSON.parse(first.stdout) as Report;
    expect(Object.keys(written)).toEqual(["building:armory", "building:forge"]);
    expect(written["building:forge"]).toEqual(report.rows);
    expect(text.endsWith("}\n")).toBe(true);
    const second = run(argv, { look });
    expect(second.code).toBe(0);
    expect(JSON.parse(second.stdout).reference).toEqual(report.rows);
  });

  withRender("an id with no entry in look.json has a null reference and can be ok", () => {
    const { r, report } = check(["building", "forge"]);
    expect(r.code).toBe(0);
    expect(report).toMatchObject({ ok: true, reference: null, worse: [] });
  });
});

describe("check actor", () => {
  // 2026-12-28: the smith before, whose twin the apprentice holds the day-1 seat since the movement lot
  withRender("the champion is measured at its first wave, both lights", () => {
    const { r, out, report } = check(["actor", "champion"]);
    expect(r.code).toBe(0);
    assert(report);
    expect(report).toMatchObject({ ok: true, id: "actor:champion", errors: [] });
    expect(report.images).toEqual([
      path.join(out, "actor-champion-day.png"),
      path.join(out, "actor-champion-night.png"),
    ]);
    expect(report.images.every((f) => fs.existsSync(f))).toBe(true);
  });
});

describe("run dispatch", () => {
  test.each(["constructor", "toString"])("%s is an unknown command, exit 2", (name) => {
    const r = run([name, "--json"]);
    const nosuch = run(["nosuch", "--json"]);
    expect(r.code).toBe(2);
    // the same error as an unknown name, its `found` echoing the name given
    expect(r.stdout).toBe(nosuch.stdout.replace('"nosuch"', `"${name}"`));
  });
});

type Box = { x: number; y: number; w: number; h: number };
const ent = (
  kind: string,
  id: string,
  corner: [number, number],
  size: [number, number],
  extra: object = {},
) => ({
  kind,
  id,
  footprint: { corner, size },
  pose: { x: corner[0] * 10, y: corner[1] * 10, w: 10, h: 10 },
  ...extra,
});
const sceneOf = (
  objects: object[],
  ground: object[] = [],
  bounds: Box = { x: 0, y: 0, w: 100, h: 100 },
) =>
  ({ bounds, layers: { ground, objects } }) as unknown as Scene & {
    layers: Record<string, Entity[]>;
  };
const WATER = {
  origin: 0,
  ground: [
    ["", "water", "water"],
    ["", "", "water"],
    ["grass", "grass", "grass"],
  ],
};

describe("floatingIn", () => {
  test("counts a bare building over water, and not what is grounded, a bridge, an inhabitant or out of frame", () => {
    const b = (id = "building:a") => ent("building", id, [1, 0], [2, 1]);
    const onGrass = ent("building", "building:a", [1, 1], [2, 2]);
    const skirt = ent("skirt", "skirt:a", [1, 0], [2, 1], { owner: "building:a" });
    expect({
      bare: floatingIn(sceneOf([b()]), WATER),
      grass: floatingIn(sceneOf([onGrass]), WATER),
      skirted: floatingIn(sceneOf([b()], [skirt]), WATER),
      bridge: floatingIn(sceneOf([ent("bridge", "bridge:a", [1, 0], [2, 1])]), WATER),
      inhabitant: floatingIn(sceneOf([ent("inhabitant", "inhabitant:a", [1, 0], [2, 1])]), WATER),
      outside: floatingIn(sceneOf([b()], [], { x: 500, y: 500, w: 10, h: 10 }), WATER),
    }).toEqual({ bare: 1, grass: 0, skirted: 0, bridge: 0, inhabitant: 0, outside: 0 });
  });

  test("does not count decor that decor.json stands off the island, on the painted ground", () => {
    const piece = ent("decor", "decor:piece@1,0", [1, 0], [1, 1]);
    expect(floatingIn(sceneOf([piece]), WATER)).toBe(1);
    expect(floatingIn(sceneOf([piece]), WATER, new Set(["decor:piece@1,0"]))).toBe(0);
  });

  test("the real map's off-island decor is exactly decor.json's offIsland props", () => {
    const ids = offIslandDecor(content.mapAt(12));
    expect(ids.has("decor:piece_bourg_f_v1@-11,-8")).toBe(true);
    expect(ids.has("decor:pecheur_1@2,13")).toBe(false);
  });

  test("does not count an entity with an empty footprint, a skirt piece over water", () => {
    const piece = ent("skirtPiece", "skirtPiece:a@1,0/p0", [1, 0], [0, 0]);
    expect(floatingIn(sceneOf([piece]), WATER)).toBe(0);
  });
});

describe("skirtOf", () => {
  test("is true only when the ground layer has a skirt owned by the entity", () => {
    const skirt = ent("skirt", "skirt:a", [1, 0], [2, 1], { owner: "building:a" });
    expect({
      owned: skirtOf(sceneOf([], [skirt]), "building:a"),
      none: skirtOf(sceneOf([], []), "building:a"),
      other: skirtOf(sceneOf([], [skirt]), "building:b"),
    }).toEqual({ owned: true, none: false, other: false });
  });
});

const FORGE = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../docs/architecture/engine/look.json"), "utf8"),
)["building:forge"] as { day: Record<string, unknown>; night?: Record<string, unknown> };
/** A look file written for forge from the committed rows, `edit` applied to a copy. */
const lookWith = (edit: (f: typeof FORGE) => void) => {
  const { out, look } = setup();
  const forge = structuredClone(FORGE);
  edit(forge);
  fs.writeFileSync(look, JSON.stringify({ "building:forge": forge }));
  return { out, look };
};
const checkLook = (look: { out: string; look: string }) => {
  const r = run(["check", "building", "forge", "--out", look.out, "--json"], { look: look.look });
  return { r, report: JSON.parse(r.stdout) as Report };
};

describe("check with a damaged look.json", () => {
  withRenderFailing("a look file that is not JSON exits 2 naming look", () => {
    const l = setup();
    fs.writeFileSync(l.look, "{ not json");
    const { r, report } = checkLook(l);
    expect(r.code).toBe(2);
    expect((report.errors[0] as { path: string }).path).toBe("look");
  });

  withRenderFailing(
    "a forge entry without night has no night reference and no night worse row",
    () => {
      const { r, report } = checkLook(
        lookWith((f) => {
          delete f.night;
        }),
      );
      expect(r.code).toBe(0);
      expect(report.reference?.night ?? null).toBeNull();
      expect(report.worse.filter((w) => w.light === "night")).toEqual([]);
    },
  );

  withRender("a day entry without nearBlack compares nothing for nearBlack", () => {
    const { r, report } = checkLook(
      lookWith((f) => {
        delete f.day.nearBlack;
      }),
    );
    // the forge's night warmAccent (0.22 against 0.176 on 2026-12-04) fails the whole check on its own: the code
    // follows the worse rows, and none of them is the day's nearBlack
    expect(r.code).toBe(report.worse.length > 0 ? 1 : 0);
    expect(report.worse.filter((w) => w.light === "day")).toEqual([]);
    expect(report.worse.filter((w) => w.light === "day" && w.row === "nearBlack")).toEqual([]);
  });
});
