/** @jest-environment node */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "@/content/village/generated/index.node";
import { shadowsOf } from "@/content/village/generated/shadows";
import { type Point, project, unproject } from "@/src/engine/core/projection";
import { artOf, bodyVisualOf } from "@/src/engine/scene/art";
import { drawnStage } from "@/src/engine/scene/buildings";
import { composeScene } from "@/src/engine/scene/compose";
import { groundArea, standingAt } from "@/src/engine/scene/ground";
import { islandAt } from "@/src/engine/scene/island";
import { round3 } from "@/src/engine/scene/round";
import { contactShadow, overlapArea, sailSweep, shadowPath } from "@/src/engine/scene/shadows";
import type { SceneInput } from "@/src/engine/scene/types";
import { groundTilePlan } from "@/tools/engine/generate-ground-raster";
import { landRect, stageShadowsGrid } from "@/tools/engine/generate-shadows";
import { plotsOf } from "@/tools/engine/places-check";
import { sceneOf } from "@/tools/engine/scene-cmd";

// Orientation: polygons are counter-clockwise AS SEEN ON SCREEN (y down), which is a NEGATIVE
// shoelace sum in map dp and, project() being orientation preserving, in grid units too.
const shoelace = (p: readonly Point[]) =>
  p.reduce((s, a, i) => {
    const b = p[(i + 1) % p.length] ?? a;
    return s + (a[0] * b[1] - b[0] * a[1]) / 2;
  }, 0);
const sorted = (p: readonly Point[]) =>
  p.map((a): Point => [round3(a[0]), round3(a[1])]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);

const maxed: SceneInput = JSON.parse(
  readFileSync(join(__dirname, "fixtures/engine/scene/every-building-max.json"), "utf8"),
);

describe("contactShadow", () => {
  // plot [0,0], 2x2, scale 1 (0.125 dp per art px), anchor [100, 200]: the front corner (2,2) is map (0,48),
  // so a footprint point (gx,gy) falls on art u = 100 + 192 (gx-gy), v = 200 + 96 (gx+gy) - 384.
  const base = { plot: [0, 0], footprint: [2, 2], scale: 1, anchor: [100, 200] } as const;

  test("an all-solid mask gives the sampled footprint's hull pushed +0.08 gx and -0.08 gy", () => {
    const poly = contactShadow({ ...base, solid: () => true });
    expect(sorted(poly)).toEqual([
      [0.08, -0.08],
      [0.08, 1.92],
      [2.08, -0.08],
      [2.08, 1.92],
    ]);
    expect(shoelace(poly)).toBeCloseTo(-4, 6);
  });

  test("a never-solid mask falls back to the footprint rectangle pushed the same", () => {
    const poly = contactShadow({ ...base, solid: () => false });
    expect(sorted(poly)).toEqual([
      [0.08, -0.08],
      [0.08, 1.92],
      [2.08, -0.08],
      [2.08, 1.92],
    ]);
    expect(shoelace(poly)).toBeLessThan(0);
  });

  test("only footprint points whose painting is opaque are kept", () => {
    const poly = contactShadow({ ...base, solid: (u) => u >= 100 - 0.5 });
    expect(sorted(poly)).toEqual([
      [0.08, -0.08],
      [2.08, -0.08],
      [2.08, 1.92],
    ]);
  });

  test("the mask is tested 2 art px above where the point falls", () => {
    // Opaque up to 2 px above the point at gx+gy = 2; without the shift those points fall outside.
    const poly = contactShadow({ ...base, solid: (_u, v) => v <= 200 - 384 + 192 - 2 + 0.5 });
    expect(sorted(poly)).toEqual([
      [0.08, -0.08],
      [0.08, 1.92],
      [2.08, -0.08],
    ]);
  });
});

describe("sailSweep", () => {
  test("a band along screen right through the footprint centre, half-length hypot(w, h) / 2 art px, 0.1 cell each side", () => {
    // 288x384 sheet: half-length 240 art px = 30 dp = 0.625 cell; pivot x = front x = centre x, so no shift.
    const poly = sailSweep({
      plot: [0, 0],
      footprint: [2, 2],
      scale: 1,
      anchor: [100, 200],
      sheet: { w: 288, h: 384 },
      pivot: [100, 50],
    });
    expect(sorted(poly)).toEqual([
      [0.275, 1.525],
      [0.475, 1.725],
      [1.525, 0.275],
      [1.725, 0.475],
    ]);
    expect(shoelace(poly)).toBeLessThan(0);
  });
});

describe("overlapArea", () => {
  test("a polygon inside the rect gives its own area", () => {
    expect(
      overlapArea(
        [
          [0.2, 0.2],
          [0.8, 0.2],
          [0.8, 0.8],
          [0.2, 0.8],
        ],
        [0, 0, 1, 1],
      ),
    ).toBeCloseTo(0.36, 9);
  });

  test("touching along an edge only is 0", () => {
    expect(
      overlapArea(
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
        [1, 0, 1, 1],
      ),
    ).toBeCloseTo(0, 12);
  });

  test("a partial overlap gives the shared area, whatever the winding", () => {
    const square: Point[] = [
      [0.5, 0.5],
      [1.5, 0.5],
      [1.5, 1.5],
      [0.5, 1.5],
    ];
    expect(overlapArea(square, [1, 1, 2, 2])).toBeCloseTo(0.25, 9);
    expect(overlapArea([...square].reverse(), [1, 1, 2, 2])).toBeCloseTo(0.25, 9);
  });
});

describe("shadowPath", () => {
  test("one closed subpath per polygon, in order, winding untouched", () => {
    expect(
      shadowPath([
        [
          [0, 0],
          [10, 0],
          [10, 5],
        ],
        [
          [20, 1.5],
          [30, 1.5],
          [30, 7],
        ],
      ]),
    ).toBe("M0,0L10,0L10,5ZM20,1.5L30,1.5L30,7Z");
  });

  test("numbers are rounded to 3 decimals and never -0", () => {
    expect(
      shadowPath([
        [
          [-0.0004, 1.23456],
          [2, 3],
          [4, 5],
        ],
      ]),
    ).toBe("M0,1.235L2,3L4,5Z");
  });
});

describe("the generated module of the forge", () => {
  const grid = () =>
    stageShadowsGrid(
      {
        ...JSON.parse(
          readFileSync(join(__dirname, "../content/village/buildings/forge/building.json"), "utf8"),
        ),
        plot: plotsOf(
          JSON.parse(readFileSync(join(__dirname, "../content/village/map/layout.json"), "utf8")),
        ).forge,
      },
      JSON.parse(
        readFileSync(join(__dirname, "../content/village/buildings/forge/masks.json"), "utf8"),
      ).masks,
    );
  const area = groundArea(content, 12);
  // G7-05 (Answer 3): a shadow lists the baked ground tiles its polygon meets, by entity id.
  const ground = groundTilePlan(area, content.mapMeta.zoom.groundPxPerDp);
  const decimals = (n: number) => round3(n) === n && !Object.is(n, -0);

  test("every stage holds the projected, rounded grid polygons, counter-clockwise on screen", () => {
    const shadows = shadowsOf("forge");
    expect(Object.keys(shadows).sort()).toEqual(
      Object.keys(content.buildingOf("forge").stages).sort(),
    );
    for (const [stage, polys] of Object.entries(grid())) {
      const s = shadows[stage];
      assert(s);
      expect(polys.length).toBeGreaterThan(0);
      expect(s.polygons).toEqual(polys.map((p) => p.map((c) => project(c).map(round3))));
      for (const p of s.polygons) expect(shoelace(p)).toBeLessThan(0);
    }
  });

  // a085f6efc drew the forge at 1.15 (1.25 before): its smaller solid painting samples a smaller hull (baked 61af3e4f7)
  test("the solid stage is pinned as a literal, not recomputed", () => {
    expect(shadowsOf("forge").solid).toEqual({
      path: "M91.84,244L83.84,252L83.84,256L123.84,276L155.84,260L159.84,254L155.84,244L123.84,228Z",
      polygons: [
        [
          [91.84, 244],
          [83.84, 252],
          [83.84, 256],
          [123.84, 276],
          [155.84, 260],
          [159.84, 254],
          [155.84, 244],
          [123.84, 228],
        ],
      ],
      tiles: ["ground:ground.raster@7,0", "ground:ground.raster@8,0"],
    });
  });

  test("path is shadowPath(polygons), tiles are the baked tile ids its polygon meets, floats have 3 decimals", () => {
    for (const [stage, s] of Object.entries(shadowsOf("forge"))) {
      expect(s.path).toBe(shadowPath(s.polygons));
      const meets = ground.flatMap((r, i) =>
        s.polygons.some((p) => clippedArea(p, r) > 1e-9) ? [tileId(i)] : [],
      );
      expect({ stage, tiles: s.tiles }).toEqual({ stage, tiles: meets });
      expect(meets.length).toBeGreaterThan(0);
      const pts = s.polygons.flat();
      expect(pts.flat().every(decimals)).toBe(true);
      expect(s.path).not.toContain("-0,");
      expect(s.path).not.toMatch(/-0[LZ]/);
    }
  });
});

// Sutherland-Hodgman against the rect: a polygon meets a rect when what is left inside has area, so a polygon
// that only touches its border, or a box that overlaps it while the polygon does not, is not a hit.
type Box = { x: number; y: number; w: number; h: number };
const tileId = (i: number) => `ground:ground.raster@${i},0`;
function clippedArea(poly: readonly Point[], r: Box): number {
  const keep: ((p: Point) => number)[] = [
    (p) => p[0] - r.x,
    (p) => r.x + r.w - p[0],
    (p) => p[1] - r.y,
    (p) => r.y + r.h - p[1],
  ];
  let out: Point[] = [...poly];
  for (const f of keep) {
    const from = out;
    out = [];
    from.forEach((a, i) => {
      const b = from[(i + 1) % from.length] as Point;
      const [fa, fb] = [f(a), f(b)];
      if (fa >= 0) out.push(a);
      if (fa >= 0 !== fb >= 0) {
        const t = fa / (fa - fb);
        out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      }
    });
  }
  return Math.abs(shoelace(out));
}

describe("every shipped shadow lists its baked tiles", () => {
  const plan = groundTilePlan(groundArea(content, 12), content.mapMeta.zoom.groundPxPerDp);
  const everyStage = readdirSync(join(__dirname, "../content/village/generated/shadows"))
    .filter((f) => f !== "index.ts")
    .flatMap((f) => {
      const id = f.slice(0, -".ts".length);
      return Object.entries(shadowsOf(id)).map(([stage, s]) => ({ id, stage, s }));
    });

  test("there are 15 baked tiles, the same area at every level", () => {
    expect(plan).toHaveLength(15);
    for (const n of [1, 6, 12]) expect(groundTilePlan(groundArea(content, n), 4)).toEqual(plan);
  });

  test("tiles are exactly the baked tile ids whose rect the polygon enters, in tile order", () => {
    expect(everyStage.length).toBeGreaterThan(0);
    for (const { id, stage, s } of everyStage)
      expect({ id, stage, tiles: s.tiles }).toEqual({
        id,
        stage,
        tiles: plan.flatMap((r, i) =>
          s.polygons.some((p) => clippedArea(p, r) > 1e-9) ? [tileId(i)] : [],
        ),
      });
  });

  // At the 255 dp plan, no shipped box meets a tile its polygon never enters (measured 2026-11-16, all 5 stages of
  // every building); the armory's grand, legendary and mythic shadows (x 127.84 to 219.84, y 276 to 324) are the
  // nearest case: they reach into tile 8 by 4 dp of height, and not into column 2, which ends at x = 127.
  test("the armory's grand, legendary and mythic shadows list tiles 8 and 13, nothing west of x = 127", () => {
    for (const stage of ["grand", "legendary", "mythic"])
      expect({ stage, tiles: shadowsOf("armory")[stage]?.tiles }).toEqual({
        stage,
        tiles: [tileId(8), tileId(13)],
      });
  });

  test("no shipped shadow lists a vector tile id any more", () => {
    for (const { s } of everyStage)
      expect(s.tiles.filter((t) => !t.startsWith("ground:ground.raster@"))).toEqual([]);
  });
});

describe("landRect: a contact shadow stops at the land's edge", () => {
  // a 2 x 2 plot at [7, -1]; land is the cells listed
  const land = (cells: string[]) => (x: number, y: number) => cells.includes(`${x},${y}`);
  test("the push past the east and north edges is kept where the next cells are land", () => {
    expect(landRect([7, -1], [2, 2], land(["9,-1", "9,0", "7,-2", "8,-2"]))).toEqual({
      x: 7,
      y: -2,
      w: 3,
      h: 3,
    });
  });
  test("an edge with one cell off the land is cut at the plot (827b0db4f: the quarry on the east edge)", () => {
    expect(landRect([7, -1], [2, 2], land(["9,0", "7,-2", "8,-2"]))).toEqual({
      x: 7,
      y: -2,
      w: 2,
      h: 3,
    });
    expect(landRect([7, -1], [2, 2], land(["9,-1", "9,0", "7,-2"]))).toEqual({
      x: 7,
      y: -1,
      w: 3,
      h: 2,
    });
  });
});

describe("a shadow stays on the island", () => {
  // The polygons are what the skirt bake draws (V01: nothing draws them flat any more).
  // Measured 2026-11-16: levels 1 to 7 are clean; at levels 8 to 12 building:high_road (the bridge) has 2 of its
  // 4 shadow vertices 1.72 dp off the island, over its own river art, where a bridge's shadow belongs. Pinned
  // exactly, so any other shadow leaving the island fails here.
  const offIsland = (n: number) => {
    const grid = islandAt(content, n, standingAt(content, n));
    const on = (x: number, y: number) => {
      const [gx, gy] = [x - grid.origin[0], y - grid.origin[1]];
      return (
        gx >= 0 &&
        gy >= 0 &&
        gx < grid.size[0] &&
        gy < grid.size[1] &&
        grid.data[gy * grid.size[0] + gx] === 1
      );
    };
    // a vertex on a cell corner belongs to the four cells around it
    const onIsland = (p: Point) => {
      const [u, v] = unproject(p);
      return [-1e-6, 1e-6].some((du) =>
        [-1e-6, 1e-6].some((dv) => on(Math.floor(u + du), Math.floor(v + dv))),
      );
    };
    const off: { id: string; vertices: number }[] = [];
    for (const e of Object.values(
      sceneOf({ n, light: "day", quality: "standard", day: 1 }).layers,
    ).flat()) {
      if (!e.traits?.shadow) continue;
      const vertices = e.traits.shadow.flat().filter((p) => !onIsland(p)).length;
      if (vertices > 0) off.push({ id: e.id, vertices });
    }
    return off;
  };

  // G8L-10c: levels 8 to 12 let the bridge's shadow leave by 2 vertices over its river while it stood at (19,11); at (18,17) it stays on the island too
  test.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])(
    "level %i: every vertex of every shadow polygon lies on an island cell",
    (n) => expect(offIsland(n)).toEqual([]),
  );
});

describe("composeScene picks the shadows", () => {
  const forge = (rank: number, options: Parameters<typeof composeScene>[2]) => {
    const scene = composeScene(
      { ...maxed, drawn: { forge: rank } as SceneInput["drawn"] },
      content,
      { index: "dev", ...options },
    );
    const e = scene.layers.objects.find((o) => o.id === "building:forge");
    assert(e);
    return e;
  };

  test.each([
    [4, "solid"],
    [10, "mythic"],
  ] as const)(
    "at rank %i the forge carries the polygons of its %s stage, none without the option",
    (rank, stage) => {
      const drawn = forge(rank, { shadows: shadowsOf });
      expect(drawn.traits.shadow).toEqual(shadowsOf("forge")[stage]?.polygons);
      expect(forge(rank, {}).traits.shadow).toBeUndefined();
    },
  );
});

describe("shadows on a stage that shares its visual", () => {
  test("the forge drawing solid with rough's painting carries solid's polygons, not rough's", () => {
    const forge = content.buildingOf("forge");
    // A first-match-by-visual lookup only goes wrong while rough is listed before solid.
    const keys = Object.keys(forge.stages);
    expect(keys.indexOf("rough")).toBeLessThan(keys.indexOf("solid"));
    const rough = forge.stages.rough;
    assert(rough);
    const rankOf = (stage: string) => {
      const entry = forge.ladder.find((e) => e.stage === stage);
      assert(entry);
      return entry.from.rank;
    };
    const sharing = {
      ...forge,
      stages: {
        ...forge.stages,
        solid: { ...forge.stages.solid, visual: rough.visual },
      },
    } as unknown as typeof forge;
    const shared = {
      ...content,
      buildingOf: (id: string) => (id === "forge" ? sharing : content.buildingOf(id)),
    } as typeof content;
    const poly = (n: number): Point[] => [
      [n, 0],
      [n + 1, 0],
      [n, 1],
    ];
    const fake = { path: "", tiles: [] };
    const shadows = () => ({
      rough: { ...fake, polygons: [poly(1)] },
      solid: { ...fake, polygons: [poly(2)] },
    });
    const shadowAt = (rank: number) => {
      const scene = composeScene(
        { ...maxed, drawn: { forge: rank } as SceneInput["drawn"] },
        shared,
        { index: "dev", shadows },
      );
      const e = scene.layers.objects.find((o) => o.id === "building:forge");
      assert(e);
      return e.traits.shadow;
    };
    expect(shadowAt(rankOf("solid"))).toEqual([poly(2)]);
    // And the last stage by visual is wrong too: drawing rough keeps rough's polygons.
    expect(shadowAt(rankOf("rough"))).toEqual([poly(1)]);
  });
});

describe("composeScene names the stage of each shadow", () => {
  test("every entity with traits.shadow carries the drawn stage and that stage's polygons", () => {
    const scene = composeScene(maxed, content, { shadows: shadowsOf });
    let checked = 0;
    for (const e of Object.values(scene.layers).flat()) {
      if (!e.traits.shadow) continue;
      const def = content.buildingOf(e.configId as string);
      assert(def);
      const stage = drawnStage(
        def,
        maxed.drawn[e.configId as keyof typeof maxed.drawn] ?? 0,
        0,
        maxed.light,
      )?.stage;
      expect(e.traits.shadowStage).toBe(stage);
      assert(e.traits.shadowStage);
      expect(e.traits.shadow).toEqual(shadowsOf(e.configId)[e.traits.shadowStage]?.polygons);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });
});

// V01 (2026-12-27): nothing draws `traits.shadow` flat any more, so a caster without a baked skirt would lose its shadow
describe("every cast shadow is baked in a skirt", () => {
  const cases = [
    ...Array.from({ length: 12 }, (_, k) => [k + 1, 10] as const),
    ...Array.from({ length: 9 }, (_, k) => [12, k + 1] as const),
  ];
  test.each(cases)(
    "level %i, rank %i: each caster owns a skirt with an image, day and night",
    (n, rank) => {
      const ranks = Object.fromEntries(standingAt(content, n).map((id) => [id, rank]));
      for (const light of ["day", "night"] as const) {
        const { ground, objects } = sceneOf({ n, light, quality: "rich", day: 1, ranks }).layers;
        const casters = objects.filter((e) => e.traits.shadow);
        expect(casters.length).toBeGreaterThan(0);
        const baked = ground.filter(
          (e) => e.kind === "skirt" && artOf(e, bodyVisualOf(e) ?? "", content, light),
        );
        expect(
          casters.filter((c) => !baked.some((s) => s.owner === c.id)).map((c) => c.id),
        ).toEqual([]);
      }
    },
  );
});
