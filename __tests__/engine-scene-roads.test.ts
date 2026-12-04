/**
 * @jest-environment node
 */
import assert from "node:assert/strict";
import * as content from "@/content/village/generated/index.node";
import { roadsAt } from "@/content/village/generated/roads";
import { type Cell, cellKey } from "@/src/engine/core/grid";
import { buildRoads } from "@/src/engine/roads/network";
import { artEntryOf } from "@/src/engine/scene/art";
import { composeScene } from "@/src/engine/scene/compose";
import { KIND_COSTS } from "@/src/engine/scene/costs";
import { standingAt } from "@/src/engine/scene/ground";
import { islandAt } from "@/src/engine/scene/island";
import { KINDS } from "@/src/engine/scene/kinds";
import {
  bandPath,
  jitteredNode,
  ROAD_LOOK_PREFIX,
  squareKnots,
  type Wander,
} from "@/src/engine/scene/roads";
import type { Entity } from "@/src/engine/scene/types";
import { doorsAt, generateRoadModules } from "@/tools/engine/generate-roads";
import { villageInput } from "@/tools/engine/scene-cmd";

const LEVELS = Array.from({ length: 12 }, (_, i) => i + 1);
const roadsJson = content.mapAt(12).roads;
const wander = roadsJson.wander as Wander;

// The composer under test is composeScene itself, given the generated accessor.
const roadEntities = (level: number): Entity[] => {
  const scene = composeScene(villageInput(level, "day", null, "standard", 1), content, {
    roads: roadsAt,
  });
  return scene.layers.ground.filter((e) => e.kind === "road");
};

/** The edges the network gives at a level, with the scene's own standing buildings. */
const edgesAt = (level: number) => {
  const m = content.mapAt(level);
  const standing = standingAt(content, level);
  const island = islandAt(content, level, standing);
  return buildRoads(m.layout, island, doorsAt(level, standing), m.places, m.roads);
};

const edgeId = (e: { from: Cell; to: Cell }) =>
  `road:roads@${cellKey(e.from)}/${e.to[0] > e.from[0] ? "east" : "south"}`;

describe("generated road modules", () => {
  test("generating twice gives identical text for index.ts and the levels that change a road (1 to 9; G8L-18b: 1 to 10 before)", () => {
    const a = generateRoadModules();
    expect(Object.keys(a).sort()).toEqual(
      [
        "content/village/generated/roads/index.ts",
        ...LEVELS.filter((l) => l <= 9).map(
          (l) => `content/village/generated/roads/level-${String(l).padStart(2, "0")}.ts`,
        ),
      ].sort(),
    );
    expect(generateRoadModules()).toEqual(a);
  });

  test("the index requires each level lazily and the level modules import nothing", () => {
    const out = generateRoadModules();
    const index = out["content/village/generated/roads/index.ts"] ?? "";
    expect(index).toContain('require("./level-06").roads');
    expect(index).not.toMatch(/^import .*level-/m);
    const levels = Object.entries(out).filter(([path]) => path.includes("level-"));
    expect(levels.filter(([, text]) => text.includes("require("))).toEqual([]);
  });
});

describe("road entities of composeScene", () => {
  test.each(LEVELS)(
    "level %i: one entity per network edge and a square, painted with no stones (G8L-10)",
    (level) => {
      const net = edgesAt(level);
      const entities = roadEntities(level);
      const expected = net.edges.map(edgeId);
      const edgeEntities = entities.filter((e) => /\/(east|south)$/.test(e.id));
      expect(edgeEntities.map((e) => e.id).sort()).toEqual([...expected].sort());
      const rest = entities
        .filter((e) => !/\/(east|south)$/.test(e.id))
        .map((e) => e.id.split("/")[1]);
      expect(rest).toEqual(["square"]);
      const looks = roadsJson.kinds;
      for (const e of edgeEntities) {
        const edge = net.edges.find((x) => edgeId(x) === e.id);
        expect(e.slot).toEqual([{ part: "body", visual: looks[edge?.kind ?? "earth"].look }]);
        expect(e.layer).toBe("ground");
        expect(e.configId).toBe("roads");
        expect(e.traits).toEqual({});
        expect(e.footprint.corner).toEqual(edge?.from);
        expect(e.footprint.size).toEqual(e.id.endsWith("east") ? [2, 1] : [1, 2]);
      }
    },
  );

  test("a road entity id at level n-1 is still there at level n", () => {
    let before = new Set(roadEntities(1).map((e) => e.id));
    expect(before.size).toBeGreaterThan(0);
    for (const level of LEVELS.slice(1)) {
      const now = new Set(roadEntities(level).map((e) => e.id));
      for (const id of before) expect(now.has(id)).toBe(true);
      before = now;
    }
  });
});

describe("road paths", () => {
  test.each(LEVELS)("level %i: every d is a closed M...Z of finite numbers", (level) => {
    const pieces = Object.values(roadsAt(level));
    expect(pieces.length).toBeGreaterThan(0);
    for (const p of pieces) {
      for (const d of [p.d, p.light, p.dark].filter((x): x is string => x !== undefined)) {
        expect(d.startsWith("M")).toBe(true);
        expect(d.endsWith("Z")).toBe(true);
        const nums = d.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? [];
        expect(nums.length).toBeGreaterThan(5);
        expect(nums.every((n) => Number.isFinite(Number(n)))).toBe(true);
      }
    }
  });

  test("a node moves with wander.seed and stays within nodeJitter + sway of the cell centre", () => {
    const cells: Cell[] = [
      [10, 10],
      [11, 10],
      [10, 11],
      [20, 7],
    ];
    const other = { ...wander, seed: wander.seed + 1 };
    let moved = 0;
    for (const c of cells) {
      const a = jitteredNode(c, wander);
      const b = jitteredNode(c, other);
      if (a[0] !== b[0] || a[1] !== b[1]) moved++;
      for (const p of [a, b]) {
        expect(Math.abs(p[0] - (c[0] + 0.5))).toBeLessThanOrEqual(wander.nodeJitter + wander.sway);
        expect(Math.abs(p[1] - (c[1] + 0.5))).toBeLessThanOrEqual(wander.nodeJitter + wander.sway);
      }
      expect(jitteredNode(c, wander)).toEqual(a);
    }
    expect(moved).toBeGreaterThan(0);
  });

  test("a band path is seeded: another seed gives another outline, the same seed the same", () => {
    const edge = { from: [10, 10] as Cell, to: [11, 10] as Cell };
    const d = bandPath(edge, 0.5, wander);
    expect(bandPath(edge, 0.5, wander)).toBe(d);
    expect(bandPath(edge, 0.5, { ...wander, seed: wander.seed + 1 })).not.toBe(d);
  });
});

describe("road kind row and cost", () => {
  test("KINDS.road is a static, non-blocking ground kind ordered 21", () => {
    expect((KINDS as Record<string, unknown>).road).toStrictEqual({
      layer: "ground",
      kindOrder: 21,
      rankRule: "static",
      blocks: "none",
    });
  });

  test("KIND_COSTS.road costs nothing", () => {
    expect((KIND_COSTS as Record<string, unknown>).road).toEqual({
      hostViews: 0,
      animatedHosts: 0,
      fabricProps: 0,
      svgs: [],
      images: 0,
      paths: 0,
      groups: 0,
    });
  });

  test("artEntryOf a road entity is undefined", () => {
    const e = roadEntities(6)[0];
    expect(e).toBeDefined();
    expect(artEntryOf(e as Entity, "road_earth", content)).toBeUndefined();
  });
});

describe("square and looks", () => {
  test("every knot of the square's blob lies inside the square piece's footprint", () => {
    const m = content.mapAt(12);
    const anchor = (m.places as unknown as Readonly<Record<string, Cell>>).roadRank;
    assert(anchor);
    const piece = roadsAt(12)[`road:roads@${cellKey(anchor)}/square`];
    assert(piece);
    const { corner, size } = piece.footprint;
    for (const [x, y] of squareKnots(anchor, m.roads.square)) {
      expect(x).toBeGreaterThanOrEqual(corner[0]);
      expect(x).toBeLessThanOrEqual(corner[0] + size[0]);
      expect(y).toBeGreaterThanOrEqual(corner[1]);
      expect(y).toBeLessThanOrEqual(corner[1] + size[1]);
    }
  });

  test("every roads.json look carries ROAD_LOOK_PREFIX, and no painted visual does (costs.ts partCost keys on it)", () => {
    const looks = Object.values(content.mapAt(12).roads.kinds).map((k) => k.look);
    expect(looks.every((l) => l.startsWith(ROAD_LOOK_PREFIX))).toBe(true);
    const painted = [
      ...Object.keys(content.decorConfig()),
      ...Object.keys(content.campConfig()),
      ...Object.keys(content.forestConfig()),
      ...content.buildingIds.flatMap((id) => Object.keys(content.buildingOf(id).images)),
    ];
    expect(painted.length).toBeGreaterThan(0);
    expect(painted.filter((v) => v.startsWith(ROAD_LOOK_PREFIX))).toEqual([]);
  });

  test.each(LEVELS.flatMap((l) => (["day", "night"] as const).map((light) => [l, light] as const)))(
    "level %i %s: only road entities carry a body visual with ROAD_LOOK_PREFIX",
    (level, light) => {
      const scene = composeScene(villageInput(level, light, null, "standard", 1), content, {
        roads: roadsAt,
      });
      const prefixed = Object.values(scene.layers)
        .flat()
        .filter((e) =>
          e.slot.some((p) => p.part === "body" && p.visual.startsWith(ROAD_LOOK_PREFIX)),
        );
      expect(prefixed.length).toBeGreaterThan(0);
      expect(prefixed.filter((e) => e.kind !== "road").map((e) => e.id)).toEqual([]);
    },
  );
});
