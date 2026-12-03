/** @jest-environment node */

import assert from "node:assert/strict";
import { rawColors } from "@/constants/rawColors";
import * as content from "@/content/village/generated/index.node";
import { project, type Rect, tiles } from "@/src/engine/core/projection";
import {
  buildGround,
  GROUND_RATIO,
  type GroundCell,
  type GroundPaint,
  groundArea,
  groundCells,
  groundEntities,
  ISLAND_SHADOW_DY,
  RIM_REACH,
  standingAt,
} from "@/src/engine/scene/ground";
import { islandAt } from "@/src/engine/scene/island";
import type { BuildingId, Content } from "@/src/engine/scene/types";
import { DECAL_SHAPES } from "@/tools/engine/generate-ground";

const { layout, ambiances } = content.mapAt(12);
const O = layout.origin;
const biome = ambiances.biomes.default;
const V = biome.variants;
const LEVELS = [1, 6, 12];
const ALL = Array.from({ length: 12 }, (_, i) => i + 1);
const LAND = ["grass", "path", "tree", "rocks", "grove"];
const ids = Object.keys(layout.steps) as BuildingId[];
const stepOf = (id: string) => (layout.steps as Record<string, number>)[id] ?? 99;
const expectedStanding = (l: number) => ids.filter((id) => stepOf(id) <= l).sort();
const kindAt = (x: number, y: number): string | undefined => layout.ground[y - O]?.[x - O];
const levelAt = (x: number, y: number): number | null => layout.levels[y - O]?.[x - O] ?? null;
const grid = (l: number) => islandAt(content, l, expectedStanding(l) as BuildingId[]);
const onIsland = (g: ReturnType<typeof grid>, x: number, y: number): boolean => {
  const gx = x - g.origin[0];
  const gy = y - g.origin[1];
  if (gx < 0 || gy < 0 || gx >= g.size[0] || gy >= g.size[1]) return false;
  return g.data[gy * g.size[0] + gx] === 1;
};
const r1 = (n: number) => Math.round(n * 10) / 10;
const diamond = (x: number, y: number): string => {
  const cs = [
    [x, y],
    [x + 1, y],
    [x + 1, y + 1],
    [x, y + 1],
  ] as const;
  return `${cs.map((c, i) => `${i ? "L" : "M"}${project(c).map(r1).join(",")}`).join("")}Z`;
};
const footprintKeys = new Set<string>();
for (const id of content.buildingIds as BuildingId[]) {
  const corner = (layout.plots as Record<string, readonly number[]>)[id];
  const fp = content.footprints[id];
  if (!corner || !fp) continue;
  for (let dx = 0; dx < (fp[0] ?? 0); dx++)
    for (let dy = 0; dy < (fp[1] ?? 0); dy++)
      footprintKeys.add(`${(corner[0] ?? 0) + dx},${(corner[1] ?? 0) + dy}`);
}
const key = (c: readonly [number, number]) => `${c[0]},${c[1]}`;
const touches = (r: Rect, box: Rect) =>
  box.x <= r.x + r.w && box.x + box.w >= r.x && box.y <= r.y + r.h && box.y + box.h >= r.y;

const levelCells = (keep: (x: number, y: number) => boolean): [number, number][] => {
  const out: [number, number][] = [];
  for (let y = O; y < O + layout.size; y++)
    for (let x = O; x < O + layout.size; x++) if (keep(x, y)) out.push([x, y]);
  return out;
};
const corners = (x: number, y: number) =>
  (
    [
      [x, y],
      [x + 1, y],
      [x + 1, y + 1],
      [x, y + 1],
    ] as const
  ).map((c) => project(c));
const levelBox = (): [number, number, number, number] => {
  const pts = levelCells((x, y) => levelAt(x, y) !== null).flatMap(([x, y]) => corners(x, y));
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const ringOff = (g: ReturnType<typeof grid>, x: number, y: number, r: number): boolean => {
  for (let dx = -r; dx <= r; dx++)
    for (let dy = -r; dy <= r; dy++)
      if (Math.max(Math.abs(dx), Math.abs(dy)) === r && !onIsland(g, x + dx, y + dy)) return true;
  return false;
};
const rimOf = (g: ReturnType<typeof grid>, c: GroundCell): number => {
  if (!LAND.includes(c.kind) && c.kind !== "water") return 0;
  return [1, 2, 3].find((r) => ringOff(g, c.cell[0], c.cell[1], r)) ?? 0;
};
const holdsCell = (g: ReturnType<typeof grid>, t: Rect): boolean =>
  levelCells((x, y) => onIsland(g, x, y)).some(([x, y]) => {
    const [px, py] = project([x, y]);
    return touches(t, { x: px - 24, y: py, w: 48, h: 24 });
  });
const near = (x: number, y: number): boolean =>
  [
    [x + 1, y],
    [x - 1, y],
    [x, y + 1],
    [x, y - 1],
  ].some(([nx, ny]) => ["path", "bridge"].includes(kindAt(nx ?? 0, ny ?? 0) ?? ""));
const inRange = (v: number, lo: number, hi: number) => v >= lo && v <= hi;
const ONPATH = V.decals as Record<string, { onPath: boolean }>;

/** What is wrong with a cell's decal, as readable strings. */
function decalProblems(c: GroundCell): string[] {
  const d = c.decal;
  if (!d) return [];
  const flat = ["tuft", "flower", "tallGrass"].includes(d.kind);
  return [
    ["grass", "path"].includes(c.kind) ? "" : "decal kind cell",
    footprintKeys.has(key(c.cell)) ? "decal under footprint" : "",
    d.kind === "bush" || !(d.kind in V.decals) ? `decal kind ${d.kind}` : "",
    c.kind === "path" && !ONPATH[d.kind]?.onPath ? "decal not onPath" : "",
    inRange(d.a, 0.3, 0.7) && inRange(d.b, 0.3, 0.7) ? "" : "decal a/b",
    (flat ? d.rot === 0 : Number.isInteger(d.rot) && Math.abs(d.rot) <= 30) ? "" : "decal rot",
  ].filter(Boolean);
}

/** What is wrong with a cell's pebbles. */
function pebbleProblems(c: GroundCell): string[] {
  if (c.pebbles.length === 0) return [];
  const bad = c.kind !== "grass" || footprintKeys.has(key(c.cell)) || !near(c.cell[0], c.cell[1]);
  return [
    bad ? "pebbles cell" : "",
    ...c.pebbles.map(([u, v, z]) =>
      inRange(u, 0, 1) && inRange(v, 0, 1) && inRange(z, 0.6, 1.3) ? "" : "pebble range",
    ),
  ].filter(Boolean);
}
const decorProblems = (c: GroundCell) => [...decalProblems(c), ...pebbleProblems(c)];

// G8L-18b: re-pinned on the portrait layout (paliers.py levels on the new plots); levels 3 to 10 moved
// G8L-26: re-pinned on the final layout (island levels redrawn); levels 1 to 8 moved, 9 to 12 unchanged
const PINNED_RECTS: Record<number, unknown[]> = {
  1: [
    ["ground:1", { x: -298, y: -98, w: 341, h: 209 }],
    ["ground:2", { x: 42, y: -71, w: 221, h: 182 }],
    ["ground:4", { x: -430, y: 190, w: 133, h: 84 }],
    ["ground:5", { x: -298, y: 110, w: 341, h: 276 }],
    ["ground:6", { x: 42, y: 110, w: 260, h: 276 }],
  ],
  2: [
    ["ground:1", { x: -298, y: -98, w: 341, h: 209 }],
    ["ground:2", { x: 42, y: -71, w: 221, h: 182 }],
    ["ground:4", { x: -430, y: 110, w: 133, h: 164 }],
    ["ground:5", { x: -298, y: 110, w: 341, h: 300 }],
    ["ground:6", { x: 42, y: 110, w: 260, h: 300 }],
  ],
  3: [
    ["ground:1", { x: -298, y: -98, w: 341, h: 209 }],
    ["ground:2", { x: 42, y: -71, w: 284, h: 182 }],
    ["ground:4", { x: -430, y: 110, w: 133, h: 164 }],
    ["ground:5", { x: -298, y: 110, w: 341, h: 300 }],
    // 846e8aab1, the bake of the Dec 1 moves (armory, watchtower, dragon lair, observatory, arena), widens it 308 -> 341
    ["ground:6", { x: 42, y: 110, w: 341, h: 300 }],
  ],
  4: [
    ["ground:0", { x: -374, y: -110, w: 77, h: 221 }],
    ["ground:1", { x: -298, y: -170, w: 341, h: 281 }],
    ["ground:2", { x: 42, y: -110, w: 341, h: 221 }],
    ["ground:4", { x: -518, y: 110, w: 221, h: 240 }],
    ["ground:5", { x: -298, y: 110, w: 341, h: 341 }],
    ["ground:6", { x: 42, y: 110, w: 341, h: 341 }],
    ["ground:7", { x: 382, y: 226, w: 40, h: 124 }],
  ],
  5: [
    ["ground:0", { x: -374, y: -110, w: 77, h: 221 }],
    ["ground:1", { x: -298, y: -170, w: 341, h: 281 }],
    ["ground:2", { x: 42, y: -158, w: 341, h: 269 }],
    ["ground:3", { x: 382, y: -62, w: 40, h: 112 }],
    ["ground:4", { x: -518, y: 110, w: 221, h: 264 }],
    ["ground:5", { x: -298, y: 110, w: 341, h: 341 }],
    ["ground:6", { x: 42, y: 110, w: 341, h: 341 }],
    ["ground:7", { x: 382, y: 202, w: 64, h: 148 }],
  ],
  6: [
    ["ground:0", { x: -374, y: -110, w: 77, h: 221 }],
    ["ground:1", { x: -298, y: -170, w: 341, h: 281 }],
    ["ground:2", { x: 42, y: -158, w: 341, h: 269 }],
    ["ground:3", { x: 382, y: -62, w: 40, h: 148 }],
    ["ground:4", { x: -518, y: 110, w: 221, h: 264 }],
    ["ground:5", { x: -298, y: 110, w: 341, h: 341 }],
    ["ground:6", { x: 42, y: 110, w: 341, h: 341 }],
    ["ground:7", { x: 382, y: 202, w: 64, h: 148 }],
  ],
  7: [
    ["ground:0", { x: -494, y: -110, w: 197, h: 221 }],
    ["ground:1", { x: -298, y: -170, w: 341, h: 281 }],
    ["ground:2", { x: 42, y: -158, w: 341, h: 269 }],
    ["ground:3", { x: 382, y: -62, w: 64, h: 148 }],
    ["ground:4", { x: -518, y: 110, w: 221, h: 264 }],
    ["ground:5", { x: -298, y: 110, w: 341, h: 341 }],
    ["ground:6", { x: 42, y: 110, w: 341, h: 341 }],
    ["ground:7", { x: 382, y: 202, w: 64, h: 148 }],
    ["ground:9", { x: -182, y: 450, w: 225, h: 56 }],
    ["ground:10", { x: 42, y: 450, w: 92, h: 56 }],
  ],
  8: [
    ["ground:0", { x: -494, y: -110, w: 197, h: 221 }],
    ["ground:1", { x: -298, y: -182, w: 341, h: 293 }],
    ["ground:2", { x: 42, y: -158, w: 341, h: 269 }],
    ["ground:3", { x: 382, y: -62, w: 64, h: 173 }],
    ["ground:4", { x: -518, y: 110, w: 221, h: 264 }],
    ["ground:5", { x: -298, y: 110, w: 341, h: 341 }],
    ["ground:6", { x: 42, y: 110, w: 341, h: 341 }],
    ["ground:7", { x: 382, y: 110, w: 64, h: 240 }],
    ["ground:9", { x: -182, y: 450, w: 225, h: 68 }],
    ["ground:10", { x: 42, y: 450, w: 140, h: 68 }],
  ],
  9: [
    ["ground:0", { x: -494, y: -110, w: 197, h: 221 }],
    ["ground:1", { x: -298, y: -230, w: 341, h: 341 }],
    ["ground:2", { x: 42, y: -230, w: 341, h: 341 }],
    ["ground:3", { x: 382, y: -62, w: 64, h: 173 }],
    ["ground:4", { x: -518, y: 110, w: 221, h: 264 }],
    ["ground:5", { x: -298, y: 110, w: 341, h: 341 }],
    ["ground:6", { x: 42, y: 110, w: 341, h: 341 }],
    ["ground:7", { x: 382, y: 110, w: 64, h: 240 }],
    ["ground:9", { x: -182, y: 450, w: 225, h: 68 }],
    ["ground:10", { x: 42, y: 450, w: 140, h: 68 }],
  ],
  10: [
    ["ground:0", { x: -638, y: -110, w: 341, h: 221 }],
    ["ground:1", { x: -298, y: -230, w: 341, h: 341 }],
    ["ground:2", { x: 42, y: -230, w: 341, h: 341 }],
    ["ground:3", { x: 382, y: -62, w: 64, h: 173 }],
    ["ground:4", { x: -638, y: 110, w: 341, h: 288 }],
    ["ground:5", { x: -298, y: 110, w: 341, h: 341 }],
    ["ground:6", { x: 42, y: 110, w: 341, h: 341 }],
    ["ground:7", { x: 382, y: 110, w: 88, h: 240 }],
    ["ground:9", { x: -182, y: 450, w: 225, h: 68 }],
    ["ground:10", { x: 42, y: 450, w: 140, h: 68 }],
  ],
  11: [
    ["ground:0", { x: -638, y: -110, w: 341, h: 221 }],
    ["ground:1", { x: -298, y: -230, w: 341, h: 341 }],
    ["ground:2", { x: 42, y: -230, w: 341, h: 341 }],
    ["ground:3", { x: 382, y: -62, w: 64, h: 173 }],
    ["ground:4", { x: -638, y: 110, w: 341, h: 288 }],
    ["ground:5", { x: -298, y: 110, w: 341, h: 341 }],
    ["ground:6", { x: 42, y: 110, w: 341, h: 341 }],
    ["ground:7", { x: 382, y: 110, w: 112, h: 240 }],
    ["ground:9", { x: -182, y: 450, w: 225, h: 68 }],
    ["ground:10", { x: 42, y: 450, w: 140, h: 68 }],
  ],
  12: [
    ["ground:0", { x: -638, y: -110, w: 341, h: 221 }],
    ["ground:1", { x: -298, y: -230, w: 341, h: 341 }],
    ["ground:2", { x: 42, y: -230, w: 341, h: 341 }],
    ["ground:3", { x: 382, y: -62, w: 64, h: 173 }],
    ["ground:4", { x: -638, y: 110, w: 341, h: 288 }],
    ["ground:5", { x: -298, y: 110, w: 341, h: 341 }],
    ["ground:6", { x: 42, y: 110, w: 341, h: 341 }],
    ["ground:7", { x: 382, y: 110, w: 136, h: 240 }],
    ["ground:9", { x: -182, y: 450, w: 225, h: 68 }],
    ["ground:10", { x: 42, y: 450, w: 140, h: 68 }],
  ],
};

describe("ground area and standing", () => {
  test("standingAt lists the ids with layout.steps <= level, sorted", () => {
    for (const l of ALL) expect(standingAt(content, l)).toEqual(expectedStanding(l));
  });

  test("groundArea is the diamond bbox of every level cell grown by reach, rounded out", () => {
    const [x0, y0, x1, y1] = levelBox();
    const g = RIM_REACH + ISLAND_SHADOW_DY;
    const x = Math.floor(x0 - g);
    const y = Math.floor(y0 - g);
    expect(groundArea(content, 12)).toEqual({
      x,
      y,
      w: Math.ceil(x1 + g) - x,
      h: Math.ceil(y1 + g) - y,
    });
  });
});

describe("ground tiles", () => {
  test("tile ids index the full tiling, rects fit 1024 px and the area, and only holding tiles stay", () => {
    const area = groundArea(content, 12);
    const full = tiles(GROUND_RATIO, area);
    for (const l of LEVELS) {
      const g = grid(l);
      const level = buildGround(content, l, DECAL_SHAPES);
      expect(level.villageLevel).toBe(l);
      expect(level.area).toEqual(area);
      expect(level.tiles.length).toBeGreaterThan(0);
      for (const t of level.tiles) {
        const idx = Number(t.id.replace("ground:", ""));
        expect(t.id).toBe(`ground:${idx}`);
        // Trimmed to what the tile draws: inside its slot of the tiling.
        const slot = full[idx];
        assert(slot);
        expect(t.rect.x).toBeGreaterThanOrEqual(slot.x);
        expect(t.rect.y).toBeGreaterThanOrEqual(slot.y);
        expect(t.rect.x + t.rect.w).toBeLessThanOrEqual(slot.x + slot.w);
        expect(t.rect.y + t.rect.h).toBeLessThanOrEqual(slot.y + slot.h);
        expect(t.rect.w).toBeLessThanOrEqual(Math.floor(1024 / GROUND_RATIO));
        expect(t.rect.h).toBeLessThanOrEqual(Math.floor(1024 / GROUND_RATIO));
        expect(t.rect.x).toBeGreaterThanOrEqual(area.x);
        expect(t.rect.y).toBeGreaterThanOrEqual(area.y);
        expect(t.rect.x + t.rect.w).toBeLessThanOrEqual(area.x + area.w);
        expect(t.rect.y + t.rect.h).toBeLessThanOrEqual(area.y + area.h);
        // A tile holds an island cell, or only the stream runs through it.
        const holds = holdsCell(g, t.rect) || t.streamed;
        expect({ id: t.id, holds }).toEqual({ id: t.id, holds: true });
      }
    }
  });

  test("the stream flags of the tiles at levels 1 and 12 (the rects are in PINNED_RECTS)", () => {
    const flags = (l: number) =>
      buildGround(content, l, DECAL_SHAPES).tiles.map((t) => [t.id, t.streamed] as const);
    expect(flags(1)).toEqual([
      ["ground:1", true],
      ["ground:2", true],
      ["ground:4", true],
      ["ground:5", true],
      ["ground:6", false],
    ]);
    expect(flags(12)).toEqual([
      ["ground:0", false],
      ["ground:1", true],
      ["ground:2", true],
      ["ground:3", false],
      ["ground:4", true],
      ["ground:5", true],
      ["ground:6", false],
      ["ground:7", false],
      ["ground:9", false],
      ["ground:10", false],
    ]);
  });

  test.each(ALL)("level %i: every vertex of the stream band lies in a streamed tile", (l) => {
    const g = buildGround(content, l, DECAL_SHAPES);
    const pts = [...g.stream.band.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(
      (m) => [Number(m[1]), Number(m[2])] as const,
    );
    expect(pts.length).toBeGreaterThan(0);
    const tol = 0.5;
    const out = pts.filter(
      ([x, y]) =>
        !g.tiles.some(
          (t) =>
            t.streamed &&
            x >= t.rect.x - tol &&
            x <= t.rect.x + t.rect.w + tol &&
            y >= t.rect.y - tol &&
            y <= t.rect.y + t.rect.h + tol,
        ),
    );
    expect(out).toEqual([]);
  });

  test.each(ALL)("level %i: the tile rects are pinned exactly", (l) => {
    expect(buildGround(content, l, DECAL_SHAPES).tiles.map((t) => [t.id, t.rect])).toEqual(
      PINNED_RECTS[l],
    );
  });

  test.each(ALL)(
    "level %i: a tile holds every stream cell centre it covers, and only those tiles are streamed",
    (l) => {
      const w = content.waterConfig();
      const centres = [...w.water, ...w.bridges, ...w.waterfalls].map(([x, y]) =>
        project([(x ?? 0) + 0.5, (y ?? 0) + 0.5]),
      );
      const { tiles: ts } = buildGround(content, l, DECAL_SHAPES);
      const inside = (c: readonly number[], r: Rect) =>
        (c[0] ?? 0) >= r.x &&
        (c[0] ?? 0) <= r.x + r.w &&
        (c[1] ?? 0) >= r.y &&
        (c[1] ?? 0) <= r.y + r.h;
      expect(centres.filter((c) => !ts.some((t) => inside(c, t.rect)))).toEqual([]);
      const want = ts.filter((t) => centres.some((c) => inside(c, t.rect))).map((t) => t.id);
      expect(ts.filter((t) => t.streamed).map((t) => t.id)).toEqual(want);
    },
  );

  test("tile ids at a level are a subset of the next level's", () => {
    let prev = new Set(buildGround(content, 1, DECAL_SHAPES).tiles.map((t) => t.id));
    expect(prev.size).toBeGreaterThan(0);
    for (const l of ALL.slice(1)) {
      const next = new Set(buildGround(content, l, DECAL_SHAPES).tiles.map((t) => t.id));
      expect({ l, missing: [...prev].filter((id) => !next.has(id)) }).toEqual({ l, missing: [] });
      prev = next;
    }
  });
});

describe("ground cells", () => {
  const grassColours = V.grass.map((g) => g.colour) as string[];

  test("kind, patch and rim follow the layout and the island", () => {
    for (const l of LEVELS) {
      const g = grid(l);
      const cells = groundCells(content, l, DECAL_SHAPES);
      const expected = levelCells((x, y) => onIsland(g, x, y));
      expect(cells.map((c) => [c.cell[0], c.cell[1]])).toEqual(expected);
      const got = cells.map((c) => ({
        cell: c.cell,
        kind: c.kind,
        patchOk: LAND.includes(c.kind) ? grassColours.includes(c.patch ?? "") : c.patch === null,
        rim: c.rim,
      }));
      const want = cells.map((c) => ({
        cell: c.cell,
        kind: kindAt(c.cell[0], c.cell[1]),
        patchOk: true,
        rim: rimOf(g, c),
      }));
      expect(got).toEqual(want);
    }
  });

  test("decals and pebbles respect footprints, kinds and ranges, and exist at level 12", () => {
    const cells = groundCells(content, 12, DECAL_SHAPES);
    expect(cells.flatMap(decorProblems)).toEqual([]);
    expect(cells.some((c) => c.decal !== null)).toBe(true);
    expect(cells.some((c) => c.pebbles.length > 0)).toBe(true);
  });

  test("a cell keeps its patch, decal and pebbles at every level it is on the island", () => {
    const strip = (c: GroundCell) => ({ patch: c.patch, decal: c.decal, pebbles: c.pebbles });
    for (const l of ALL.slice(0, 11)) {
      const a = new Map(groundCells(content, l, DECAL_SHAPES).map((c) => [key(c.cell), strip(c)]));
      expect(a.size).toBeGreaterThan(0);
      const next = groundCells(content, l + 1, DECAL_SHAPES).filter((c) => a.has(key(c.cell)));
      expect(next.map((c) => strip(c))).toEqual(next.map((c) => a.get(key(c.cell))));
    }
  });

  test("the same content gives the same ground, another biome seed another patch list", () => {
    expect(buildGround(content, 6, DECAL_SHAPES)).toEqual(buildGround(content, 6, DECAL_SHAPES));
    const copy = structuredClone({
      map: content.mapAt(12),
      footprints: content.footprints,
    }) as unknown as {
      map: { ambiances: { biomes: { default: { variants: { seed: number } } } } };
      footprints: Content["footprints"];
    };
    copy.map.ambiances.biomes.default.variants.seed += 1;
    const patches = (c: Pick<Content, "mapAt" | "footprints">) =>
      groundCells(c, 12, DECAL_SHAPES).map((x) => x.patch);
    expect(
      patches({ mapAt: () => copy.map, footprints: copy.footprints } as unknown as Pick<
        Content,
        "mapAt" | "footprints"
      >),
    ).not.toEqual(patches(content));
  });
});

describe("ground paints", () => {
  const colourKeys = new Set(Object.keys(rawColors));
  const dark = V.darkening;
  const stages: ((p: GroundPaint) => boolean)[] = [
    (p) => p.fill === biome.ground.grass && p.opacity === 1 && !p.clip && p.stroke === null,
    ...V.grass.map(
      (g) => (p: GroundPaint) => p.fill === g.colour && p.opacity === 1 && p.clip && !p.stroke,
    ),
    ...[3, 2, 1].map(
      (r) => (p: GroundPaint) =>
        p.fill === dark.colour && p.opacity === dark.opacities[r - 1] && p.clip,
    ),
    (p) => p.fill === dark.colour && p.opacity === dark.opacities[0] && !p.clip && !p.stroke,
    (p) =>
      p.fill === V.pathEdge &&
      !p.clip &&
      p.stroke?.colour === biome.ground.ink &&
      p.stroke.width === V.pebbleRing.stroke,
    ...Object.entries(V.decals)
      .filter(([k]) => k !== "bush")
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(
        ([, d]) =>
          (p: GroundPaint) =>
            p.fill === d.colour &&
            !p.clip &&
            p.stroke?.colour === biome.ground.ink &&
            p.stroke.width === d.stroke,
      ),
  ];

  const orderProblems = (t: { id: string; paints: readonly GroundPaint[] }): string[] => {
    const out: string[] = [];
    let i = 0;
    for (const p of t.paints) {
      while (i < stages.length && !stages[i]?.(p)) i++;
      if (i >= stages.length || p.d.length === 0) out.push(`${t.id} ${p.fill}`);
      i++;
    }
    return out;
  };

  test("a tile's paints follow the fixed order, with colours from rawColors and no empty path", () => {
    const all = LEVELS.flatMap((l) => buildGround(content, l, DECAL_SHAPES).tiles);
    expect(all.flatMap(orderProblems)).toEqual([]);
    expect(all.reduce((n, t) => n + t.paints.length, 0)).toBeGreaterThan(0);
    for (const p of all.flatMap((t) => [...t.paints, ...t.world])) {
      expect({ fill: p.fill, ok: colourKeys.has(p.fill) }).toEqual({ fill: p.fill, ok: true });
      expect(colourKeys.has(p.stroke?.colour ?? "isoInk")).toBe(true);
    }
  });

  // G8-04: no floor rectangle, so the painted terrain shows round the island and no frame-wide seam cuts it
  test("a tile's world is the island's cast shadow alone, no floor rectangle", () => {
    for (const t of buildGround(content, 6, DECAL_SHAPES).tiles) {
      expect(t.world).toHaveLength(1);
      const [shadow] = t.world;
      assert(shadow);
      expect(shadow.fill).toBe(biome.ground.plinthShadow);
      expect(shadow.clip).toBe(false);
      expect(shadow.d.startsWith("M")).toBe(true);
    }
  });

  test("a tile's island holds the diamonds of the island cells near it, in M..L..Z form", () => {
    const campfire = layout.plots.campfire;
    const one = buildGround(content, 1, DECAL_SHAPES);
    expect(one.tiles.some((t) => t.island.includes(diamond(campfire[0], campfire[1])))).toBe(true);
    const g = grid(1);
    const far = levelCells((x, y) => (levelAt(x, y) ?? 0) > 1 && !onIsland(g, x, y))[0];
    assert(far);
    expect(one.tiles.some((t) => t.island.includes(diamond(far[0], far[1])))).toBe(false);
    const bare = one.tiles.filter((t) => t.world.length === 0);
    // A tile with no island cell ships no island path and no world: only the stream runs there.
    expect(bare.map((t) => [t.id, t.island, t.streamed])).toEqual([["ground:4", "", true]]);
    for (const t of one.tiles.filter((x) => x.world.length > 0))
      expect(t.island).toMatch(/^(M-?[\d.]+,-?[\d.]+(L-?[\d.]+,-?[\d.]+){3}Z)+$/);
  });
});

describe("ground entities", () => {
  test("each tile yields a ground and a world entity with static, non-blocking poses", () => {
    const ground = buildGround(content, 6, DECAL_SHAPES);
    const entities = groundEntities(ground);
    expect(entities).toHaveLength(2 * ground.tiles.length);
    expect(ground.tiles.length).toBeGreaterThan(0);
    for (const t of ground.tiles) {
      const world = t.id.replace("ground:", "world:");
      const pair = [
        ["ground", t.id],
        ["world", world],
      ] as const;
      for (const [kind, id] of pair) {
        expect(entities.find((e) => e.id === id)).toEqual({
          id,
          kind,
          layer: kind,
          pose: t.rect,
          configId: t.id,
          slot: [],
          rankRule: "static",
          blocks: "none",
          footprint: { corner: [0, 0], size: [0, 0] },
          traits: {},
        });
      }
    }
  });
});

describe("ground path strings", () => {
  // Every subpath a closed run of M, L, Q or T commands with plain numbers: no NaN, no Infinity.
  const WELL_FORMED = /^(M[-\d.,LQT ]+Z)+$/;

  test("every paint, world and island path is well-formed at every level", () => {
    for (const l of ALL)
      for (const t of buildGround(content, l, DECAL_SHAPES).tiles) {
        // A stream-only tile has no island cell: no island path, no world.
        const ds = [
          ...(t.world.length > 0 ? [t.island] : []),
          ...t.paints.map((p) => p.d),
          ...t.world.map((p) => p.d),
        ];
        const bad = ds.filter((d) => !WELL_FORMED.test(d)).map((d) => d.slice(0, 60));
        expect({ l, id: t.id, bad }).toEqual({ l, id: t.id, bad: [] });
      }
  });

  // The lawn subpath that runs from corner a to corner c of a cell's exposed side, as points.
  const sideBulge = (d: string, a: readonly number[], c: readonly number[]) => {
    const pt = (q: readonly number[]) => `${q[0]},${q[1]}`;
    return d
      .split("Z")
      .filter((sub) => /^M[-\d.,L]+$/.test(sub))
      .map((sub) => sub.slice(1).split("L"))
      .filter((pts) => pts.length > 4 && pts.includes(pt(a)) && pts.includes(pt(c)))
      .map((pts) => pts.map((q) => q.split(",").map(Number)));
  };
  // Signed distance of q from the line a-c, positive on the side away from `centre`.
  const outward = (q: number[], a: readonly number[], c: readonly number[], centre: number[]) => {
    const cross = (p: readonly number[]) =>
      ((c[0] ?? 0) - (a[0] ?? 0)) * ((p[1] ?? 0) - (a[1] ?? 0)) -
      ((c[1] ?? 0) - (a[1] ?? 0)) * ((p[0] ?? 0) - (a[0] ?? 0));
    const len = Math.hypot((c[0] ?? 0) - (a[0] ?? 0), (c[1] ?? 0) - (a[1] ?? 0));
    return (Math.sign(-cross(centre)) * cross(q)) / len;
  };

  const northBulgesOk = (where: (x: number, y: number) => boolean) => {
    const g = grid(12);
    const cell = groundCells(content, 12, DECAL_SHAPES).find(
      (c) => where(c.cell[0], c.cell[1]) && !onIsland(g, c.cell[0], c.cell[1] - 1),
    );
    assert(cell);
    const [gx, gy] = cell.cell;
    const a = project([gx, gy]);
    const c = project([gx + 1, gy]);
    const far = project([gx + 1, gy + 1]);
    const centre = [(a[0] + far[0]) / 2, (a[1] + far[1]) / 2];
    const tile = buildGround(content, 12, DECAL_SHAPES).tiles.find((t) =>
      t.island.includes(`M${a[0]},${a[1]}L`),
    );
    assert(tile);
    const lawn = tile.paints[0];
    assert(lawn);
    // Each bulge as [lowest, highest] distance from its side: never inward, risen, at most 24 dp.
    return sideBulge(lawn.d, a, c).map((pts) => {
      const heights = pts.map((q) => outward(q, a, c, centre));
      const low = Math.min(...heights);
      const high = Math.max(...heights);
      return low >= -0.1 && high > 1 && high <= 24.1;
    });
  };

  test("a rim cell at negative grid indices gets an outward north bulge of at most 24 dp, in the lawn", () => {
    const ok = northBulgesOk((x, y) => x < 0 && y < 0);
    expect(ok.length).toBeGreaterThan(0);
    expect(ok.every(Boolean)).toBe(true);
  });

  // A side in the middle of a lobe starts above its corner: the subpath must still close through both corners.
  test("a rim cell at positive gx gets an outward north bulge through both corners, in the lawn", () => {
    const ok = northBulgesOk((x) => x > 0);
    expect(ok.length).toBeGreaterThan(0);
    expect(ok.every(Boolean)).toBe(true);
  });
});
