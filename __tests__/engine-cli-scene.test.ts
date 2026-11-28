/** @jest-environment node */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as content from "@/content/village/generated/index.node";
import { maskOf } from "@/content/village/generated/masks";
import { staticOrder } from "@/content/village/generated/order";
import { roadsAt } from "@/content/village/generated/roads";
import { shadowsOf } from "@/content/village/generated/shadows";
import { drawnStage } from "@/src/engine/scene/buildings";
import { composeScene } from "@/src/engine/scene/compose";
import { standingAt } from "@/src/engine/scene/ground";
import { maxLevel } from "@/src/engine/scene/square";
import type { Content, Scene, SceneInput } from "@/src/engine/scene/types";
import { run } from "@/tools/engine/run";
import { configOf } from "@/tools/engine/scene-cmd";
import { allProduction } from "./fixtures/engine/production";

type Opts = {
  n?: number;
  light?: "day" | "night";
  quality?: "rich" | "standard" | "lite";
  day?: number;
};

/** The CLI's default village, built here the way `villageInput` builds it. */
function expected(
  { n = maxLevel(content), light = "day", quality = "standard", day = 1 }: Opts = {},
  c: Content = content,
) {
  const standing = Object.fromEntries(
    standingAt(content, n).map((id) => [id, n]),
  ) as SceneInput["drawn"];
  const input: SceneInput = {
    village: {
      schemaVersion: 1,
      villageLevel: n,
      buildings: standing,
      crest: null,
      vocation: null,
      seed: 1,
      earned: [],
      residents: [],
    },
    drawn: standing,
    growth: null,
    light,
    band: light,
    season: null,
    event: null,
    biome: "default",
    layers: { paintedGround: true, paintedForest: true, paintedDecor: true },
    mode: "map",
    quality,
    day,
    partyGathering: false,
  };
  return composeScene(input, c, {
    shadows: shadowsOf,
    order: staticOrder(),
    roads: roadsAt,
    masks: maskOf,
  });
}

const MAX = maxLevel(content);
const env = (path: string, exp: string, found: string | null) =>
  `${JSON.stringify({ ok: false, errors: [{ path, expected: exp, found }] })}\n`;
const err = (path: string, exp: string, found: string | null) =>
  `${JSON.stringify({ path, expected: exp, found })}\n`;
const out = (r: { stdout: string }) => JSON.parse(r.stdout);

/** [layer, rank, entity] of an entity id in a scene. */
function locate(scene: Scene, id: string) {
  for (const [layer, list] of Object.entries(scene.layers)) {
    const rank = list.findIndex((e) => e.id === id);
    if (rank >= 0) return { layer, rank, entity: list[rank] };
  }
  throw new Error(`no ${id}`);
}

function inspectOf(id: string, o: Opts) {
  const scene = expected(o);
  const { layer, rank, entity } = locate(scene, id);
  const cfgId = entity?.configId ?? "";
  const def = (content.buildingIds as readonly string[]).includes(cfgId)
    ? content.buildingOf(cfgId)
    : undefined;
  const n = o.n ?? MAX;
  const drawn = def ? drawnStage(def, n, 0, o.light ?? "day") : undefined;
  return {
    ok: true,
    id,
    layer,
    rank,
    entity,
    config: def ?? null,
    visual: drawn ? { stage: drawn.stage, visual: drawn.art.visual, image: drawn.img } : null,
    slot: entity?.slot,
    shadow: entity?.traits.shadow ?? null,
    lights: entity?.traits.lights ?? [],
    effects: entity?.traits.effects ?? [],
  };
}

const flags = (o: Opts) => [
  ...(o.n === undefined ? [] : ["--level", String(o.n)]),
  ...(o.light ? ["--light", o.light] : []),
  ...(o.quality ? ["--quality", o.quality] : []),
  ...(o.day === undefined ? [] : ["--day", String(o.day)]),
];

describe("engine scene", () => {
  test("level 6 night standard day 3 prints the composed scene", () => {
    const o: Opts = { n: 6, light: "night", quality: "standard", day: 3 };
    const r = run(["scene", ...flags(o), "--json"]);
    const scene = expected(o);
    expect(scene.layers.objects.length).toBeGreaterThan(0);
    expect(r).toEqual({ code: 0, stdout: `${JSON.stringify(scene)}\n`, stderr: "" });
  });

  test("no flags prints the max-level day standard day 1 scene", () => {
    expect(run(["scene"])).toEqual({
      code: 0,
      stdout: `${JSON.stringify(expected())}\n`,
      stderr: "",
    });
  });

  test("the output is byte-identical across two calls", () => {
    const argv = ["scene", "--level", "6", "--light", "night", "--day", "3"];
    expect(run(argv).stdout).toBe(run(argv).stdout);
    expect(run(argv).code).toBe(0);
  });

  test("the forge carries the injected shadow polygons of its stage", () => {
    const o: Opts = { n: 6, light: "night", day: 3 };
    const forge = out(run(["scene", ...flags(o)])).layers.objects.find(
      (e: { id: string }) => e.id === "building:forge",
    );
    const stage = inspectOf("building:forge", o).visual?.stage ?? "";
    expect(forge.traits.shadow).toEqual(shadowsOf("forge")[stage]?.polygons);
    expect(forge.traits.shadow.length).toBeGreaterThan(0);
  });

  test("a spawned npm run engine scene exits 0 with the scene on stdout", () => {
    const r = spawnSync("npm", ["run", "-s", "engine", "--", "scene", "--level", "6"], {
      cwd: process.cwd(),
      encoding: "utf8",
      timeout: 120_000,
    });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(`${JSON.stringify(expected({ n: 6 }))}\n`);
  });
});

describe("engine inspect", () => {
  test("building:forge at the defaults", () => {
    const r = run(["inspect", "building:forge", "--json"]);
    expect(r.code).toBe(0);
    expect(r.stderr).toBe("");
    expect(out(r)).toEqual(JSON.parse(JSON.stringify(inspectOf("building:forge", {}))));
    expect(out(r).visual).not.toBeNull();
  });

  test("building:forge at level 6 by night", () => {
    const o: Opts = { n: 6, light: "night" };
    const r = run(["inspect", "building:forge", ...flags(o), "--json"]);
    expect(r.code).toBe(0);
    expect(out(r)).toEqual(JSON.parse(JSON.stringify(inspectOf("building:forge", o))));
    expect(out(r).config).toEqual(JSON.parse(JSON.stringify(content.buildingOf("forge"))));
  });

  // G8L-18b: bosquet_b@-6,-7 left the arena's new plot; @15,6 is the bush the scene still draws
  test("a decor entity resolves its decor config and painting, once its art is in production", () => {
    // the CLI reads the generated content module: run it against that module with decor, camp and forest art flagged production: true
    const decor = expected({}, allProduction(content)).layers.objects.find(
      (e) => e.id === "decor:bosquet_b@15,6",
    );
    expect(decor?.configId).toBe("bosquet_b");
    let r: ReturnType<typeof run> | undefined;
    try {
      jest.isolateModules(() => {
        jest.doMock("@/content/village/generated/index.node", () => {
          const actual = jest.requireActual("@/content/village/generated/index.node");
          return jest.requireActual("./fixtures/engine/production").allProduction(actual);
        });
        r = (require("@/tools/engine/run") as typeof import("@/tools/engine/run")).run([
          "inspect",
          "decor:bosquet_b@15,6",
          "--json",
        ]);
      });
    } finally {
      jest.dontMock("@/content/village/generated/index.node");
    }
    assert(r);
    const got = out(r);
    expect(r.code).toBe(0);
    expect(got.config).toEqual(
      JSON.parse(JSON.stringify(allProduction(content).decorConfig().bosquet_b)),
    );
    expect(got.visual).toEqual({
      stage: null,
      visual: decor?.slot.find((p) => p.part === "body")?.visual ?? null,
      image: { key: content.decorConfig().bosquet_b?.day.key, w: 512, h: 768 },
    });
  });

  test("a decor entity is not in the real scene: its art is not in production, so inspect finds no such id", () => {
    expect(
      expected({}).layers.objects.find((e) => e.id === "decor:bosquet_b@15,6"),
    ).toBeUndefined();
    expect(run(["inspect", "decor:bosquet_b@15,6", "--json"])).toEqual({
      code: 2,
      stdout: env("entityId", "an entity id of the scene", "decor:bosquet_b@15,6"),
      stderr: "",
    });
  });

  test("a wall piece resolves the rampart, not the castle building", () => {
    const id = "wall:castle_wall@3,16";
    const r = run(["inspect", id, "--json"]);
    const got = out(r);
    const piece = content.rampartConfig().pieces.solid.end.day;
    expect(r.code).toBe(0);
    expect(got.id).toBe(id);
    expect(got.config).toEqual(JSON.parse(JSON.stringify(content.rampartConfig())));
    expect(got.visual.stage).toBeNull();
    expect(got.visual.visual).toBe("solid_end");
    expect(got.visual.image).toEqual({ key: piece.key, w: piece.w, h: piece.h });
    expect(piece.key).toContain("/rempart/");
    const castle = Object.values(content.buildings.castle_wall.images).map((i) => i.day?.key);
    expect(castle).not.toContain(got.visual.image.key);
  });

  test("building:forge's image is its body visual's day painting", () => {
    const forge = expected({}).layers.objects.find((e) => e.id === "building:forge");
    const body = forge?.slot.find((p) => p.part === "body")?.visual ?? "";
    const got = out(run(["inspect", "building:forge", "--json"]));
    const img = (content.buildings.forge.images as Record<string, { day: { key: string } }>)[body];
    expect(got.visual.visual).toBe(body);
    expect(got.visual.image.key).toBe(img?.day.key);
  });

  test("a flag with no value reports what stood after it", () => {
    const e = env("level", "a value", "--json");
    expect(run(["inspect", "building:forge", "--level", "--json"])).toEqual({
      code: 2,
      stdout: e,
      stderr: "",
    });
    expect(run(["scene", "--level", "--json", "3"])).toEqual({ code: 2, stdout: e, stderr: "" });
    expect(run(["inspect", "building:forge", "--level"])).toEqual({
      code: 2,
      stdout: env("level", "a value", null),
      stderr: "",
    });
  });

  test("a flag before the command is reported as the command found", () => {
    const list =
      "agree | assets | budget | check | diff | film | inspect | life | new | place | png | profile | render | roads | scene | schema | sheet | validate | wave";
    expect(run(["--light", "scene", "night"])).toEqual({
      code: 2,
      stdout: "",
      stderr: err("command", list, "--light"),
    });
  });

  test("every entity of the level-12 scene, day and night, resolves a config", () => {
    const missing: string[] = [];
    for (const light of ["day", "night"] as const) {
      const scene = expected({ n: 12, light });
      for (const e of Object.values(scene.layers).flat()) {
        const got = out(run(["inspect", e.id, "--level", "12", "--light", light, "--json"]));
        if (got.config === null) missing.push(`${light} ${e.id}`);
      }
    }
    expect(missing).toEqual([]);
  }, 120_000);

  const night12 = expected({ n: 12, light: "night" });
  // the veil is the day's alone since G8L-06: the night has no ambiance entity
  const lightOf = (prefix: string) => (prefix === "ambiance:veil" ? "day" : "night");
  const idOf = (prefix: string) =>
    Object.values((lightOf(prefix) === "day" ? expected({ n: 12, light: "day" }) : night12).layers)
      .flat()
      .find((e) => e.id.startsWith(prefix))?.id ?? `missing ${prefix}`;
  const json = (v: unknown) => JSON.parse(JSON.stringify(v));
  const kinds: [string, () => unknown][] = [
    ["statue:totem@", () => content.statueConfig()],
    ["ambiance:veil", () => content.mapAt(12).ambiances],
    ["field:layout.fields@", () => content.mapAt(12).layout.fields],
    ["hedge:layout.fields@", () => content.mapAt(12).layout.fields],
    ["ground:water.ribbon@", () => content.waterConfig().ribbon],
    ["decor:district.house@", () => content.mapAt(12).layout.districts],
  ];
  test.each(kinds)("%s resolves its content table", (prefix, config) => {
    const got = out(
      run(["inspect", idOf(prefix), "--level", "12", "--light", lightOf(prefix), "--json"]),
    );
    expect(got.config).toEqual(json(config()));
  });

  test("an inhabitant resolves its actor config", () => {
    const scene = expected({ n: 12, light: "day" });
    const inhabitant = scene.layers.objects.find((e) => e.kind === "inhabitant");
    assert(inhabitant);
    const got = out(run(["inspect", inhabitant.id, "--level", "12", "--light", "day", "--json"]));
    expect(got.config).toEqual(
      json((content.actorsConfig() as Record<string, unknown>)[inhabitant.configId]),
    );
    expect(got.config).not.toBeNull();
    expect(got.layer).toBe("objects");
  }, 120_000);

  test("configOf an inhabitant is its actor file, by role", () => {
    for (const role of ["smith", "sage"])
      expect(configOf({ kind: "inhabitant", configId: role } as never, 12)).toEqual(
        (content.actorsConfig() as Record<string, unknown>)[role],
      );
  });

  const bads: [string, string[], string, string, string | null][] = [
    [
      "an unknown id",
      ["inspect", "building:nosuch"],
      "entityId",
      "an entity id of the scene",
      "building:nosuch",
    ],
    ["no id", ["inspect"], "entityId", "an entity id of the scene", null],
    [
      "a second positional",
      ["inspect", "building:forge", "extra"],
      "argument",
      "no argument after the entity id",
      "extra",
    ],
    [
      "an unknown flag",
      ["inspect", "building:forge", "--nosuch"],
      "flag",
      "--json | --level | --light | --quality | --day | --band",
      "--nosuch",
    ],
    [
      "level 0",
      ["inspect", "building:forge", "--level", "0"],
      "level",
      `an integer from 1 to ${MAX}`,
      "0",
    ],
    [
      "level above max",
      ["inspect", "building:forge", "--level", String(MAX + 1)],
      "level",
      `an integer from 1 to ${MAX}`,
      String(MAX + 1),
    ],
    [
      "level 2.5",
      ["inspect", "building:forge", "--level", "2.5"],
      "level",
      `an integer from 1 to ${MAX}`,
      "2.5",
    ],
    [
      "light dusk",
      ["inspect", "building:forge", "--light", "dusk"],
      "light",
      "day | night",
      "dusk",
    ],
    [
      "quality ultra",
      ["inspect", "building:forge", "--quality", "ultra"],
      "quality",
      "rich | standard | lite",
      "ultra",
    ],
    ["day -1", ["inspect", "building:forge", "--day", "-1"], "day", "a non-negative integer", "-1"],
    [
      "day 1.5",
      ["inspect", "building:forge", "--day", "1.5"],
      "day",
      "a non-negative integer",
      "1.5",
    ],
  ];
  const jsonAlways = new Set(["an unknown flag"]);

  test.each(bads)("%s exits 2 under --json", (_n, argv, path, exp, found) => {
    expect(run([...argv, "--json"])).toEqual({
      code: 2,
      stdout: env(path, exp, found),
      stderr: "",
    });
  });

  test.each(bads)("%s exits 2 without --json", (name, argv, path, exp, found) => {
    expect(run(argv)).toEqual(
      jsonAlways.has(name)
        ? { code: 2, stdout: env(path, exp, found), stderr: "" }
        : { code: 2, stdout: "", stderr: err(path, exp, found) },
    );
  });
});

describe("engine scene bad input", () => {
  const scenes: [string[], string, string, string | null][] = [
    [["scene", "--level", "0"], "level", `an integer from 1 to ${MAX}`, "0"],
    [["scene", "--light", "dusk"], "light", "day | night", "dusk"],
    [["scene", "--quality", "ultra"], "quality", "rich | standard | lite", "ultra"],
    [["scene", "--day", "-1"], "day", "a non-negative integer", "-1"],
    [["scene", "extra"], "argument", "no argument after scene", "extra"],
    [
      ["scene", "--nosuch"],
      "flag",
      "--json | --level | --light | --quality | --day | --band",
      "--nosuch",
    ],
  ];
  test.each(scenes)("%j exits 2", (argv, path, exp, found) => {
    const asJson = path === "flag";
    expect(run([...argv, "--json"])).toEqual({
      code: 2,
      stdout: env(path, exp, found),
      stderr: "",
    });
    expect(run(argv)).toEqual(
      asJson
        ? { code: 2, stdout: env(path, exp, found), stderr: "" }
        : { code: 2, stdout: "", stderr: err(path, exp, found) },
    );
  });
});

describe("configOf", () => {
  test("a waterfall reads the water table, a content-less kind reads null", () => {
    expect(configOf({ kind: "water", configId: "water.waterfall" } as never, 12)).toBe(
      content.waterConfig(),
    );
    expect(configOf({ kind: "prop", configId: "x" } as never, 12)).toBeNull();
  });
});
