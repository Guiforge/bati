/** @jest-environment node */

import assert from "node:assert/strict";
import * as content from "@/content/village/generated/index.node";
import { budget } from "@/src/engine/scene/budget";
import { composeScene } from "@/src/engine/scene/compose";
import { OVERLAY_COSTS, overlayCost, SITE_COSTS } from "@/src/engine/scene/costs";
import { imageHosts } from "@/src/engine/scene/decode";
import { SLOT_PARTS } from "@/src/engine/scene/kinds";
import { haloPose, MARKER_DP, paintedBox } from "@/src/engine/scene/overlay";
import { diamondPose } from "@/src/engine/scene/poses";
import type { BuildingId, Entity, GrowthView, Rect, SceneInput } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

const base = villageInput(12, "day", null, "standard", 1);
const ids = Object.keys(base.drawn) as BuildingId[];
const [A, B] = ids as [BuildingId, BuildingId];
const growth = (g: Partial<GrowthView>): GrowthView => ({
  masked: [],
  sites: [],
  phase: "idle",
  ready: [],
  ...g,
});
const compose = (input: SceneInput) => composeScene(input, content, { index: "dev" });
const withGrowth = (g: GrowthView | null, drawn = base.drawn): SceneInput => ({
  ...base,
  drawn,
  growth: g,
});
const overlay = (input: SceneInput) => compose(input).layers.overlay;
const objectOf = (input: SceneInput, id: string) =>
  compose(input).layers.objects.find((e) => e.id === `building:${id}`);
const footprintBox = (id: string): Rect => {
  const b = content.buildingOf(id);
  return diamondPose({
    corner: content.mapAt(12).layout.plots[id] as [number, number],
    size: b.footprint,
  });
};
const hammerFor = (box: Rect): Rect => {
  const d = Math.max(22, 0.18 * box.w);
  return { x: box.x + box.w / 2 - d / 2, y: box.y - 0.4 * d, w: d, h: d };
};
const near = (got: Rect | undefined, want: Rect) => {
  assert(got);
  for (const k of ["x", "y", "w", "h"] as const) expect(got[k]).toBeCloseTo(want[k], 3);
};
const find = (list: readonly Entity[], id: string) => list.find((e) => e.id === id);
const sitePartsOf = (e: Entity | undefined) => e?.slot.filter((p) => p.part === "site");

// G8L-93: the layer holds the marks (a coin on every tappable ranked building, the best ones' medals) with or
// without a growth; a growth adds the claim pieces (pin, glow, column, ring) of its ready buildings.
const MARKS = ["plaque", "medal"];
const isMark = (e: Entity) => MARKS.includes(e.slot[0]?.visual ?? "");
const claims = (list: readonly Entity[]) => list.filter((e) => !isMark(e));
const suffix = (list: readonly Entity[], s: string) => list.filter((e) => e.id.endsWith(`/${s}`));

describe("overlay entities", () => {
  test("no growth gives the marks alone: a coin on every ranked building but the rankless, medals", () => {
    const list = overlay(withGrowth(null));
    expect(list.every(isMark)).toBe(true);
    expect(claims(list)).toEqual([]);
    const coins = suffix(list, "plaque").map((e) => e.configId);
    expect(coins).toEqual([...new Set(coins)]);
    expect(coins.filter((c) => c === "keep" || c === "monument")).toEqual([]);
    expect(coins.length).toBeGreaterThan(0);
    expect(coins.every((c) => ids.includes(c as BuildingId))).toBe(true);
  });

  test("a ready building gets a hammer and a glow, sized and placed on its pose", () => {
    const list = claims(overlay(withGrowth(growth({ ready: [A, B] }))));
    expect(list.map((e) => e.id).sort()).toEqual(
      [
        ...[A, B].map((id) => `overlay:${id}/column`),
        ...[A, B].map((id) => `overlay:${id}/glow`),
        ...[A, B].map((id) => `overlay:${id}/hammer`),
        ...[A, B].map((id) => `overlay:${id}/ring`),
      ].sort(),
    );
    for (const id of [A, B]) {
      const hammer = find(list, `overlay:${id}/hammer`);
      expect(hammer?.kind).toBe("overlay");
      expect(hammer?.layer).toBe("overlay");
      expect(hammer?.configId).toBe(id);
      expect(hammer?.slot).toEqual([{ part: "ui", visual: "hammer" }]);
      const glow = find(list, `overlay:${id}/glow`);
      expect(glow?.kind).toBe("overlay");
      expect(glow?.configId).toBe(id);
      expect(glow?.slot).toEqual([{ part: "effects", visual: "glow" }]);
      const body = objectOf(withGrowth(growth({ ready: [A, B] })), id);
      assert(body);
      // G8L-64: the pin stands on the painted top (a neighbour's painting may shift it), the glow on the painted box
      expect(hammer?.pose.w).toBe(MARKER_DP);
      near(glow?.pose, haloPose(paintedBox(body, content)));
    }
  });

  test("six ready buildings get six hammers and four glows, for the first four ids", () => {
    const ready = ids.slice(0, 6);
    expect(ready).toHaveLength(6);
    const list = overlay(withGrowth(growth({ ready })));
    expect(suffix(list, "hammer")).toHaveLength(6);
    expect(
      suffix(list, "glow")
        .map((e) => e.id)
        .sort(),
    ).toEqual(
      ready
        .slice(0, 4)
        .map((id) => `overlay:${id}/glow`)
        .sort(),
    );
  });

  test.each(["site", "reveal"] as const)(
    "phase %s keeps the hammers and drops the glows, the columns and the rings",
    (phase) => {
      const list = claims(overlay(withGrowth(growth({ phase, ready: [A, B] }))));
      expect(list.map((e) => e.id).sort()).toEqual(
        [`overlay:${A}/hammer`, `overlay:${B}/hammer`].sort(),
      );
    },
  );

  test("a ready building at rank 0 has a hammer over its footprint box", () => {
    const list = overlay(withGrowth(growth({ ready: [A] }), { ...base.drawn, [A]: 0 }));
    const hammer = find(list, `overlay:${A}/hammer`);
    assert(hammer);
    expect(hammer.pose.w).toBe(MARKER_DP);
    near(find(list, `overlay:${A}/glow`)?.pose, haloPose(footprintBox(A)));
  });

  test("rings, then glows, then columns, then pins", () => {
    const kinds = claims(overlay(withGrowth(growth({ ready: ids.slice(0, 3) })))).map(
      (e) => e.id.split("/")[1],
    );
    expect(kinds).toEqual([
      "ring",
      "ring",
      "ring",
      "glow",
      "glow",
      "glow",
      "column",
      "column",
      "column",
      "hammer",
      "hammer",
      "hammer",
    ]);
  });

  test("overlay entities are cyclic", () => {
    const list = overlay(withGrowth(growth({ ready: [A, B] })));
    expect(claims(list)).toHaveLength(8);
    expect(list.every((e) => e.cyclic)).toBe(true);
  });

  test("the same input composes to the same overlay JSON", () => {
    const input = withGrowth(growth({ ready: [A, B] }));
    const first = JSON.stringify(overlay(input));
    expect(first).not.toBe("[]");
    expect(JSON.stringify(overlay(input))).toBe(first);
  });
});

describe("site slot part", () => {
  test("the scaffold part sits in SLOT_PARTS order among the other parts", () => {
    const rank = (p: { part: string }) => SLOT_PARTS.indexOf(p.part as (typeof SLOT_PARTS)[number]);
    const late = ids.find((id) => {
      const e = objectOf(withGrowth(null, { ...base.drawn, [id]: 10 }), id);
      return e?.slot.some((p) => rank(p) > SLOT_PARTS.indexOf("site"));
    });
    assert(late, "some building has a front or effects part at rank 10");
    const e = objectOf(
      withGrowth(growth({ phase: "site", sites: [late], masked: [late] }), {
        ...base.drawn,
        [late]: 10,
      }),
      late,
    );
    assert(e);
    expect(sitePartsOf(e)).toEqual([{ part: "site", visual: "scaffold" }]);
    const at = SLOT_PARTS.indexOf("site");
    const k = e.slot.findIndex((p) => p.part === "site");
    expect(e.slot.slice(0, k).every((p) => rank(p) <= at)).toBe(true);
    expect(e.slot.slice(k + 1).length).toBeGreaterThan(0);
    expect(e.slot.slice(k + 1).every((p) => rank(p) > at)).toBe(true);
  });

  test("a rank 0 building in sites is a heap at its footprint box", () => {
    const e = objectOf(
      withGrowth(growth({ phase: "site", sites: [A], masked: [A] }), { ...base.drawn, [A]: 0 }),
      A,
    );
    assert(e);
    expect(e.slot).toEqual([{ part: "site", visual: "heap" }]);
    near(e.pose, footprintBox(A));
    expect(e.blocks).toBe("none");
  });

  test("a heap does not mark occupancy", () => {
    const drawn = { ...base.drawn, [A]: 0 };
    const site = compose(withGrowth(growth({ phase: "site", sites: [A], masked: [A] }), drawn));
    const quiet = compose(withGrowth(null, drawn));
    expect(JSON.stringify(site.occupancy)).toBe(JSON.stringify(quiet.occupancy));
  });

  test("a drawn building in sites never gets a heap, even with no painting in the app index", () => {
    const input = withGrowth(growth({ phase: "site", sites: [A], masked: [A] }), {
      ...base.drawn,
      [A]: 3,
    });
    const objects = composeScene(input, content, { index: "app" }).layers.objects;
    const heaps = objects.filter((e) => e.slot.some((p) => p.visual === "heap"));
    expect(heaps.map((e) => e.id)).toEqual([]);
  });
});

describe("render costs", () => {
  test("overlay and site rows", () => {
    // paths: the Path views the row draws; groups: its Svg's root G
    const row = (hostViews: number, animatedHosts: number, paths: number) => ({
      hostViews,
      animatedHosts,
      fabricProps: 0,
      svgs: ["pose"],
      images: 0,
      paths,
      groups: 1,
    });
    // G8L-74: the vector teardrop (rim, body, two chevrons) in its animated host
    expect(OVERLAY_COSTS.hammer).toEqual(row(1, 1, 4));
    expect(OVERLAY_COSTS.glow).toEqual(row(1, 1, 0));
    expect(SITE_COSTS.heap).toEqual(row(0, 0, 6));
    expect(SITE_COSTS.scaffold).toEqual(row(0, 0, 1));
  });
});

describe("budget of the overlay and the site", () => {
  const rank0 = { ...base.drawn, [A]: 0 };
  const quiet = compose(withGrowth(null, rank0));
  const busy = compose(withGrowth(growth({ phase: "idle", sites: [A, B], ready: [A, B] }), rank0));
  const env = {
    density: 2.625,
    viewport: { w: 425, h: 946 },
    zoomLevel: 1,
    zone: busy.bounds,
  };
  const sum = (s: typeof busy) => budget(s, null, "standard", env, content);

  test("the overlay layer costs its entities' overlayCost alone (OVERLAY_COSTS rows and their coins): the marks, then two pins, glows, columns and rings", () => {
    // G8L-93: coins and medals stand with or without a growth; the claim adds a ring, a glow, a column and a pin each
    expect(claims(busy.layers.overlay)).toHaveLength(8);
    // f107cf0b5: a plaque or a medal costs its row plus the Coin it wears (coinCost), so each entity is overlayCost
    const rows = busy.layers.overlay.map((e) => overlayCost(e, "day"));
    const total = (pick: (r: (typeof rows)[number]) => number) =>
      rows.reduce((n, r) => n + pick(r), 0);
    expect(sum(busy).perKind.overlay).toEqual({
      hostViews: total((r) => r.hostViews),
      animatedHosts: total((r) => r.animatedHosts),
      fabricProps: total((r) => r.fabricProps),
      svgs: total((r) => r.svgs.length),
      images: total((r) => r.images),
      paths: total((r) => r.paths),
      groups: total((r) => r.groups),
    });
  });

  test("a heap and a scaffold add SITE_COSTS rows: one pose Svg each, no image", () => {
    const before = sum(quiet).perKind.building;
    const after = sum(busy).perKind.building;
    assert(before && after);
    expect({
      hostViews: after.hostViews - before.hostViews,
      animatedHosts: after.animatedHosts - before.animatedHosts,
      svgs: after.svgs - before.svgs,
      images: after.images - before.images,
    }).toEqual({ hostViews: 1, animatedHosts: 0, svgs: 2, images: 0 });
  });

  test("a heap and a scaffold produce no image host", () => {
    const hosts = (s: typeof busy) => imageHosts(s, content, "day");
    expect(hosts(busy).filter((h) => h.entity === `building:${A}`)).toEqual([]);
    expect(hosts(busy).filter((h) => h.entity === `building:${B}`)).toEqual(
      hosts(quiet).filter((h) => h.entity === `building:${B}`),
    );
  });
});

describe("G8L-53 marker, glow and reveal", () => {
  const { maskOf } =
    require("@/content/village/generated/masks") as typeof import("@/content/village/generated/masks");
  const { OPENING_FLOOR, revealIn } =
    require("@/src/engine/core/camera") as typeof import("@/src/engine/core/camera");
  const { glowAlpha, haloPose, markerPose, numeralSize, paintedBox, plaqueFade } =
    require("@/src/engine/scene/overlay") as typeof import("@/src/engine/scene/overlay");

  test("a marker stands over the painting: its foot above the painted box's top, never on its roof (G8L-64)", () => {
    const scene = composeScene(withGrowth(growth({ ready: [A] })), content, {
      index: "dev",
      masks: maskOf,
    });
    const b = scene.layers.objects.find((e) => e.id === `building:${A}`);
    assert(b);
    const box = paintedBox(b, content);
    const m = scene.layers.overlay.find((e) => e.id === `overlay:${A}/hammer`);
    assert(m);
    // on its own top, shifted along it when a neighbour's painting is in the way
    expect(m.pose.y + m.pose.h).toBeCloseTo(box.y, 2);
    expect(m.pose.w).toBe(markerPose(box).w);
    const g = scene.layers.overlay.find((e) => e.id === `overlay:${A}/glow`);
    expect(g?.pose).toEqual(haloPose(box));
  });

  test("a rank coin shows its number at one pinch and nothing at the opening (G8L-74)", () => {
    expect(plaqueFade(OPENING_FLOOR, OPENING_FLOOR)).toBe(0);
    expect(plaqueFade(1.15, OPENING_FLOOR)).toBe(1);
    // two digits are set smaller than one, so 10 fits the disc
    expect(numeralSize(10, 18)).toBeLessThan(numeralSize(9, 18));
  });

  test("the glow is held, then falls to nothing at its edge", () => {
    expect(glowAlpha(0)).toBe(glowAlpha(0.3));
    expect(glowAlpha(0.6)).toBeLessThan(glowAlpha(0.3));
    expect(glowAlpha(0.9)).toBeLessThan(glowAlpha(0.6));
    expect(glowAlpha(1)).toBe(0);
  });

  test("reveal moves a building out from under the panel, and leaves one that shows alone", () => {
    const area = { w: 400, h: 800 };
    const l = { island: { x: -2000, y: -2000, w: 4000, h: 4000 }, area, zmin: 0.5, zmax: 2 };
    const c = { zoom: 1, x: 0, y: 0 };
    const band = { top: 40, bottom: 300 };
    expect(revealIn(c, { x: -20, y: -50, w: 40, h: 60 }, area, band, l)).toBeNull();
    const to = revealIn(c, { x: -20, y: 200, w: 40, h: 60 }, area, band, l);
    assert(to);
    // the box's middle at the rest's middle: (40 + 500) / 2 = 270 dp from the top
    expect((230 - to.y) * to.zoom + area.h / 2).toBeCloseTo(270);
    expect(to.x).toBe(0);
  });
});
