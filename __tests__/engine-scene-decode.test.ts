/** @jest-environment node */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "@/content/village/generated/index.node";
import { type BudgetLine, budget, type RenderEnv } from "@/src/engine/scene/budget";
import { drawnStage } from "@/src/engine/scene/buildings";
import { composeScene } from "@/src/engine/scene/compose";
import { overlayCost, SLOT_PART_COSTS } from "@/src/engine/scene/costs";
import { decodeReport, decodeSize, type ImageHost, imageHosts } from "@/src/engine/scene/decode";
import type { Content, Scene, SceneInput } from "@/src/engine/scene/types";
import { allProduction } from "./fixtures/engine/production";

// The numbers of the contract, written out here so the test does not read what it checks.
const STEPS = [0.6, 1, 1.75, 2.667];
// 2026-11-30: level 1 is 0.7 (1.06 before), perf DECISIONS row 10 (layout.json zoom.decode[1])
const DECODE = [0.636, 0.7, 1.75, 2.2];
const HYST = 0.06;
const TOP = STEPS.length - 1;
const DENSITIES = ["2", "2.625", "3"] as const;
const MB = (px: number) => (px * 4) / 2 ** 20;

const maxed: SceneInput = JSON.parse(
  readFileSync(join(__dirname, "fixtures/engine/scene/every-building-max.json"), "utf8"),
);
const steps = content.mapAt(12).layout.steps as Record<string, number>;
const ranksAt = (level: number) =>
  Object.fromEntries(
    Object.keys(maxed.drawn).map((id) => [
      id,
      (steps[id] ?? 99) <= level ? Math.min(10, level) : 0,
    ]),
  ) as SceneInput["drawn"];
const input = (light: "day" | "night"): SceneInput => ({
  ...maxed,
  drawn: ranksAt(12),
  light,
  quality: "rich",
  village: { ...maxed.village, villageLevel: 12, buildings: ranksAt(12) },
});
const level12 = (light: "day" | "night") => composeScene(input(light), content);
const VIEWPORT = { w: 425, h: 946 };
const zoneSize = (vp = VIEWPORT) => ({
  w: (1.25 * vp.w) / ((STEPS[TOP - 1] ?? 1) * (1 - HYST)),
  h: (1.25 * vp.h) / ((STEPS[TOP - 1] ?? 1) * (1 - HYST)),
});

const touches = (h: ImageHost, z: { x: number; y: number; w: number; h: number }) =>
  h.rect.x < z.x + z.w &&
  h.rect.x + h.rect.w > z.x &&
  h.rect.y < z.y + z.h &&
  h.rect.y + h.rect.h > z.y;
// Decoded MB with the top-level zone at (zx, zy): inside hosts at the top factor, the rest at level 1.
const mbWithZone = (
  hosts: readonly ImageHost[],
  zx: number,
  zy: number,
  zs: { w: number; h: number },
  density: number,
) => {
  let px = 0;
  for (const h of hosts) {
    const factor = DECODE[touches(h, { x: zx, y: zy, ...zs }) ? TOP : 1] ?? 0;
    const s = decodeSize(h.layout, h.source, density, null, factor);
    px += s.w * s.h;
  }
  return MB(px);
};

const scene0 = () => ({ x: 0, y: 0, w: 10, h: 10 });

describe("decodeSize", () => {
  test("px is the layout dp times density times factor, rounded", () => {
    expect(decodeSize({ w: 100, h: 50 }, null, 2.625, null, 1.06)).toEqual({ w: 278, h: 139 });
  });

  test("a source smaller than the decode caps both sides with the same ratio", () => {
    // 100 x 50 dp at 3 x 2.2 is 660 x 330 px; the source is 200 x 80, so k = 80 / 330
    expect(decodeSize({ w: 100, h: 50 }, { w: 200, h: 80 }, 3, null, 2.2)).toEqual({
      w: 160,
      h: 80,
    });
  });

  test("a source larger than the decode changes nothing", () => {
    expect(decodeSize({ w: 100, h: 100 }, { w: 2000, h: 2000 }, 3, null, 1)).toEqual({
      w: 300,
      h: 300,
    });
  });

  test("a cap below the density replaces it, a cap above does not", () => {
    expect(decodeSize({ w: 100, h: 100 }, null, 3, 1.5, 1)).toEqual({ w: 150, h: 150 });
    expect(decodeSize({ w: 100, h: 100 }, null, 3, 4, 1)).toEqual({ w: 300, h: 300 });
  });
});

const host = (over: Partial<ImageHost> & { x?: number; y?: number; w?: number; h?: number }) => {
  const { x = 0, y = 0, w = 100, h = 100, ...rest } = over;
  return {
    entity: "e",
    asset: null,
    layout: { w, h },
    rect: { x, y, w, h },
    source: null,
    opacity: 1,
    ground: false,
    ...rest,
  } satisfies ImageHost;
};

describe("decodeReport, hand-made hosts", () => {
  const A = host({ entity: "a", x: 0 });
  const B = host({ entity: "b", x: 150 });
  const C = host({ entity: "c", x: 1000 });
  const env = (zoomLevel: number, zone = { x: 0, y: 0, w: 160, h: 160 }) => ({
    density: 2,
    decodeCap: null,
    zoomLevel,
    zone,
    viewport: { w: 210.56, h: 210.56 },
  });

  test("below the top level every host decodes at its level", () => {
    const r = decodeReport([A, B, C], content, env(1));
    expect(r.pairs).toEqual(["140x140"]);
  });

  test("at the top level the hosts in the zone take the top factor, the others level 1", () => {
    const r = decodeReport([A, B, C], content, env(TOP, { x: -10, y: 0, w: 100, h: 50 }));
    expect([...r.pairs].sort()).toEqual(["140x140", "440x440"]);
    const apart = decodeReport([A, B, C], content, env(TOP, { x: 200, y: 0, w: 40, h: 40 }));
    expect([...apart.pairs].sort()).toEqual(["140x140", "440x440"]);
    const none = decodeReport([A, B, C], content, env(TOP, { x: 500, y: 500, w: 40, h: 40 }));
    expect(none.pairs).toEqual(["140x140"]);
  });

  test("assetPairs tells two assets of one size apart, pairs does not", () => {
    const hosts = [
      host({ entity: "a", asset: "one" }),
      host({ entity: "b", asset: "one" }),
      host({ entity: "c", asset: "two" }),
    ];
    const r = decodeReport(hosts, content, env(1));
    expect(r.pairs).toHaveLength(1);
    expect(r.assetPairs).toHaveLength(2);
  });

  test("a host under full opacity counts as dimmed, a ground one also as dimmedGround", () => {
    const hosts = [
      host({ entity: "a", opacity: 0.5 }),
      host({ entity: "b", opacity: 0.5, ground: true }),
      host({ entity: "c" }),
    ];
    const r = decodeReport(hosts, content, env(1));
    expect(r.dimmed).toBe(2);
    expect(r.dimmedGround).toBe(1);
  });

  test("mb at the top level puts the zone where it costs most, checked by hand", () => {
    // Zone 160 x 160 dp: viewport 210.56 x 1.25 / (1.75 x 0.94). It reaches A and B together
    // (x in (-10, 100)), so A and B decode at 2.2 x 2 = 440 px and C at 0.7 x 2 = 140 px.
    const r = decodeReport([A, B, C], content, env(TOP));
    const best = MB(2 * 440 * 440 + 140 * 140);
    expect(r.mb["2"][TOP]).toBeCloseTo(best, 9);
    // below the top, no zone: every host at its level
    expect(r.mb["2"][1]).toBeCloseTo(MB(3 * 140 * 140), 9);
    expect(r.mb["2"][0]).toBeCloseTo(MB(3 * Math.round(100 * 2 * 0.636) ** 2), 9);
    expect(r.mb["2"]).toHaveLength(STEPS.length);
  });

  test("mb at the top level equals a brute force over a fine grid of zone positions", () => {
    const hosts = [
      host({ entity: "a", x: 0, y: 0, w: 120, h: 90 }),
      host({ entity: "b", x: 140, y: 30, w: 60, h: 200 }),
      host({ entity: "c", x: 90, y: 250, w: 300, h: 40 }),
      host({ entity: "d", x: 400, y: 0, w: 80, h: 80 }),
    ];
    const vp = { w: 200, h: 180 };
    const z = zoneSize(vp);
    const e = { ...env(TOP), viewport: vp };
    const r = decodeReport(hosts, content, e);
    for (const d of DENSITIES) {
      let brute = 0;
      for (let zx = -z.w; zx <= 500; zx += 0.5)
        for (let zy = -z.h; zy <= 300; zy += 0.5) {
          brute = Math.max(brute, mbWithZone(hosts, zx, zy, z, Number(d)));
        }
      expect(r.mb[d][TOP]).toBeCloseTo(brute, 9);
    }
  });

  test("mb never decreases when the density goes up", () => {
    const r = decodeReport([A, B, C], content, env(TOP));
    for (let l = 0; l < STEPS.length; l++) {
      expect(r.mb["2.625"][l] ?? 0).toBeGreaterThanOrEqual(r.mb["2"][l] ?? Number.NaN);
      expect(r.mb["3"][l] ?? 0).toBeGreaterThanOrEqual(r.mb["2.625"][l] ?? Number.NaN);
    }
  });

  test("the decode cap lowers mb", () => {
    // three 100 dp hosts at level 1: 100 x 3 x 0.7 = 210 px open, 100 x 1.5 x 0.7 = 105 px capped
    const open = decodeReport([A, B, C], content, env(1)).mb["3"][1];
    const capped = decodeReport([A, B, C], content, { ...env(1), decodeCap: 1.5 }).mb["3"][1];
    expect(open).toBeCloseTo(MB(3 * 210 * 210), 9);
    expect(capped).toBeCloseTo(MB(3 * 105 * 105), 9);
  });
});

describe("imageHosts, a water entity", () => {
  test("a waterfall fall body host has the fall painting as asset and source", () => {
    const scene = level12("day");
    const base = Object.values(scene.layers)
      .flat()
      .find((e) => e.kind === "building");
    assert(base);
    const water = {
      ...base,
      id: "water:fall",
      kind: "water" as const,
      slot: [{ part: "body" as const, visual: "fall" }],
      traits: {},
    };
    const hosts = imageHosts(
      { ...scene, layers: { ...scene.layers, objects: [water] } },
      content,
      "day",
    ).filter((h) => h.entity === water.id);
    const fall = content.waterConfig().pieces.waterfall.fall.day;
    expect(hosts).toContainEqual(
      expect.objectContaining({ asset: fall.key, source: { w: fall.w, h: fall.h } }),
    );
  });
});

describe("decodeReport, bad zoom level", () => {
  test.each([[4], [-1], [1.5]])("zoomLevel %p throws", (zoomLevel) => {
    const env = { density: 2, decodeCap: null, zoomLevel, zone: scene0(), viewport: VIEWPORT };
    expect(() => decodeReport([host({})], content, env)).toThrow(
      `zoom level ${zoomLevel} outside 0..3`,
    );
  });

  // Content the schema refuses, so only a hand-made zoom block reaches these guards.
  const withZoom = (zoom: { steps: number[]; decode: number[]; hysteresis: number }) =>
    ({ ...content, mapMeta: { ...content.mapMeta, zoom } }) as never;
  const at = (zoomLevel: number) => ({
    density: 2,
    decodeCap: null,
    zoomLevel,
    zone: scene0(),
    viewport: VIEWPORT,
  });

  test("a decode list shorter than steps throws at the missing level", () => {
    const short = withZoom({ steps: [1, 2], decode: [1], hysteresis: 0 });
    expect(() => decodeReport([host({})], short, at(1))).toThrow("no decode factor for level 1");
  });

  test("a single zoom step throws", () => {
    const one = withZoom({ steps: [1], decode: [1], hysteresis: 0 });
    expect(() => decodeReport([host({})], one, at(0))).toThrow("zoom.steps needs two steps");
  });
});

describe("imageHosts, level 12 day", () => {
  const scene = level12("day");
  let cached: ImageHost[] | undefined;
  const hostsOf = () => {
    cached ??= imageHosts(scene, content, "day");
    return cached;
  };
  const fairphone: RenderEnv = {
    density: 2.625,
    viewport: VIEWPORT,
    zoomLevel: TOP,
    zone: scene.bounds,
  };

  test("there is one host per image the budget counts", () => {
    const total = budget(scene, null, "rich", fairphone, content).total.images;
    expect(total).toBeGreaterThan(0);
    // the coins' discs and laurels are bundled app art, drawn at a screen size: images the budget counts, hosts the
    // decode (content paintings at a layout size) does not
    const bundled = scene.layers.overlay.reduce((n, e) => n + overlayCost(e, "day").images, 0);
    expect(bundled).toBeGreaterThan(0);
    expect(hostsOf()).toHaveLength(total - bundled);
  });

  test("a building body host has the content painting as asset and source", () => {
    expect(SLOT_PART_COSTS.body.images).toBe(1);
    const entities = Object.values(scene.layers).flat();
    const b = entities.find((e) => e.kind === "building" && e.slot.some((p) => p.part === "body"));
    assert(b);
    const def = content.buildingOf(b.configId);
    assert(def);
    const drawn = drawnStage(def, input("day").drawn[b.configId as never] ?? 0, 0, "day");
    assert(drawn);
    const mine = hostsOf().filter((h) => h.entity === b.id);
    const body = mine.find((h) => h.source !== null);
    assert(body);
    expect(body.asset).not.toBeNull();
    expect(body.source).toEqual({ w: drawn.img.w, h: drawn.img.h });
    expect(body.layout).toEqual({ w: b.pose.w, h: b.pose.h });
    expect(body.rect).toEqual(b.pose);
    expect(body.opacity).toBe(1);
    expect(body.ground).toBe(false);
  });

  // G7-15: a skirt patch and its pieces sit in the ground band too
  test("ground hosts are the world, ground, forest, decor and skirt kinds", () => {
    const kinds = new Map(
      Object.values(scene.layers)
        .flat()
        .map((e) => [e.id, e.kind]),
    );
    for (const h of hostsOf())
      expect(h.ground).toBe(
        ["world", "terrain", "ground", "forest", "decor", "skirt", "skirtPiece"].includes(
          kinds.get(h.entity) ?? "",
        ),
      );
  });

  test("mb at the top level is at least mb at every sampled zone position", () => {
    const r = decodeReport(hostsOf(), content, { ...fairphone, density: 2.625, decodeCap: null });
    const z = zoneSize();
    const b = scene.bounds;
    let worst = 0;
    for (let zx = b.x - z.w; zx <= b.x + b.w; zx += z.w / 4)
      for (let zy = b.y - z.h; zy <= b.y + b.h; zy += z.h / 4) {
        const mb = mbWithZone(hostsOf(), zx, zy, z, 2.625);
        worst = Math.max(worst, mb);
        expect(r.mb["2.625"][TOP] ?? 0).toBeGreaterThanOrEqual(mb - 1e-9);
      }
    expect(worst).toBeGreaterThan(0);
  });
});

describe("imageHosts, level 12 day, decor and forest art flagged production: true", () => {
  const flagged = allProduction(content as Content);
  const scene = composeScene(input("day"), flagged);

  test("ground hosts are the world, terrain, ground, forest, decor and skirt kinds, and decor, skirt and terrain are seen, no forest", () => {
    const kinds = new Map(
      Object.values(scene.layers)
        .flat()
        .map((e) => [e.id, e.kind]),
    );
    const hosts = imageHosts(scene, flagged, "day");
    for (const h of hosts)
      expect(h.ground).toBe(
        ["world", "terrain", "ground", "forest", "decor", "skirt", "skirtPiece"].includes(
          kinds.get(h.entity) ?? "",
        ),
      );
    const seen = new Set(hosts.filter((h) => h.ground).map((h) => kinds.get(h.entity)));
    // the stamped forest masses are off at every level (FOREST_FROM 13, decor.ts): the painted woods are world tiles
    expect(seen.has("decor") && seen.has("skirt") && seen.has("terrain")).toBe(true);
    expect(seen.has("forest")).toBe(false);
  });
});

describe("budget decode lines, level 12", () => {
  const cases = (["day", "night"] as const).map((l) => [l] as const);
  test.each(cases)(
    "%s: distinctDecodePairs is the distinct decode sizes, within the ceiling",
    (light) => {
      const scene: Scene = level12(light);
      const env: RenderEnv = {
        density: 2.625,
        viewport: VIEWPORT,
        zoomLevel: TOP,
        zone: scene.bounds,
        light,
      };
      const r = budget(scene, null, "rich", env, content);
      const q = content.mapMeta.quality.rich;
      // a host outside the zone (the world terrain reaches past the bounds) decodes at level 1, as decodeReport says
      const sizes = new Set(
        imageHosts(scene, content, light).map((h) => {
          const s = decodeSize(
            h.layout,
            h.source,
            2.625,
            q.decodeCapPxPerDp ?? null,
            DECODE[touches(h, scene.bounds) ? TOP : 1] ?? 0,
          );
          return `${s.w}x${s.h}`;
        }),
      );
      expect(r.lines.distinctDecodePairs).toEqual({
        value: sizes.size,
        ceiling: q.distinctDecodePairs,
        ok: true,
      });
      expect(r.lines.dimmedImageHosts).toEqual({ value: 0, ceiling: q.dimmedImageHosts, ok: true });
      expect(r.lines.dimmedGround).toEqual({ value: 0, ceiling: 0, ok: true });
      const assetPairs = new Set(
        imageHosts(scene, content, light).map((h) => {
          const s = decodeSize(
            h.layout,
            h.source,
            2.625,
            q.decodeCapPxPerDp ?? null,
            DECODE[touches(h, scene.bounds) ? TOP : 1] ?? 0,
          );
          return `${h.asset ?? h.entity}@${s.w}x${s.h}`;
        }),
      );
      expect(r.decode.assetPairs).toBe(assetPairs.size);
    },
  );

  test("lite decodes under its cap: its mb equals the report at cap 1.5 and is below rich", () => {
    const scene = level12("day");
    const env: RenderEnv = { density: 2.625, viewport: VIEWPORT, zoomLevel: 1, zone: scene.bounds };
    const lite = budget(scene, null, "lite", env, content);
    const rich = budget(scene, null, "rich", env, content);
    expect(content.mapMeta.quality.lite.decodeCapPxPerDp).toBe(1.5);
    const want = decodeReport(imageHosts(scene, content, "day"), content, {
      density: 2.625,
      decodeCap: 1.5,
      zoomLevel: 1,
      zone: scene.bounds,
      viewport: VIEWPORT,
    });
    expect(lite.decode.mb["3"][1]).toBe(want.mb["3"][1]);
    expect(lite.decode.mb["3"][1] ?? Number.NaN).toBeLessThan(rich.decode.mb["3"][1] ?? 0);
  });

  test("notCounted no longer holds the decode keys", () => {
    const scene = level12("day");
    const env: RenderEnv = { density: 2.625, viewport: VIEWPORT, zoomLevel: 1, zone: scene.bounds };
    const r = budget(scene, null, "rich", env, content);
    expect(r.notCounted).toEqual([
      "growthCommitMs",
      "growthCommitProps",
      "lifeAfterTouchMs",
      "reactionsPerFrame",
      "sheetFps",
    ]);
  });
});

describe("budget decodedMb line, any density", () => {
  const at = (density: number) => {
    const scene = level12("day");
    const env: RenderEnv = { density, viewport: VIEWPORT, zoomLevel: TOP, zone: scene.bounds };
    const r = budget(scene, null, "rich", env, content);
    const line = (r.lines as Record<string, BudgetLine | undefined>).decodedMb;
    assert(line);
    return { line, mb: r.decode.mb };
  };

  test("at density 2, 2.625 and 3 the value is the report's mb at the zoom level", () => {
    const two = at(2);
    expect(two.line.value).toBe(two.mb["2"][TOP]);
    const mid = at(2.625);
    expect(mid.line.value).toBe(mid.mb["2.625"][TOP]);
    const three = at(3);
    expect(three.line.value).toBe(three.mb["3"][TOP]);
  });

  test("at a density outside the three columns it is finite, positive, and grows with density (rich, no cap)", () => {
    const [d15, d2, d3] = [at(1.5).line.value, at(2).line.value, at(3).line.value];
    for (const v of [d15, d2, d3]) {
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThan(0);
    }
    expect(d15).toBeLessThan(d2);
    expect(d2).toBeLessThan(d3);
  });
});
