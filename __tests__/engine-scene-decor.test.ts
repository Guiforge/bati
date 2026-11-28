/** @jest-environment node */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as realContent from "@/content/village/generated/index.node";
import { artToMap, CELL_DP, project, unproject } from "@/src/engine/core/projection";
import { composeScene } from "@/src/engine/scene/compose";
import { FOREST_REACH, PROP_CELL_SHARE } from "@/src/engine/scene/decor";
import { standingAt } from "@/src/engine/scene/ground";
import { islandAt } from "@/src/engine/scene/island";
import type { BuildingId, Entity, SceneInput } from "@/src/engine/scene/types";
import { allProduction } from "./fixtures/engine/production";

// placement logic is the subject: run it on the content once every decor, camp and forest art is production: true (composeScene drops the rest)
const content = allProduction(realContent);

const maxed: SceneInput = JSON.parse(
  readFileSync(join(__dirname, "fixtures/engine/scene/every-building-max.json"), "utf8"),
);
const level6: SceneInput = JSON.parse(
  readFileSync(join(__dirname, "fixtures/engine/scene/level-6.json"), "utf8"),
);

type Edge = { name: string; cell: [number, number]; building: string | null; id: string };
type Prop = Edge & {
  from: number;
  until: number | null;
  offIsland: true | null;
  onTop: string | null;
  foot: [number, number] | null;
};
const EDGE = content.mapAt(12).decor.edge as unknown as Edge[];
const PROPS = content.mapAt(12).decor.props as unknown as Prop[];
const CAMP = Object.keys(content.campConfig());

const inputAt = (
  level: number,
  over: Partial<SceneInput> = {},
  base: SceneInput = maxed,
): SceneInput => ({
  ...base,
  ...over,
  village: { ...base.village, villageLevel: level },
});
const sceneAt = (input: SceneInput) => composeScene(input, content);
const objects = (input: SceneInput) => sceneAt(input).layers.objects;
const find = (list: readonly Entity[], id: string) => list.find((e) => e.id === id);
const islandOn = (level: number) => {
  const grid = islandAt(content, level, standingAt(content, level));
  return (x: number, y: number) => {
    const { origin, size } = content.mapAt(12).layout;
    if (x < origin || y < origin || x >= origin + size || y >= origin + size) return false;
    return grid.data[(y - origin) * size + (x - origin)] === 1;
  };
};
const decorIds = (list: readonly Entity[]) =>
  list.filter((e) => e.kind === "decor").map((e) => e.id);
const noneDrawn = (level: number, over: Partial<SceneInput> = {}) =>
  inputAt(level, { drawn: {} as SceneInput["drawn"], ...over }, level6);

describe("decor identity", () => {
  test("a forest-edge piece carries its content id, configId, body slot and unit footprint", () => {
    const on = islandOn(12);
    const e = EDGE.find(
      (p) =>
        p.building === null &&
        [-1, 0, 1].every((dx) => [-1, 0, 1].every((dy) => on(p.cell[0] + dx, p.cell[1] + dy))),
    );
    assert(e);
    const got = find(objects(inputAt(12)), e.id);
    assert(got);
    expect(got.kind).toBe("decor");
    expect(got.layer).toBe("objects");
    expect(got.configId).toBe(e.name);
    expect(got.slot.find((s) => s.part === "body")).toEqual({ part: "body", visual: e.name });
    expect(got.footprint).toEqual({ corner: e.cell, size: [1, 1] });
  });
});

describe("forest-edge pieces", () => {
  test("with no building, a piece shows iff its 3x3 neighbourhood is on the island", () => {
    for (const level of [1, 4, 8, 12]) {
      const on = islandOn(level);
      const want = EDGE.filter(
        (p) =>
          p.building === null &&
          [-1, 0, 1].every((dx) => [-1, 0, 1].every((dy) => on(p.cell[0] + dx, p.cell[1] + dy))),
      )
        .map((p) => p.id)
        .sort();
      expect({
        level,
        got: decorIds(objects(inputAt(level)))
          .filter((id) => EDGE.some((p) => p.id === id))
          .sort(),
      }).toEqual({
        level,
        got: want,
      });
    }
  });

  test("a piece tied to a building never shows at any level", () => {
    const tied = new Set(EDGE.filter((p) => p.building !== null).map((p) => p.id));
    expect(tied.size).toBeGreaterThan(0);
    for (let level = 1; level <= 12; level++) {
      const ids = decorIds(objects(inputAt(level)));
      expect(ids.length).toBeGreaterThan(0);
      expect(ids.filter((id) => tied.has(id))).toEqual([]);
    }
  });

  test("its pose is 64 x 96 with the foot at the front corner of its cell", () => {
    const on = islandOn(12);
    const e = EDGE.find(
      (p) =>
        p.building === null &&
        [-1, 0, 1].every((dx) => [-1, 0, 1].every((dy) => on(p.cell[0] + dx, p.cell[1] + dy))),
    );
    assert(e);
    const got = find(objects(inputAt(12)), e.id);
    assert(got);
    const [fx, fy] = project([e.cell[0] + 1, e.cell[1] + 1]);
    expect(got.pose).toEqual({ x: fx - 32, y: fy - 88, w: 64, h: 96 });
  });
});

describe("props", () => {
  const presentAt = (id: string, level: number, over: Partial<SceneInput> = {}) =>
    find(objects(inputAt(level, over)), id) !== undefined;

  test("the fountain stall shows from 6 and is gone from 8", () => {
    const id = "decor:etal_1@9,12";
    const fountainUp = { drawn: { ...maxed.drawn, fountain: 1 } };
    expect([5, 6, 7, 8].map((l) => presentAt(id, l, fountainUp))).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });

  test("a building prop is absent while its building is not drawn", () => {
    const id = "decor:ratelier_1@15,14";
    const drawn = { ...maxed.drawn };
    delete (drawn as Record<string, number>).archery_range;
    expect(presentAt(id, 12, { drawn })).toBe(false);
    expect(presentAt(id, 12, { drawn: { ...drawn, archery_range: 1 } })).toBe(true);
  });

  test("an off-island prop needs the painted ground, not the island", () => {
    const id = "decor:charrette_1@18,22";
    expect(presentAt(id, 4, { layers: { ...maxed.layers, paintedGround: true } })).toBe(true);
    expect(presentAt(id, 4, { layers: { ...maxed.layers, paintedGround: false } })).toBe(false);
    expect(presentAt(id, 3, { layers: { ...maxed.layers, paintedGround: true } })).toBe(false);
  });

  test("a prop is 21.6 x 19.8 with its foot on the art's foot line", () => {
    const got = find(objects(inputAt(12)), "decor:lanterne_1@9,11");
    assert(got);
    const w = CELL_DP * PROP_CELL_SHARE;
    expect(got.pose.w).toBeCloseTo(21.6, 3);
    expect(got.pose.h).toBeCloseTo((w * 220) / 240, 3);
    expect(got.pose.h).toBeCloseTo(19.8, 3);
    const foot = unproject([got.pose.x + got.pose.w / 2, got.pose.y + (got.pose.h * 212) / 220]);
    expect(foot[0]).toBeGreaterThanOrEqual(9.38 - 1e-2);
    expect(foot[0]).toBeLessThanOrEqual(9.62 + 1e-2);
    expect(foot[1]).toBeGreaterThanOrEqual(11.38 - 1e-2);
    expect(foot[1]).toBeLessThanOrEqual(11.62 + 1e-2);
  });

  test("a GROWTH piece keeps its own canvas at the old village's size, from its tier", () => {
    const p = PROPS.find((x) => x.id === "decor:piece_bourg_f_v1@-11,-8");
    assert(p?.foot);
    const at = (level: number) =>
      find(objects(inputAt(level, { layers: { ...maxed.layers, paintedGround: true } })), p.id);
    expect(at(11)).toBeUndefined();
    const got = at(12);
    assert(got);
    // piecesPosees.ts TOILES_PIECES: 220.1 x 148.3 dp for the 990 x 667 px painting
    expect(got.pose.w).toBeCloseTo(220.1, 0);
    expect(got.pose.h).toBeCloseTo(148.3, 0);
    const [fx, fy] = project(p.foot);
    expect(got.pose.x + got.pose.w / 2).toBeCloseTo(fx, 2);
    expect(got.pose.y + (got.pose.h * 212) / 220).toBeCloseTo(fy, 2);
  });

  test("a prop with a foot is placed exactly on it", () => {
    const p = PROPS.find((x) => x.id === "decor:pecheur_1@2,11");
    assert(p?.foot);
    const got = find(objects(inputAt(12)), p.id);
    assert(got);
    const [fx, fy] = project(p.foot);
    // Two rounded pose fields add up to 1e-3 on the foot: 2 digits, not 3.
    expect(got.pose.x + got.pose.w / 2).toBeCloseTo(fx, 2);
    expect(got.pose.y + (got.pose.h * 212) / 220).toBeCloseTo(fy, 2);
  });

  test("camp props are present at every level with any drawn set", () => {
    const camp = PROPS.filter((p) => CAMP.includes(p.name));
    expect(camp.length).toBeGreaterThan(0);
    for (let level = 1; level <= 12; level++)
      for (const drawn of [{} as SceneInput["drawn"], level6.drawn, maxed.drawn]) {
        const ids = decorIds(objects(inputAt(level, { drawn }, level6)));
        expect({ level, miss: camp.map((p) => p.id).filter((id) => !ids.includes(id)) }).toEqual({
          level,
          miss: [],
        });
      }
  });
});

describe("roof props", () => {
  const farm = content.buildingOf("farm") as unknown as {
    ladder: { stage: string; from: { rank: number } }[];
    stages: Record<string, { visual: string }>;
    images: Record<string, { day: { w: number } }>;
  };
  const rankOf = (stage: string) => farm.ladder.find((e) => e.stage === stage)?.from.rank ?? 0;
  // G8L-26: chat_1@4,7 -> chat_1@-2,6, the cat follows the farm to -2,2
  const cat = "decor:chat_1@-2,6";
  const withFarm = (rank: number) => {
    const drawn: Record<string, number> = rank ? { farm: rank } : {};
    return objects(noneDrawn(6, { drawn: drawn as Record<BuildingId, number> }));
  };

  test("on a solid farm the cat sits on its roof point, on top of the farm", () => {
    const list = withFarm(rankOf("solid"));
    const b = find(list, "building:farm");
    const got = find(list, cat);
    assert(b && got);
    expect(got.onTop).toBe("building:farm");
    expect(got.footprint).toEqual(b.footprint);
    const visual = farm.stages.solid?.visual ?? "";
    const k = b.pose.w / (farm.images[visual]?.day.w ?? 1);
    const foot = [got.pose.x + got.pose.w / 2, got.pose.y + (got.pose.h * 212) / 220];
    // Two rounded pose fields add up to 1e-3 on the foot: 2 digits, not 3.
    expect(foot[0]).toBeCloseTo(b.pose.x + 470 * k - (6 * 48) / 128, 2);
    expect(foot[1]).toBeCloseTo(b.pose.y + 682 * k + (9 * 48) / 128, 2);
  });

  test("the cat is absent on a rough farm and on no farm, present on a solid one", () => {
    expect(find(withFarm(rankOf("solid")), cat)).toBeDefined();
    expect(find(withFarm(rankOf("rough")), cat)).toBeUndefined();
    expect(find(withFarm(0), cat)).toBeUndefined();
  });
  test("the cat stays on the farm from solid to its last rank, on grand's roof point from legendary", () => {
    const last = farm.ladder.at(-1)?.from.rank ?? 0;
    expect(last).toBeGreaterThan(rankOf("grand"));
    const grand = (
      content.mapAt(12).layout.roofPoints as unknown as Record<string, [number, number]>
    ).farm_grand;
    assert(grand);
    const legendary = rankOf("legendary");
    expect(legendary).toBeGreaterThan(0);
    for (let rank = rankOf("solid"); rank <= last; rank++) {
      const list = withFarm(rank);
      const b = find(list, "building:farm");
      const got = find(list, cat);
      assert(b && got);
      expect({ rank, onTop: got.onTop }).toEqual({ rank, onTop: "building:farm" });
      if (rank < legendary) continue;
      const visual = b.slot.find((s) => s.part === "body")?.visual ?? "";
      const w = farm.images[visual]?.day.w ?? 1;
      const [rx, ry] = artToMap(grand, { origin: [b.pose.x, b.pose.y], scale: b.pose.w / w });
      const foot = [got.pose.x + got.pose.w / 2, got.pose.y + (got.pose.h * 212) / 220];
      // Two rounded pose fields add up to 1e-3 on the foot: 2 digits, not 3.
      expect(foot[0]).toBeCloseTo(rx - (6 * 48) / 128, 2);
      expect(foot[1]).toBeCloseTo(ry + (19 * 48) / 128, 2);
    }
  });
});

const distanceToIsland = (on: (x: number, y: number) => boolean, gx: number, gy: number) => {
  let dist = Number.POSITIVE_INFINITY;
  for (let x = gx - FOREST_REACH; x <= gx + FOREST_REACH; x++)
    for (let y = gy - FOREST_REACH; y <= gy + FOREST_REACH; y++)
      if (on(x, y)) dist = Math.min(dist, Math.max(Math.abs(x - gx), Math.abs(y - gy)));
  return dist;
};

describe("painted forest", () => {
  const forestOf = (level: number, on: boolean) =>
    sceneAt(inputAt(level, { layers: { ...maxed.layers, paintedForest: on } })).layers
      .paintedForest;

  test("it is empty while the layer is off and filled at levels 1 and 12 when on", () => {
    expect(forestOf(6, false)).toEqual([]);
    expect(forestOf(1, true).length).toBeGreaterThan(0);
    expect(forestOf(12, true).length).toBeGreaterThan(0);
  });

  test("each mass is a forest on an even off-island cell 2 to FOREST_REACH from the island", () => {
    for (const level of [1, 12]) {
      const on = islandOn(level);
      const scene = sceneAt(inputAt(level, { layers: { ...maxed.layers, paintedForest: true } }));
      expect(scene.layers.paintedForest.length).toBeGreaterThan(0);
      for (const e of scene.layers.paintedForest) {
        const m = /^forest:([a-z_]+)@(-?\d+),(-?\d+)$/.exec(e.id);
        assert(m);
        const [name, gx, gy] = [m[1] ?? "", Number(m[2]), Number(m[3])];
        expect(content.mapAt(12).decor.forestMasses).toContain(name);
        expect(e.kind).toBe("forest");
        expect(Math.abs(gx % 2)).toBe(0);
        expect(Math.abs(gy % 2)).toBe(0);
        expect(on(gx, gy)).toBe(false);
        const dist = distanceToIsland(on, gx, gy);
        expect(dist).toBeGreaterThanOrEqual(2);
        expect(dist).toBeLessThanOrEqual(FOREST_REACH);
        // G8L-11b: each mass its own size, 0.72 to 1.18 of the 63 x 54 dp mass, the art's aspect kept
        expect(e.pose.w).toBeGreaterThanOrEqual(63 * 0.72 - 0.01);
        expect(e.pose.w).toBeLessThanOrEqual(63 * 1.18 + 0.01);
        expect(e.pose.h / e.pose.w).toBeCloseTo(54 / 63, 2);
        const b = scene.bounds;
        expect(e.pose.x).toBeGreaterThanOrEqual(b.x);
        expect(e.pose.y).toBeGreaterThanOrEqual(b.y);
        expect(e.pose.x + e.pose.w).toBeLessThanOrEqual(b.x + b.w);
        expect(e.pose.y + e.pose.h).toBeLessThanOrEqual(b.y + b.h);
      }
    }
  });
});

describe("cyclic entities", () => {
  test("the fountain stall is cyclic; camp props and props that never end are not; forest is", () => {
    const list = objects(inputAt(6, { drawn: { ...maxed.drawn, fountain: 1 } }));
    expect(find(list, "decor:etal_1@9,12")?.cyclic).toBe(true);
    const shown = objects(inputAt(12));
    const campIds = PROPS.filter((p) => CAMP.includes(p.name)).map((p) => p.id);
    expect(campIds.length).toBeGreaterThan(0);
    for (const id of campIds) {
      const e = find(shown, id);
      assert(e);
      expect("cyclic" in e).toBe(false);
    }
    const open = PROPS.filter((p) => p.until === null).map((p) => find(shown, p.id));
    expect(open.filter((e) => e !== undefined).length).toBeGreaterThan(0);
    expect(open.filter((e) => e && "cyclic" in e)).toEqual([]);
    const forest = sceneAt(inputAt(12, { layers: { ...maxed.layers, paintedForest: true } })).layers
      .paintedForest;
    expect(forest.length).toBeGreaterThan(0);
    for (const e of forest) expect(e.cyclic).toBe(true);
  });
});

describe("determinism", () => {
  test("every pose number is rounded to 1e-3 and never -0, and a rerun is identical", () => {
    const input = inputAt(12, { layers: { ...maxed.layers, paintedForest: true } });
    const scene = sceneAt(input);
    const decor = [...scene.layers.objects, ...scene.layers.paintedForest].filter(
      (e) => e.kind === "decor" || e.kind === "forest",
    );
    expect(decor.length).toBeGreaterThan(0);
    for (const e of decor)
      for (const n of Object.values(e.pose)) {
        expect(Math.round(n * 1e3) / 1e3).toBe(n);
        expect(Object.is(n, -0)).toBe(false);
      }
    expect(JSON.stringify(sceneAt(input))).toBe(JSON.stringify(scene));
  });
});

describe("roof props on a stage that shares its visual", () => {
  test("the cat sits on the worn stage's roof point, not on the first stage with the same visual", () => {
    const farm = content.buildingOf("farm") as unknown as {
      ladder: { stage: string; from: { rank: number } }[];
      stages: Record<string, { visual: string }>;
      images: Record<string, { day: { w: number } }>;
    };
    const solidRank = farm.ladder.find((e) => e.stage === "solid")?.from.rank ?? 0;
    const solidVisual = farm.stages.solid?.visual ?? "";
    // grand shares solid's visual and comes first among the stages.
    const sharing = {
      ...farm,
      stages: { ...farm.stages, grand: { ...farm.stages.grand, visual: solidVisual } },
    };
    const shared = {
      ...content,
      buildingOf: (id: string) => (id === "farm" ? sharing : content.buildingOf(id)),
    } as unknown as typeof content;
    // A first-match-by-visual lookup only goes wrong while grand is listed before solid.
    const keys = Object.keys(farm.stages);
    expect(keys.indexOf("grand")).toBeLessThan(keys.indexOf("solid"));
    const roofPoints = content.mapAt(12).layout.roofPoints as unknown as Record<
      string,
      [number, number]
    >;
    const solid = roofPoints.farm_solid;
    assert(solid && roofPoints.farm_grand);
    const input = noneDrawn(6, { drawn: { farm: solidRank } as Record<BuildingId, number> });
    const list = composeScene(input, shared).layers.objects;
    const b = find(list, "building:farm");
    const got = find(list, "decor:chat_1@-2,6"); // G8L-26: @4,7 -> @-2,6, the farm moved
    assert(b && got);
    const [rx, ry] = artToMap(solid, {
      origin: [b.pose.x, b.pose.y],
      scale: b.pose.w / (farm.images[solidVisual]?.day.w ?? 1),
    });
    const foot = [got.pose.x + got.pose.w / 2, got.pose.y + (got.pose.h * 212) / 220];
    expect(foot[0]).toBeCloseTo(rx - (6 * 48) / 128, 2);
    expect(foot[1]).toBeCloseTo(ry + (9 * 48) / 128, 2);
  });
});
