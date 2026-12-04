/** @jest-environment node */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "@/content/village/generated/index.node";
import { ART_CELL_PX, CELL_DP, project } from "@/src/engine/core/projection";
import { blocksAt } from "@/src/engine/nav/occupancy";
import { composeScene } from "@/src/engine/scene/compose";
import { islandOn } from "@/src/engine/scene/fields";
import { rampartBlocks, rampartEntities, rampartPiece } from "@/src/engine/scene/rampart";
import type { Entity, SceneInput } from "@/src/engine/scene/types";

const maxed: SceneInput = JSON.parse(
  readFileSync(join(__dirname, "fixtures/engine/scene/every-building-max.json"), "utf8"),
);
const OWNER = content.rampartConfig().owner; // "building:<id>", read from content, never a literal here
const CONFIG = OWNER.slice("building:".length);
const CELLS = content.mapAt(12).layout.rampart as unknown as [number, number][];
const wallId = ([gx, gy]: readonly number[]) => `wall:${CONFIG}@${gx},${gy}`;
const inputAt = (level: number, rank = 10): SceneInput => ({
  ...maxed,
  village: { ...maxed.village, villageLevel: level },
  drawn: { ...maxed.drawn, [CONFIG]: rank },
});
const walls = (input: SceneInput, bases?: Record<string, number>) =>
  composeScene(input, content, bases ? { bases } : {}).layers.objects.filter(
    (e) => e.kind === "wall",
  );
const find = (list: readonly Entity[], id: string) => list.find((e) => e.id === id);
const LEVELS = Array.from({ length: 12 }, (_, i) => i + 1);

describe("rampart entities", () => {
  test("every wall cell on the island is a wall entity owned by the content's owner", () => {
    const list = walls(inputAt(12));
    expect(list.map((e) => e.id).sort()).toEqual(CELLS.map(wallId).sort());
    expect(CELLS).toHaveLength(15);
    for (const cell of CELLS) {
      const e = find(list, wallId(cell));
      assert(e);
      expect(e.kind).toBe("wall");
      expect(e.layer).toBe("objects");
      expect(e.owner).toBe(OWNER);
      expect(e.configId).toBe(CONFIG);
      expect(e.footprint).toEqual({ corner: cell, size: [1, 1] });
      expect(e.blocks).toBe("cross");
      expect(e.rankRule).toBe("static");
      expect(e.traits.a11yDoor).toBe("list");
      expect(e.traits.minHitDp).toBe(48);
    }
  });

  test("a wall piece lies on its cell's front corner, anchored like its painting", () => {
    const list = walls(inputAt(12));
    const k = CELL_DP / ART_CELL_PX;
    const sample = CELLS.map((c) => find(list, wallId(c)));
    expect(sample.every(Boolean)).toBe(true);
    for (const e of sample) {
      assert(e);
      const [gx, gy] = e.footprint.corner;
      const [fx, fy] = project([gx + 1, gy + 1]);
      const art = content.rampartConfig().pieces.solid.corner; // every canvas is 512 x 640, anchor [256, 576]
      expect(e.pose).toEqual({
        x: Math.round((fx - art.anchor[0] * k) * 1e3) / 1e3,
        y: Math.round((fy - art.anchor[1] * k) * 1e3) / 1e3,
        w: art.day.w * k,
        h: art.day.h * k,
      });
    }
  });

  test("the piece comes from the neighbours on the line: corner, end, run", () => {
    const want: Record<string, string> = {
      "3,16": "end",
      "4,16": "run_gx",
      "7,16": "run_gx",
      "8,16": "end_mgx", // e66cd2852 opened the south wall in front of the fountain (9 to 12 left), 8 ends the run
      "13,16": "end",
      "16,16": "run_gx",
      "17,16": "corner", // closed again: the high road left the corner for the stream on the grand route (option A)
      "17,15": "run_gy",
      "17,12": "run_gy", // joins the owner's footprint at [17, 9..11]
    };
    const list = walls(inputAt(12));
    for (const [cell, piece] of Object.entries(want)) {
      const e = find(list, `wall:${CONFIG}@${cell}`);
      assert(e);
      expect(e.slot).toEqual([{ part: "body", visual: `solid_${piece}` }]);
    }
  });

  test("rampartPiece answers the same piece for a cell", () => {
    expect(rampartPiece(content, [3, 16], 12)).toBe("end");
    expect(rampartPiece(content, [17, 16], 12)).toBe("corner");
    expect(rampartPiece(content, [17, 12], 12)).toBe("run_gy");
  });

  test("the stretch look follows the owner's drawn stage through rampart.stretches", () => {
    const cases: [number, number | undefined, string][] = [
      [1, undefined, content.rampartConfig().stretches.rough],
      [2, undefined, content.rampartConfig().stretches.solid],
      [3, undefined, content.rampartConfig().stretches.grand],
      [3, 7, content.rampartConfig().stretches.legendary],
      [3, 10, content.rampartConfig().stretches.mythic],
    ];
    for (const [rank, base, stretch] of cases) {
      const list = walls(inputAt(12, rank), base ? { [CONFIG]: base } : undefined);
      const e = find(list, wallId([4, 16]));
      assert(e);
      expect({ rank, base, slot: e.slot }).toEqual({
        rank,
        base,
        slot: [{ part: "body", visual: `${stretch}_run_gx` }],
      });
    }
    expect(content.rampartConfig().stretches.rough).toBe("rough");
  });

  test("a stage change keeps every wall id: no remount", () => {
    const ids = (rank: number) =>
      walls(inputAt(12, rank))
        .map((e) => e.id)
        .sort();
    expect(ids(1)).toEqual(CELLS.map(wallId).sort());
    expect(ids(2)).toEqual(ids(1));
    expect(ids(3)).toEqual(ids(1));
  });

  test("no wall entity before the owner is drawn, a cell off the island has none", () => {
    expect(walls(inputAt(12, 0))).toEqual([]);
    // G8L-26: level 1 -> 2, no rampart cell is on the island at level 1 now (5 of 15 at level 2)
    const on = islandOn(content, 2);
    const shown = CELLS.filter(([x, y]) => on(x as number, y as number));
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.length).toBeLessThan(CELLS.length);
    expect(
      walls(inputAt(2))
        .map((e) => e.id)
        .sort(),
    ).toEqual(shown.map(wallId).sort());
  });

  test("walls only appear as the village grows", () => {
    let before = new Set<string>();
    for (const level of LEVELS) {
      const now = new Set(walls(inputAt(level)).map((e) => e.id));
      for (const id of before)
        expect({ level, id, kept: now.has(id) }).toEqual({ level, id, kept: true });
      before = now;
    }
    expect(before.size).toBe(15);
  });

  test("every pose float is rounded to 1e-3", () => {
    expect(walls(inputAt(12))).toHaveLength(15);
    for (const e of walls(inputAt(12)))
      for (const v of Object.values(e.pose))
        expect({ id: e.id, v, ok: Math.round(v * 1e3) / 1e3 === v && !Object.is(v, -0) }).toEqual({
          id: e.id,
          v,
          ok: true,
        });
  });
});

describe("rampart obstacles", () => {
  test("rampartBlocks lists the 15 cells as 1 x 1 cross footprints", () => {
    expect(rampartBlocks(content, 12)).toEqual(
      CELLS.map((corner) => ({ footprint: { corner, size: [1, 1] }, blocks: "cross" })),
    );
  });

  test("wall cells block in the scene occupancy even before the wall is drawn", () => {
    for (const [level, rank] of [
      [1, 0],
      [12, 0],
      [12, 10],
    ] as const) {
      const scene = composeScene(inputAt(level, rank), content);
      for (const cell of CELLS)
        expect({ level, rank, cell, blocks: blocksAt(scene.occupancy, cell) }).toEqual({
          level,
          rank,
          cell,
          blocks: "cross",
        });
    }
  });

  test("rampartEntities is empty while the owner has no building entity", () => {
    expect(rampartEntities(inputAt(12), content, [])).toEqual([]);
  });
});

describe("rampart stretch from the owner's stage", () => {
  // Visual names are the painting's business: renaming them must not change which stretch shows.
  const renamed = (() => {
    const b = content.buildingOf(CONFIG) as unknown as {
      stages: Record<string, { visual: string }>;
      images: Record<string, unknown>;
    };
    const name = (v: string) => `${CONFIG}_${v}`;
    return {
      ...content,
      buildingOf: (id: string) =>
        id === CONFIG
          ? {
              ...b,
              stages: Object.fromEntries(
                Object.entries(b.stages).map(([k, st]) => [k, { ...st, visual: name(st.visual) }]),
              ),
              images: Object.fromEntries(Object.entries(b.images).map(([k, v]) => [name(k), v])),
            }
          : content.buildingOf(id),
    } as unknown as typeof content;
  })();

  test("walls keep their stretch when the owner's stage visuals are renamed", () => {
    for (const [rank, stretch] of [
      [1, content.rampartConfig().stretches.rough],
      [2, content.rampartConfig().stretches.solid],
      [3, content.rampartConfig().stretches.grand],
    ] as const) {
      const list = composeScene(inputAt(12, rank), renamed).layers.objects.filter(
        (e) => e.kind === "wall",
      );
      const e = find(list, wallId([4, 16]));
      assert(e);
      expect({ rank, count: list.length, slot: e.slot }).toEqual({
        rank,
        count: 15,
        slot: [{ part: "body", visual: `${stretch}_run_gx` }],
      });
    }
  });
});

describe("rampart stretch follows the stage the owner actually draws", () => {
  const stage = "solid"; // rank 2; its stretch differs from rough's
  const unpainted = (() => {
    const b = content.buildingOf(CONFIG) as unknown as {
      stages: Record<string, { visual: string }>;
      images: Record<string, unknown>;
    };
    const visual = b.stages[stage]?.visual ?? "";
    const { [visual]: _gone, ...images } = b.images;
    return {
      ...content,
      buildingOf: (id: string) => (id === CONFIG ? { ...b, images } : content.buildingOf(id)),
    } as unknown as typeof content;
  })();

  test("a wall takes the stretch of the stage below when the top met stage has no painting", () => {
    expect(content.rampartConfig().stretches.rough).not.toBe(
      content.rampartConfig().stretches[stage],
    );
    const list = composeScene(inputAt(12, 2), unpainted).layers.objects;
    const owner = find(list, `building:${CONFIG}`);
    assert(owner);
    expect(owner.slot[0]).toEqual({ part: "body", visual: "rough" });
    const e = find(list, wallId([4, 16]));
    assert(e);
    expect(e.slot).toEqual([
      { part: "body", visual: `${content.rampartConfig().stretches.rough}_run_gx` },
    ]);
  });
});
