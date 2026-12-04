/** @jest-environment node */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { rawColors } from "@/constants/rawColors";
import * as content from "@/content/village/generated/index.node";
import { FIGURE_SHADOW } from "@/src/engine/scene/art";
import { composeScene } from "@/src/engine/scene/compose";
import { LAYERS } from "@/src/engine/scene/kinds";
import { withBoxes } from "@/src/engine/scene/slots";
import type { Entity, Scene } from "@/src/engine/scene/types";
import {
  drawScene,
  type PartImage,
  type PngInput,
  type Raster,
  type SheetInfo,
} from "@/tools/engine/png/draw";
import { png, renderInstalled } from "@/tools/engine/png/index";
import { bodySheet, partRefs } from "@/tools/engine/png/resolve";
import { villageInput } from "@/tools/engine/scene-cmd";

// Bakes and decodes PNGs, which CI runs once the render libraries are installed.
jest.setTimeout(60_000);

type Rgba = [number, number, number, number];
type Layer = (typeof LAYERS)[number];
const FIX = path.join(__dirname, "fixtures/engine/png");
const withRender = renderInstalled() ? test : test.skip;

const solid = (w: number, h: number, c: Rgba): Raster => ({
  w,
  h,
  data: Uint8Array.from({ length: w * h * 4 }, (_, i) => c[i % 4] ?? 0),
});
const px = (r: Raster, x: number, y: number): Rgba => {
  const i = (y * r.w + x) * 4;
  return [r.data[i] ?? -1, r.data[i + 1] ?? -1, r.data[i + 2] ?? -1, r.data[i + 3] ?? -1];
};
const near = (got: Rgba, want: Rgba, tol = 1) =>
  got.map((v, i) => Math.abs(v - (want[i] ?? 0)) <= tol);
const YES = [true, true, true, true];
const RED: Rgba = [255, 0, 0, 255];
const BLUE: Rgba = [0, 0, 255, 255];
const GREEN: Rgba = [0, 255, 0, 255];

/** A rawColors entry (`#RRGGBB` or `rgba()`) as its colour and alpha. */
function token(raw: string): { c: [number, number, number]; a: number } {
  if (raw.startsWith("#")) {
    return {
      c: [1, 3, 5].map((i) => Number.parseInt(raw.slice(i, i + 2), 16)) as [number, number, number],
      a: 1,
    };
  }
  const [r = 0, g = 0, b = 0, a = 1] = Array.from(raw.matchAll(/[\d.]+/g), (m) => Number(m[0]));
  return { c: [r, g, b], a };
}
/** Source-over of a token (at an extra alpha factor) on an opaque pixel. */
const over = (raw: string, bg: Rgba, k = 1): Rgba => {
  const { c, a } = token(raw);
  const al = a * k;
  return [0, 1, 2].map((i) => (c[i] ?? 0) * al + (bg[i] ?? 0) * (1 - al)).concat(255) as Rgba;
};

const ent = (
  id: string,
  layer: Layer,
  pose: [number, number, number, number],
  extra: Partial<Entity> = {},
): Entity =>
  ({
    id,
    layer,
    kind: "decor",
    configId: id,
    slot: [{ part: "body", visual: id }],
    traits: {},
    pose: { x: pose[0], y: pose[1], w: pose[2], h: pose[3] },
    ...extra,
  }) as unknown as Entity;
const sceneOf = (by: Partial<Record<Layer, Entity[]>>, size = 20): Scene =>
  ({
    layers: Object.fromEntries(LAYERS.map((l) => [l, by[l] ?? []])),
    occupancy: { origin: [0, 0], size: [0, 0], data: new Uint8Array(0) },
    bounds: { x: 0, y: 0, w: size, h: size },
  }) as unknown as Scene;
type Opts = { t?: number; parts?: Record<string, PartImage[]> };
const draw = (
  by: Partial<Record<Layer, Entity[]>>,
  rasters: Record<string, Raster | null>,
  o: Opts = {},
) => {
  const input: PngInput = {
    light: "day",
    ground: [],
    scene: sceneOf(by),
    ...(o.t === undefined ? {} : { t: o.t }),
  };
  return drawScene(
    input,
    (e) => rasters[e.id] ?? null,
    (e) => o.parts?.[e.id] ?? [],
  );
};
// a red ground over the whole canvas, so every layer above it blends on a known opaque pixel
const floor = ent("floor", "ground", [0, 0, 20, 20]);
const RED_FLOOR = { floor: solid(1, 1, RED) };
const shadowed = (id: string, poly: [number, number][]) =>
  ent(id, "objects", [0, 0, 1, 1], { traits: { shadow: [poly] } } as Partial<Entity>);
const SQ = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

describe("drawScene, shadows", () => {
  test("a traits.shadow polygon darkens a pixel under it: isoOmbrePeinte over the ground, exact within 1", () => {
    const r = draw(
      { ground: [floor], objects: [shadowed("s", SQ(4, 4, 12, 12))] },
      { ...RED_FLOOR, s: null },
    );
    expect(near(px(r, 8, 8), over(rawColors.isoOmbrePeinte, RED))).toEqual(YES);
    expect(px(r, 15, 15)).toEqual(RED);
    expect(px(r, 8, 8)[0]).toBeLessThan(px(r, 15, 15)[0]);
  });

  test("two entities whose shadows overlap give single alpha in the overlap, not double", () => {
    const r = draw(
      { objects: [shadowed("a", SQ(2, 2, 12, 12)), shadowed("b", SQ(8, 8, 18, 18))] },
      { a: null, b: null },
    );
    const alpha = Math.round(token(rawColors.isoOmbrePeinte).a * 255);
    expect([px(r, 4, 4)[3], px(r, 10, 10)[3], px(r, 16, 16)[3]]).toEqual([alpha, alpha, alpha]);
  });

  test("two overlapping shadow polygons of opposite winding still give single alpha across their union, no hole", () => {
    const cw = SQ(2, 2, 12, 12);
    const ccw = [...SQ(8, 8, 18, 18)].reverse();
    const r = draw({ objects: [shadowed("a", cw), shadowed("b", ccw)] }, { a: null, b: null });
    const alpha = Math.round(token(rawColors.isoOmbrePeinte).a * 255);
    expect([px(r, 4, 4)[3], px(r, 10, 10)[3], px(r, 16, 16)[3], px(r, 1, 1)[3]]).toEqual([
      alpha,
      alpha,
      alpha,
      0,
    ]);
  });

  test("the shadow layer draws after ground and before paintedForest and objects", () => {
    const tree = ent("tree", "paintedForest", [0, 0, 20, 20]);
    const r = draw(
      {
        ground: [floor],
        paintedForest: [tree],
        objects: [shadowed("s", SQ(0, 0, 20, 20)), ent("body", "objects", [10, 10, 6, 6])],
      },
      { ...RED_FLOOR, tree: solid(1, 1, BLUE), s: null, body: solid(1, 1, GREEN) },
    );
    // the forest covers the shadow; the object above both stays its own colour
    expect([px(r, 2, 2), px(r, 12, 12)]).toEqual([BLUE, GREEN]);
    const bare = draw(
      { ground: [floor], objects: [shadowed("s", SQ(0, 0, 20, 20))] },
      { ...RED_FLOOR, s: null },
    );
    expect(near(px(bare, 2, 2), over(rawColors.isoOmbrePeinte, RED))).toEqual(YES);
  });

  test("a cloud shadow is an ellipse inscribed in its pose at isoOmbreNuage 0.13, nothing at its corner", () => {
    const cloud = ent("cloud", "cloudShadows", [0, 0, 20, 10], {
      kind: "cloudShadow",
      slot: [],
    } as Partial<Entity>);
    const r = draw({ ground: [floor], cloudShadows: [cloud] }, { ...RED_FLOOR, cloud: null });
    expect(near(px(r, 10, 5), over(rawColors.isoOmbreNuage, RED, 0.13))).toEqual(YES);
    expect([px(r, 0, 0), px(r, 19, 9), px(r, 10, 15)]).toEqual([RED, RED, RED]);
  });
});

describe("drawScene, ambiance", () => {
  const veil = (token: "isoNuitVoile" | "isoJourVoile") =>
    ent("veil", "ambiance", [0, 0, 20, 20], {
      kind: "ambiance",
      configId: "veil",
      slot: [{ part: "body", visual: token }],
    } as Partial<Entity>);
  test("the veil tints every pixel of its pose: its token source-over, exact within 1", () => {
    for (const t of ["isoNuitVoile", "isoJourVoile"] as const) {
      const r = draw({ ground: [floor], ambiance: [veil(t)] }, { ...RED_FLOOR, veil: null });
      expect([
        near(px(r, 0, 0), over(rawColors[t], RED)),
        near(px(r, 19, 19), over(rawColors[t], RED)),
      ]).toEqual([YES, YES]);
    }
  });

  test("rays, with an empty slot, draw nothing (holds today and must keep holding)", () => {
    const rays = ent("rays", "ambiance", [0, 0, 20, 20], {
      kind: "ambiance",
      configId: "rays",
      slot: [],
    } as Partial<Entity>);
    const r = draw({ ground: [floor], ambiance: [rays] }, { ...RED_FLOOR, rays: null });
    expect([px(r, 0, 0), px(r, 10, 10)]).toEqual([RED, RED]);
  });
});

describe("drawScene, slot parts", () => {
  const body = ent("body", "objects", [0, 0, 12, 12]);
  const part = (c: Rgba, x: number, y: number, w: number, h: number): PartImage => ({
    raster: solid(1, 1, c),
    box: { x, y, w, h },
  });

  test("a slot part's pixels win over the body inside its box, the body shows outside", () => {
    const r = draw(
      { objects: [body] },
      { body: solid(1, 1, RED) },
      {
        parts: { body: [part(BLUE, 2, 2, 4, 4)] },
      },
    );
    expect([px(r, 3, 3), px(r, 5, 5), px(r, 7, 3), px(r, 1, 1)]).toEqual([BLUE, BLUE, RED, RED]);
  });

  test("parts draw in slot order: the later one wins the overlap", () => {
    const r = draw(
      { objects: [body] },
      { body: solid(1, 1, RED) },
      {
        parts: { body: [part(BLUE, 2, 2, 6, 6), part(GREEN, 5, 5, 6, 6)] },
      },
    );
    expect([px(r, 3, 3), px(r, 6, 6), px(r, 9, 9)]).toEqual([BLUE, GREEN, GREEN]);
  });

  test("a part before the body in slot order (under) draws beneath it: the body wins the overlap, the part shows outside", () => {
    const r = draw(
      { objects: [body] },
      { body: solid(1, 1, RED) },
      { parts: { body: [{ ...part(BLUE, 8, 8, 8, 8), under: true }, part(GREEN, 0, 0, 2, 2)] } },
    );
    // (10,10) is body over the under part; (14,14) only the part; (1,1) a part after the body is over it
    expect([px(r, 10, 10), px(r, 14, 14), px(r, 1, 1)]).toEqual([RED, BLUE, GREEN]);
  });

  test("a part's box is in map dp: bounds.x, bounds.y shift it like a pose", () => {
    const scene = { ...sceneOf({ objects: [body] }), bounds: { x: -10, y: -10, w: 20, h: 20 } };
    const r = drawScene(
      { light: "day", ground: [], scene },
      () => solid(1, 1, RED),
      () => [part(BLUE, -8, -8, 2, 2)],
    );
    expect(px(r, 2, 2)).toEqual(BLUE);
  });
});

describe("drawScene, sheets", () => {
  // 2x2 cells of 2x2 px, one colour per cell: frame f is the colour CELLS[f]
  const YELLOW: Rgba = [255, 255, 0, 255];
  const CELLS: Rgba[] = [RED, GREEN, BLUE, YELLOW];
  const sheetOf = (extra: Partial<SheetInfo> = {}): Raster => {
    const data = new Uint8Array(4 * 4 * 4);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        data.set(CELLS[Math.floor(y / 2) * 2 + Math.floor(x / 2)] ?? RED, (y * 4 + x) * 4);
      }
    }
    return {
      w: 4,
      h: 4,
      data,
      sheet: { columns: 2, rows: 2, frame: [2, 2], frames: 4, fps: 10, ...extra },
    };
  };
  const actor = ent("sheet", "objects", [0, 0, 4, 4]);
  const at = (t?: number, extra: Partial<SheetInfo> = {}) =>
    draw({ objects: [actor] }, { sheet: sheetOf(extra) }, t === undefined ? {} : { t });

  test("frame floor(t * fps / 1000) mod frames is drawn into the pose, cell (f mod columns, f / columns)", () => {
    // fps 10: 100 ms a frame; 1250 ms is frame 12, so cell 0 again... 12 mod 4 = 0
    expect([0, 99, 100, 250, 399, 400, 1250].map((t) => px(at(t), 1, 1))).toEqual([
      RED,
      RED,
      GREEN,
      BLUE,
      YELLOW,
      RED,
      RED,
    ]);
    // the whole pose shows the one cell
    expect([px(at(250), 0, 0), px(at(250), 3, 3)]).toEqual([BLUE, BLUE]);
  });

  test("a negative t reads a valid frame: t = -1 is the last frame, floored modulo", () => {
    expect([px(at(-1), 1, 1), px(at(-100), 1, 1), px(at(-101), 1, 1)]).toEqual([
      YELLOW,
      YELLOW,
      BLUE,
    ]);
  });

  test("t defaults to 0: no t is the same pixels as t = 0, which is frame 0", () => {
    expect(at().data).toEqual(at(0).data);
    expect([px(at(), 1, 1), px(at(), 3, 3)]).toEqual([RED, RED]);
  });

  test("a sheet with a rest frame draws that frame whatever t is", () => {
    expect([0, 100, 5000].map((t) => px(at(t, { rest: 3 }), 1, 1))).toEqual([
      YELLOW,
      YELLOW,
      YELLOW,
    ]);
  });

  test("a part that is a sheet draws its cell into the part's box", () => {
    const r = draw(
      { objects: [ent("b", "objects", [0, 0, 10, 10])] },
      { b: solid(1, 1, RED) },
      {
        t: 100,
        parts: { b: [{ raster: sheetOf(), box: { x: 4, y: 4, w: 4, h: 4 } }] },
      },
    );
    expect([px(r, 5, 5), px(r, 1, 1)]).toEqual([GREEN, RED]);
  });
});

describe("partRefs", () => {
  const grove = content.buildingOf("druid_grove");
  assert(grove);
  const hand = JSON.parse(
    fs.readFileSync(
      path.join(__dirname, "../content/village/buildings/druid_grove/hand.json"),
      "utf8",
    ),
  ) as { points: Record<string, [number, number]> };
  const entity = {
    id: "building:druid_grove",
    kind: "building",
    layer: "objects",
    configId: "druid_grove",
    slot: [
      { part: "body", visual: "grand" },
      { part: "front", visual: "elements/teaser_r6" },
      { part: "front", visual: "elements/gag_6" },
    ],
    pose: { x: -22, y: -218.781, w: 140, h: 182.5 },
    traits: {},
  } as unknown as Entity;
  const imgs = grove.images as unknown as Record<
    string,
    Record<"day" | "night", { key: string; w: number; h: number }>
  >;

  test("a building's non-body parts come in slot order with their keys; the gag is bottom-centred on its hand point at pose.w / body w", () => {
    for (const light of ["day", "night"] as const) {
      const refs = partRefs(
        { ...entity, slot: withBoxes(entity, grove, light) } as Entity,
        light,
        content,
      );
      expect(refs.map((r) => r.key)).toEqual([
        imgs["elements/teaser_r6"]?.[light].key,
        imgs["elements/gag_6"]?.[light].key,
      ]);
      const body = imgs.grand?.[light];
      const gag = imgs["elements/gag_6"]?.[light];
      const at = hand.points.gagSlot;
      assert(body && gag && at);
      const k = 140 / body.w;
      const box = refs[1]?.box;
      // the scene rounds every float to 1e-3
      const r3 = (n: number) => Math.round(n * 1e3) / 1e3;
      expect([box?.w, box?.h]).toEqual([r3(gag.w * k), r3(gag.h * k)]);
      expect([box?.x, box?.y]).toEqual([
        r3(-22 + at[0] * k - (gag.w * k) / 2),
        r3(-218.781 + at[1] * k - gag.h * k),
      ]);
    }
  });

  test("an effect candidate of kind sheet yields its sheet at the rest frame", () => {
    const withFx = {
      ...entity,
      traits: { effects: [{ use: "burst.reveal", kind: "sheet", family: "growth" }] },
    } as unknown as Entity;
    const sheet = content.effectSheetsConfig()["burst.reveal"];
    const ref = partRefs(withFx, "day", content).at(-1);
    expect(ref?.key).toBe(sheet.day.key);
    expect(ref?.sheet).toEqual({
      columns: sheet.columns,
      rows: sheet.rows,
      frame: sheet.frame,
      frames: sheet.frames,
      fps: sheet.fps,
      rest: content.effectsConfig()["burst.reveal"]?.rest,
    });
  });
});

describe("bodySheet", () => {
  const body = (visual: string): Entity =>
    ent("e", "objects", [0, 0, 10, 10], {
      kind: "animal",
      slot: [{ part: "body", visual }],
    } as Partial<Entity>);
  const info = (s: {
    columns: number;
    rows: number;
    frame: readonly [number, number];
    frames: number;
    fps: number;
  }) => ({ columns: s.columns, rows: s.rows, frame: s.frame, frames: s.frames, fps: s.fps });

  test("an animalSheets visual resolves to its sheet key and grid, per light", () => {
    const s = content.animalSheetsConfig().birds;
    for (const light of ["day", "night"] as const) {
      expect(bodySheet(body("birds"), light, content)).toEqual({
        key: s[light].key,
        sheet: info(s),
      });
    }
  });

  test("an effectSheets visual resolves to its sheet key and grid", () => {
    const s = content.effectSheetsConfig()["burst.reveal"];
    expect(bodySheet(body("burst.reveal"), "day", content)).toEqual({
      key: s.day.key,
      sheet: info(s),
    });
  });

  test("an actorSheets <actor>.<animation> visual resolves to that animation's sheet", () => {
    const s = content.actorSheetsConfig().farmer.walk;
    expect(bodySheet(body("farmer.walk"), "night", content)).toEqual({
      key: s.night.key,
      sheet: info(s),
    });
  });

  test("a visual that names no sheet resolves to null", () => {
    expect(bodySheet(body("nothing.here"), "day", content)).toBeNull();
  });
});

describe("partRefs, placement and slot order", () => {
  // a stubbed building on druid_grove's real hand.json: body 100x100 scaled x2, stage anchor [50, 60]
  const img = (key: string, w: number, h: number) => ({
    day: { key: `${key}.day`, w, h },
    night: { key: `${key}.night`, w, h },
  });
  const hand = content.buildingOf("druid_grove").hand;
  const stubDef = (id: string) => {
    if (id !== "druid_grove") throw new Error(`no stub for ${id}`);
    return {
      hand,
      images: {
        grand: img("grand", 100, 100),
        tz: img("tz", 10, 20),
        mark: img("mark", 10, 10),
        bk: img("bk", 10, 10),
      },
      stages: { grand: { anchor: [50, 60], visual: "grand" } },
      addOns: [{ visual: "bk", offset: "hand:teaserAt" }],
      teasers: [{ visual: "tz", offset: "hand:teaserAt" }],
      gag: { beats: [], slot: null },
      clanMark: { at: "hand:gagSlot", forms: { a: "mark" } },
    };
  };
  const stub = { ...content, buildingOf: stubDef } as unknown as typeof content;
  // the entity carries the boxes compose gives it
  const house = (slot: { part: string; visual: string }[], light: "day" | "night"): Entity => {
    const e = {
      id: "building:druid_grove",
      kind: "building",
      layer: "objects",
      configId: "druid_grove",
      slot,
      pose: { x: 10, y: 20, w: 200, h: 200 },
      traits: {},
    } as unknown as Entity;
    return { ...e, slot: withBoxes(e, stubDef("druid_grove") as never, light) } as Entity;
  };

  test("a teaser stands bottom-centred on the stage anchor plus offsets.teaserAt, at pose.w / body w", () => {
    const refs = partRefs(
      house(
        [
          { part: "body", visual: "grand" },
          { part: "front", visual: "tz" },
        ],
        "day",
      ),
      "day",
      stub,
    );
    // anchor [50, 60] + [-98, 0] = [-48, 60]; k = 2; image 10x20 becomes 20x40
    expect(refs).toEqual([
      { key: "tz.day", box: { x: 10 + -48 * 2 - 10, y: 20 + 60 * 2 - 40, w: 20, h: 40 } },
    ]);
  });

  test("a clan mark stands bottom-centred on points[at]", () => {
    const refs = partRefs(
      house(
        [
          { part: "body", visual: "grand" },
          { part: "front", visual: "mark" },
        ],
        "night",
      ),
      "night",
      stub,
    );
    // gagSlot [170, 1014], k = 2; image 10x10 becomes 20x20
    expect(refs).toEqual([
      { key: "mark.night", box: { x: 10 + 170 * 2 - 10, y: 20 + 1014 * 2 - 20, w: 20, h: 20 } },
    ]);
  });

  test("a part before the body in slot order is flagged under, a part after is not", () => {
    const refs = partRefs(
      house(
        [
          { part: "behind", visual: "bk" },
          { part: "body", visual: "grand" },
          { part: "front", visual: "tz" },
        ],
        "day",
      ),
      "day",
      stub,
    );
    expect(refs.map((r) => [r.key, r.under])).toEqual([
      ["bk.day", true],
      ["tz.day", undefined],
    ]);
  });
});

const HASHES: Record<string, string> = JSON.parse(
  fs.readFileSync(path.join(FIX, "hashes.json"), "utf8"),
);
const load = (name: string): PngInput => JSON.parse(fs.readFileSync(path.join(FIX, name), "utf8"));
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "engine-png-layers-"));

describe("png of the G4-20 fixtures", () => {
  withRender.each([
    "level-6-night-shadow.json",
    "level-6-day-cloud.json",
    "level-1-day-cut.json#full",
    "level-6-night-cut.json#full",
  ])("%s: its sha256 as frozen, identical with a warm cache", (key) => {
    const input = load(key.replace("#full", ""));
    const cacheDir = tmp();
    const first = png(input, { cacheDir });
    expect(sha(png(input, { cacheDir }))).toBe(sha(first));
    expect(sha(first)).toBe(HASHES[key]);
  });

  withRender("the night fixture with its shadows removed is another picture", () => {
    const input = load("level-6-night-shadow.json");
    const bare: PngInput = JSON.parse(JSON.stringify(input));
    for (const e of Object.values(bare.scene.layers).flat())
      delete (e.traits as { shadow?: unknown }).shadow;
    const cacheDir = tmp();
    expect(sha(png(bare, { cacheDir }))).not.toBe(sha(png(input, { cacheDir })));
  });
});

describe("png of a sheet body", () => {
  withRender(
    "an animal on a sheet: t = 0 and one frame later (125 ms at 8 fps) are two pinned pictures",
    () => {
      const input = load("animal-sheet.json");
      const cacheDir = tmp();
      const first = sha(png({ ...input, t: 0 }, { cacheDir }));
      const next = sha(png({ ...input, t: 125 }, { cacheDir }));
      expect([first, next]).toEqual([
        HASHES["animal-sheet.json#t0"],
        HASHES["animal-sheet.json#t125"],
      ]);
      expect(first).not.toBe(next);
    },
  );
});

describe("partRefs reads the scene's box (R-22)", () => {
  const well = () => {
    const scene = composeScene(villageInput(1, "day", null, "rich", 1), content, {});
    const e = Object.values(scene.layers)
      .flat()
      .find((x) => x.id === "building:well");
    assert(e);
    return e;
  };

  test("the well's refs carry the SlotPart.box of its non-body parts, in slot order", () => {
    const e = well();
    const boxes = e.slot.filter((s) => s.part !== "body").map((s) => s.box);
    // G8L-26: x -216.906 -> -72.906, y 251.938 -> 203.938, the well moved to 8,9
    // a085f6efc drew the well at 1.125 (1.25 before) and f46409f5d moved its gag slot inboard
    expect(boxes).toEqual([{ x: -61.687, y: 203.39, w: 21.094, h: 12.375 }]);
    expect(partRefs(e, "day", content).map((r) => r.box)).toEqual(boxes);
  });

  test("the box is read, not recomputed: a scene box moved by hand is the box png draws", () => {
    const e = well();
    const moved = {
      ...e,
      slot: e.slot.map((s) => (s.part === "body" ? s : { ...s, box: { x: 1, y: 2, w: 3, h: 4 } })),
    };
    expect(partRefs(moved, "day", content)).toEqual([
      {
        key: "content/village/buildings/well/elements/gag_1.jour.webp",
        box: { x: 1, y: 2, w: 3, h: 4 },
      },
    ]);
  });

  test("a part without a box in the scene is left out", () => {
    const e = well();
    const bare = { ...e, slot: e.slot.map((s) => ({ ...s, box: undefined })) };
    expect(partRefs(bare, "day", content)).toEqual([]);
  });
});

describe("drawScene, contact shadow", () => {
  const CONTACT = { x: 5, y: 8, w: 8, h: 4 }; // centre (9, 10)
  const figure = (contact?: typeof CONTACT) =>
    ent("fig", "objects", [8, 4, 4, 6], {
      kind: "inhabitant",
      traits: contact ? { contact } : {},
    } as Partial<Entity>);
  const drawFig = (contact?: typeof CONTACT) =>
    draw({ ground: [floor], objects: [figure(contact)] }, { ...RED_FLOOR, fig: solid(1, 1, BLUE) });

  // G8L-19c made the contact shadow soft (SOFT_CONTACT, WOW-CHECKLIST rule 2): the full veil at the centre, fading out
  // toward the edge, where the hard ellipse drew the full veil too
  test("traits.contact draws a soft isoShadowVeil disc: the full veil at its centre, less toward its edge, a corner of its box and a pixel outside stay", () => {
    const r = drawFig(CONTACT);
    // G8L-41: a figure's shadow is the buildings' slate (isoOmbrePortee), not isoShadowVeil
    const veiled = over(rawColors[FIGURE_SHADOW.token], RED);
    const [centre, edge] = [px(r, 9, 10), px(r, 6, 10)];
    expect(near(centre, veiled)).toEqual(YES);
    const off = (p: Rgba) => Math.hypot(...[0, 1, 2].map((i) => (p[i] ?? 0) - (RED[i] ?? 0)));
    expect([off(edge) > 0, off(edge) < off(centre)]).toEqual([true, true]);
    // the soft glow reaches the box's corner faintly, never as far as the edge; a pixel outside stays the ground
    const corner = px(r, 5, 8);
    expect([off(corner) < off(edge), px(r, 1, 10)]).toEqual([true, RED]);
  });

  test("without traits.contact the same pixel is the bare ground", () => {
    expect(px(drawFig(), 9, 10)).toEqual(RED);
  });

  test("the shadow is drawn before the body: where they overlap the body's pixel wins", () => {
    // the 1x1 body contain-fits to rows 5 to 8 of its 4x6 box; row 8 is also inside the ellipse
    const r = drawFig(CONTACT);
    expect(px(r, 9, 8)).toEqual(BLUE);
  });
});
