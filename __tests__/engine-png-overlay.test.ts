/** @jest-environment node */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { rawColors } from "@/constants/rawColors";
import * as content from "@/content/village/generated/index.node";
import { maskOf } from "@/content/village/generated/masks";
import { staticOrder } from "@/content/village/generated/order";
import { roadsAt } from "@/content/village/generated/roads";
import { project } from "@/src/engine/core/projection";
import type { CostSum } from "@/src/engine/scene/budget";
import { composeScene } from "@/src/engine/scene/compose";
import { KIND_COSTS, LIT_WINDOWS_COST, SLOT_PART_COSTS } from "@/src/engine/scene/costs";
import { standingAt } from "@/src/engine/scene/ground";
import { LAYERS } from "@/src/engine/scene/kinds";
import type { Entity, Scene, SceneInput } from "@/src/engine/scene/types";
import { cropTo } from "@/tools/engine/png/crop";
import { drawScene, type Raster } from "@/tools/engine/png/draw";
import { drawText, GLYPHS } from "@/tools/engine/png/font";
import { renderInstalled } from "@/tools/engine/png/index";
import { type Legend, overlay } from "@/tools/engine/png/overlay";
import { partRefs } from "@/tools/engine/png/resolve";
import { run } from "@/tools/engine/run";

// Bakes and decodes PNGs, which CI runs once the render libraries are installed.
jest.setTimeout(60_000);

type Rgba = [number, number, number, number];
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "engine-png-overlay-"));
const withRender = renderInstalled() ? test : test.skip;
const clear = (w: number, h: number): Raster => ({ w, h, data: new Uint8Array(w * h * 4) });
const px = (r: Raster, x: number, y: number): Rgba => {
  const i = (y * r.w + x) * 4;
  return [r.data[i] ?? -1, r.data[i + 1] ?? -1, r.data[i + 2] ?? -1, r.data[i + 3] ?? -1];
};
const hex = (h: string): Rgba => [
  Number.parseInt(h.slice(1, 3), 16),
  Number.parseInt(h.slice(3, 5), 16),
  Number.parseInt(h.slice(5, 7), 16),
  255,
];
const lit = (r: Raster) =>
  Array.from({ length: r.w * r.h }, (_, i) => i).filter((i) => (r.data[i * 4 + 3] ?? 0) > 0);

// ---- font ----
describe("the 5x7 pixel font", () => {
  test("every glyph is 7 rows of 5 characters of # and ., digits 0-9 are all there and distinct", () => {
    const digits = "0123456789".split("");
    for (const [ch, rows] of Object.entries(GLYPHS)) {
      expect([ch, rows.length, rows.every((r) => /^[#.]{5}$/.test(r))]).toEqual([ch, 7, true]);
    }
    expect(digits.filter((d) => GLYPHS[d] === undefined)).toEqual([]);
    expect(new Set(digits.map((d) => (GLYPHS[d] ?? []).join("/"))).size).toBe(10);
  });

  test("drawText lights exactly the # cells of the glyph at (x + col, y + row)", () => {
    const r = clear(12, 12);
    drawText(r, 3, 2, "1", "white");
    const want = (GLYPHS["1"] ?? []).flatMap((row, y) =>
      [...row].flatMap((c, x) => (c === "#" ? [(2 + y) * 12 + 3 + x] : [])),
    );
    expect(lit(r)).toEqual(want);
    expect(want.length).toBeGreaterThan(0);
    const first = lit(r)[0] ?? 0;
    expect(px(r, first % 12, Math.floor(first / 12))).toEqual(hex(rawColors.white));
  });

  test("a second character starts 6 px right of the first (5 wide and a 1 px gap)", () => {
    const two = clear(20, 9);
    drawText(two, 1, 1, "10", "white");
    const zero = clear(20, 9);
    drawText(zero, 7, 1, "0", "white");
    const one = clear(20, 9);
    drawText(one, 1, 1, "1", "white");
    expect(lit(two)).toEqual([...new Set([...lit(one), ...lit(zero)])].sort((a, b) => a - b));
  });
});

// ---- scale in drawScene ----
const BLUE: Rgba = [0, 0, 255, 255];
const synth = (
  id: string,
  kind: string,
  layer: string,
  x: number,
  y: number,
  w: number,
  h: number,
  corner: [number, number] = [0, 0],
) =>
  ({
    id,
    kind,
    layer,
    configId: id,
    footprint: { corner, size: [1, 1] },
    slot: [],
    traits: {},
    blocks: [],
    rankRule: "none",
    pose: { x, y, w, h },
  }) as unknown as Entity;
const sceneOf = (by: Partial<Record<(typeof LAYERS)[number], Entity[]>>, bounds: Scene["bounds"]) =>
  ({
    layers: Object.fromEntries(LAYERS.map((l) => [l, by[l] ?? []])),
    occupancy: { origin: [0, 0], size: [0, 0], data: new Uint8Array(0) },
    bounds,
  }) as unknown as Scene;
const BOX = { x: 0, y: 0, w: 20, h: 20 };

describe("drawScene scale", () => {
  test("scale 2 doubles the canvas and lands the art at the scaled pose", () => {
    const e = synth("a", "building", "objects", 2, 2, 4, 4);
    const img: Raster = {
      w: 10,
      h: 10,
      data: Uint8Array.from({ length: 400 }, (_, i) => BLUE[i % 4] ?? 0),
    };
    const r = drawScene(
      { light: "day", ground: [], scene: sceneOf({ objects: [e] }, BOX), scale: 2 },
      () => img,
    );
    expect([r.w, r.h]).toEqual([40, 40]);
    expect([px(r, 5, 5), px(r, 3, 3), px(r, 12, 12)]).toEqual([BLUE, [0, 0, 0, 0], [0, 0, 0, 0]]);
  });

  test("the canvas is ceil(bounds * scale)", () => {
    const scene = sceneOf({}, { x: 0, y: 0, w: 10.2, h: 5 });
    const r = drawScene({ light: "day", ground: [], scene, scale: 2.625 }, () => null);
    expect([r.w, r.h]).toEqual([Math.ceil(10.2 * 2.625), Math.ceil(5 * 2.625)]);
  });
});

// ---- overlay() ----
const two = () => [
  synth("building:a", "building", "objects", 10, 10, 40, 40, [2, 2]),
  synth("building:b", "building", "objects", 60, 10, 30, 30, [5, 2]),
];
const synthScene = () =>
  sceneOf(
    {
      ground: [synth("ground:g", "ground", "ground", 0, 0, 100, 100)],
      objects: two(),
    },
    { x: -60, y: 0, w: 160, h: 100 },
  );
const drawn = (names: Parameters<typeof overlay>[2], scene = synthScene(), scale = 1) => {
  const r = clear(Math.ceil(scene.bounds.w * scale), Math.ceil(scene.bounds.h * scale));
  const legend = overlay(r, scene, names, { scale });
  return { r, legend };
};
const ONE: CostSum = {
  hostViews: 1,
  animatedHosts: 0,
  fabricProps: 0,
  svgs: 0,
  images: 0,
  paths: 0,
  groups: 0,
};

describe("overlay", () => {
  test("the legend numbers entities in LAYERS then array order, skips world and ground, with rank and cost", () => {
    const scene = sceneOf(
      {
        ground: [
          synth("ground:g", "ground", "ground", 0, 0, 5, 5),
          synth("world:w", "world", "ground", 0, 0, 5, 5),
        ],
        objects: two(),
      },
      BOX,
    );
    const legend: Legend = drawn(["ids"], scene).legend;
    expect(legend).toEqual({
      "1": { id: "building:a", layer: "objects", rank: 0, cost: ONE },
      "2": { id: "building:b", layer: "objects", rank: 1, cost: ONE },
    });
  });

  test("ids draws inside the pose box of each entity", () => {
    const { r } = drawn(["ids"]);
    const inBox = (e: Entity) =>
      lit(r).filter((i) => {
        const [x, y] = [i % r.w, Math.floor(i / r.w)];
        const { pose } = e;
        return x >= pose.x + 60 && x < pose.x + 60 + pose.w && y >= pose.y && y < pose.y + pose.h;
      }).length;
    expect(two().map((e) => inBox(e) > 0)).toEqual([true, true]);
    expect(inBox(two()[0] as Entity)).toBe(
      lit(drawn(["ids"], sceneOf({ objects: [two()[0] as Entity] }, synthScene().bounds)).r).length,
    );
  });

  test("footprints draws on the projected diamond outline", () => {
    const { r } = drawn(["footprints"]);
    // top-left edge of the cell [2,2]: from its top vertex to the vertex of [2,3]; px = map dp - bounds origin
    const [ax, ay] = project([2, 2]);
    const [bx, by] = project([2, 3]);
    const mid = [(ax + bx) / 2 + 60, (ay + by) / 2];
    const near = [-1, 0, 1].flatMap((dy) =>
      [-1, 0, 1].map((dx) => px(r, Math.floor(mid[0] ?? 0) + dx, Math.floor(mid[1] ?? 0) + dy)),
    );
    expect(near.some((p) => p[3] > 0)).toBe(true);
    // and nothing in the middle of the cell
    const [cx, cy] = project([2.5, 2.5]);
    expect(px(r, Math.floor(cx + 60), Math.floor(cy))).toEqual([0, 0, 0, 0]);
  });

  test("grid labels a negative cell with its minus sign, and draws no labels under scale 1", () => {
    const { r } = drawn(["grid"]);
    const minus = (GLYPHS["-"] ?? []).flatMap((row, y) =>
      [...row].flatMap((c, x) => (c === "#" ? [[x, y] as const] : [])),
    );
    // a lit minus (white, alpha 255) sits at some offset whose whole 5x7 bar is white
    const white = (x: number, y: number) => px(r, x, y).join() === "255,255,255,255";
    const found = lit(r).some((i) => {
      const [x, y] = [(i % r.w) - 0, Math.floor(i / r.w) - 3];
      return minus.every(([dx, dy]) => white(x + dx, y + dy));
    });
    expect(found).toBe(true);
    const { r: small } = drawn(["grid"], synthScene(), 0.5);
    const solid = lit(small).filter((i) => small.data[i * 4 + 3] === 255);
    expect(solid).toEqual([]);
  });

  test("grid draws pixels outside every entity box", () => {
    const { r } = drawn(["grid"]);
    const outside = lit(r).filter((i) => {
      const [x, y] = [i % r.w, Math.floor(i / r.w)];
      return !two().some(
        (e) =>
          x >= e.pose.x + 60 &&
          x < e.pose.x + 60 + e.pose.w &&
          y >= e.pose.y &&
          y < e.pose.y + e.pose.h,
      );
    });
    expect(outside.length).toBeGreaterThan(0);
  });

  test.each(["ids", "footprints", "ranks", "grid", "budget"] as const)(
    "%s alone changes the raster",
    (name) => {
      expect(lit(drawn([name]).r).length).toBeGreaterThan(0);
    },
  );

  test("the order of names does not matter", () => {
    const [a, b] = [drawn(["ids", "grid", "budget"]), drawn(["budget", "ids", "grid"])];
    expect([Buffer.from(a.r.data).equals(Buffer.from(b.r.data)), a.legend]).toEqual([
      true,
      b.legend,
    ]);
  });

  test("the legend of building:forge at level 6 carries the cost summed from the cost tables", () => {
    const scene = forgeScene(6);
    const forge = all(scene).find((e) => e.id === "building:forge");
    assert(forge);
    const want = costOf(forge);
    const legend = overlay(
      clear(Math.ceil(scene.bounds.w), Math.ceil(scene.bounds.h)),
      scene,
      ["ids"],
      { scale: 1 },
    );
    const entry = Object.values(legend).find((l) => l.id === "building:forge");
    expect(entry).toEqual({
      id: "building:forge",
      layer: "objects",
      rank: scene.layers.objects.indexOf(forge),
      cost: want,
    });
    // costOf sums every slot part, painted or not: images are not views
    expect(want.hostViews).toBe(1);
    expect(want.images).toBe(3);
  });
});

// ---- the scene helpers for the real village ----
const all = (scene: Scene): Entity[] => Object.values(scene.layers).flat();
const costOf = (e: Entity): CostSum => {
  const rows = [KIND_COSTS[e.kind], ...e.slot.map((s) => SLOT_PART_COSTS[s.part])];
  if (e.traits.lights) rows.push(LIT_WINDOWS_COST);
  return {
    hostViews: rows.reduce((n, c) => n + c.hostViews, 0),
    animatedHosts: rows.reduce((n, c) => n + c.animatedHosts, 0),
    fabricProps: rows.reduce((n, c) => n + c.fabricProps, 0),
    svgs: rows.reduce((n, c) => n + c.svgs.length, 0),
    images: rows.reduce((n, c) => n + c.images, 0),
    paths: rows.reduce((n, c) => n + c.paths, 0),
    groups: rows.reduce((n, c) => n + c.groups, 0),
  };
};
const inputFor = (
  level: number,
  buildings: Record<string, number>,
  mode: SceneInput["mode"],
  light: "day" | "night" = "night",
): SceneInput => ({
  village: {
    schemaVersion: 1,
    villageLevel: level,
    buildings: buildings as never,
    crest: null,
    vocation: null,
    seed: 1,
    earned: [],
    residents: [],
  },
  drawn: buildings as never,
  growth: null,
  light,
  band: light,
  season: null,
  event: null,
  biome: "default",
  layers: { paintedGround: true, paintedForest: true, paintedDecor: true },
  mode,
  quality: "standard",
  day: 1,
  partyGathering: false,
});
const mapScene = (level: number) =>
  composeScene(
    inputFor(level, Object.fromEntries(standingAt(content, level).map((id) => [id, level])), "map"),
    content,
    { roads: roadsAt, masks: maskOf, order: staticOrder() },
  );
const forgeScene = (level: number) => mapScene(level);
/** The grand forge alone: the rank of its ladder entry for `grand`. */
const grandRank = () => {
  const entry = content.buildingOf("forge").ladder.find((l) => l.stage === "grand");
  assert(entry);
  return entry.from.rank;
};
const singleScene = () =>
  composeScene(inputFor(6, { forge: grandRank() }, { single: "forge" as never }), content);
const ceilBox = (e: Entity, light: "day" | "night") => {
  const boxes = [e.pose, ...partRefs(e, light, content).map((p) => p.box)];
  const x0 = Math.min(...boxes.map((b) => b.x));
  const y0 = Math.min(...boxes.map((b) => b.y));
  const x1 = Math.max(...boxes.map((b) => b.x + b.w));
  const y1 = Math.max(...boxes.map((b) => b.y + b.h));
  return { w: x1 - x0, h: y1 - y0 };
};
const dims = (file: string) => {
  const b = fs.readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};

// ---- CLI ----
describe("engine png --building --scale --crop --overlay", () => {
  const call = (extra: string[], out = path.join(tmp(), "x.png")) => {
    const r = run(["png", "--light", "night", "--out", out, ...extra, "--json"], {});
    return { code: r.code, errors: r.code === 2 ? JSON.parse(r.stdout).errors : null, out, r };
  };
  const errorOf = (extra: string[]) => {
    const { code, errors } = call(extra);
    return {
      code,
      error: errors?.[0]
        ? {
            path: errors[0].path,
            found: errors[0].found,
            expectedIsString: typeof errors[0].expected === "string",
          }
        : null,
    };
  };
  const rejected = (p: string, found: string | null) => ({
    code: 2,
    error: { path: p, found, expectedIsString: true },
  });

  test("--building without --stage, --stage without --building, an unknown building, a stage off its ladder", () => {
    const [id, other] = content.buildingIds
      .map((i) => [i, content.buildingOf(i)] as const)
      .flatMap(([i, b]) => {
        const stages = (b.ladder as { stage: string }[]).map((l) => l.stage);
        const missing = ["rough", "solid", "grand", "legendary", "mythic"].find(
          (s) => !stages.includes(s),
        );
        return missing ? [[i, missing]] : [];
      })[0] ?? ["", ""];
    const cases = [
      errorOf(["--building", "forge"]),
      errorOf(["--stage", "grand"]),
      errorOf(["--building", "nope", "--stage", "grand"]),
      errorOf(["--building", id ?? "", "--stage", other ?? ""]),
    ];
    expect(cases).toEqual([
      rejected("stage", null),
      rejected("building", null),
      rejected("building", "nope"),
      rejected("stage", other ?? ""),
    ]);
    expect(id).not.toBe("");
  });

  test("--level together with --building exits 2 on level", () => {
    expect(errorOf(["--building", "forge", "--stage", "grand", "--level", "6"])).toEqual(
      rejected("level", "6"),
    );
  });

  test("a bad --scale (0, negative, abc) exits 2 on scale", () => {
    expect(["0", "-1", "abc"].map((s) => errorOf(["--level", "6", "--scale", s]))).toEqual([
      rejected("scale", "0"),
      rejected("scale", "-1"),
      rejected("scale", "abc"),
    ]);
  });

  test("an unknown --crop entity exits 2 on crop, found is the id", () => {
    expect(errorOf(["--level", "6", "--crop", "building:nope"])).toEqual(
      rejected("crop", "building:nope"),
    );
  });

  test("an unknown --overlay name exits 2 on overlay, found is the bad name", () => {
    expect([
      errorOf(["--level", "6", "--overlay", "ids,bogus"]),
      errorOf(["--level", "6", "--overlay", "grid,ids,Budget"]),
    ]).toEqual([rejected("overlay", "bogus"), rejected("overlay", "Budget")]);
  });

  withRender(
    "--building crops the PNG to the union of the pose and its slot parts, far under the level-6 map",
    () => {
      const scene = singleScene();
      const forge = scene.layers.objects.find((e) => e.id === "building:forge");
      assert(forge);
      const want = ceilBox(forge, "night");
      const { code, out } = call(["--building", "forge", "--stage", "grand"]);
      expect(code).toBe(0);
      expect(dims(out)).toEqual({ w: Math.ceil(want.w), h: Math.ceil(want.h) });
      const map = mapScene(6).bounds;
      expect(dims(out).w * dims(out).h).toBeLessThan(map.w * map.h);
    },
    120_000,
  );

  withRender(
    "--scale multiplies the cropped size, ceil(w * k)",
    () => {
      const forge = singleScene().layers.objects.find((e) => e.id === "building:forge");
      assert(forge);
      const want = ceilBox(forge, "night");
      const { code, out } = call(["--building", "forge", "--stage", "grand", "--scale", "2.625"]);
      expect(code).toBe(0);
      expect(dims(out)).toEqual({ w: Math.ceil(want.w * 2.625), h: Math.ceil(want.h * 2.625) });
    },
    120_000,
  );

  withRender(
    "--crop <entityId> sizes the PNG to that entity's pose and slot parts",
    () => {
      const scene = mapScene(6);
      const forge = scene.layers.objects.find((e) => e.id === "building:forge");
      assert(forge);
      const want = ceilBox(forge, "night");
      const { code, out } = call(["--level", "6", "--crop", "building:forge"]);
      expect(code).toBe(0);
      expect(dims(out)).toEqual({ w: Math.ceil(want.w), h: Math.ceil(want.h) });
    },
    120_000,
  );

  withRender(
    "--overlay writes <out>.json keyed by legend number with forge's cost, and the PNG differs from the plain one",
    () => {
      const plain = call(["--building", "forge", "--stage", "grand"]);
      const dir = tmp();
      const out = path.join(dir, "o.png");
      const a = call(
        [
          "--building",
          "forge",
          "--stage",
          "grand",
          "--overlay",
          "ids,footprints,ranks,grid,budget",
        ],
        out,
      );
      expect([plain.code, a.code]).toEqual([0, 0]);
      expect(fs.existsSync(`${plain.out}.json`)).toBe(false);
      const legend: Legend = JSON.parse(fs.readFileSync(`${out}.json`, "utf8"));
      const scene = singleScene();
      const ents = LAYERS.flatMap((l) => scene.layers[l].map((e, rank) => ({ e, l, rank }))).filter(
        ({ e }) => e.kind !== "world" && e.kind !== "ground",
      );
      expect(Object.keys(legend)).toEqual(ents.map((_, i) => String(i + 1)));
      expect(Object.values(legend).map(({ id, layer, rank }) => ({ id, layer, rank }))).toEqual(
        ents.map(({ e, l, rank }) => ({ id: e.id, layer: l, rank })),
      );
      const forge = ents.find(({ e }) => e.id === "building:forge");
      assert(forge);
      expect(Object.values(legend).find((l) => l.id === "building:forge")?.cost).toEqual(
        costOf(forge.e),
      );
      expect(fs.readFileSync(out).equals(fs.readFileSync(plain.out))).toBe(false);
    },
    120_000,
  );

  withRender(
    "two overlay runs give identical PNG and JSON bytes",
    () => {
      const args = ["--building", "forge", "--stage", "grand", "--overlay", "ids,grid"];
      const [a, b] = [path.join(tmp(), "a.png"), path.join(tmp(), "b.png")];
      expect([call(args, a).code, call(args, b).code]).toEqual([0, 0]);
      expect(fs.readFileSync(a).equals(fs.readFileSync(b))).toBe(true);
      expect(fs.readFileSync(`${a}.json`).equals(fs.readFileSync(`${b}.json`))).toBe(true);
    },
    120_000,
  );
});

// ---- audit round 1 ----
const outline = (r: Raster, x: number, y: number, text: string, colour: string) => {
  for (const [dx, dy] of [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => [i, j] as const))) {
    if (dx || dy) drawText(r, x + dx, y + dy, text, "black");
  }
  drawText(r, x, y, text, colour);
};
const same = (a: Raster, b: Raster) => Buffer.from(a.data).equals(Buffer.from(b.data));

describe("overlay labels, value by value", () => {
  const scene = () => sceneOf({ objects: two() }, { x: 0, y: 0, w: 160, h: 100 });
  const [a, b] = two() as [Entity, Entity];
  const render = (name: Parameters<typeof overlay>[2][number]) => {
    const r = clear(160, 100);
    overlay(r, scene(), [name], { scale: 1 });
    return r;
  };

  test("ids: the legend number, white on a black outline, centred in each pose", () => {
    const want = clear(160, 100);
    for (const [e, n] of [
      [a, "1"],
      [b, "2"],
    ] as const) {
      outline(
        want,
        Math.round(e.pose.x + e.pose.w / 2 - 2.5),
        Math.round(e.pose.y + e.pose.h / 2 - 3),
        n,
        "white",
      );
    }
    expect(same(render("ids"), want)).toBe(true);
  });

  test("ranks: the rank in the layer array, gold300, at the pose top-left plus 2", () => {
    const want = clear(160, 100);
    for (const [e, n] of [
      [a, "0"],
      [b, "1"],
    ] as const)
      outline(want, e.pose.x + 2, e.pose.y + 2, n, "gold300");
    expect(same(render("ranks"), want)).toBe(true);
  });

  test("budget: hostViews, gold100, at the pose bottom-left (y + h - 9)", () => {
    const want = clear(160, 100);
    for (const e of [a, b])
      outline(want, e.pose.x + 2, e.pose.y + e.pose.h - 9, String(ONE.hostViews), "gold100");
    expect(same(render("budget"), want)).toBe(true);
  });

  test("grid lights the midpoint of a projected cell edge", () => {
    const { r } = drawn(["grid"]);
    const [ax, ay] = project([0, 0]);
    const [bx, by] = project([1, 0]);
    const [mx, my] = [Math.floor((ax + bx) / 2 + 60), Math.floor((ay + by) / 2)];
    const near = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => px(r, mx + dx, my + dy)));
    expect(near.some((p) => p[3] > 0)).toBe(true);
  });
});

describe("drawScene scale 2 on ground and shadows", () => {
  test("tile fill, stroke and entity shadow land at the scaled positions, clear just outside", () => {
    const paint = {
      d: "M10,10L20,10L20,20L10,20Z",
      fill: "isoPre",
      opacity: 1,
      clip: false,
      stroke: { colour: "primary", width: 2 },
    };
    const tile = {
      id: "t",
      rect: { x: 0, y: 0, w: 30, h: 30 },
      island: "M0,0L30,0L30,30L0,30Z",
      world: [],
      paints: [paint],
    };
    const e = synth("building:s", "building", "objects", 0, 0, 1, 1);
    e.traits = {
      shadow: [
        [
          [2, 24],
          [12, 24],
          [12, 28],
          [2, 28],
        ],
      ],
    } as unknown as Entity["traits"];
    const r = drawScene(
      {
        light: "day",
        ground: [tile] as never,
        scene: sceneOf({ objects: [e] }, { x: 0, y: 0, w: 30, h: 30 }),
        scale: 2,
      },
      () => null,
    );
    const SHADOW: Rgba = [46, 53, 82, 102];
    const near = (got: Rgba, want: Rgba) => got.every((v, i) => Math.abs(v - (want[i] ?? 0)) <= 1);
    expect([
      px(r, 30, 30), // tile interior (map 15,15)
      px(r, 20, 30), // on the stroke at map x=10
      px(r, 21, 30), // 4 px stroke: still stroke half a map dp inside
      px(r, 16, 30), // outside the stroke
      px(r, 14, 50), // shadow interior (map 7,25)
      px(r, 14, 44), // just above the shadow
      px(r, 30, 50), // right of the shadow, below the tile
    ]).toEqual([
      hex(rawColors.isoPre),
      hex(rawColors.primary),
      hex(rawColors.primary),
      [0, 0, 0, 0],
      expect.anything(),
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ]);
    expect(near(px(r, 14, 50), SHADOW)).toBe(true);
  });
});

describe("cropTo", () => {
  test("the crop bounds are the min over the pose and every slot-part box", () => {
    const scene = mapScene(6);
    const forge = scene.layers.objects.find((e) => e.id === "building:forge");
    assert(forge);
    const cut = cropTo(scene, "building:forge", "night", content);
    assert(cut);
    const boxes = [forge.pose, ...partRefs(forge, "night", content).map((p) => p.box)];
    expect([cut.bounds.x, cut.bounds.y]).toEqual([
      Math.min(...boxes.map((x) => x.x)),
      Math.min(...boxes.map((x) => x.y)),
    ]);
  });
});

describe("png flags given no value, and --crop with --building", () => {
  const FLAGS = ["level", "light", "t", "out", "building", "stage", "scale", "crop", "overlay"];
  const argvWithout = (flag: string, out: string) => {
    const building = flag === "building" || flag === "stage";
    const base: [string, string][] = [
      ...(building
        ? [
            ["--building", "forge"],
            ["--stage", "grand"],
          ]
        : [["--level", "6"]]),
      ["--light", "night"],
      ["--out", out],
    ] as [string, string][];
    return ["png", ...base.filter(([k]) => k !== `--${flag}`).flat()];
  };
  const result = (tail: string[], flag: string) => {
    const r = run([...argvWithout(flag, path.join(tmp(), "x.png")), `--${flag}`, ...tail], {});
    const e = r.code === 2 ? JSON.parse(r.stdout).errors?.[0] : null;
    return { code: r.code, path: e?.path ?? null, found: e?.found ?? null };
  };
  const want = FLAGS.map((f) => ({ code: 2, path: f, found: null }));

  test("a flag that is the last argument exits 2 on its own name, found null", () => {
    expect(FLAGS.map((f) => result([], f))).toEqual(want);
  });

  test("a flag followed by --json exits 2 on its own name, found --json", () => {
    expect(FLAGS.map((f) => result(["--json"], f))).toEqual(
      FLAGS.map((f) => ({ code: 2, path: f, found: "--json" })),
    );
  });

  test("a flag followed by another flag exits 2 on its own name, found that flag", () => {
    expect(FLAGS.map((f) => result(["--t", "5"], f).found)).toEqual(FLAGS.map(() => "--t"));
    expect(FLAGS.map((f) => result(["--t", "5"], f).path)).toEqual(FLAGS);
  });

  test("--crop together with --building exits 2 on crop, found the crop value", () => {
    const r = run(
      [
        "png",
        "--building",
        "forge",
        "--stage",
        "grand",
        "--light",
        "night",
        "--out",
        path.join(tmp(), "x.png"),
        "--crop",
        "building:forge",
        "--json",
      ],
      {},
    );
    expect([r.code, JSON.parse(r.stdout).errors?.[0]]).toEqual([
      2,
      expect.objectContaining({ path: "crop", found: "building:forge" }),
    ]);
  });
});

describe("overlay files and crop legends", () => {
  const go = (extra: string[], out: string) =>
    run(["png", "--light", "night", "--out", out, ...extra, "--json"], {}).code;

  withRender(
    "a run without --overlay removes the <out>.json an earlier run left",
    () => {
      const out = path.join(tmp(), "o.png");
      expect(go(["--building", "forge", "--stage", "grand", "--overlay", "ids"], out)).toBe(0);
      expect(fs.existsSync(`${out}.json`)).toBe(true);
      expect(go(["--building", "forge", "--stage", "grand"], out)).toBe(0);
      expect(fs.existsSync(`${out}.json`)).toBe(false);
    },
    120_000,
  );

  withRender(
    "with --crop the legend holds only entities whose pose meets the crop bounds",
    () => {
      const scene = mapScene(6);
      const cut = cropTo(scene, "building:forge", "night", content);
      assert(cut);
      const b = cut.bounds;
      const meets = (e: Entity) =>
        e.pose.x < b.x + b.w &&
        e.pose.x + e.pose.w > b.x &&
        e.pose.y < b.y + b.h &&
        e.pose.y + e.pose.h > b.y;
      const want = LAYERS.flatMap((l) => scene.layers[l])
        .filter((e) => e.kind !== "world" && e.kind !== "ground" && meets(e))
        .map((e) => e.id);
      const out = path.join(tmp(), "c.png");
      expect(go(["--level", "6", "--crop", "building:forge", "--overlay", "ids"], out)).toBe(0);
      const legend: Legend = JSON.parse(fs.readFileSync(`${out}.json`, "utf8"));
      expect(Object.values(legend).map((l) => l.id)).toEqual(want);
    },
    120_000,
  );
});
