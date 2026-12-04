/** @jest-environment node */

// G5-35: the stream drawn whole (docs/architecture/engine/questions/G5-35.md).
// Field names pinned for the builder: `GroundLevel.stream = { band, banks, core }`, all SVG path
// `d` strings in map coordinates; `banks` has one outline per `water.bank` step, in step order.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "@/content/village/generated/index.node";
import { project } from "@/src/engine/core/projection";
import { composeScene } from "@/src/engine/scene/compose";
import { islandOn } from "@/src/engine/scene/fields";
import { buildGround } from "@/src/engine/scene/ground";
import type { Content, Entity, SceneInput } from "@/src/engine/scene/types";
import { waterChain } from "@/src/engine/scene/water";
import { DECAL_SHAPES } from "@/tools/engine/generate-ground";
import { allProduction } from "./fixtures/engine/production";

type Stream = { band: string; banks: string[]; core: string };
const streamOf = (level: number): Stream => buildGround(content, level, DECAL_SHAPES).stream;

const maxed: SceneInput = JSON.parse(
  readFileSync(join(__dirname, "fixtures/engine/scene/every-building-max.json"), "utf8"),
);
const inputAt = (level: number): SceneInput => ({
  ...maxed,
  village: { ...maxed.village, villageLevel: level },
});
const LEVELS = Array.from({ length: 12 }, (_, i) => i + 1);
type C = readonly [number, number];
const key = ([x, y]: C) => `${x},${y}`;
const water = content.waterConfig();
const CHAIN: C[] = [...water.water, ...water.bridges, ...water.waterfalls] as unknown as C[];
const { layout } = content.mapAt(12);
const levelAt = ([x, y]: C) => layout.levels[y - layout.origin]?.[x - layout.origin] ?? null;
const inGrid = ([x, y]: C) =>
  x >= layout.origin &&
  y >= layout.origin &&
  x < layout.origin + layout.size &&
  y < layout.origin + layout.size;
const offMap = (c: C) => !inGrid(c) || levelAt(c) === null;
const onStream = (water as unknown as { onStream?: string[] }).onStream ?? [];
type ShippedStream = Stream & {
  paints: Record<
    "day" | "night",
    { d: string; fill: string; opacity: number; clip: false; stroke: null }[]
  >;
};
const sceneAt = (level: number) => composeScene(inputAt(level), content as unknown as Content);
const ribbonOf = (es: readonly Entity[]) => es.filter((e) => e.configId === "water.ribbon");
const cellsOf = (e: Entity): C[] => {
  const [cx, cy] = e.footprint.corner;
  const [w, h] = e.footprint.size;
  return Array.from({ length: w * h }, (_, i): C => [cx + (i % w), cy + Math.floor(i / w)]);
};

describe("stream ribbon, whole at every level", () => {
  test.each(LEVELS)("level %i: every cell of every bridge footprint is a ribbon cell", (level) => {
    const scene = sceneAt(level);
    const ribbon = new Set(ribbonOf(scene.layers.ground).map((e) => key(e.footprint.corner)));
    const bridgeEntities = scene.layers.objects.filter((e) => e.kind === "bridge");
    const footprints = [
      ...water.bridges.map(([x, y]) => [[x, y] as C]),
      ...bridgeEntities.map(cellsOf),
    ].flat();
    expect(footprints.length).toBeGreaterThan(0);
    expect(footprints.filter((c) => !ribbon.has(key(c)))).toEqual([]);
  });

  test.each(LEVELS)(
    "level %i: the ribbon is one simple 4-connected path from map edge to map edge",
    (level) => {
      const cells = ribbonOf(sceneAt(level).layers.ground).map((e) => e.footprint.corner as C);
      const set = new Set(cells.map(key));
      const nbrs = (c: C) =>
        (
          [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ] as const
        )
          .map(([dx, dy]): C => [c[0] + dx, c[1] + dy])
          .filter((n) => set.has(key(n)));
      const ends = cells.filter((c) => nbrs(c).length === 1);
      expect(set.size).toBe(cells.length);
      expect(ends.length).toBe(2);
      expect(cells.filter((c) => nbrs(c).length > 2)).toEqual([]);
      // connected: walking from one end reaches every cell
      const seen = new Set<string>();
      let prev: C | null = null;
      let at: C | undefined = ends[0];
      while (at) {
        seen.add(key(at));
        const p: C | null = prev;
        const next: C | undefined = nbrs(at).find((n) => !p || key(n) !== key(p));
        prev = at;
        at = next;
      }
      expect(seen.size).toBe(cells.length);
      for (const end of ends) {
        const before = nbrs(end)[0] as C;
        const beyond: C = [end[0] + (end[0] - before[0]), end[1] + (end[1] - before[1])];
        expect(offMap(beyond)).toBe(true);
      }
    },
  );

  test.each(LEVELS)("level %i: a waterfall cell stays on the ribbon", (level) => {
    // [2,0] turned from water into a waterfall: the chain still runs through it
    const withFall = {
      ...content,
      waterConfig: () => ({
        ...water,
        water: water.water.filter(([x, y]) => key([x, y]) !== "2,0"),
        waterfalls: [[2, 0]],
      }),
    } as unknown as Content;
    const ribbon = ribbonOf(composeScene(inputAt(level), withFall).layers.ground);
    expect(ribbon.map((e) => key(e.footprint.corner as C))).toContain("2,0");
  });

  test.each(LEVELS)(
    "level %i: one ribbon id per chain cell, reflections only on the island",
    (level) => {
      const ribbon = ribbonOf(sceneAt(level).layers.ground);
      const on = islandOn(content, level);
      expect(ribbon.map((e) => e.id).sort()).toEqual(
        CHAIN.map(([x, y]) => `ground:water.ribbon@${x},${y}`).sort(),
      );
      const off = ribbon.filter((e) => !on(...(e.footprint.corner as C)));
      expect(off.flatMap((e) => e.traits.effects ?? [])).toEqual([]);
      const islandWater = ribbon.filter(
        (e) =>
          on(...(e.footprint.corner as C)) &&
          (water.water as unknown as C[]).some((c) => key(c) === key(e.footprint.corner as C)),
      );
      // 77950a409 un-parked the ribbon's reflections (StreamGlints draws them): island water carries shimmer and nothing else.
      expect(islandWater.length).toBeGreaterThan(0);
      const uses = islandWater.flatMap((e) => (e.traits.effects ?? []).map((f) => f.use));
      expect(uses.length).toBeGreaterThan(0);
      expect(uses.filter((u) => !u.startsWith("shimmer."))).toEqual([]);
    },
  );
});

describe("stream content", () => {
  test("water.json carries [2,-8] and [2,-7] so the top end reaches the map edge", () => {
    const keys = (water.water as unknown as C[]).map(key);
    expect(keys).toContain("2,-8");
    expect(keys).toContain("2,-7");
  });

  test("water.json names the decor whose foot sits on the stream by design", () => {
    expect(onStream).toEqual(["decor:bosquet_b@2,-7", "decor:pecheur_1@2,13"]);
  });

  test.each(LEVELS)(
    "level %i: no decor or painted-forest footprint covers a ribbon cell, but the onStream ones",
    (level) => {
      const scene = composeScene(inputAt(level), allProduction(content as unknown as Content));
      const ribbon = new Set(ribbonOf(scene.layers.ground).map((e) => key(e.footprint.corner)));
      expect(ribbon.has("2,-7")).toBe(true);
      const hits = Object.values(scene.layers)
        .flat()
        .filter((e) => e.kind === "decor" || e.kind === "forest")
        .filter((e) => !onStream.includes(e.id))
        .filter((e) => cellsOf(e).some((c) => ribbon.has(key(c))))
        .map((e) => e.id);
      expect(hits).toEqual([]);
    },
  );
});

describe("stream colours and paints shipped by the ground module", () => {
  const STREAM = {
    band: { day: "isoEauVive", night: "isoEauNuit" },
    bank: { day: "isoTerreSombre", night: "isoTerreSombreNuit" },
    core: { day: "isoEcumeVive", night: "isoEauNuitCoeur" },
    coreOpacity: { day: 0.35, night: 1 },
  };

  test("water.json carries the stream colours and the core opacity", () => {
    expect((water as unknown as { stream?: unknown }).stream).toEqual(STREAM);
  });

  test.each(LEVELS)("level %i: stream.paints is banks, band, core, in both lights", (level) => {
    const s = buildGround(content, level, DECAL_SHAPES).stream as unknown as ShippedStream;
    for (const light of ["day", "night"] as const) {
      const paint = (d: string, fill: string, opacity: number) => ({
        d,
        fill,
        opacity,
        clip: false,
        stroke: null,
      });
      expect(s.paints[light]).toEqual([
        ...s.banks.map((d, i) =>
          paint(d, STREAM.bank[light], water.bank[i]?.opacity ?? Number.NaN),
        ),
        paint(s.band, STREAM.band[light], 1),
        paint(s.core, STREAM.core[light], STREAM.coreOpacity[light]),
      ]);
      expect(s.paints[light]).toHaveLength(water.bank.length + 2);
    }
  });

  test("Ground.tsx no longer calls streamPaints nor draws stream.paints[light]: the stream is baked into the tile images", () => {
    const src = readFileSync(
      join(__dirname, "../components/village/engine/layers/Ground.tsx"),
      "utf8",
    );
    expect(src).not.toMatch(/streamPaints/);
    expect(src).not.toMatch(/stream\.paints\[/);
  });
});

describe("waterChain refuses a broken chain", () => {
  const cfg = (w: C[]) => ({ water: w, bridges: [], waterfalls: [] }) as never;
  test("the real config is one chain of every cell", () => {
    expect(waterChain(water).length).toBe(CHAIN.length);
  });
  test("a gap throws", () => {
    expect(() =>
      waterChain(
        cfg([
          [0, 0],
          [1, 0],
          [3, 0],
          [4, 0],
        ]),
      ),
    ).toThrow();
  });
  test("a branch throws", () => {
    expect(() =>
      waterChain(
        cfg([
          [0, 0],
          [1, 0],
          [2, 0],
          [1, 1],
          [1, -1],
        ]),
      ),
    ).toThrow();
  });
});

describe("stream band computed by the ground generator", () => {
  test.each(LEVELS)("level %i: band, one bank per water.bank step, and a core", (level) => {
    const s = streamOf(level);
    expect(s.banks.length).toBe(water.bank.length);
    for (const d of [s.band, s.core, ...s.banks]) expect(d).toMatch(/^M[^A-Za-z]*[LCQ]/);
    expect(new Set([s.band, s.core, ...s.banks]).size).toBe(s.banks.length + 2);
  });

  test.each(LEVELS)(
    "level %i: a ground tile lies under every stream cell, island or not",
    (level) => {
      const { tiles } = buildGround(content, level, DECAL_SHAPES);
      const uncovered = CHAIN.filter(([x, y]) => {
        const [cx, cy] = project([x + 0.5, y + 0.5]);
        return !tiles.some(
          (t) =>
            cx >= t.rect.x &&
            cx <= t.rect.x + t.rect.w &&
            cy >= t.rect.y &&
            cy <= t.rect.y + t.rect.h,
        );
      });
      expect(uncovered).toEqual([]);
      expect(streamOf(level).band).not.toBe("");
    },
  );
});

describe("stream ribbon fade and bank order", () => {
  const fake = (patch: (w: typeof water) => object): Content =>
    ({ ...content, waterConfig: () => ({ ...water, ...patch(water) }) }) as unknown as Content;

  test("water.ribbon.fade is 2 in content", () => {
    expect((water.ribbon as unknown as { fade?: number }).fade).toBe(2);
  });

  test("buildStream reads ribbon.fade: another fade gives another band", () => {
    const other = fake((w) => ({ ribbon: { ...w.ribbon, fade: 5 } }));
    expect(buildGround(other, 12, DECAL_SHAPES).stream.band).not.toBe(streamOf(12).band);
  });

  test("banks are painted outer to inner whatever the water.bank order", () => {
    const reversed = fake((w) => ({ bank: [...w.bank].reverse() }));
    const paints = (c: Content) =>
      (buildGround(c, 12, DECAL_SHAPES).stream as unknown as ShippedStream).paints.day;
    const real = paints(content as unknown as Content);
    const rev = paints(reversed);
    const banks = water.bank.length;
    expect(rev.slice(0, banks).map((p) => p.d)).toEqual(real.slice(0, banks).map((p) => p.d));
    // each bank keeps its own opacity, outer (largest step) first
    const outerFirst = [...water.bank].sort((a, b) => b.step - a.step);
    expect(outerFirst.map((b) => b.opacity)).toEqual([0.4, 0.75]);
    expect(rev.slice(0, banks).map((p) => p.opacity)).toEqual(outerFirst.map((b) => b.opacity));
    expect(real.slice(0, banks).map((p) => p.opacity)).toEqual(outerFirst.map((b) => b.opacity));
    // the first bank drawn is the widest outline: the one a lone largest-step bank gives
    const widestOnly = fake((w) => ({ bank: [outerFirst[0] as (typeof w.bank)[number]] }));
    expect(real[0]?.d).toBe(paints(widestOnly)[0]?.d);
  });
});
