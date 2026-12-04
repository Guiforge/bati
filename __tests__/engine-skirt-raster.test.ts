/** @jest-environment node */

// G7-15: each building's earth patch is rasterised once at content build time into its own small day and night
// image, shipped in `art.skirts` and named by `skirtsConfig()`. Generated content does not exist yet, so these
// read it through typed helpers and fail at runtime until it does.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { rawColors } from "@/constants/rawColors";
import * as app from "@/content/village/generated/index.app";
import * as dev from "@/content/village/generated/index.dev";
import * as node from "@/content/village/generated/index.node";
import { project, unproject } from "@/src/engine/core/projection";
import { bodyVisualOf } from "@/src/engine/scene/art";
import type { Entity } from "@/src/engine/scene/types";
import {
  type BakedSkirt,
  bakeSkirt,
  generateSkirtModules,
  POOL_LIGHT,
  SKIRTS_DIR,
  skirtInputDigest,
  skirtProvenance,
  skirtsToBake,
  withSkirtProvenance,
  YARD_LAY,
  YARD_PAVED,
  yardRaster,
  yardsOf,
} from "@/tools/engine/generate-skirts";
import { gradeNightGround } from "@/tools/engine/ground-night";
import { renderInstalled } from "@/tools/engine/png/index";
import { sceneOf } from "@/tools/engine/scene-cmd";

// Bakes and decodes PNGs, which CI runs once the render libraries are installed.
jest.setTimeout(60_000);

const ROOT = join(__dirname, "..");
// CI does not run `npm run render:setup`: the webp encoder runs wherever the renderer is installed.
const withRender = renderInstalled() ? test : test.skip;

type Img = { key: string; w: number; h: number };
type Config = Record<string, { day: Img; night: Img }>;
const skirtsConfig = (): Config =>
  (node as unknown as { skirtsConfig: () => Config }).skirtsConfig();
const artSkirts = (
  index: unknown,
): Record<string, Record<"day" | "night", { src: unknown; w: number; h: number }>> =>
  (index as { art: { skirts: never } }).art.skirts;

const K = 2; // SKIRT_PX_PER_DP, half the ground's 4 (G8L-15)
// The skirts to bake, and their bake, are pure and only read: worked out once for the file, where every test asked
// again (the bake of every skirt in both lights is most of this suite's time).
let bakeList: Entity[] | undefined;
const toBake = (): Entity[] => {
  bakeList ??= skirtsToBake();
  return bakeList;
};
const level12 = () => sceneOf({ n: 12, light: "day", quality: "standard", day: 1 });
const skirtsOf12 = (): Entity[] => level12().layers.ground.filter((e) => e.kind === "skirt");
const pixel = (r: { w: number; data: Uint8Array }, px: number, py: number) => {
  const i = (Math.floor(py) * r.w + Math.floor(px)) * 4;
  return [...r.data.slice(i, i + 4)];
};
/** The alpha of every pixel on a raster's border. */
const borderAlphas = (r: { w: number; h: number; data: Uint8Array }) =>
  Array.from({ length: r.w * r.h }, (_, n) => n)
    .filter((n) => n % r.w === 0 || n % r.w === r.w - 1 || n < r.w || n >= r.w * (r.h - 1))
    .map((n) => r.data[n * 4 + 3] ?? 0);
const hex = (name: string) => {
  const raw = (rawColors as Record<string, string>)[name];
  assert(raw);
  return [1, 3, 5].map((i) => Number.parseInt(raw.slice(i, i + 2), 16));
};

describe("what is baked", () => {
  // G8L-41: one image per skirt and stage, its cast shadow baked in (the visual is `<id>#<stage>`): every skirt id of
  // level 12 is baked, once for each stage the app can draw (110 in all), and each visual once
  test("skirtsToBake is every skirt id of level 12, once for each stage", () => {
    const baked = toBake();
    expect(new Set(baked.map((e) => e.id))).toEqual(new Set(skirtsOf12().map((e) => e.id)));
    const visuals = baked.map((e) => bodyVisualOf(e));
    // the count moves with the buildings' stages (110 on 2026-11-29, 113 on 2026-12-04): it is the committed skirt
    // index's, each visual once
    const committed = Object.keys(skirtsConfig()).length;
    expect(committed).toBeGreaterThan(100);
    expect(visuals.length).toBe(committed);
    expect(new Set(visuals).size).toBe(committed);
  });
});

describe("one skirt's raster", () => {
  const entity = () => {
    const e = toBake()[0];
    assert(e);
    return e;
  };

  withRender("is ceil(pose * 2) pixels in both lights", () => {
    const e = entity();
    for (const light of ["day", "night"] as const) {
      const r = bakeSkirt(e, light);
      expect([r.w, r.h]).toEqual([Math.ceil(e.pose.w * K), Math.ceil(e.pose.h * K)]);
      expect([r.raster.w, r.raster.h]).toEqual([r.w, r.h]);
    }
  });

  // 2026-12-04: the pose is padded to an 8 dp grid (distinctDecodePairs); the padding paints nothing
  withRender("is transparent right of and below its painted box", () => {
    const e = toBake().find(
      (s) => Math.ceil((s.traits.painted?.[0] ?? 0) * K) < Math.ceil(s.pose.w * K),
    );
    assert(e?.traits.painted);
    const [pw, ph] = e.traits.painted.map((v) => Math.ceil(v * K)) as [number, number];
    for (const light of ["day", "night"] as const) {
      const r = bakeSkirt(e, light).raster;
      const outside = Array.from({ length: r.w * r.h }, (_, n) => n)
        .filter((n) => n % r.w >= pw || Math.floor(n / r.w) >= ph)
        .reduce((sum, n) => sum + (r.data[n * 4 + 3] ?? 0), 0);
      expect(outside).toBe(0);
    }
  });

  test("every trophy has a painted yard whose box holds its footprint's centre", () => {
    const yards = yardsOf();
    for (const e of toBake()) {
      const y = yards[e.configId];
      assert(y, `no yard for ${e.configId}`);
      // the yard's own corner: where its building stood when it was painted (the keep's, G8L-68, moved since; the
      // engine lays a yard by its building's corner, which the next test holds)
      const [cx, cy] = project([
        y.corner[0] + e.footprint.size[0] / 2,
        y.corner[1] + e.footprint.size[1] / 2,
      ]);
      expect([cx > y.box.x, cx < y.box.x + y.box.w, cy > y.box.y, cy < y.box.y + y.box.h]).toEqual([
        true,
        true,
        true,
        true,
      ]);
    }
  });

  withRender(
    "every trophy's yard lies under its building where it stands now, even when it has moved",
    () => {
      // G8L-16: the yard is placed by its building's footprint corner, not by the map box it was painted over
      for (const e of toBake()) {
        // a stage YARD_PAVED names lays no yard (the mythic campfire's brazier stands on its own flagstones)
        if (YARD_PAVED[e.configId]?.includes((bodyVisualOf(e) ?? "").split("#")[1] ?? "")) continue;
        const [w, h] = [Math.ceil(e.pose.w * K), Math.ceil(e.pose.h * K)];
        const r = yardRaster(e, w, h, K);
        // a moved building whose yard stayed at the old map box had an empty skirt (engine-png-skirt on wave4)
        const painted = Array.from({ length: w * h }, (_, n) => r.data[n * 4 + 3] ?? 0).filter(
          (v) => v > 0,
        ).length;
        // G8L-41: the pose also holds the building's cast shadow, so a yard is a small share of it (0.8 % for the
        // wizard tower): the test is that it is not empty, as a yard left at its old map box would be
        expect([e.configId, painted > (w * h) / 200]).toEqual([e.configId, true]);
      }
    },
  );

  withRender(
    "by day is its yard: at most the lay's opacity, reaching it, and nothing on the image's border",
    () => {
      const e = entity();
      const r = bakeSkirt(e, "day").raster;
      const alphas = Array.from({ length: r.w * r.h }, (_, n) => r.data[n * 4 + 3] ?? 0);
      expect(alphas.reduce((m, a) => Math.max(m, a), 0)).toBe(Math.round(YARD_LAY.opacity * 255));
      expect(borderAlphas(r).filter((a) => a > 0)).toEqual([]);
    },
  );

  withRender(
    "by night is the yard through the night grade, lit by the scene's lights, warm in front of the footprint",
    () => {
      const e = entity();
      const w = Math.ceil(e.pose.w * K);
      const h = Math.ceil(e.pose.h * K);
      const graded = yardRaster(e, w, h, K);
      gradeNightGround(graded, e.pose, K, 12);
      const night = bakeSkirt(e, "night").raster;
      const [cx, cy] = e.footprint.corner;
      const [sx, sy] = e.footprint.size;
      // where the night is warmer than the graded yard alone. G8L-79: the yard takes every light of the max night scene
      // that lights the ground under it, its neighbours' included, so a warm patch may lie behind the footprint too;
      // what the footprint's own light adds is the part in front of it
      const warm = Array.from({ length: w * h }, (_, n) => n).filter((n) => {
        const i = n * 4;
        return (
          (night.data[i] ?? 0) - (night.data[i + 2] ?? 0) >
          (graded.data[i] ?? 0) - (graded.data[i + 2] ?? 0) + 8
        );
      });
      const grid = warm.map((n) =>
        unproject([e.pose.x + ((n % w) + 0.5) / K, e.pose.y + (Math.floor(n / w) + 0.5) / K]),
      );
      const lit = grid.filter(([gx, gy]) => gx > cx + sx || gy > cy + sy).length;
      expect(lit).toBeGreaterThan(50);
      // never on the image's border. (G8L-41 bakes the building's cast shadow into the same image, so pixels past the
      // yard are no longer transparent: that is no longer held here)
      expect(borderAlphas(night).filter((a) => a > 0)).toEqual([]);
    },
  );

  test("every trophy's light is warm, amber to orange: no cool or green light on the ground", () => {
    for (const { tint } of Object.values(POOL_LIGHT)) {
      const [r = 0, g = 0, b = 0] = hex(tint);
      expect([r > g, g > b]).toEqual([true, true]);
    }
    for (const id of Object.keys(POOL_LIGHT))
      expect(toBake().some((e) => e.configId === id)).toBe(true);
  });

  withRender("the same entity bakes to the same bytes and the same hash twice", () => {
    const e = entity();
    const [a, b] = [bakeSkirt(e, "day"), bakeSkirt(e, "day")];
    expect(a.bytes.equals(b.bytes)).toBe(true);
    expect(a.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(b.hash).toBe(a.hash);
  });
});

describe("the committed content", () => {
  test("skirtsConfig names a day and a night webp for every skirt of level 12, ceil(pose * 2) pixels each", () => {
    const config = skirtsConfig();
    // G8L-41: keyed by visual (`<id>#<stage>`): one entry for every stage skirtsToBake bakes, level 12's among them
    expect(Object.keys(config).sort()).toEqual(
      toBake()
        .map((e) => bodyVisualOf(e) ?? e.id)
        .sort(),
    );
    for (const e of skirtsOf12())
      for (const light of ["day", "night"] as const) {
        const img = config[bodyVisualOf(e) ?? e.id]?.[light];
        expect(img?.key).toMatch(new RegExp(`^${SKIRTS_DIR}/[0-9a-f]{16}\\.webp$`));
        expect(existsSync(join(ROOT, img?.key ?? "missing"))).toBe(true);
        expect([img?.w, img?.h]).toEqual([Math.ceil(e.pose.w * K), Math.ceil(e.pose.h * K)]);
      }
  });

  test("the directory holds exactly the webp files skirtsConfig names", () => {
    const named = new Set(Object.values(skirtsConfig()).flatMap((r) => [r.day.key, r.night.key]));
    const files = readdirSync(join(ROOT, SKIRTS_DIR))
      .filter((f) => f.endsWith(".webp"))
      .map((f) => `${SKIRTS_DIR}/${f}`);
    expect(named.size).toBeGreaterThan(0);
    expect(files.sort()).toEqual([...named].sort());
  });

  test.each([
    ["app", app],
    ["dev", dev],
  ])(
    "art.skirts of the %s index has a { src, w, h } day and night image for every skirt id, with the sizes of skirtsConfig",
    (_n, index) => {
      const config = skirtsConfig();
      const table = artSkirts(index);
      expect(Object.keys(table).sort()).toEqual(Object.keys(config).sort());
      for (const [id, row] of Object.entries(config))
        for (const light of ["day", "night"] as const) {
          const got = table[id]?.[light];
          // jest resolves a require()d webp to { testUri: <path> }: the src names the config's own file
          const file = row[light].key.slice(row[light].key.lastIndexOf("/"));
          expect({ w: got?.w, h: got?.h, src: JSON.stringify(got?.src).includes(file) }).toEqual({
            w: row[light].w,
            h: row[light].h,
            src: true,
          });
        }
    },
  );

  test("the committed input digest is the recomputed one", () => {
    const committed = require(`@/content/village/generated/skirts/input`) as { input: string };
    expect(committed.input).toMatch(/^[0-9a-f]{16}$/);
    expect(committed.input).toBe(skirtInputDigest(toBake()));
  });

  test("the ledger holds an engine entry for every skirt webp and none for a file that is gone", () => {
    const ledger = JSON.parse(
      readFileSync(join(ROOT, "scripts/provenance.json"), "utf8"),
    ) as Record<string, { provider?: string; model?: string; derived_from?: string[] }>;
    const named = new Set(Object.values(skirtsConfig()).flatMap((r) => [r.day.key, r.night.key]));
    expect(named.size).toBeGreaterThan(0);
    const mine = Object.entries(ledger).filter(([, e]) => e.model === "generate-skirts");
    expect(mine.map(([k]) => k).sort()).toEqual([...named].sort());
    for (const [, e] of mine) {
      expect(e.provider).toBe("engine");
      expect(e.derived_from?.[0]).toBe("content/village/map/dressing.json");
      // dressing.json first, then the buildings the image comes from, sorted
      expect(e.derived_from?.slice(1)).toEqual([...(e.derived_from ?? []).slice(1)].sort());
    }
  });
});

describe("the build output", () => {
  let all: BakedSkirt[] | undefined;
  const bakeAll = (): BakedSkirt[] => {
    all ??= toBake().map((entity) => ({
      entity,
      day: bakeSkirt(entity, "day"),
      night: bakeSkirt(entity, "night"),
    }));
    return all;
  };

  withRender(
    "the modules of a fresh bake equal the committed files and the webps their bytes",
    () => {
      const baked = bakeAll();
      const modules = generateSkirtModules(baked);
      expect(Object.keys(modules)).toEqual([`${SKIRTS_DIR}/index.ts`, `${SKIRTS_DIR}/input.ts`]);
      for (const [path, text] of Object.entries(modules))
        expect(text).toBe(readFileSync(join(ROOT, path), "utf8"));
      for (const b of baked.flatMap((s) => [s.day, s.night]))
        expect(readFileSync(join(ROOT, `${SKIRTS_DIR}/${b.hash}.webp`)).equals(b.bytes)).toBe(true);
    },
  );

  withRender(
    "the provenance has one engine entry per webp key, deriving from dressing and each building using it",
    () => {
      const baked = bakeAll();
      const prov = skirtProvenance(baked);
      const users = new Map<string, Set<string>>();
      for (const s of baked)
        for (const b of [s.day, s.night]) {
          const key = `${SKIRTS_DIR}/${b.hash}.webp`;
          users.set(
            key,
            (users.get(key) ?? new Set()).add(`content/village/buildings/${s.entity.configId}`),
          );
        }
      expect(Object.keys(prov).sort()).toEqual([...users.keys()].sort());
      for (const [key, set] of users)
        expect(prov[key]).toEqual({
          provider: "engine",
          model: "generate-skirts",
          derived_from: ["content/village/map/dressing.json", ...[...set].sort()],
        });
    },
  );
});

describe("the ledger merge content-main writes", () => {
  test("withSkirtProvenance drops every stale generate-skirts entry, keeps the rest and adds the fresh ones, keys sorted", () => {
    const img = (hash: string) => ({ hash }) as BakedSkirt["day"];
    const baked = [
      { entity: { configId: "forge" } as Entity, day: img("bb"), night: img("aa") },
    ] as BakedSkirt[];
    const other = { provider: "flux", model: "klein" };
    const ledger = {
      "assets/z.webp": other,
      [`${SKIRTS_DIR}/old.webp`]: { provider: "engine", model: "generate-skirts" },
      "assets/a.webp": other,
    };
    const fresh = {
      provider: "engine",
      model: "generate-skirts",
      derived_from: ["content/village/map/dressing.json", "content/village/buildings/forge"],
    };
    const out = withSkirtProvenance(ledger, baked);
    expect(Object.keys(out)).toEqual([
      "assets/a.webp",
      "assets/z.webp",
      `${SKIRTS_DIR}/aa.webp`,
      `${SKIRTS_DIR}/bb.webp`,
    ]);
    expect(out[`${SKIRTS_DIR}/aa.webp`]).toEqual(fresh);
    expect(out["assets/z.webp"]).toBe(other);
  });
});
