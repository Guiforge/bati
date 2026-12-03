/** @jest-environment node */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "@/content/village/generated/index.node";
import { ART_CELL_PX, CELL_DP, project } from "@/src/engine/core/projection";
import { blocksAt } from "@/src/engine/nav/occupancy";
import { composeScene } from "@/src/engine/scene/compose";
import { islandOn } from "@/src/engine/scene/fields";
import {
  districtCandidates as candidates,
  districtEntities,
  innerTurn,
} from "@/src/engine/scene/square";
import type { Content, Crest, Entity, Scene, SceneInput } from "@/src/engine/scene/types";

const maxed: SceneInput = JSON.parse(
  readFileSync(join(__dirname, "fixtures/engine/scene/every-building-max.json"), "utf8"),
);
type Village = SceneInput["village"];
const inputAt = (level: number, village: Partial<Village> = {}): SceneInput => ({
  ...maxed,
  village: { ...maxed.village, villageLevel: level, ...village },
});
const objects = (input: SceneInput, c: Content = content) => composeScene(input, c).layers.objects;
const all = (scene: Scene) => Object.values(scene.layers).flat();
const find = (list: readonly Entity[], id: string) => list.find((e) => e.id === id);
const round3 = (n: number) => Math.round(n * 1e3) / 1e3;
const k = CELL_DP / ART_CELL_PX;
const LEVELS = Array.from({ length: 12 }, (_, i) => i + 1);
const STAGES = ["young", "adult", "venerable", "legendary"] as const;
const PRACTICES = ["calisthenics", "ride", "run", "strength", "yoga"] as const;
const STATUE_ID = "statue:totem@13,12";
const STATUE_CELL = content.mapAt(12).places.statue as unknown as [number, number];
const crest = (stage: Crest["stage"], animal = "stag"): Crest => ({ animal, stage });

describe("totem statue", () => {
  test("the statue stands at the statue place, always the same id, and is no tap target (G8L-71: not drawn)", () => {
    expect(STATUE_CELL).toEqual([13, 12]);
    for (const c of [null, crest("young"), crest("legendary", "bear")]) {
      const e = find(objects(inputAt(12, { crest: c })), STATUE_ID);
      assert(e);
      expect(e.kind).toBe("statue");
      expect(e.layer).toBe("objects");
      expect(e.configId).toBe("totem");
      expect(e.footprint).toEqual({ corner: [13, 12], size: [1, 1] });
      expect(e.blocks).toBe("cross");
      expect(e.traits.a11yDoor).toBeUndefined();
      expect(e.traits.minHitDp).toBeUndefined();
    }
  });

  test("the visual is the crest animal at its stage, so a stage change swaps and never remounts", () => {
    for (const stage of STAGES) {
      const e = find(objects(inputAt(12, { crest: crest(stage, "bear") })), STATUE_ID);
      assert(e);
      expect(e.slot).toEqual([
        { part: "underParts", visual: "plinth" },
        { part: "body", visual: `bear.${stage}` },
      ]);
    }
    const ids = STAGES.map((s) => find(objects(inputAt(12, { crest: crest(s) })), STATUE_ID)?.id);
    expect(new Set(ids)).toEqual(new Set([STATUE_ID]));
  });

  test("every animal of the content draws its own painting", () => {
    for (const animal of Object.keys(content.statueConfig().animals)) {
      const e = find(objects(inputAt(12, { crest: crest("adult", animal) })), STATUE_ID);
      expect(e?.slot[1]).toEqual({ part: "body", visual: `${animal}.adult` });
    }
  });

  test("the plinth scales the painting by crest stage, its foot stays on the middle of the cell", () => {
    const art = content.statueConfig().animals.stag;
    const [fx, fy] = project([13.5, 12.5]);
    for (const stage of STAGES) {
      const e = find(objects(inputAt(12, { crest: crest(stage) })), STATUE_ID);
      assert(e);
      const s = content.statueConfig().plinth[stage];
      expect(e.pose.w).toBe(round3(art.day.w * k * s));
      expect(e.pose.h).toBe(round3(art.day.h * k * s));
      expect(e.pose.x + art.anchor[0] * k * s).toBeCloseTo(fx, 2);
      expect(e.pose.y + art.anchor[1] * k * s).toBeCloseTo(fy, 2);
    }
    expect(content.statueConfig().plinth.young).toBe(1);
    expect(content.statueConfig().plinth.legendary).toBe(1.3);
  });

  test("before the crest the same entity shows the empty plinth, drawn from statue.empty", () => {
    const e = find(objects(inputAt(12, { crest: null })), STATUE_ID);
    assert(e);
    const { w, h } = content.statueConfig().empty;
    const [fx, fy] = project([13.5, 12.5]);
    expect(e.slot).toEqual([{ part: "body", visual: "empty" }]);
    expect(e.pose).toEqual({ x: round3(fx - w / 2), y: round3(fy - h - w / 4), w, h: h + w / 2 });
  });

  test("the statue cell is closed to walkers in the occupancy", () => {
    expect(blocksAt(composeScene(inputAt(12), content).occupancy, STATUE_CELL)).toBe("cross");
    expect(blocksAt(composeScene(inputAt(1), content).occupancy, STATUE_CELL)).toBe("cross");
  });
});

describe("vocation set", () => {
  const set = (v: string | null, level = 12) =>
    objects(inputAt(level, { vocation: v })).filter((e) => e.configId.startsWith("vocation."));
  const groundOf = (v: string | null, level = 12) =>
    composeScene(inputAt(level, { vocation: v }), content).layers.ground.filter((e) =>
      e.configId.startsWith("vocation."),
    );

  test("none when the vocation is null", () => {
    expect(set("strength")).toHaveLength(4);
    expect(set(null)).toEqual([]);
    expect(groundOf(null)).toEqual([]);
  });

  test("a vocation brings a ground, 2 objects at the content's cells and 2 banners", () => {
    const practice = content.vocationConfig().practices.strength;
    const ground = groundOf("strength");
    expect(ground.map((e) => e.id)).toEqual(["ground:vocation.ground@10,9"]);
    const g = ground[0];
    assert(g);
    expect(g.kind).toBe("ground");
    expect(g.layer).toBe("ground");
    expect(g.footprint).toEqual({ corner: [10, 9], size: [5, 5] }); // disc of radius 2.3 round [12.5, 11.5]
    expect(g.slot).toEqual([{ part: "body", visual: practice.ground }]);

    const list = set("strength");
    expect(list.map((e) => e.id).sort()).toEqual([
      "prop:vocation.banner@10,8",
      "prop:vocation.banner@9,9",
      "prop:vocation.object@11,12",
      "prop:vocation.object@13,11",
    ]);
    const cells = content.vocationConfig().objects.cells;
    practice.objects.forEach((visual, i) => {
      const [gx, gy] = cells[i] as [number, number];
      const e = find(list, `prop:vocation.object@${gx},${gy}`);
      assert(e);
      const [fx, fy] = project([gx + 0.5, gy + 0.5]);
      const b = content.vocationConfig().objects.box;
      expect(e.kind).toBe("prop");
      expect(e.slot).toEqual([{ part: "body", visual }]);
      expect(e.footprint).toEqual({ corner: [gx, gy], size: [1, 1] });
      expect(e.pose).toEqual({
        x: round3(fx - b.left),
        y: round3(fy - b.top),
        w: b.left + b.right,
        h: b.top + b.bottom,
      });
    });
  });

  test("a banner flies from the hall: onTop of the frame anchor, cloth and emblem from the practice", () => {
    const practice = content.vocationConfig().practices.yoga;
    const { cloth, pole, feet } = content.vocationConfig().banners;
    expect(content.mapAt(12).places.frameAnchor).toBe("building:heroes_hall");
    feet.forEach(([x, y], i) => {
      const [gx, gy] = [Math.floor(x as number), Math.floor(y as number)];
      const e = find(set("yoga"), `prop:vocation.banner@${gx},${gy}`);
      assert(e);
      const [fx, fy] = project([x as number, y as number]);
      expect(i).toBeLessThan(2);
      expect(e.onTop).toBe("building:heroes_hall");
      expect(e.blocks).toBe("none");
      expect(e.slot).toEqual([
        { part: "body", visual: practice.cloth },
        { part: "front", visual: practice.emblem },
      ]);
      expect(e.pose).toEqual({
        x: round3(fx - cloth.w / 2),
        y: round3(fy - pole),
        w: cloth.w,
        h: pole,
      });
    });
  });

  test("a changed vocation swaps a set of the same size: same ids, same count, other paintings", () => {
    const ids = (v: string) => [...set(v), ...groundOf(v)].map((e) => e.id).sort();
    const reference = ids("strength");
    expect(reference).toHaveLength(5);
    const looks = new Set<string>();
    for (const v of PRACTICES) {
      expect(ids(v)).toEqual(reference);
      looks.add(JSON.stringify([...set(v), ...groundOf(v)].map((e) => e.slot)));
    }
    expect(looks.size).toBe(PRACTICES.length);
  });

  test("the two object cells are closed to walkers, with or without a vocation", () => {
    for (const [level, vocation] of [
      [12, "run"],
      [12, null],
      [1, null],
    ] as const) {
      const scene = composeScene(inputAt(level, { vocation }), content);
      for (const cell of content.vocationConfig().objects.cells)
        expect({ level, vocation, cell, blocks: blocksAt(scene.occupancy, cell) }).toEqual({
          level,
          vocation,
          cell,
          blocks: "cross",
        });
    }
  });

  test("an object cell off the island drops its object", () => {
    const on = islandOn(content, 12);
    let off: [number, number] | undefined;
    for (let x = -9; x < 20 && !off; x++)
      for (let y = -9; y < 20 && !off; y++) if (!on(x, y)) off = [x, y];
    assert(off);
    const [keep] = content.vocationConfig().objects.cells;
    assert(keep);
    const moved = {
      ...content,
      vocationConfig: () => ({
        ...content.vocationConfig(),
        objects: { ...content.vocationConfig().objects, cells: [keep, off] },
      }),
    } as unknown as Content;
    const ids = objects(inputAt(12, { vocation: "run" }), moved)
      .filter((e) => e.configId === "vocation.object")
      .map((e) => e.id);
    expect(ids).toEqual([`prop:vocation.object@${keep[0]},${keep[1]}`]);
  });
});

describe("districts", () => {
  // G8L-33: composeScene parks the districts' houses, shops, workshops and walls (parked.ts); the quota, the seed and the
  // vocation re-skin are the part's own output, read before that filter
  const pieces = (input: SceneInput) =>
    districtEntities(input, content, [], islandOn(content, input.village.villageLevel));
  const at = (level: number, seed = 1, vocation: string | null = null) =>
    pieces(inputAt(level, { seed, vocation }));
  const d = content.mapAt(12).layout.districts;
  // Every entity of the scene but a district piece and the overlays that span the map: the filter is by layer (ambiance, cloudShadows), not by kind.
  const takenCells = (input: SceneInput) => {
    const taken = new Set<string>();
    const others = all(composeScene(input, content)).filter(
      (e) =>
        !e.configId.startsWith("district.") && e.layer !== "ambiance" && e.layer !== "cloudShadows",
    );
    for (const { footprint: f } of others)
      for (let x = 0; x < f.size[0]; x++)
        for (let y = 0; y < f.size[1]; y++) taken.add(`${f.corner[0] + x},${f.corner[1] + y}`);
    return taken;
  };
  const { origin } = content.mapAt(12).layout;
  const groundAt = (x: number, y: number) =>
    (content.mapAt(12).layout.ground as unknown as string[][])[y - origin]?.[x - origin];

  test("a piece is a one-cell entity of a genre, in a trade family, on a free grass cell of the island", () => {
    const list = at(12);
    const on = islandOn(content, 12);
    const taken = takenCells(inputAt(12, { seed: 1 }));
    expect(list.length).toBeGreaterThan(0);
    const cells = new Set<string>();
    for (const e of list) {
      const [gx, gy] = e.footprint.corner;
      expect(e.id).toBe(`${e.kind}:${e.configId}@${gx},${gy}`);
      expect(["decor"]).toContain(e.kind);
      expect(["district.house", "district.shop", "district.workshop", "district.wall"]).toContain(
        e.configId,
      );
      expect(e.footprint.size).toEqual([1, 1]);
      expect(Object.values(d.trade)).toContain((e.slot[0] as { visual: string }).visual);
      expect(on(gx, gy)).toBe(true);
      expect({ id: e.id, taken: taken.has(`${gx},${gy}`) }).toEqual({ id: e.id, taken: false });
      expect({ id: e.id, ground: groundAt(gx, gy) }).toEqual({ id: e.id, ground: "grass" });
      cells.add(`${gx},${gy}`);
    }
    expect(cells.size).toBe(list.length);
  });

  test("a free grass cell at every level 1 to 12, seeds 0 and 1", () => {
    for (const seed of [0, 1])
      for (const level of LEVELS) {
        const taken = takenCells(inputAt(level, { seed }));
        const bad = at(level, seed)
          .filter(
            (e) =>
              taken.has(`${e.footprint.corner[0]},${e.footprint.corner[1]}`) ||
              groundAt(e.footprint.corner[0], e.footprint.corner[1]) !== "grass",
          )
          .map((e) => e.id);
        expect({ seed, level, bad }).toEqual({ seed, level, bad: [] });
      }
  });

  // Ids lost while the standing set grows one building at a time from nothing.
  const lostWhileRaising = (level: number, seed: number) => {
    const names = [...content.buildingIds] as (keyof SceneInput["drawn"])[];
    let drawn = Object.fromEntries(names.map((n) => [n, 0])) as SceneInput["drawn"];
    let before = new Set<string>();
    const lost: string[] = [];
    for (const name of [null, ...names]) {
      if (name) drawn = { ...drawn, [name]: maxed.drawn[name] ?? 1 };
      const now = new Set(
        pieces({ ...inputAt(level, { seed, buildings: drawn }), drawn }).map((e) => e.id),
      );
      for (const id of before) if (!now.has(id)) lost.push(`${level}/${seed}/${name}: ${id}`);
      before = now;
    }
    return { lost, final: before.size };
  };

  test("raising the standing set building by building never loses a district piece", () => {
    for (const level of [3, 6, 12])
      for (const seed of [0, 1, 7]) {
        const { lost, final } = lostWhileRaising(level, seed);
        expect({ lost, some: final > 0 }).toEqual({ lost: [], some: true });
      }
  });

  test("the plan counts follow layout.districts: total and wall sections by level", () => {
    for (const level of LEVELS) {
      const list = at(level);
      expect(list.length).toBeLessThanOrEqual(d.total[level - 1] as number);
      expect(list.filter((e) => e.configId === "district.wall").length).toBeLessThanOrEqual(
        d.rampart[level - 1] as number,
      );
    }
    expect(at(12).length).toBe(50);
    expect(at(12).filter((e) => e.configId === "district.wall")).toHaveLength(12);
  });

  test("districts fill their quota early: levels 1, 2, 3 of seed 0 hold 6, 10 and 14 pieces", () => {
    expect(d.total.slice(0, 3)).toEqual([6, 10, 14]);
    const counts = [1, 2, 3].map((level) => {
      const input = inputAt(level, { seed: 0 });
      const taken = takenCells(input);
      const on = islandOn(content, level);
      let free = 0;
      for (let x = origin; x < origin + content.mapAt(12).layout.size; x++)
        for (let y = origin; y < origin + content.mapAt(12).layout.size; y++)
          if (on(x, y) && groundAt(x, y) === "grass" && !taken.has(`${x},${y}`)) free++;
      return { level, free: free >= (d.total[level - 1] ?? 0), count: at(level, 0).length };
    });
    expect(counts).toEqual([
      { level: 1, free: true, count: 6 },
      { level: 2, free: true, count: 10 },
      { level: 3, free: true, count: 14 },
    ]);
  });

  test("the same seed gives the same districts, byte for byte", () => {
    expect(at(9, 7).length).toBeGreaterThan(0);
    expect(JSON.stringify(at(9, 7))).toBe(JSON.stringify(at(9, 7)));
  });

  test("seeds lay the pieces on different cells", () => {
    const layouts = new Set(
      [1, 2, 3, 4, 5, 6].map((s) =>
        at(12, s)
          .map((e) => e.id)
          .sort()
          .join("|"),
      ),
    );
    expect(layouts.size).toBeGreaterThan(1);
  });

  test("a rising level never takes a piece away and never shrinks one", () => {
    for (const seed of [0, 1, 42]) {
      expect(at(12, seed).length).toBeGreaterThan(at(1, seed).length);
      let before = new Map(at(1, seed).map((e) => [e.id, e]));
      for (const level of LEVELS.slice(1)) {
        const now = new Map(at(level, seed).map((e) => [e.id, e]));
        for (const [id, e] of before) {
          const n = now.get(id);
          assert(n, `seed ${seed} level ${level} lost ${id}`);
          expect(n.pose.w).toBeGreaterThanOrEqual(e.pose.w);
          expect(n.pose.h).toBeGreaterThanOrEqual(e.pose.h);
        }
        before = now;
      }
    }
  });

  test("a vocation re-skins pieces to its family and never moves, adds or removes one", () => {
    const base = new Map(at(12, 5, null).map((e) => [e.id, e]));
    for (const [v, family] of [
      ["strength", d.vocation.strength.family],
      ["yoga", d.vocation.yoga.family],
    ] as const) {
      const list = at(12, 5, v);
      expect(list.map((e) => e.id).sort()).toEqual([...base.keys()].sort());
      const swapped: unknown[] = [];
      for (const e of list) {
        const was = base.get(e.id);
        assert(was);
        expect(e.footprint).toEqual(was.footprint);
        expect(e.pose).toEqual(was.pose);
        if (JSON.stringify(e.slot) !== JSON.stringify(was.slot)) swapped.push(e.slot);
      }
      expect(swapped.length).toBeGreaterThan(0);
      expect(swapped).toEqual(swapped.map(() => [{ part: "body", visual: family }]));
    }
  });
});

describe("earned objects", () => {
  const earned = (list: [Village["earned"][number]["kind"], number][]): Village["earned"] =>
    list.map(([kind, count], i) => ({ kind, id: `e${i}`, count, since: "2026-01-01" }));
  const shown = (level: number, list: Village["earned"]) =>
    objects(inputAt(level, { earned: list }))
      .filter((e) => e.kind === "trophy" || e.kind === "monument")
      .map((e) => e.id)
      .sort();

  test("nothing earned, nothing shown", () => {
    expect(shown(12, earned([["bossStatues", 1]]))).toHaveLength(1);
    expect(shown(12, [])).toEqual([]);
  });

  test("an earned boss statue fills the slot's cells in order, as a monument", () => {
    expect(shown(12, earned([["bossStatues", 2]]))).toEqual([
      "monument:boss_statues@8,8",
      "monument:boss_statues@9,8",
    ]);
    const e = find(
      objects(inputAt(12, { earned: earned([["bossStatues", 2]]) })),
      "monument:boss_statues@9,8",
    );
    assert(e);
    expect(e.kind).toBe("monument");
    expect(e.layer).toBe("objects");
    expect(e.configId).toBe("boss_statues");
    expect(e.footprint).toEqual({ corner: [9, 8], size: [1, 1] });
    expect(e.blocks).toBe("cross");
    expect(e.traits.a11yDoor).toBe("list");
  });

  test("a trophy is a trophy; counts of entries of one slot add up and are capped by its cells", () => {
    expect(shown(12, earned([["trophies", 1]]))).toEqual(["trophy:trophies@12,9"]);
    expect(shown(12, earned([["trophies", 5]]))).toEqual([
      "trophy:trophies@12,9",
      "trophy:trophies@13,9",
    ]);
    expect(
      shown(
        12,
        earned([
          ["bossStatues", 2],
          ["bossStatues", 2],
        ]),
      ),
    ).toEqual([
      "monument:boss_statues@10,8",
      "monument:boss_statues@8,8",
      "monument:boss_statues@9,8",
    ]);
  });

  test("a slot shows from its village level: ages from 6", () => {
    const list = earned([["ages", 3]]);
    expect(shown(5, list)).toEqual([]);
    expect(shown(6, list)).toEqual([
      "monument:ages@13,17",
      "monument:ages@16,17",
      "monument:ages@17,17",
    ]);
  });

  test("a growing count only adds objects", () => {
    const one = shown(12, earned([["seasonBanners", 1]]));
    const two = shown(12, earned([["seasonBanners", 2]]));
    expect(one).toEqual(["trophy:season_banners@8,11"]);
    // G8L-26: season_banners@13,14 -> @14,13, banner cell moved
    expect(two).toEqual(["trophy:season_banners@14,13", "trophy:season_banners@8,11"]);
  });
});

describe("invariant 5 over the square, water and rampart", () => {
  const rich = (level: number): SceneInput =>
    inputAt(level, {
      crest: crest("adult"),
      vocation: "strength",
      seed: 7,
      earned: [
        { kind: "bossStatues", id: "b", count: 3, since: "2026-01-01" },
        { kind: "trophies", id: "t", count: 2, since: "2026-01-01" },
        { kind: "ages", id: "a", count: 3, since: "2026-01-01" },
        { kind: "rampartStones", id: "r", count: 3, since: "2026-01-01" },
        { kind: "seasonBanners", id: "s", count: 2, since: "2026-01-01" },
      ],
    });
  const mine = (e: Entity) =>
    ["wall", "bridge", "statue", "trophy", "monument"].includes(e.kind) ||
    /^(water|vocation|district)\./.test(e.configId);
  const idsAt = (level: number, c: Content) =>
    all(composeScene(rich(level), c))
      .filter((e) => mine(e) && !e.cyclic)
      .map((e) => e.id);
  // A waterfall on a real chain cell (the stream's top end, [2,-8]) that joins the island after level 1: a waterfall on
  // any other cell is a branch of the chain, which waterChain refuses (the scan of the first such cell found [-8,-8]).
  const FALL = [2, -8] as const;
  const withFall = {
    ...content,
    waterConfig: () => ({
      ...content.waterConfig(),
      water: content.waterConfig().water.filter(([x, y]) => x !== FALL[0] || y !== FALL[1]),
      waterfalls: [FALL],
    }),
  } as unknown as Content;

  test("the waterfall's cell is on the stream and joins the island after level 1", () => {
    expect(content.waterConfig().water).toContainEqual([...FALL]);
    expect([islandOn(content, 1)(...FALL), islandOn(content, 12)(...FALL)]).toEqual([false, true]);
  });

  test("scene(l + 1) holds every non-cyclic id of scene(l), levels 1 to 12", () => {
    for (const c of [content, withFall]) {
      let before = new Set(idsAt(1, c));
      for (const level of LEVELS.slice(1)) {
        const now = new Set(idsAt(level, c));
        const lost = [...before].filter((id) => !now.has(id));
        expect({ level, lost }).toEqual({ level, lost: [] });
        before = now;
      }
      // the district pieces are parked (G8L-33): the wall, bridges, statue and the rest are what stands
      expect(before.size).toBeGreaterThan(50);
    }
  });

  test("every pose float of these modules is rounded to 1e-3, never -0", () => {
    const list = all(composeScene(rich(12), withFall)).filter(mine);
    expect(list.length).toBeGreaterThan(50);
    for (const e of list)
      for (const v of Object.values(e.pose))
        expect({
          id: e.id,
          ok: round3(v) === v && !Object.is(v, -0) && Number.isFinite(v),
        }).toEqual({
          id: e.id,
          ok: true,
        });
  });

  test("poses stay rounded with an empty plinth and with each vocation", () => {
    const rounded = (input: SceneInput) =>
      all(composeScene(input, withFall))
        .filter(mine)
        .flatMap((e) => Object.values(e.pose).map((v) => ({ id: e.id, v })))
        .filter(({ v }) => !(round3(v) === v && !Object.is(v, -0) && Number.isFinite(v)));
    expect(find(objects(rich(12)), STATUE_ID)).toBeDefined();
    const empty = { ...rich(12), village: { ...rich(12).village, crest: null } };
    expect(find(objects(empty), STATUE_ID)?.slot).toEqual([{ part: "body", visual: "empty" }]);
    expect(rounded(empty)).toEqual([]);
    for (const vocation of PRACTICES) {
      const input = { ...rich(12), village: { ...rich(12).village, vocation } };
      expect(
        all(composeScene(input, withFall)).filter((e) => e.configId.startsWith("vocation.")),
      ).toHaveLength(5);
      expect(rounded(input)).toEqual([]);
    }
  });
});

// structuredClone refuses functions: clone the data, keep buildingOf, let mapAt answer a clone, and let each kind accessor answer a clone.
const isKind = (k: string) => k.endsWith("Config");
const resolved = (c: typeof content) =>
  Object.fromEntries(
    Object.entries(c)
      .filter(([k]) => k !== "buildingOf" && k !== "mapAt" && k !== "groundRasterAt")
      .map(([k, v]) => [k, isKind(k) ? (v as () => unknown)() : v]),
  );
const cloneContent = (): typeof content => {
  const { buildingOf, groundRasterAt } = content;
  const kinds = Object.fromEntries(
    Object.entries(resolved(content))
      .filter(([k]) => isKind(k))
      .map(([k, v]) => {
        const copy = structuredClone(v);
        return [k, () => copy];
      }),
  );
  const data = Object.fromEntries(Object.entries(resolved(content)).filter(([k]) => !isKind(k)));
  const map = structuredClone(content.mapAt(12));
  return {
    ...structuredClone(data),
    ...kinds,
    buildingOf,
    groundRasterAt,
    mapAt: () => map,
  } as unknown as typeof content;
};

describe("district inner turns", () => {
  test("a cell is an inner turn only with a path behind it on both axes", () => {
    const layout = {
      origin: 0,
      ground: [
        ["path", "path"],
        ["path", "grass"],
        ["grass", "grass"],
      ] as ("path" | "grass")[][],
    };
    expect([innerTurn(layout, 1, 1), innerTurn(layout, 1, 2), innerTurn(layout, 0, 1)]).toEqual([
      true,
      false,
      false,
    ]);
  });

  test("no district piece stands on an inner turn, at 7,11 by the heroes' hall above all, whatever the seed", () => {
    const layout = content.mapAt(12).layout;
    expect(innerTurn(layout, 7, 11)).toBe(true);
    for (const seed of [1, 2, 3]) {
      const { walls, trade } = candidates(inputAt(12, { seed }), content);
      expect([...walls, ...trade].filter((p) => innerTurn(layout, p.cell[0], p.cell[1]))).toEqual(
        [],
      );
    }
  });
});

describe("district candidates memo", () => {
  const vocation = Object.keys(
    content.mapAt(12).layout.districts.vocation,
  )[0] as Village["vocation"];

  test("the same content, seed and vocation return the identical object whatever the level", () => {
    const a = candidates(inputAt(12, { vocation }), content);
    expect(candidates(inputAt(3, { vocation }), content)).toBe(a);
  });

  test("another seed or vocation is another object equal to a fresh clone's value", () => {
    const base = candidates(inputAt(12, { vocation }), content);
    for (const v of [
      { vocation, seed: 2 },
      { vocation: null, seed: 1 },
    ]) {
      const input = inputAt(12, v);
      const r = candidates(input, content);
      expect(r).not.toBe(base);
      expect(r).toEqual(candidates(input, cloneContent()));
    }
    expect(candidates(inputAt(12, { vocation, seed: 2 }), content)).not.toEqual(base);
  });

  test("a modified content copy gets its own result, not the original's", () => {
    const input = inputAt(12, { vocation });
    const original = candidates(input, content);
    const copy = cloneContent();
    const trade = copy.mapAt(12).layout.districts.trade as Record<string, string>;
    // G8L-10c: the first key, archery_range, moved west into the vocation's radius, so its pieces take the skin and deleting it changes nothing; the armory owns pieces of its own
    delete trade.armory;
    const r = candidates(input, copy);
    expect(r).not.toBe(original);
    expect(r).not.toEqual(original);
  });

  test("content is never mutated by the calls", () => {
    const before = cloneContent();
    candidates(inputAt(12, { vocation }), content);
    candidates(inputAt(5, { seed: 9 }), content);
    expect(resolved(content)).toEqual(resolved(before));
  });

  test("a memo hit matches a cold computation, whatever the level order", () => {
    const warm = cloneContent();
    for (const [first, second] of [
      [12, 3],
      [3, 12],
    ] as const) {
      const input = (l: number) => inputAt(l, { vocation, seed: 77 + first });
      objects(input(first), warm);
      expect(objects(input(second), warm)).toEqual(objects(input(second), cloneContent()));
    }
  });
});
