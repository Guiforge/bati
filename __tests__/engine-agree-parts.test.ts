/** @jest-environment node */
import assert from "node:assert/strict";
import * as content from "@/content/village/generated/index.node";
import { LAYERS } from "@/src/engine/scene/kinds";
import type { Entity, Scene } from "@/src/engine/scene/types";
import { innerWorld } from "@/src/engine/scene/world";
import { AGREE_LEVELS, type AgreeDeps, runAgree } from "@/tools/engine/agree";
import type { Scenes } from "@/tools/engine/atelier";
import { actorBoxes } from "@/tools/engine/png/actors";
import { drawScene, type Raster } from "@/tools/engine/png/draw";
import { appWave } from "@/tools/engine/png/lights";
import { type Box, drawnBoxes, partBoxes } from "@/tools/engine/png/resolve";
import { maxBases, sceneOf } from "@/tools/engine/scene-cmd";

type Sheet = { frame: [number, number]; anchor: [number, number] };
type Img = { w: number; h: number };

// 50b1e1f2d: runAgree and appWave read a max hero's bases, as dev-iso does
const dayScene = (n: number) =>
  sceneOf({ n, light: "day", quality: "standard", day: 1, bases: maxBases(n) });
const find = (scene: Scene, id: string): Entity => {
  const e = Object.values(scene.layers)
    .flat()
    .find((x) => x.id === id);
  assert(e, id);
  return e;
};
/** A scene holding only these entities. */
const only = (scene: Scene, es: Entity[]): Scene => ({
  ...scene,
  layers: Object.fromEntries(
    LAYERS.map((l) => [l, l === "objects" ? es : []]),
  ) as unknown as Scene["layers"],
});
const contain = (b: Box, a: Img): Box => {
  const s = Math.min(b.w / a.w, b.h / a.h);
  const [w, h] = [a.w * s, a.h * s];
  return { x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h };
};
const near = (got: Box | undefined, want: Box) => {
  assert(got);
  for (const k of ["x", "y", "w", "h"] as const) expect(got[k]).toBeCloseTo(want[k], 6);
};
const imagesOf = (e: Entity) =>
  (content.buildingOf(e.configId) as unknown as { images: Record<string, { day: Img }> }).images;
const slotBoxes = (e: Entity, part: string) =>
  e.slot.filter((s) => s.part === part).map((s) => ({ box: s.box as Box, visual: s.visual }));

describe("partBoxes: png's body, parts and effect sheets, each the art contained in its box", () => {
  test("a building's body is its image contained in the pose: the barn at level 6", () => {
    const scene = dayScene(6);
    const barn = find(scene, "building:barn");
    const img = imagesOf(barn).grand?.day;
    assert(img);
    near(partBoxes(scene, "day", content)["building:barn/body"], contain(barn.pose, img));
  });

  test("a body whose pose has another aspect than its image is centred, aspect kept (barn posed 100x50 is 38.9x50)", () => {
    const barn = find(dayScene(6), "building:barn");
    const posed = { ...barn, pose: { x: 10, y: 20, w: 100, h: 50 } };
    const img = imagesOf(barn).grand?.day;
    assert(img);
    const want = contain(posed.pose, img);
    expect(want.h).toBe(50);
    near(partBoxes(only(dayScene(6), [posed]), "day", content)["building:barn/body"], want);
  });

  // G8L-18b, G8L-26, 2026-11-29: this pinned the minstrel at 10,11, which the resting lots keep moving (nobody at 10,11
  // on 2026-12-04); the test now takes the first resident at 6 that draws a square one-frame body, as the minstrel did
  test("a one-frame sheet body is the frame contained in the pose: a square figure posed 100x50 is 50x50 at +25", () => {
    const scene = dayScene(6);
    const sheets = content.actorSheetsConfig() as unknown as Record<string, Record<string, Sheet>>;
    const square = (e: Entity) => {
      const f = sheets[e.configId]?.idle?.frame;
      return e.slot.length > 0 && f !== undefined && f[0] === f[1];
    };
    const e = Object.values(scene.layers)
      .flat()
      .find((x) => x.kind === "inhabitant" && square(x));
    assert(e);
    const frame = sheets[e.configId]?.idle?.frame;
    assert(frame);
    const posed = { ...e, pose: { x: 5, y: 7, w: 100, h: 50 } };
    const boxes = partBoxes(only(scene, [posed]), "day", content);
    near(boxes[`${e.id}/body`], contain(posed.pose, { w: frame[0], h: frame[1] }));
    near(boxes[`${e.id}/body`], { x: 30, y: 7, w: 50, h: 50 });
  });

  test("the two front parts of the well at level 6 are /front and /front#1, each its slot box contained to its image", () => {
    const scene = dayScene(6);
    const well = find(scene, "building:well");
    const [first, second] = slotBoxes(well, "front");
    assert(first && second);
    const images = imagesOf(well);
    const [a, b] = [images[first.visual]?.day, images[second.visual]?.day];
    assert(a && b);
    const boxes = partBoxes(scene, "day", content);
    near(boxes["building:well/front"], contain(first.box, a));
    near(boxes["building:well/front#1"], contain(second.box, b));
    expect(boxes["building:well/front#2"]).toBeUndefined();
  });

  test("a part that png does not draw is not counted: the well's second front is /front when the first has no image", () => {
    const scene = dayScene(6);
    const well = find(scene, "building:well");
    const [first, second] = slotBoxes(well, "front");
    assert(first && second);
    const b = imagesOf(well)[second.visual]?.day;
    assert(b);
    const body = well.slot.filter((s) => s.part === "body");
    const posed = {
      ...well,
      slot: [
        ...body,
        { part: "front", visual: "elements/none", box: first.box },
        ...well.slot.filter((s) => s.visual === second.visual),
      ],
    } as Entity;
    const boxes = partBoxes(only(scene, [posed]), "day", content);
    near(boxes["building:well/front"], contain(second.box, b));
    expect(boxes["building:well/front#1"]).toBeUndefined();
  });

  test("an effect candidate of kind sheet is <id>/burst.reveal at its anchor box, the frame aspect being the box's", () => {
    const scene = dayScene(6);
    const barn = find(scene, "building:barn");
    const posed = {
      ...barn,
      traits: {
        ...barn.traits,
        effects: [
          {
            id: "building:barn/fx0_0",
            use: "burst.reveal",
            kind: "sheet",
            family: "reveal",
            at: [0, 0],
          },
        ],
      },
    } as Entity;
    const sheet = (content.effectSheetsConfig() as unknown as Record<string, Sheet>)[
      "burst.reveal"
    ];
    const img = imagesOf(barn).grand?.day;
    assert(sheet && img);
    const k = barn.pose.w / img.w;
    const want = {
      x: barn.pose.x + barn.pose.w / 2 - sheet.anchor[0] * k,
      y: barn.pose.y + barn.pose.h - sheet.anchor[1] * k,
      w: sheet.frame[0] * k,
      h: sheet.frame[1] * k,
    };
    near(partBoxes(only(scene, [posed]), "day", content)["building:barn/burst.reveal"], want);
  });

  test("the barn's own front part is /front at its slot box contained to its image", () => {
    const scene = dayScene(6);
    const barn = find(scene, "building:barn");
    const [part] = slotBoxes(barn, "front");
    assert(part);
    const img = imagesOf(barn)[part.visual]?.day;
    assert(img);
    near(partBoxes(scene, "day", content)["building:barn/front"], contain(part.box, img));
  });

  // R-28: the old man asleep moved to [7,9]; G8-04: the painted decor, camp and forest add bodies, a terrain tile is its own host (10, 18, 43, 50, 52 before); + the 10 growth pieces at 12
  // G8L-10c: 128 and 141 at levels 3 and 6 before the G8L-10/14 layout
  // G8L-18b: the portrait layout with G8L-11b's woods in stands (111, 129, 140, 149, 157 before)
  // G8L-21: its stalls (2, 7), lanterns and monument (10 to 12): 89, 110, 132, 136, 140 before
  test("the /body keys at levels 1, 3, 6, 9, 12 are 10, 20, 45, 56, 77 (2026-11-30: the open rampart corner, one wall fewer from 6; level 9 holds a talking pair whose quiet talker draws nothing, R-24 feet rule; entities with a body image or sheet; the veil, pools and shadows have none)", () => {
    const counts = AGREE_LEVELS.map(
      (n) =>
        Object.keys(partBoxes(dayScene(n), "day", content)).filter((id) => id.endsWith("/body"))
          .length,
    );
    // G8L-26: 89, 111, 133 -> 82, 108, 134 at levels 1, 3, 6, final layout
    // 2026-11-29: decor and forest art are not in production (forest FOREST_FROM 13, decor removed by G8L-82, districts parked): the buildings, figures, bridges, walls and terrain tiles
    // 2026-12-04: 9, 19, 45, 53, 70 -> 9, 18, 40, 53, 74, as measured on the max-bases scenes (aee68d880) after the Dec 1
    // to 3 resting, seating and building lots; not bisected per level
    // 2026-12-04: 9, 18, 40, 53, 74 -> 10, 20, 44, 56, 78: a figure the one-per-building rule would drop moves to a free
    // building's place instead (placements.ts relocate), so the crowd reaches countByLevel
    // 2026-12-27: 78 -> 77, the weapon rack at [14, 14] leaves at 11 (V16)
    // 2026-12-28: 44 -> 45, at 6 the two talkers of a pair dropped by that rule move too (relocate)
    expect(counts).toEqual([10, 20, 45, 56, 77]);
  });

  test("the non-body part keys at levels 1, 3, 6, 9, 12 are 1, 11, 29, 22, 21 (slot parts and effect rest sheets png draws)", () => {
    const counts = AGREE_LEVELS.map(
      (n) =>
        Object.keys(partBoxes(dayScene(n), "day", content)).filter((id) => !id.endsWith("/body"))
          .length,
    );
    // wave 6: + the windmill's turning sails at 6 and 9, rotate effects since G8L-27 (28, 31 before)
    // 2026-11-29: 21 at level 9 (32 before), as measured; the other levels are as they were
    // 2026-12-04: 20 at level 12 (21 before), measured with the body keys above
    // 2026-12-21: 22 at level 9 and 21 at level 12 (+1 each): the golden mill's turning sails, PR #346
    expect(counts).toEqual([1, 11, 29, 22, 21]);
  });
});

describe("drawScene draws each image where partBoxes says: contained, never stretched", () => {
  const entity = (pose: Box) =>
    ({
      id: "building:x",
      kind: "building",
      layer: "objects",
      configId: "x",
      pose,
      slot: [{ part: "body", visual: "v" }],
      traits: {},
    }) as unknown as Entity;
  const solid = (w: number, h: number, sheet?: Raster["sheet"]): Raster => ({
    w,
    h,
    data: new Uint8Array(w * h * 4).fill(255),
    sheet,
  });
  const draw = (
    e: Entity,
    image: Raster | null,
    parts: Parameters<typeof drawScene>[2] = () => [],
  ) =>
    drawScene(
      {
        light: "day",
        ground: [],
        scene: only({ bounds: { x: 0, y: 0, w: 100, h: 50 } } as Scene, [e]),
      },
      () => image,
      parts,
    );
  const alphaAt = (r: Raster, x: number, y: number) => r.data[(y * r.w + x) * 4 + 3];
  const row = (r: Raster, y: number, xs: number[]) => xs.map((x) => alphaAt(r, x, y));

  test("a 10x10 body in a 100x50 pose fills the centred 50x50 square only", () => {
    const out = draw(entity({ x: 0, y: 0, w: 100, h: 50 }), solid(10, 10));
    expect(row(out, 25, [0, 12, 24, 25, 50, 74, 75, 99])).toEqual([0, 0, 0, 255, 255, 255, 0, 0]);
    expect(alphaAt(out, 50, 0)).toBe(255);
    expect(alphaAt(out, 50, 49)).toBe(255);
  });

  test("a one-frame sheet body is contained by its frame, not by the whole sheet", () => {
    // two 10x10 frames side by side: the sheet is 20x10 (aspect 2), the frame is square
    const sheet = { columns: 2, rows: 1, frame: [10, 10] as const, frames: 2, fps: 8 };
    const out = draw(entity({ x: 0, y: 0, w: 100, h: 50 }), solid(20, 10, sheet));
    expect(row(out, 25, [0, 24, 25, 74, 75, 99])).toEqual([0, 0, 255, 255, 0, 0]);
  });

  test("a non-body part whose aspect differs from its box is contained: 10x20 in a 40x40 box is 20x40 at +10", () => {
    const out = draw(entity({ x: 0, y: 0, w: 100, h: 50 }), null, () => [
      { raster: solid(10, 20), box: { x: 0, y: 0, w: 40, h: 40 } },
    ]);
    expect(row(out, 20, [0, 9, 10, 29, 30, 39])).toEqual([0, 0, 255, 255, 0, 0]);
  });
});

describe("runAgree compares parts as well as hosts", () => {
  const AREA = { w: 1080 / 2.625, h: 2400 / 2.625 };
  const png = (level: number) => `/tmp/agree-${level}.png`;
  /** What the app draws: png's hosts (the veil as the inner world, Ambiance.tsx) and png's parts, tweaked per level. */
  const deps = (tweak: (n: number, boxes: Record<string, Box>) => void = () => undefined) => {
    const fake: AgreeDeps = {
      draw: png,
      appBoxes: (levels) => {
        const scenes: Scenes = {};
        for (const n of levels) {
          const scene = dayScene(n);
          const boxes: Record<string, Box> = {
            ...drawnBoxes(scene, "day", content),
            "ambiance:veil": innerWorld(content, n),
            ...partBoxes(scene, "day", content),
            ...actorBoxes(appWave(n, "day"), "day", 0), // G7-23: the atelier draws the plan's actors too
          };
          tweak(n, boxes);
          scenes[String(n)] = { boxes, area: AREA };
        }
        return { code: 0, scenes };
      },
    };
    return fake;
  };
  const out = (r: { stdout: string }) => JSON.parse(r.stdout);

  test("an app that draws exactly png's hosts and parts agrees: ok, 0 px", () => {
    const r = runAgree(["--json"], deps());
    expect(r.code).toBe(0);
    expect(out(r)).toMatchObject({ ok: true, maxDeltaPx: 0 });
  });

  test("an app missing building:well/front#1 at level 6 fails with that id, app null, png its contained box", () => {
    const scene = dayScene(6);
    const well = find(scene, "building:well");
    const second = slotBoxes(well, "front")[1];
    assert(second);
    const img = imagesOf(well)[second.visual]?.day;
    assert(img);
    const r = runAgree(
      ["--json"],
      deps((n, b) => n === 6 && delete b["building:well/front#1"]),
    );
    expect(r.code).toBe(1);
    const scenes = out(r).scenes;
    expect(scenes.map((s: { disagreements: unknown[] }) => s.disagreements.length)).toEqual([
      0, 0, 1, 0, 0,
    ]);
    const [d] = scenes[2].disagreements;
    expect(d).toMatchObject({ id: "building:well/front#1", app: null, deltaPx: null });
    near(d.png, contain(second.box, img));
  });

  test("an app whose building:barn/body is 1.5 px off fails on that id only", () => {
    const r = runAgree(
      ["--json"],
      deps((n, b) => {
        const body = b["building:barn/body"];
        if (n === 6 && body) b["building:barn/body"] = { ...body, x: body.x + 1.5 };
      }),
    );
    expect(r.code).toBe(1);
    const scenes = out(r).scenes;
    expect(
      scenes.flatMap((s: { disagreements: { id: string }[] }) => s.disagreements.map((d) => d.id)),
    ).toEqual(["building:barn/body"]);
    expect(scenes[2].disagreements[0].deltaPx).toBeCloseTo(1.5, 9);
  });
});
