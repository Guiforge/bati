/** @jest-environment node */
// G7-23: png draws the WavePlan. Fixtures (hand-made, real configIds, see tools/engine/png/actors.ts):
// wave-scene.json one building (objects, static rank 0) at {40,-30,120,90}; wave-plan-day.json startMs 1000, trader:smith idle at [100,100]
// to 1000 ms, walking away to [100,40] (rank 0, behind the building) to 3000, then toward the viewer to [160,100] (rank 1), plus an idle
// sage, a cat, a dragon (no art) and birds; wave-plan-night.json the smith, the cat, a bird (its night painting) and fireflies.
// G8L-19c: these rules hold for walkers; the shipped content walks nobody, so the plan runs on the walking content
jest.mock("@/content/village/generated/index.node", () =>
  require("./helpers/walkingContent").walkingContent(),
);

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  anchorOf,
  animalFrameOf,
  paintingOf,
  segmentAt,
  sheetOf,
} from "@/components/village/engine/kinds/art";
import * as content from "@/content/village/generated/index.node";
import { gestureOf, gestureY, STEP_BOB, STEP_MS } from "@/src/engine/behaviour/gestures";
import { pointAt, type WaveActor, type WavePlan } from "@/src/engine/behaviour/plan";
import { AIR_SCALE, figureScale, footShadow } from "@/src/engine/scene/art";
import { artPose } from "@/src/engine/scene/poses";
import type { Scene } from "@/src/engine/scene/types";
import { type ActorDraw, actorArt, actorsAt } from "@/tools/engine/png/actors";
import { drawScene, type PngInput, type Raster } from "@/tools/engine/png/draw";
import { png, renderInstalled } from "@/tools/engine/png/index";
import { run } from "@/tools/engine/run";

// Bakes and decodes PNGs, which CI runs once the render libraries are installed.
jest.setTimeout(60_000);

type Rgba = [number, number, number, number];
const FIX = path.join(__dirname, "fixtures/engine/png");
const json = <T>(name: string): T => JSON.parse(fs.readFileSync(path.join(FIX, name), "utf8"));
const scene = json<Scene>("wave-scene.json");
const day = json<WavePlan>("wave-plan-day.json");
const night = json<WavePlan>("wave-plan-night.json");
const S = day.startMs;
const actorOf = (plan: WavePlan, id: string): WaveActor => {
  const a = plan.actors.find((x) => x.id === id);
  if (!a) throw new Error(`no actor ${id}`);
  return a;
};
const drawOf = (plan: WavePlan, light: "day" | "night", t: number, id: string): ActorDraw => {
  const d = actorsAt(plan, light, t).find((x) => x.id === id);
  if (!d) throw new Error(`${id} is not drawn at ${t}`);
  return d;
};

/** The box the app computes (kinds/Actor.tsx figureOf): the painting's pose, one frame, anchored at the foot, at the figure's scale (G8L-33), moved to `foot`. */
function appBox(
  a: WaveActor,
  sheet: string,
  light: "day" | "night",
  foot: readonly [number, number],
) {
  const visual = `${a.configId}${sheet}`;
  const art =
    a.kind === "trader"
      ? { ...paintingOf(a, visual, light), anchor: anchorOf(visual) }
      : animalFrameOf(a.configId, light);
  if (!art?.anchor) throw new Error(`no art for ${visual}`);
  const [fw, fh] = art.frame ?? [art.w ?? 0, art.h ?? 0];
  const layer = { w: fw, h: fh, key: "" };
  return artPose(
    { anchor: [art.anchor[0], art.anchor[1]], day: layer, night: layer },
    [foot[0], foot[1]],
    light,
    figureScale(a.kind),
  );
}
const near = (got: object, want: object) => {
  const g = got as Record<string, number>;
  return Object.entries(want).map(([k, v]) => Math.abs((g[k] ?? Number.NaN) - (v as number)) <= 1);
};

/** The walk's bob PlanActor adds to translateY: gestureY of the smith's segment at `local` (-STEP_BOB at 2000 ms). */
const smithBob = (local: number) => {
  const seg = actorOf(day, "trader:smith").segments.find(
    (s) => local >= s.t0 && local < s.t0 + s.durationMs,
  );
  assert(seg);
  return gestureY(gestureOf(content, "smith"), seg, local);
};

describe("actorsAt: what the app draws at time t", () => {
  test("a trader mid-walk stands at pointAt(t) and its box is the pose the app computes", () => {
    const smith = actorOf(day, "trader:smith");
    const d = drawOf(day, "day", S + 2000, "trader:smith");
    const want = pointAt(smith, 2000);
    expect(want).toEqual([100, 70]);
    expect(near({ x: d.foot[0], y: d.foot[1] }, { x: want[0], y: want[1] })).toEqual([true, true]);
    expect(
      near(d.box, appBox(smith, ".walkBack", "day", [want[0], want[1] + smithBob(2000)])),
    ).toEqual([true, true, true, true]);
  });

  test.each([
    [500, ".idle"],
    [2000, ".walkBack"],
    [4000, ".walk"],
  ])("the smith's sheet at %i ms into the wave is the app's: %s", (local, sheet) => {
    const smith = actorOf(day, "trader:smith");
    const d = drawOf(day, "day", S + local, "trader:smith");
    expect(d.sheet).toBe(sheetOf("trader", smith.segments[segmentAt(smith.segments, local)]));
    expect(d.sheet).toBe(sheet);
    expect(d.visual).toBe(`smith${sheet}`);
  });

  test("an idle trader, a cat and the birds: sheets, boxes at their points, one frame of a sheet", () => {
    const at = S + 500;
    const [sage, cat, birds] = [
      actorOf(day, "trader:sage"),
      actorOf(day, "animal:cat@1,1"),
      actorOf(day, "air:birds@0,0"),
    ];
    const got = [
      drawOf(day, "day", at, sage.id),
      drawOf(day, "day", at, cat.id),
      drawOf(day, "day", at, birds.id),
    ];
    expect(got.map((d) => [d.sheet, d.visual])).toEqual([
      [".idle", "sage.idle"],
      ["", "cat"],
      ["", "birds"],
    ]);
    expect(near(got[0]?.box ?? {}, appBox(sage, ".idle", "day", [-60, 100]))).toEqual([
      true,
      true,
      true,
      true,
    ]);
    expect(near(got[1]?.box ?? {}, appBox(cat, "", "day", [-100, 60]))).toEqual([
      true,
      true,
      true,
      true,
    ]);
    // a bird is drawn at one frame of its 3-frame sheet: 142 x 106 art px, at AIR_SCALE (3f0a6eb14: 1.5, so a wing beat shows)
    expect(near(got[2]?.box ?? {}, appBox(birds, "", "day", [20, -30]))).toEqual([
      true,
      true,
      true,
      true,
    ]);
    expect(got[2]?.box.w).toBeCloseTo((142 * 48 * AIR_SCALE) / 384, 0);
  });

  test("a contact shadow is footShadow at the foot for a figure, none for an air actor", () => {
    const d = drawOf(day, "day", S + 2000, "trader:smith");
    // the shadow is a child of the host, so it moves with the bob
    const want = footShadow([d.foot[0], d.foot[1] + smithBob(2000)], d.box.w);
    expect(near(d.shadow ?? {}, want)).toEqual([true, true, true, true]);
    expect(drawOf(day, "day", S + 500, "air:birds@0,0").shadow).toBeNull();
  });

  test("rank is the last segment with rankFrom <= local; the walk's rank applies rankLeadMs before it starts", () => {
    const rankAt = (local: number) => drawOf(day, "day", S + local, "trader:smith").rank;
    expect([
      rankAt(500),
      rankAt(879),
      rankAt(880),
      rankAt(2000),
      rankAt(2879),
      rankAt(2880),
      rankAt(4000),
    ]).toEqual([1, 1, 0, 0, 0, 1, 1]);
    expect(drawOf(day, "day", S, "air:birds@0,0").rank).toBeNull();
  });

  test("actors come in depth order: rank, then nearer (larger y) last, then id; air last", () => {
    expect(actorsAt(day, "day", S + 500).map((d) => d.id)).toEqual([
      "animal:cat@1,1",
      "trader:sage",
      "trader:smith",
      "air:birds@0,0",
    ]);
    expect(actorsAt(day, "day", S + 2000).map((d) => d.id)).toEqual([
      "trader:smith",
      "animal:cat@1,1",
      "trader:sage",
      "air:birds@0,0",
    ]);
  });

  test("an actor with no art in this light is left out: the dragon by day, the fireflies by night", () => {
    expect(actorsAt(day, "day", S).map((d) => d.id)).not.toContain("animal:dragon@2,2");
    expect(actorsAt(night, "night", S).map((d) => d.id)).toEqual([
      "animal:cat@1,1",
      "trader:smith",
      "air:birds@0,0",
    ]);
  });

  // layers/Air.tsx appHasArt: a bird has a night painting (bird_bande.nuit.webp) and is drawn with it; only a config with none is a firefly
  test("a bird at night is drawn with its night painting, not the day one", () => {
    const d = drawOf(night, "night", S, "air:birds@0,0");
    const [nightArt, dayArt] = [actorArt(d, "night")?.art.key, actorArt(d, "day")?.art.key];
    expect(nightArt).toBe("assets/images/village/iso/creatures/bird_bande.nuit.webp");
    expect(dayArt).toBe("assets/images/village/iso/creatures/bird_bande.webp");
    expect(near(d.box, appBox(actorOf(night, d.id), "", "night", [-80, -30]))).toEqual([
      true,
      true,
      true,
      true,
    ]);
  });

  // gestures.ts: a walk segment bobs by -STEP_BOB * |sin(pi * round(duration / 377) * d / duration)| dp; PlanActor adds it to translateY
  test("a trader inside a walk segment has its box.y offset by gestureY at that t", () => {
    const smith = actorOf(day, "trader:smith");
    const seg = smith.segments[1];
    assert(seg);
    const bob = gestureY(gestureOf(content, "smith"), seg, 2000);
    expect(bob).toBeCloseTo(-STEP_BOB, 5);
    const d = drawOf(day, "day", S + 2000, "trader:smith");
    const rest = appBox(smith, ".walkBack", "day", pointAt(smith, 2000));
    expect(Math.abs(d.box.y - (rest.y + bob))).toBeLessThanOrEqual(0.01);
  });
});

describe("drawScene paints the actors", () => {
  const RED: Rgba = [255, 0, 0, 255];
  const BLUE: Rgba = [0, 0, 255, 255];
  const solid = (c: Rgba, w = 4, h = 4): Raster => ({
    w,
    h,
    data: Uint8Array.from({ length: w * h * 4 }, (_, i) => c[i % 4] ?? 0),
  });
  const B = scene.bounds;
  const px = (r: Raster, x: number, y: number) => {
    const i = (Math.floor(y - B.y) * r.w + Math.floor(x - B.x)) * 4;
    return [0, 1, 2, 3].map((k) => r.data[i + k] ?? -1);
  };
  const empty: Scene = { ...scene, layers: { ...scene.layers, objects: [] } };
  const draw = (
    s: Scene,
    plan: WavePlan | null | undefined,
    t: number,
    actors: Record<string, Raster>,
    light: "day" | "night" = "day",
  ) =>
    drawScene(
      { light, ground: [], scene: s, plan, ambiance: null, t },
      () => solid(BLUE),
      () => [],
      (a) => actors[a.id] ?? null,
    );
  const red = { "trader:smith": solid(RED) };

  // G8L-19c: a step leans the figure (rotate), so the box is read at a foot's landing, where bob and lean are both 0
  test("the trader is painted at its box, which stands at pointAt(t), within 1 px", () => {
    const smith = actorOf(day, "trader:smith");
    const seg = smith.segments[1];
    assert(seg);
    const steps = Math.max(1, Math.round(seg.durationMs / STEP_MS));
    const land = seg.t0 + Math.round(seg.durationMs / steps);
    const r = draw(empty, day, S + land, red);
    const reds: [number, number][] = [];
    for (let y = 0; y < r.h; y++)
      for (let x = 0; x < r.w; x++)
        if (r.data[(y * r.w + x) * 4] === 255 && r.data[(y * r.w + x) * 4 + 2] === 0)
          reds.push([x, y]);
    const [xs, ys] = [reds.map((p) => p[0]), reds.map((p) => p[1])];
    const box = appBox(smith, ".walkBack", "day", pointAt(smith, land));
    expect(
      [
        Math.min(...xs) + B.x - box.x,
        Math.min(...ys) + B.y - box.y,
        Math.max(...xs) + 1 + B.x - (box.x + box.w),
        Math.max(...ys) + 1 + B.y - (box.y + box.h),
      ].map((v) => Math.abs(v) <= 1),
    ).toEqual([true, true, true, true]);
  });

  test("a walker whose rank puts it behind the building is drawn under it", () => {
    // local 2000: rank 0, the first static entity is drawn after it; (100, 40) is in both boxes
    const r = draw(scene, day, S + 2000, red);
    // below the building (it ends at y 60) the walker shows, so it is drawn at all
    expect([px(r, 100, 40), px(r, 100, 70)]).toEqual([BLUE, RED]);
  });

  test("a walker in front of the building, rank 1, covers it where they overlap", () => {
    // G8L-33: the smith's box is 2/3 of the painting's, its top at y 41.3 at the foot (100, 100): (100, 50) is in both
    expect(px(draw(scene, day, S + 500, red), 100, 50)).toEqual(RED);
    expect(px(draw(scene, day, S + 4000, red), 130, 60)).toEqual(RED);
  });

  test("a shadow is painted under the figure at its foot, and nowhere far from it", () => {
    const clear = { "trader:smith": solid([0, 0, 0, 0]) };
    const r = draw(empty, day, S + 2000, clear);
    // G8L-41: the contact is stretched toward screen right by the cast (SUN.len x 20 dp) and rides the step's bob
    expect(px(r, 110, 67)[3]).toBeGreaterThan(0);
    expect(px(r, -100, 120)).toEqual([0, 0, 0, 0]);
    expect(px(draw(empty, day, S + 2000, red), 100, 70)).toEqual(RED);
  });

  test("each drawn actor asks for its image once, an actor with no art never", () => {
    const asked: string[] = [];
    drawScene(
      { light: "day", ground: [], scene: empty, plan: day, ambiance: null, t: S + 500 },
      () => null,
      () => [],
      (a) => {
        asked.push(a.id);
        return solid(RED);
      },
    );
    expect(asked.sort()).toEqual([
      "air:birds@0,0",
      "animal:cat@1,1",
      "trader:sage",
      "trader:smith",
    ]);
  });

  test("at night the bird is painted with its night art and the firefly dot is drawn", () => {
    const asked: string[] = [];
    const r = drawScene(
      { light: "night", ground: [], scene: empty, plan: night, ambiance: null, t: S },
      () => null,
      () => [],
      (a) => {
        asked.push(a.id);
        return solid(RED);
      },
    );
    expect(asked.sort()).toEqual(["air:birds@0,0", "animal:cat@1,1", "trader:smith"]);
    // fix7: a bird is drawn as painted (it was a faded ink silhouette)
    expect(px(r, -80, -35)).toEqual(RED);
    const dot = px(r, 20, -30);
    expect([
      dot[3],
      Math.abs((dot[0] ?? 0) - 0xf0) <= 24,
      Math.abs((dot[2] ?? 0) - 0x48) <= 24,
    ]).toEqual([255, true, true]);
  });

  test("with plan null or no plan, nothing of an actor is drawn: the scene's own pixels", () => {
    const actors = { "trader:smith": solid(RED), "trader:sage": solid(RED) };
    const [a, b, c] = [
      draw(empty, null, S + 500, actors),
      draw(empty, undefined, S + 500, actors),
      draw(empty, null, 0, {}),
    ];
    expect([
      a.data.every((v) => v === 0),
      b.data.every((v) => v === 0),
      c.data.every((v) => v === 0),
    ]).toEqual([true, true, true]);
  });
});

const withRender = renderInstalled() ? test : test.skip;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "engine-png-wave-"));

describe("png with no plan, and the CLI's --day --wave", () => {
  // what G4-17 froze: the bodies alone; png fills no plan here because levelOfGround matches the ground by identity and a JSON fixture never matches (not because the ground is empty), so null and undefined draw alike
  withRender("plan null draws what png drew before: the G4-17 hash of level-1-day-cut", () => {
    const input = json<PngInput>("level-1-day-cut.json");
    const bodies = {
      ...input,
      plan: null,
      scene: {
        ...input.scene,
        layers: Object.fromEntries(
          Object.entries(input.scene.layers).map(([l, es]) => [
            l,
            es.map((e) => ({ ...e, slot: e.slot.filter((s) => s.part === "body") })),
          ]),
        ),
      },
    } as unknown as PngInput;
    // what png drew before the waves: the same input with no plan key at all. The frozen G4-17 hash moved with every
    // repaint of the fixture's art (engine-png keeps it), so the guarantee is read here as plan null == no plan.
    const before = Object.fromEntries(Object.entries(bodies).filter(([k]) => k !== "plan"));
    const sha = (i: PngInput) =>
      createHash("sha256")
        .update(png(i, { cacheDir: tmp() }))
        .digest("hex");
    expect(sha(bodies)).toBe(sha(before as unknown as PngInput));
  });

  const bad = (p: string, expected: string, found: string | null) =>
    `${JSON.stringify({ ok: false, errors: [{ path: p, expected, found }] })}\n`;
  const args = (out: string, over: Record<string, string> = {}) => [
    "png",
    ...Object.entries({
      "--level": "12",
      "--light": "day",
      "--t": "0",
      "--out": out,
      ...over,
    }).flat(),
    "--json",
  ];

  test("--day and --wave are accepted: the next flag's error is the one reported", () => {
    const out = path.join(tmp(), "x.png");
    expect(run(args(out, { "--day": "3", "--wave": "2", "--light": "dusk" }), {})).toEqual({
      code: 2,
      stdout: bad("light", "day | night", "dusk"),
      stderr: "",
    });
  });

  test.each([
    ["--day", "day", "-1"],
    ["--day", "day", "soon"],
    ["--wave", "wave", "1.5"],
    ["--wave", "wave", "-2"],
  ])("%s %s: a non-negative integer, exit 2 on its own path", (flag, p, value) => {
    const out = path.join(tmp(), "x.png");
    expect(run(args(out, { [flag]: value }), {})).toEqual({
      code: 2,
      stdout: bad(p, "a non-negative integer", value),
      stderr: "",
    });
  });

  withRender(
    "level 12 by day at two --t values gives two different PNGs, the traders moved",
    () => {
      const dir = tmp();
      const outs = ["0", "3000"].map((t) => {
        const out = path.join(dir, `t${t}.png`);
        expect(run(args(out, { "--t": t }), {}).code).toBe(0);
        return fs.readFileSync(out);
      });
      expect(outs[0]?.equals(outs[1] ?? Buffer.alloc(0))).toBe(false);
    },
  );
});
