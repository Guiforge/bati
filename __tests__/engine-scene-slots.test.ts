/** @jest-environment node */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "@/content/village/generated/index.node";
import { composeScene } from "@/src/engine/scene/compose";
import type { BuildingId, Content, Entity, SceneInput } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

const maxed: SceneInput = JSON.parse(
  readFileSync(join(__dirname, "fixtures/engine/scene/every-building-max.json"), "utf8"),
);

type Gate = { rank: number; base?: number };
type Building = {
  banner: boolean;
  ladder: { stage: string; from: Gate }[];
  gag: { beats: unknown[] };
  teasers: unknown[];
  [field: string]: unknown;
};
type Part = {
  part: string;
  visual: string;
  pivot?: readonly [number, number];
  squash?: number;
  skewDeg?: number;
};

const bare = (b: Building) => {
  b.gag.beats = [];
  b.teasers = [];
  b.banner = false;
};

type Run = {
  patch?: (b: Building) => void;
  input?: Partial<SceneInput>;
  bases?: Partial<Record<BuildingId, number>>;
  /** Effect presets laid over the content's. */
  presets?: Record<string, unknown>;
};
// The slot of one building as composeScene (the path the app calls) emits it.
const slotOf = (id: string, rank: number, run: Run = {}): Part[] | undefined => {
  const b: Building = JSON.parse(JSON.stringify(content.buildingOf(id)));
  run.patch?.(b);
  const c = {
    ...content,
    buildingOf: (other: string) => (other === id ? b : content.buildingOf(other)),
    effectsConfig: () => ({ ...content.effectsConfig(), ...run.presets }),
  } as unknown as Content;
  const input = { ...maxed, ...run.input, drawn: { [id]: rank } } as SceneInput;
  const scene = composeScene(input, c, { index: "dev", bases: run.bases ?? {} });
  return scene.layers.objects.find((e) => e.id === `building:${id}`)?.slot as Part[] | undefined;
};
const frontOf = (slot: Part[] | undefined) => slot?.filter((p) => p.part === "front");
const FORGE_LAST = (() => {
  const l = (content.buildingOf("forge") as unknown as Building).ladder;
  const last = l?.[l.length - 1];
  assert(last);
  return last;
})();
const at = (rank: number, base?: number) => ({ rank, ...(base === undefined ? {} : { base }) });
/** Gives `b` turning parts: rotate effect entries, each at its own hand point. */
const turning = (b: Building, list: { from: Gate; use: string; pivot: [number, number] }[]) => {
  const hand = b.hand as { points: Record<string, [number, number]> };
  b.hand = {
    ...hand,
    points: { ...hand.points, ...Object.fromEntries(list.map((t, i) => [`turn${i}`, t.pivot])) },
  };
  b.effects = list.map((t, i) => ({ at: `hand:turn${i}`, from: t.from, use: t.use }));
};

describe("slot parts", () => {
  test("every layer present gives the parts in SLOT_PARTS order", () => {
    const slot = slotOf("forge", FORGE_LAST.from.rank, {
      input: {
        light: "night",
        season: "winter",
        growth: { masked: [], sites: ["forge"], phase: "site", ready: [] },
      },
      bases: { forge: 10 },
      patch: (b) => {
        bare(b);
        b.banner = true;
        b.addOns = [
          { layer: "front", from: at(1), visual: "ao_front" },
          { layer: "behind", from: at(1), visual: "ao_behind" },
          { layer: "underSails", from: at(1), visual: "ao_under" },
        ];
        b.seasonDecor = { roofMask: "roof" };
        turning(b, [{ from: at(1), use: "sails.rough", pivot: [1, 2] }]);
        b.site = { [FORGE_LAST.stage]: { scaffold: "scaffold" } };
        b.magic = { from: at(1) };
        b.teasers = [{ from: at(1), until: at(11), visual: "tz" }];
        b.gag = { beats: [{ from: at(1), visual: "gag" }] };
        b.nightSprites = [{ from: at(1), visual: "night" }];
        b.guardian = { from: at(1), visual: "guard" };
        b.clanMark = { at: "hand:clanMark", forms: { glowingCrest: "crest" } };
      },
    });
    expect(slot).toEqual([
      { part: "behind", visual: "ao_behind" },
      { part: "body", visual: FORGE_LAST.stage },
      { part: "seasonDecor", visual: "roof" },
      { part: "underParts", visual: "ao_under" },
      { part: "parts", visual: "elements/sails_rough", pivot: [1, 2] },
      { part: "site", visual: "scaffold" },
      { part: "effects", visual: "magic" },
      { part: "front", visual: "ao_front" },
      { part: "front", visual: "tz" },
      { part: "front", visual: "gag" },
      { part: "front", visual: "night" },
      { part: "front", visual: "guard" },
      { part: "front", visual: "crest" },
      { part: "front", visual: "banner" },
    ]);
  });

  test("an add-on shows from its rank and base, and until excludes it", () => {
    const patch = (b: Building) => {
      bare(b);
      b.addOns = [{ layer: "front", from: at(2, 2), until: at(3, 5), visual: "ao" }];
    };
    const ao = [{ part: "front", visual: "ao" }];
    expect(frontOf(slotOf("forge", 1, { patch, bases: { forge: 2 } }))).toEqual([]);
    expect(frontOf(slotOf("forge", 2, { patch, bases: { forge: 1 } }))).toEqual([]);
    expect(frontOf(slotOf("forge", 2, { patch, bases: { forge: 2 } }))).toEqual(ao);
    expect(frontOf(slotOf("forge", 3, { patch, bases: { forge: 2 } }))).toEqual(ao);
    expect(frontOf(slotOf("forge", 3, { patch, bases: { forge: 4 } }))).toEqual(ao);
    expect(frontOf(slotOf("forge", 3, { patch, bases: { forge: 5 } }))).toEqual([]);
    expect(frontOf(slotOf("forge", 4, { patch, bases: { forge: 5 } }))).toEqual([]);
  });
});

describe("gag and teaser (real forge content)", () => {
  test("an upgrade's teaser leaves when its base reaches until.base (rank capped at 3)", () => {
    const teaser = (base: number) =>
      frontOf(slotOf("fountain", 3, { bases: { fountain: base } }))
        ?.map((p) => p.visual)
        .filter((v) => v.includes("teaser"));
    expect(teaser(8)).toEqual(["elements/teaser_b8_curved_former"]);
    // G8L-77b: the fountain's b9 teaser went with the old mythic-at-10 step; mythic is at base 9 now
    expect(teaser(9)).toEqual([]);
    expect(teaser(10)).toEqual([]);
  });

  // a085f6efc drew the forge at 1.15 (1.25 before): every part box below scales with it
  test("the gag is the last beat reached, none before the first", () => {
    expect(slotOf("forge", 1)).toEqual([{ part: "body", visual: "rough" }]);
    expect(frontOf(slotOf("forge", 5))).toEqual([
      {
        part: "front",
        visual: "elements/gag_4",
        box: { x: 122.444, y: 263.35, w: 21.563, h: 13.8 },
      },
    ]);
    expect(frontOf(slotOf("forge", 6))).toEqual([
      {
        part: "front",
        visual: "elements/teaser_r6_iron_and_dark_stone",
        box: { x: 146.881, y: 245.813, w: 24.438, h: 17.25 },
      },
      {
        part: "front",
        visual: "elements/gag_6",
        box: { x: 122.444, y: 256.162, w: 21.563, h: 20.988 },
      },
    ]);
  });

  test("the teaser shows between its from and until ranks, never two", () => {
    expect(slotOf("forge", 4)).toEqual([
      { part: "body", visual: "solid" },
      {
        part: "front",
        visual: "elements/teaser_r4_chimney_base",
        box: { x: 146.881, y: 244.95, w: 24.438, h: 18.113 },
      },
      {
        part: "front",
        visual: "elements/gag_4",
        box: { x: 122.444, y: 262.056, w: 21.563, h: 13.8 },
      },
    ]);
    // rank 5 reaches the teaser's until: gone.
    expect(frontOf(slotOf("forge", 5))?.map((p) => p.visual)).toEqual(["elements/gag_4"]);
    // G8L-77b: rank 9 is the mythic stage now; the r9 teaser is gone. The straight sword (gag_10) waits for rank 10
    // (gag_10 gates moved 9 -> 10 in the village repair): rank 9 keeps gag_8 and the banner stand.
    expect(frontOf(slotOf("forge", 9))?.map((p) => p.visual)).toEqual(["elements/gag_8", "banner"]);
  });

  test("two overlapping teasers show only the first", () => {
    const patch = (b: Building) => {
      bare(b);
      b.teasers = [
        { from: at(2), until: at(6), visual: "t1" },
        { from: at(4), until: at(8), visual: "t2" },
      ];
    };
    expect(frontOf(slotOf("forge", 5, { patch }))?.map((p) => p.visual)).toEqual(["t1"]);
  });

  test("at the top rank the teasers are gone and the gag is the last beat", () => {
    expect(frontOf(slotOf("forge", 10, { bases: { forge: 10 } }))?.map((p) => p.visual)).toEqual([
      "elements/gag_10",
      "banner",
    ]);
  });
});

describe("front sprites", () => {
  test("a night sprite shows only at night, the last reached", () => {
    const patch = (b: Building) => {
      bare(b);
      b.nightSprites = [
        { from: at(1), visual: "n1" },
        { from: at(3), visual: "n3" },
        { from: at(5), visual: "n5" },
      ];
    };
    expect(frontOf(slotOf("forge", 4, { patch }))).toEqual([]);
    expect(frontOf(slotOf("forge", 4, { patch, input: { light: "night" } }))).toEqual([
      { part: "front", visual: "n3" },
    ]);
  });

  test("the guardian draws the stage's own visual, else its default, from its gate", () => {
    const patch = (b: Building) => {
      bare(b);
      b.guardian = { from: at(4), visual: "dflt", visuals: { solid: "guard_solid" } };
    };
    expect(frontOf(slotOf("forge", 3, { patch }))).toEqual([]);
    expect(frontOf(slotOf("forge", 4, { patch }))).toEqual([
      { part: "front", visual: "guard_solid" },
    ]);
    expect(frontOf(slotOf("forge", 5, { patch }))).toEqual([{ part: "front", visual: "dflt" }]);
  });

  test("the clan mark takes one of four forms by stage, rough and missing forms draw nothing", () => {
    const forms = { pennant: "f_p", banner: "f_b", carvedCrest: "f_c", glowingCrest: "f_g" };
    const patch = (b: Building) => {
      bare(b);
      b.clanMark = { at: "hand:clanMark", forms };
    };
    const mark = (rank: number) => frontOf(slotOf("forge", rank, { patch }))?.map((p) => p.visual);
    expect(mark(1)).toEqual([]);
    expect(mark(3)).toEqual(["f_p"]);
    expect(mark(5)).toEqual(["f_b"]);
    expect(mark(7)).toEqual(["f_c"]);
    expect(mark(FORGE_LAST.from.rank)).toEqual(["f_g"]);
    const missing = (b: Building) => {
      bare(b);
      b.clanMark = { at: "hand:clanMark", forms: { pennant: "f_p" } };
    };
    expect(frontOf(slotOf("forge", 5, { patch: missing }))).toEqual([]);
  });
});

describe("other parts", () => {
  test("the site shows only while the building is in growth.sites, keyed by the drawn stage", () => {
    const patch = (b: Building) => {
      bare(b);
      b.site = { solid: { scaffold: "scaf_solid" }, grand: { scaffold: "scaf_grand" } };
    };
    const growth = (sites: BuildingId[]) => ({
      masked: [],
      sites,
      phase: "site" as const,
      ready: [],
    });
    const parts = (g: SceneInput["growth"], rank = 3) =>
      slotOf("forge", rank, { patch, input: { growth: g } })?.filter((p) => p.part === "site");
    expect(parts(growth(["forge"]))).toEqual([{ part: "site", visual: "scaf_solid" }]);
    expect(parts(growth(["forge"]), 5)).toEqual([{ part: "site", visual: "scaf_grand" }]);
    expect(parts(growth(["tent"]))).toEqual([]);
    expect(parts(null)).toEqual([]);
  });

  // G8L-27: the sails are rotate effects, the preset's art turned about the entry's hand point
  test("sails: the last reached rotate effect, pivot rounded to 1e-3, and never a seated effect", () => {
    const patch = (b: Building) => {
      bare(b);
      turning(b, [
        { from: at(1), use: "sails.rough", pivot: [1, 1] },
        { from: at(3), use: "sails.solid", pivot: [10.12345, 3.00049] },
        { from: at(5), use: "sails.grand", pivot: [5, 5] },
      ]);
    };
    const parts = (rank: number) =>
      slotOf("forge", rank, { patch })?.filter((p) => p.part === "parts");
    expect(parts(4)).toEqual([
      { part: "parts", visual: "elements/sails_solid", pivot: [10.123, 3] },
    ]);
    expect(parts(1)).toEqual([{ part: "parts", visual: "elements/sails_rough", pivot: [1, 1] }]);
  });

  // PR4: sails painted facing the viewer turn in their own plane, not the wall's
  test("a rotate preset's own disc plane rides on its part, each half alone; without one the part has none", () => {
    const rotate = { kind: "rotate", turnsPerCycle: 0.5, restShare: 0, family: "mill" };
    const presets = {
      "sails.flat": { ...rotate, art: "elements/sails_rough", squash: 1.2 },
      "sails.tilted": { ...rotate, art: "elements/sails_solid", skewDeg: -3 },
    };
    const patch = (b: Building) => {
      bare(b);
      turning(b, [
        { from: at(1), use: "sails.rough", pivot: [1, 1] },
        { from: at(3), use: "sails.flat", pivot: [2, 2] },
        { from: at(5), use: "sails.tilted", pivot: [3, 3] },
      ]);
    };
    const parts = (rank: number) =>
      slotOf("forge", rank, { patch, presets })?.filter((p) => p.part === "parts");
    expect(parts(1)).toStrictEqual([
      { part: "parts", visual: "elements/sails_rough", pivot: [1, 1] },
    ]);
    expect(parts(3)).toStrictEqual([
      { part: "parts", visual: "elements/sails_rough", pivot: [2, 2], squash: 1.2 },
    ]);
    expect(parts(5)).toStrictEqual([
      { part: "parts", visual: "elements/sails_solid", pivot: [3, 3], skewDeg: -3 },
    ]);
  });

  test("the windmill turns its sails from rough to mythic, its building.json has no sails", () => {
    const mill = content.buildingOf("windmill") as unknown as Building;
    expect(mill.sails).toEqual([]);
    const sail = (rank: number) =>
      slotOf("windmill", rank)?.find((p) => p.part === "parts" && p.pivot)?.visual;
    expect([1, 3, 5, 7, 10].map(sail)).toEqual([
      "elements/sails_rough",
      "elements/sails_solid",
      "elements/sails_grand",
      "elements/sails_legendary",
      "elements/sails_mythic",
    ]);
  });

  test("magic shows in effects once its rank is reached", () => {
    const patch = (b: Building) => {
      bare(b);
      b.magic = { from: at(3) };
    };
    const fx = (rank: number) =>
      slotOf("forge", rank, { patch })?.filter((p) => p.part === "effects");
    expect(fx(2)).toEqual([]);
    expect(fx(3)).toEqual([{ part: "effects", visual: "magic" }]);
  });

  test("seasonDecor needs both a season and a roof mask", () => {
    const withMask = (b: Building) => {
      bare(b);
      b.seasonDecor = { roofMask: "roof" };
    };
    const noMask = (b: Building) => {
      bare(b);
      b.seasonDecor = { roofMask: null };
    };
    const decor = (patch: (b: Building) => void, season: string | null) =>
      slotOf("forge", 3, { patch, input: { season } })?.filter((p) => p.part === "seasonDecor");
    expect(decor(withMask, "winter")).toEqual([{ part: "seasonDecor", visual: "roof" }]);
    expect(decor(withMask, null)).toEqual([]);
    expect(decor(noMask, "winter")).toEqual([]);
  });
});

describe("pride banner", () => {
  const banner = (rank: number, bases?: Partial<Record<BuildingId, number>>, flag = true) =>
    slotOf("forge", rank, {
      bases: bases ?? {},
      patch: (b) => {
        bare(b);
        b.banner = flag;
      },
    })?.filter((p) => p.visual === "banner");

  test("only on the last ladder stage, and only when banner is true", () => {
    expect(banner(FORGE_LAST.from.rank - 1)).toEqual([]);
    expect(banner(FORGE_LAST.from.rank)).toEqual([{ part: "front", visual: "banner" }]);
    expect(banner(FORGE_LAST.from.rank, undefined, false)).toEqual([]);
  });

  test("an upgrade whose base is unmet is not on its last stage", () => {
    const army = content.buildingOf("armory") as unknown as Building;
    const last = army.ladder[army.ladder.length - 1];
    assert(last?.from.base);
    const run = (base: number) =>
      slotOf("armory", last.from.rank, {
        bases: { armory: base },
        patch: (b) => {
          bare(b);
          b.banner = true;
        },
      })?.filter((p) => p.visual === "banner");
    expect(run(last.from.base - 1)).toEqual([]);
    expect(run(last.from.base)).toEqual([{ part: "front", visual: "banner" }]);
  });
});

describe("pride banner cap", () => {
  // G8L-33: one banner on the whole map, on the newest building (the highest layout step drawn); the earlier cap of
  // three, in content order, is gone.
  test("one pride banner on one map, on a building that flies one", () => {
    const flying = content.buildingIds.filter((id) => {
      const b = content.buildingOf(id) as unknown as Building;
      const last = b?.ladder[b.ladder.length - 1];
      return b?.banner === true && last !== undefined && last.from.rank <= 10 && !last.from.base;
    });
    expect(flying.length).toBeGreaterThan(1);
    const scene = composeScene(maxed, content, { index: "dev", bases: {} });
    const got = scene.layers.objects
      .filter((e) => e.kind === "building")
      .filter((e) => e.slot.some((p) => p.part === "front" && p.visual === "banner"))
      .map((e) => e.configId);
    expect(got).toEqual(["champion_arena"]);
    expect(flying).toContain("champion_arena");
  });
});

describe("slot part boxes", () => {
  const sceneOf = (level: number, light: "day" | "night") =>
    composeScene(villageInput(level, light, null, "rich", 1), content, {});
  type Hand = {
    points: Record<string, [number, number]>;
    offsets: Record<string, [number, number]>;
  };
  const handOf = (id: string) =>
    JSON.parse(
      readFileSync(join(__dirname, `../content/village/buildings/${id}/hand.json`), "utf8"),
    ) as {
      points: Record<string, [number, number]>;
      offsets: Record<string, [number, number]>;
    };
  const round3 = (n: number) => Math.round(n * 1e3) / 1e3 + 0;
  type Img = { w: number; h: number };
  type Def = {
    images: Record<string, Record<"day" | "night", Img> | undefined>;
    stages: Record<string, { anchor: [number, number]; visual: string }>;
    addOns: { visual: string; offset: string }[];
    teasers: { visual: string; offset: string }[];
    gag: { beats: { visual: string }[]; slot: string | null };
    clanMark: { at: string; forms: Record<string, string> } | null;
  };
  const name = (at: string) => at.slice("hand:".length);
  // an add-on or teaser hangs at its offset from the stage anchor
  function shiftedPoint(def: Def, hand: Hand, bodyVisual: string, visual: string) {
    const a = [...def.addOns, ...def.teasers].find((x) => x.visual === visual);
    const anchor = Object.values(def.stages).find((x) => x.visual === bodyVisual)?.anchor;
    const d = a && hand.offsets[name(a.offset)];
    return a ? (anchor && d ? [anchor[0] + d[0], anchor[1] + d[1]] : null) : undefined;
  }
  // the art point a visual hangs from: pivot, add-on or teaser, gag slot, clan mark; null when it has none
  function pointOf(def: Def, id: string, bodyVisual: string, part: Entity["slot"][number]) {
    const hand = handOf(id);
    const shifted = shiftedPoint(def, hand, bodyVisual, part.visual);
    if (part.pivot) return part.pivot;
    if (shifted !== undefined) return shifted;
    if (def.gag.beats.some((b) => b.visual === part.visual))
      return def.gag.slot ? hand.points[name(def.gag.slot)] : null;
    const clan = Object.values(def.clanMark?.forms ?? {}).includes(part.visual);
    return clan && def.clanMark ? hand.points[name(def.clanMark.at)] : null;
  }
  // the formula of SPEC "Images", written out from content alone
  function expectedBox(e: Entity, part: Entity["slot"][number], light: "day" | "night") {
    const def = content.buildingOf(e.configId) as unknown as Def;
    const bodyVisual = e.slot.find((s) => s.part === "body")?.visual ?? "";
    const bodyImg = def.images[bodyVisual]?.[light];
    const img = def.images[part.visual]?.[light];
    const at = pointOf(def, e.configId, bodyVisual, part);
    if (!bodyImg || !img || !at || part.part === "body") return undefined;
    const k = e.pose.w / bodyImg.w;
    const [w, h] = [img.w * k, img.h * k];
    return {
      x: round3(e.pose.x + at[0] * k - w / 2),
      y: round3(e.pose.y + at[1] * k - (part.pivot ? h / 2 : h)),
      w: round3(w),
      h: round3(h),
    };
  }
  const buildingsOf = (s: ReturnType<typeof sceneOf>) =>
    Object.values(s.layers)
      .flat()
      .filter((e) => e.kind === "building");

  test("level 1 day: the well's gag_1 stands at {x: -61.687, y: 203.39, w: 21.094, h: 12.375}", () => {
    const well = buildingsOf(sceneOf(1, "day")).find((e) => e.id === "building:well");
    assert(well);
    // G8L-26: pose x -238 -> -94, y 104.594 -> 56.594, box x -216.906 -> -72.906, y 251.938 -> 203.938, well moved to 8,9
    // pose {x: -94, y: 56.594, w: 140}, body 896 wide: k = 0.15625, gag_1 150 x 88, gagSlot [210, 1031]
    // a085f6efc drew the well at 1.125 (1.25 before), f46409f5d moved its gag slot to [255, 1010]
    expect(well.pose).toEqual({ x: -87, y: 73.734, w: 126, h: 163.828 });
    expect(well.slot.map((s) => [s.part, s.visual, s.box])).toEqual([
      ["body", "rough", undefined],
      ["front", "elements/gag_1", { x: -61.687, y: 203.39, w: 21.094, h: 12.375 }],
    ]);
  });

  test("level 1 day: every non-body part of the well has a finite box with w > 0", () => {
    const well = buildingsOf(sceneOf(1, "day")).find((e) => e.id === "building:well");
    assert(well);
    const parts = well.slot.filter((s) => s.part !== "body");
    expect(parts.length).toBeGreaterThan(0);
    for (const s of parts) {
      assert(s.box);
      expect(Object.values(s.box).every(Number.isFinite)).toBe(true);
      expect(s.box.w).toBeGreaterThan(0);
      expect(s.box).toEqual(expectedBox(well, s, "day"));
    }
  });

  const slotsAt = (level: number, light: "day" | "night") =>
    buildingsOf(sceneOf(level, light)).flatMap((e) => e.slot.map((s) => ({ e, s, light })));

  test("levels 6 and 12, day and night: each part's box is the formula's, or absent without an image or a point; the body has none", () => {
    const all = [6, 12].flatMap((n) => [...slotsAt(n, "day"), ...slotsAt(n, "night")]);
    expect(all.filter((x) => x.s.box).length).toBeGreaterThan(20);
    expect(all.map((x) => [x.e.id, x.s.visual, x.s.box])).toEqual(
      all.map((x) => [x.e.id, x.s.visual, expectedBox(x.e, x.s, x.light)]),
    );
  });
});

// The rank-10 surprises: `gag_10` waits for the top rank (an upgrade's base 10), so the gag_9 under it shows at rank 9.
// The stage ladders do not move: mythic stays at rank 9 (base 9 for an upgrade).
describe("gag_10 waits for rank 10 (real content)", () => {
  const RANKED = [
    "archery_range",
    "campfire",
    "druid_grove",
    "farm",
    "forge",
    "high_road",
    "quarry",
    "tent",
    "training_dummy",
    "well",
    "windmill",
    "wizard_tower",
  ];
  const UPGRADES = ["armory", "barn", "castle_wall", "fountain", "observatory", "watchtower"];
  const WITH_GAG_9 = [
    "campfire",
    "druid_grove",
    "fountain",
    "high_road",
    "observatory",
    "tent",
    "training_dummy",
    "wizard_tower",
  ];
  // Village level 9: from 10 the campfire wears its crown, which carries no gag (buildings.ts crowned).
  const input = { village: { ...maxed.village, villageLevel: 9 } };
  const beat = (id: string, name: string) =>
    (content.buildingOf(id) as unknown as Building).gag.beats.find(
      (b) => (b as { visual: string }).visual === `elements/${name}`,
    ) as { from: Gate } | undefined;
  /** The gag visual shown at `top`: the building's top rank, an upgrade at rank 3 over base `top`. */
  const gagAt = (id: string, top: number) =>
    frontOf(
      UPGRADES.includes(id)
        ? slotOf(id, 3, { input, bases: { [id]: top } })
        : slotOf(id, top, { input, bases: { [id]: top } }),
    )?.find((p) => /gag_\d+$/.test(p.visual))?.visual;

  test("gag_10 starts at rank 10, an upgrade's at rank 3 over base 10", () => {
    const wrong = [
      ...RANKED.filter((id) => JSON.stringify(beat(id, "gag_10")?.from) !== '{"rank":10}'),
      ...UPGRADES.filter(
        (id) => JSON.stringify(beat(id, "gag_10")?.from) !== '{"base":10,"rank":3}',
      ),
    ];
    expect(wrong).toEqual([]);
  });

  test("at rank 9 the eight buildings with a gag_9 show it", () => {
    expect(Object.fromEntries(WITH_GAG_9.map((id) => [id, gagAt(id, 9)]))).toEqual(
      Object.fromEntries(WITH_GAG_9.map((id) => [id, "elements/gag_9"])),
    );
  });

  test("no building shows its gag_10 before rank 10", () => {
    expect([...RANKED, ...UPGRADES].filter((id) => gagAt(id, 9) === "elements/gag_10")).toEqual([]);
  });

  test("at rank 10 (an upgrade: base 10) every one of them shows gag_10", () => {
    expect([...RANKED, ...UPGRADES].filter((id) => gagAt(id, 10) !== "elements/gag_10")).toEqual(
      [],
    );
  });

  test("the stage ladders do not move: mythic stays at rank 9 (an upgrade: rank 3 over base 9)", () => {
    const mythic = (id: string) =>
      JSON.stringify(
        (content.buildingOf(id) as unknown as Building).ladder.find((l) => l.stage === "mythic")
          ?.from,
      );
    expect(RANKED.filter((id) => mythic(id) !== '{"rank":9}')).toEqual([]);
    expect(UPGRADES.filter((id) => mythic(id) !== '{"base":9,"rank":3}')).toEqual([]);
  });
});

// `SceneInput.gagFloor`: a hero who already had a gag keeps it. Only `gag.beats` reads the floor. The gag is patched
// here (gag_10 at rank 10), so these do not depend on where the content puts it.
describe("gagFloor keeps the gag", () => {
  const gagIn = (b: Building) => {
    b.gag.beats = [
      { from: at(2), visual: "g2" },
      { from: at(10), visual: "g10" },
    ];
  };
  const gagOf = (slot: Part[] | undefined) =>
    frontOf(slot)?.find((p) => /^g\d+$/.test(p.visual))?.visual;

  test("rank 9 with a floor of 10 shows the rank-10 gag", () => {
    expect(gagOf(slotOf("forge", 9, { patch: gagIn }))).toBe("g2");
    expect(gagOf(slotOf("forge", 9, { patch: gagIn, input: { gagFloor: { forge: 10 } } }))).toBe(
      "g10",
    );
  });

  test("an upgrade's gag reads the floor on its base (rank 3 over base 9)", () => {
    const patch = (b: Building) => {
      b.gag.beats = [
        { from: at(1), visual: "g1" },
        { from: at(3, 10), visual: "g10" },
      ];
    };
    const run = (floor: number) =>
      gagOf(
        slotOf("watchtower", 3, {
          patch,
          bases: { watchtower: 9 },
          input: { gagFloor: { watchtower: floor } },
        }),
      );
    expect(run(0)).toBe("g1");
    expect(run(10)).toBe("g10");
  });

  test("the floor moves the gag only: body, teasers, add-ons, night sprites and banner stay", () => {
    const patch = (b: Building) => {
      gagIn(b);
      b.addOns = [{ layer: "front", from: at(10), visual: "ao_front" }];
      b.nightSprites = [{ from: at(10), visual: "n10" }];
      b.teasers = [{ from: at(10), visual: "t10" }];
    };
    const notGag = (slot: Part[] | undefined) => slot?.filter((p) => !/^g\d+$/.test(p.visual));
    const run = (floor: number) =>
      slotOf("forge", 9, { patch, input: { light: "night", gagFloor: { forge: floor } } });
    expect(gagOf(run(10))).toBe("g10"); // the gag did move, so the equality below compares something
    expect(notGag(run(10))).toEqual(notGag(run(0)));
  });

  // The floor is a gag the hero saw at rank 9: it lifts only from one step below it, never a rank 1 forge whose
  // sessions were deleted, or one restored from an older backup.
  test("a floor of 10 lifts nothing at ranks 1, 3 and 8", () => {
    for (const rank of [1, 3, 8])
      expect(slotOf("forge", rank, { patch: gagIn, input: { gagFloor: { forge: 10 } } })).toEqual(
        slotOf("forge", rank, { patch: gagIn }),
      );
  });

  test("an upgrade's rank is never lifted, nor a base under 9", () => {
    const patch = (b: Building) => {
      b.gag.beats = [
        { from: at(1), visual: "g1" },
        { from: at(3, 10), visual: "g10" },
      ];
    };
    const run = (rank: number, base: number) =>
      gagOf(
        slotOf("watchtower", rank, {
          patch,
          bases: { watchtower: base },
          input: { gagFloor: { watchtower: 10 } },
        }),
      );
    expect(run(2, 9)).toBe("g1");
    expect(run(3, 5)).toBe("g1");
    expect(run(3, 9)).toBe("g10");
  });

  test("a floor under the rank, another building's floor, or no floor: nothing moves", () => {
    const plain = slotOf("forge", 9, { patch: gagIn });
    for (const gagFloor of [{ forge: 5 }, { tent: 10 }, {}])
      expect(slotOf("forge", 9, { patch: gagIn, input: { gagFloor } })).toEqual(plain);
  });
});

// The sails turn about the hub drawn on the roof. hand.json carries a `hub_<stage>` point (checked on the paintings:
// at the axle stub on the roof) and the `sails_<stage>` point the rotate effect uses; they must be one point.
describe("the windmill's sails turn about the hub", () => {
  const points = (
    content.buildingOf("windmill") as unknown as { hand: { points: Record<string, number[]> } }
  ).hand.points;
  const STAGE = ["rough", "rough", "solid", "solid", "grand", "grand", "legendary", "legendary"];
  const pivotAt = (rank: number) =>
    slotOf("windmill", rank, { input: { village: { ...maxed.village, villageLevel: 9 } } })?.find(
      (p) => p.part === "parts" && p.pivot,
    )?.pivot;

  test("ranks 1 to 4: the sails' pivot is the stage's hub", () => {
    expect([1, 2, 3, 4].map(pivotAt)).toEqual(
      [1, 2, 3, 4].map((r) => points[`hub_${STAGE[r - 1]}`]),
    );
  });

  test("ranks 5 to 8: already so", () => {
    expect([5, 6, 7, 8].map(pivotAt)).toEqual(
      [5, 6, 7, 8].map((r) => points[`hub_${STAGE[r - 1]}`]),
    );
  });
});
