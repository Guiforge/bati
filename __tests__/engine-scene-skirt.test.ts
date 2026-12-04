/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import * as realContent from "@/content/village/generated/index.node";
import type { Point } from "@/src/engine/core/projection";
import { composeScene } from "@/src/engine/scene/compose";
import { KIND_COSTS } from "@/src/engine/scene/costs";
import { parseEntityId } from "@/src/engine/scene/ids";
import { KINDS } from "@/src/engine/scene/kinds";
import { PARKED } from "@/src/engine/scene/parked";
import { skirtInFront } from "@/src/engine/scene/skirt";
import type { Content, Entity } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

const LEVELS = Array.from({ length: 12 }, (_, i) => i + 1);
const OPTIONS = {};

// G8L-33: the kit's yard props (menhir_1, rochers_a) are parked (parked.ts) while the village is quiet, so the real
// content draws no skirt piece. The mechanism these suites hold (ids, owners, front and back, the production flag)
// runs with them unparked; the one test about the real content puts the list back.
const parkedYard = [...PARKED.yardProps];
const park = (on: boolean) => {
  PARKED.yardProps.clear();
  if (on) for (const p of parkedYard) PARKED.yardProps.add(p);
};
beforeAll(() => park(false));
afterAll(() => park(true));

const at = (content: Content, level: number) =>
  composeScene(villageInput(level, "day", null, "standard", 1), content, OPTIONS);
const bodies = (objects: readonly Entity[]) => objects.filter((e) => e.kind === "building");
const skirts = (layer: readonly Entity[]) => layer.filter((e) => e.kind === "skirt");
const piecesIn = (layer: readonly Entity[]) => layer.filter((e) => e.kind === "skirtPiece");
const cellOf = (b: Entity) => b.footprint.corner;

/** Every art entry flagged production: true, so the kit's pieces are drawn. */
const shipping: Content = {
  ...realContent,
  decorConfig: () =>
    Object.fromEntries(
      Object.entries(realContent.decorConfig()).map(([k, v]) => [k, { ...v, production: true }]),
    ),
} as Content;

/** Every decor art entry flagged production: false, the state before the painted art was switched on. */
const unflagged: Content = {
  ...realContent,
  decorConfig: () =>
    Object.fromEntries(
      Object.entries(realContent.decorConfig()).map(([k, v]) => [k, { ...v, production: false }]),
    ),
} as Content;

/** The same village with one building's placement moved one cell east. */
const moved = (id: string): Content =>
  ({
    ...realContent,
    mapAt: (l: number) => {
      const m = realContent.mapAt(l);
      const plot = m.layout.plots[id];
      return plot
        ? {
            ...m,
            layout: { ...m.layout, plots: { ...m.layout.plots, [id]: [plot[0] + 1, plot[1]] } },
          }
        : m;
    },
  }) as Content;

const contactOf = (id: string): Point[] =>
  JSON.parse(readFileSync(`content/village/buildings/${id}/masks.json`, "utf8")).contact;

describe("the skirt kinds", () => {
  test("the patch's kind row is a ground-layer static kind that blocks nothing", () => {
    expect(KINDS.skirt).toStrictEqual({
      layer: "ground",
      kindOrder: 22,
      rankRule: "static",
      blocks: "none",
    });
  });

  test("the pieces' kind row is an objects-layer static kind that blocks nothing", () => {
    expect(KINDS.skirtPiece).toStrictEqual({
      layer: "objects",
      kindOrder: 23,
      rankRule: "static",
      blocks: "none",
    });
  });

  test.each(["skirt", "skirtPiece"] as const)(
    "the %s cost row is one image and no host view",
    (kind) => {
      expect(KIND_COSTS[kind]).toEqual({
        hostViews: 0,
        animatedHosts: 0,
        fabricProps: 0,
        svgs: [],
        images: 1,
        paths: 0,
        groups: 0,
      });
    },
  );
});

describe("skirt entities of composeScene", () => {
  test.each(LEVELS)(
    "level %i: every building has exactly one patch in the ground layer, owned by it",
    (level) => {
      const scene = at(realContent, level);
      const buildings = bodies(scene.layers.objects);
      expect(buildings.length).toBeGreaterThan(0);
      const patches = skirts(scene.layers.ground);
      expect(patches.map((p) => p.id).sort()).toEqual(
        buildings.map((b) => `skirt:${b.configId}@${cellOf(b)[0]},${cellOf(b)[1]}`).sort(),
      );
      for (const p of patches) {
        expect(p.layer).toBe("ground");
        expect(p.owner).toBe(`building:${p.configId}`);
      }
    },
  );

  test("every skirt and piece id parses as its own kind, sits in its kind row's layer, has no body part, and is owned by a building id", () => {
    const scene = at(shipping, 12);
    const all = [...skirts(scene.layers.ground), ...piecesIn(scene.layers.objects)];
    expect(all.length).toBeGreaterThan(0);
    const owners = new Set(bodies(scene.layers.objects).map((b) => b.id));
    for (const e of all) {
      expect(parseEntityId(e.id)?.kind).toBe(e.kind);
      expect(e.layer).toBe(KINDS[e.kind].layer);
      expect(e.slot.some((s) => s.part === "body")).toBe(false);
      expect(owners.has(e.owner ?? "")).toBe(true);
    }
  });

  // 2026-12-04, owner: padded canvases share decode sizes (distinctDecodePairs 56 to 51 standard, 59 to 54 lite)
  test.each(LEVELS)(
    "level %i: a skirt's pose is its painted box padded right and down to the next multiple of 8 dp",
    (level) => {
      const patches = skirts(at(realContent, level).layers.ground);
      expect(patches.length).toBeGreaterThan(0);
      for (const p of patches) {
        const [w, h] = p.traits.painted ?? [0, 0];
        expect(w).toBeGreaterThan(0);
        expect([p.pose.w % 8, p.pose.h % 8]).toEqual([0, 0]);
        expect(p.pose.w - w).toBeGreaterThanOrEqual(0);
        expect(p.pose.w - w).toBeLessThan(8);
        expect(p.pose.h - h).toBeGreaterThanOrEqual(0);
        expect(p.pose.h - h).toBeLessThan(8);
      }
    },
  );

  test("the same building and cell give byte-identical skirts across two composes", () => {
    const a = at(shipping, 12);
    const b = at(shipping, 12);
    const pick = (s: typeof a) =>
      JSON.stringify([...skirts(s.layers.ground), ...piecesIn(s.layers.objects)]);
    expect(pick(a).length).toBeGreaterThan(2);
    expect(pick(a)).toBe(pick(b));
  });

  test("a moved placement gives another patch id and another geometry", () => {
    const base = at(realContent, 12);
    const target = bodies(base.layers.objects)[0];
    expect(target).toBeDefined();
    const id = target?.configId ?? "";
    const after = at(moved(id), 12);
    const patchOf = (s: typeof base) => skirts(s.layers.ground).find((p) => p.configId === id);
    const [before, now] = [patchOf(base), patchOf(after)];
    expect(before).toBeDefined();
    expect(now).toBeDefined();
    expect(now?.id).not.toBe(before?.id);
    expect(now?.pose).not.toEqual(before?.pose);
  });

  test("moving one building leaves every other building's skirt byte-identical", () => {
    const base = at(shipping, 12);
    const id = bodies(base.layers.objects)[0]?.configId ?? "";
    const movedShipping = { ...moved(id), decorConfig: shipping.decorConfig } as Content;
    const others = (s: typeof base) =>
      JSON.stringify(
        [...skirts(s.layers.ground), ...piecesIn(s.layers.objects)].filter(
          (e) => e.configId !== id,
        ),
      );
    expect(others(base).length).toBeGreaterThan(2);
    expect(others(at(movedShipping, 12))).toBe(others(base));
  });

  test("pieces whose art is production: false are absent, only the patches remain; the real content draws none while its yard props are parked", () => {
    const scene = at(unflagged, 12);
    expect(skirts(scene.layers.ground).length).toBeGreaterThan(0);
    expect(piecesIn(scene.layers.objects)).toEqual([]);
    expect(skirts(scene.layers.objects)).toEqual([]);
    park(true);
    try {
      const real = at(realContent, 12);
      expect(piecesIn(real.layers.objects)).toEqual([]);
      expect(skirts(real.layers.objects)).toEqual([]);
    } finally {
      park(false);
    }
    // unparked, the real content draws its pieces
    expect(piecesIn(at(realContent, 12).layers.objects).length).toBeGreaterThan(0);
  });

  test("with pieces in production they sit in objects, id .../p<k>, owned by the building", () => {
    const scene = at(shipping, 12);
    const pieces = piecesIn(scene.layers.objects);
    expect(pieces.length).toBeGreaterThan(0);
    for (const p of pieces) {
      expect(p.layer).toBe("objects");
      expect(p.id).toMatch(/^skirtPiece:[a-z_]+@-?\d+,-?\d+\/p\d+$/);
      expect(p.owner).toBe(`building:${p.configId}`);
    }
  });

  test("pieces in front of the base sort after the body, the others before; both exist", () => {
    const scene = at(shipping, 12);
    const objects = scene.layers.objects;
    let front = 0;
    let back = 0;
    for (const b of bodies(objects)) {
      const [cx, cy] = cellOf(b);
      const contact = contactOf(b.configId ?? "");
      const bodyAt = objects.findIndex((e) => e.id === b.id);
      for (const p of piecesIn(objects).filter((s) => s.configId === b.configId)) {
        // The piece's grid position (absolute) is its trait `at`, relative to the back corner for the verdict.
        const pos = (p.traits as Record<string, unknown>).at as Point;
        const inFront = skirtInFront([pos[0] - cx, pos[1] - cy], contact);
        const i = objects.findIndex((e) => e.id === p.id);
        expect(inFront ? i > bodyAt : i < bodyAt).toBe(true);
        if (inFront) front++;
        else back++;
      }
    }
    expect(front).toBeGreaterThan(0);
    expect(back).toBeGreaterThan(0);
  });

  test("skirtInFront: far beyond the contact polygon's centroid is in front, far before it is behind", () => {
    const contact: Point[] = [
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
    ];
    expect(skirtInFront([5, 5], contact)).toBe(true);
    expect(skirtInFront([-3, -3], contact)).toBe(false);
  });

  test("composeScene times a sixth phase, skirts", () => {
    const seen = new Set<string>();
    const timer = <T>(phase: string, run: () => T): T => {
      seen.add(phase);
      return run();
    };
    composeScene(villageInput(12, "day", null, "standard", 1), realContent, {
      ...OPTIONS,
      timer: timer as never,
    });
    expect([...seen].sort()).toEqual([
      "buildings",
      "decor",
      "ground",
      "order",
      "shadows",
      "skirts",
    ]);
  });
});

describe("skirtInFront at the centroid diagonal", () => {
  const square: Point[] = [
    [0, 0],
    [2, 0],
    [2, 2],
    [0, 2],
  ];
  // Off-square: the vertex mean is (2, 1), so the diagonal is gx + gy = 3.
  const wide: Point[] = [
    [0, 0],
    [6, 0],
    [0, 3],
  ];

  test("just either side of gx + gy = 2 on a square", () => {
    expect(skirtInFront([1, 1.01], square)).toBe(true);
    expect(skirtInFront([1, 0.99], square)).toBe(false);
    expect(skirtInFront([2, 0], square)).toBe(false);
  });

  test("just either side of gx + gy = 3 on an off-square polygon", () => {
    expect(skirtInFront([3, 0.01], wide)).toBe(true);
    expect(skirtInFront([0.5, 2.49], wide)).toBe(false);
    expect(skirtInFront([5, -2.01], wide)).toBe(false);
  });
});

describe("skirt pieces and the production flag", () => {
  const only = (name: string): Content =>
    ({
      ...realContent,
      decorConfig: () =>
        Object.fromEntries(
          Object.entries(realContent.decorConfig()).map(([k, v]) => [
            k,
            { ...v, production: k === name },
          ]),
        ),
    }) as Content;
  const ids = (c: Content) =>
    piecesIn(at(c, 12).layers.objects)
      .map((e) => `${e.id} ${(e.traits as Record<string, unknown>).piece}`)
      .sort();

  test("with one kit piece in production and the other not, exactly the first's ids remain", () => {
    const all = ids(shipping);
    const mixed = ids(only("rochers_a"));
    expect(mixed.length).toBeGreaterThan(0);
    expect(mixed.length).toBeLessThan(all.length);
    expect(mixed).toEqual(all.filter((x) => x.endsWith(" rochers_a")));
  });
});

describe("a building whose ground has no kit", () => {
  test("composeScene names the building and the ground kind instead of dropping its skirt", () => {
    const bare = {
      ...realContent,
      mapAt: (l: number) => {
        const m = realContent.mapAt(l);
        return { ...m, dressing: { kits: {} } };
      },
    } as Content;
    expect(() => at(bare, 12)).toThrow(/skirt: no dressing kit for ground "\w+" under \w+/);
  });
});

describe("skirt piece counts and verdicts are pinned (no Math.hypot in the decision)", () => {
  test("level 12 barn and champion arena keep their count and behind/front order", () => {
    const objects = at(shipping, 12).layers.objects;
    const verdicts = (cfg: string) => {
      const at0 = objects.findIndex((e) => e.kind === "building" && e.configId === cfg);
      return piecesIn(objects)
        .filter((p) => p.configId === cfg)
        .map((p) => (objects.findIndex((e) => e.id === p.id) > at0 ? "F" : "B"))
        .join("");
    };
    expect(verdicts("barn")).toBe("BBFF");
    // G8L-18b: at the north tip every piece is behind it (BBBF at [5,17]); 1be511ad0 moved it two cells north, baked
    // at 846e8aab1: three pieces, still all behind
    expect(verdicts("champion_arena")).toBe("BBB");
  });
});
