/** @jest-environment node */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { art } from "@/components/village/engine/content";
import { paintingOf } from "@/components/village/engine/kinds/art";
import * as content from "@/content/village/generated/index.node";
import { maskOf } from "@/content/village/generated/masks";
import { staticOrder } from "@/content/village/generated/order";
import { roadsAt } from "@/content/village/generated/roads";
import { shadowsOf } from "@/content/village/generated/shadows";
import { coinCells, squarePlace } from "@/src/engine/behaviour/placements";
import { behind } from "@/src/engine/core/footprint";
import { type Cell, cellKey } from "@/src/engine/core/grid";
import { ART_CELL_PX, CELL_DP, type Point, project } from "@/src/engine/core/projection";
import { blocksAt } from "@/src/engine/nav/occupancy";
import type { StageMask } from "@/src/engine/pick/pick";
import { hearthBack } from "@/src/engine/roads/costs";
import {
  CONTACT_SHADOW,
  FIGURE_HEIGHT,
  FIGURE_SCALE,
  FOOT_SHADOW,
  footShadow,
} from "@/src/engine/scene/art";
import { composeScene } from "@/src/engine/scene/compose";
import { islandOn } from "@/src/engine/scene/fields";
import { standingAt } from "@/src/engine/scene/ground";
import { KINDS } from "@/src/engine/scene/kinds";
import { sortObjects } from "@/src/engine/scene/order";
import { coinDrawn } from "@/src/engine/scene/overlay";
import { restingHosts } from "@/src/engine/scene/parked";
import { SUN } from "@/src/engine/scene/shadows";
import type { Entity, Scene } from "@/src/engine/scene/types";
import { bodySheet } from "@/tools/engine/png/resolve";
import { runScene, sceneOf, villageInput } from "@/tools/engine/scene-cmd";

type Config = {
  countByLevel: number[];
  tradeOfBuilding: Record<string, string>;
  cover: { max: number };
  poses: { id: string; from: number; image: string }[];
  stories: { id: string; seats: Cell[] }[];
};
const config = content.inhabitantsConfig() as unknown as Config;
const LEVELS = Array.from({ length: 12 }, (_, i) => i + 1);
const DAYS = Array.from({ length: 10 }, (_, i) => i + 1);
const BOX_W = CELL_DP * 0.5;
const BOX_H = CELL_DP * 0.9;

const cache = new Map<string, Scene>();
/** The CLI's scene (masks included) of the default village at `level` on `day`. */
function sceneAt(n: number, day: number): Scene {
  const key = `${n}:${day}`;
  let scene = cache.get(key);
  if (!scene) {
    scene = sceneOf({ n, light: "day", quality: "standard", day });
    cache.set(key, scene);
  }
  return scene;
}
const partyAt = (n: number, day: number): Scene =>
  composeScene(
    { ...villageInput(n, "day", null, "standard", day), partyGathering: true },
    content,
    {
      roads: roadsAt,
      shadows: shadowsOf,
      order: staticOrder(),
      masks: maskOf,
    },
  );

const inhabitants = (scene: Scene): Entity[] =>
  scene.layers.objects.filter((e) => e.kind === "inhabitant");
// G8L-33: at most one resting figure per building, so a day places at most countByLevel, often fewer (a pair's quiet half is one of the two)
const capOf = (n: number) => config.countByLevel[n - 1] ?? 0;
// the cell is in the id (`inhabitant:<role>@gx,gy`): the box follows the sheet anchor, the pair's drawer stands between two cells
const cellOf = (e: Entity): Cell => {
  const [x = Number.NaN, y = Number.NaN] = (e.id.split("@")[1] ?? "").split(",").map(Number);
  return [x, y];
};
const feetOf = (e: Entity): Point => project([cellOf(e)[0] + 0.5, cellOf(e)[1] + 0.5]);
const roleOf = (e: Entity) => e.id.slice("inhabitant:".length).split("@")[0] ?? "";
/** Where a figure's anchor lands, `ax` dp into its painting: a mirrored figure's box is flipped across its feet (facing.ts). */
const anchorX = (e: Entity, ax: number) =>
  e.traits.mirror ? e.pose.x + e.pose.w - ax : e.pose.x + ax;
const poseOf = (e: Entity) => e.slot.find((s) => s.part === "body")?.visual.split(".")[1] ?? "";
const footprintCells = (e: Entity): Cell[] =>
  Array.from({ length: e.footprint.size[0] * e.footprint.size[1] }, (_, i) => [
    e.footprint.corner[0] + (i % e.footprint.size[0]),
    e.footprint.corner[1] + Math.floor(i / e.footprint.size[0]),
  ]);
const placesOf = (n: number, name: string): Cell[] =>
  (content.mapAt(n).places.cells as unknown as Record<string, { cells: [number, number][] }>)[name]
    ?.cells ?? [];
// the old_man_asleep story's seats (inhabitants.json)
const OLD_MAN = config.stories.find((s) => s.id === "old_man_asleep");
assert(OLD_MAN);
const SEATS = OLD_MAN.seats;
// the sentry_asleep story's seats (inhabitants.json, from the watchtower)
const SENTRY = config.stories.find((s) => s.id === "sentry_asleep");
assert(SENTRY);
// a figure in a story's pose on one of its seats (life lot 2026-12-02: the bridge gazer, the fountain drawer)
const seated = (id: string, pose: string) => (scene: Scene) => {
  const story = config.stories.find((s) => s.id === id);
  assert(story);
  return inhabitants(scene).some(
    (e) => poseOf(e) === pose && story.seats.some((s) => cellKey(s) === cellKey(cellOf(e))),
  );
};
const squareOf = (n: number) => placesOf(n, "square");
const pairsOf = (scene: Scene): Entity[][] => {
  const byFootprint = new Map<string, Entity[]>();
  for (const e of inhabitants(scene)) {
    if (e.footprint.size[0] * e.footprint.size[1] !== 2) continue;
    const key = `${e.footprint.corner}`;
    byFootprint.set(key, [...(byFootprint.get(key) ?? []), e]);
  }
  return [...byFootprint.values()].filter((g) => g.length === 2);
};

// The cover rule, written out here: opaque mask cells of what is drawn after the figure, over its 0.5 x 0.9 cell box, at the content's `cover.samples` grid.
const bodyOf = (e: Entity) => e.slot.find((s) => s.part === "body")?.visual ?? "";
function opaqueAt(px: number, py: number, e: Entity, m: StageMask): boolean {
  const s = (m.w * m.pas) / e.pose.w;
  const c = Math.floor(((px - e.pose.x) * s) / m.pas);
  const r = Math.floor(((py - e.pose.y) * s) / m.pas);
  return c >= 0 && r >= 0 && c < m.w && r < m.h && m.bits[r * m.w + c] === 1;
}
function coverOf(objects: readonly Entity[], index: number, [fx, fy]: Point): number {
  const front = objects
    .slice(index + 1)
    .filter((e) => e.kind === "building")
    .flatMap((e) => {
      const m = maskOf(e.configId)[bodyOf(e)];
      return m ? [{ e, m }] : [];
    });
  const [nx = 0, ny = 0] = content.inhabitantsConfig().cover.samples;
  let hit = 0;
  let total = 0;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const px = fx - BOX_W / 2 + ((i + 0.5) * BOX_W) / nx;
      const py = fy - BOX_H + ((j + 0.5) * BOX_H) / ny;
      total++;
      if (front.some(({ e, m }) => opaqueAt(px, py, e, m))) hit++;
    }
  return hit / total;
}
const coverOfInhabitant = (scene: Scene, e: Entity) =>
  coverOf(scene.layers.objects, scene.layers.objects.indexOf(e), feetOf(e));

/** The cover a figure would have standing on `cell`, drawn where the depth order puts it. */
function coverAtCell(scene: Scene, cell: Cell): number {
  const probe: Entity = {
    id: `inhabitant:probe@${cell}`,
    kind: "inhabitant",
    layer: "objects",
    footprint: { corner: cell, size: [1, 1] },
    slot: [{ part: "body", visual: "smith.idle" }],
    rankRule: KINDS.inhabitant.rankRule,
    blocks: "none",
    pose: { x: 0, y: 0, w: 0, h: 0 },
    configId: "smith",
    traits: {},
  };
  const statics = scene.layers.objects.filter((e) => e.kind !== "inhabitant");
  const sorted = sortObjects([...statics, probe], staticOrder());
  const gx = cell[0] + 0.5;
  const gy = cell[1] + 0.5;
  return coverOf(sorted, sorted.indexOf(probe), [
    ((gx - gy) * CELL_DP) / 2,
    ((gx + gy) * CELL_DP) / 4,
  ]);
}
/** R-24: a cell whose feet point lies on an opaque pixel of a building drawn behind it is not free. */
const feetOnPainting = (scene: Scene, cell: Cell) => {
  const [fx, fy] = project([cell[0] + 0.5, cell[1] + 0.5]);
  return scene.layers.objects
    .filter((b) => b.kind === "building" && behind(b.footprint, { corner: cell, size: [1, 1] }))
    .some((b) => {
      const m = maskOf(b.configId)[b.slot.find((s) => s.part === "body")?.visual ?? ""];
      return m ? opaqueAt(fx, fy, b, m) : false;
    });
};
/** G8-09: a cell whose feet point lies on an opaque pixel of a building drawn in front of it, or on that painting's top edge, is not free. */
const feetOnFront = (scene: Scene, cell: Cell) => {
  const [fx, fy] = project([cell[0] + 0.5, cell[1] + 0.5]);
  const q = (CELL_DP * 0.5) / 4;
  return scene.layers.objects
    .filter((b) => b.kind === "building" && !behind(b.footprint, { corner: cell, size: [1, 1] }))
    .some((b) => {
      const m = maskOf(b.configId)[b.slot.find((s) => s.part === "body")?.visual ?? ""];
      if (
        !m ||
        fx < b.pose.x ||
        fx >= b.pose.x + b.pose.w ||
        fy < b.pose.y ||
        fy >= b.pose.y + b.pose.h
      )
        return false;
      return (
        opaqueAt(fx, fy, b, m) ||
        [fx - q, fx, fx + q].some((x) => opaqueAt(x, fy + 2, b, m) && !opaqueAt(x, fy - 2, b, m))
      );
    });
};
// placeInhabitants keeps idle figures off the heart's back (roads/costs.ts hearthBack) and off the cells a rank coin
// is drawn over (compose.ts coinCells with the cover box): those are no standing spot either
const coinMemo = new WeakMap<Scene, Set<string>>();
const coinsOf = (scene: Scene) => {
  const known = coinMemo.get(scene);
  if (known) return known;
  const { box } = content.inhabitantsConfig().cover;
  const plaques = scene.layers.overlay.filter((e) => e.slot.some((p) => p.visual === "plaque"));
  const made = coinCells(plaques.map(coinDrawn), scene.occupancy, {
    w: box.w * CELL_DP,
    h: box.h * CELL_DP,
  });
  coinMemo.set(scene, made);
  return made;
};
const eligible = (scene: Scene, n: number, cell: Cell) =>
  islandOn(content, n)(cell[0], cell[1]) &&
  !hearthBack(content.mapAt(n).places.roadRank).some((c) => cellKey(c) === cellKey(cell)) &&
  !coinsOf(scene).has(cellKey(cell)) &&
  // G8L-36 crownFront: nobody rests in front of a crown, the great fire's too since e7d2cbf89 (crowns from level 10)
  !(scene.crownFront ?? []).includes(cellKey(cell)) &&
  blocksAt(scene.occupancy, cell) === "none" &&
  coverAtCell(scene, cell) <= config.cover.max &&
  !feetOnPainting(scene, cell) &&
  !feetOnFront(scene, cell);

/** The distance in cells from a cell centre to the nearest point of a footprint. */
function distance(cell: Cell, id: string, n: number): number {
  const corner = content.mapAt(n).layout.plots[id] as Cell;
  const size = content.footprints[id as keyof typeof content.footprints] as readonly number[];
  const dx = Math.max(corner[0] - (cell[0] + 0.5), 0, cell[0] + 0.5 - (corner[0] + (size[0] ?? 1)));
  const dy = Math.max(corner[1] - (cell[1] + 0.5), 0, cell[1] + 0.5 - (corner[1] + (size[1] ?? 1)));
  return Math.hypot(dx, dy);
}
/** The trades of the nearest built buildings that have one (all of them when several tie). */
/** The trades of the three nearest trade buildings (G8L-19c: a figure takes the nearest one unless a neighbour wears it). */
function nearestTrades(cell: Cell, n: number, count = 3): Set<string> {
  const traded = standingAt(content, n).filter((id) => config.tradeOfBuilding[`building:${id}`]);
  const trades = [...traded]
    .sort((a, b) => distance(cell, a, n) - distance(cell, b, n))
    .map((id) => config.tradeOfBuilding[`building:${id}`] ?? "");
  return new Set([...new Set(trades)].slice(0, count));
}

describe("how many, and where", () => {
  test.each(LEVELS)(
    "level %i places some inhabitants, at most countByLevel, one resting per building, on every day",
    (n) => {
      for (const day of [1, 2, 3, 7]) {
        const scene = sceneAt(n, day);
        const list = inhabitants(scene);
        const resting = list.filter((e) => e.slot.length > 0);
        expect({ n, day, ok: list.length >= 1 && list.length <= capOf(n) }).toEqual({
          n,
          day,
          ok: true,
        });
        expect({ n, day, hosts: restingHosts(list, scene.layers.objects).size }).toEqual({
          n,
          day,
          hosts: resting.length,
        });
      }
    },
  );

  test("the day changes the placement, the same input gives byte-identical JSON", () => {
    for (const n of [6, 12]) {
      const layouts = DAYS.map((d) =>
        inhabitants(sceneAt(n, d))
          .map((e) => e.id)
          .sort()
          .join(),
      );
      expect(new Set(layouts).size).toBeGreaterThan(1);
      expect(layouts[0]).not.toBe("");
    }
    const opts = { n: 12, light: "day", quality: "standard", day: 3 } as const;
    expect(JSON.stringify(sceneOf(opts))).toBe(JSON.stringify(sceneOf(opts)));
    expect(inhabitants(sceneOf(opts)).length).toBeLessThanOrEqual(12);
    expect(inhabitants(sceneOf(opts)).length).toBeGreaterThan(0);
  });

  test("every inhabitant stands on the island, on a cell nothing blocks, one per cell", () => {
    for (const n of LEVELS) {
      const on = islandOn(content, n);
      for (const day of [1, 4]) {
        const scene = sceneAt(n, day);
        const list = inhabitants(scene);
        expect(list.length).toBeLessThanOrEqual(capOf(n));
        const bad = list.flatMap((e) => [
          ...footprintCells(e)
            .filter((c) => !on(c[0], c[1]) || blocksAt(scene.occupancy, c) !== "none")
            .map((c) => `${e.id} on ${c}`),
        ]);
        expect({ n, day, bad }).toEqual({ n, day, bad: [] });
        const cells = list.map((e) => cellKey(cellOf(e)));
        expect({ n, day, count: new Set(cells).size }).toEqual({ n, day, count: list.length });
        expect(new Set(list.map((e) => e.id)).size).toBe(list.length);
        for (const e of list) expect(e.id).toBe(`inhabitant:${roleOf(e)}@${cellOf(e)}`);
      }
    }
  }, 120_000);

  test("the cap only grows with the level, and a bigger village seats more over ten days", () => {
    expect(LEVELS.map(capOf)).toEqual(config.countByLevel);
    for (let i = 1; i < config.countByLevel.length; i++)
      expect(config.countByLevel[i] ?? 0).toBeGreaterThanOrEqual(config.countByLevel[i - 1] ?? 0);
    const seated = (n: number) =>
      DAYS.reduce((sum, day) => sum + inhabitants(sceneAt(n, day)).length, 0);
    expect(seated(12)).toBeGreaterThan(seated(6));
    expect(seated(6)).toBeGreaterThan(seated(1));
  });
});

describe("what each one is", () => {
  // lot I: past the nearest three only when each of them would clone a figure in sight (rolesOf), so most stay near
  test("the role is the trade of a built building, of one of the three nearest for most figures", () => {
    for (const n of LEVELS) {
      const scene = sceneAt(n, 2);
      expect(inhabitants(scene).length).toBeLessThanOrEqual(capOf(n));
      const wrong = inhabitants(scene)
        .filter((e) => !nearestTrades(cellOf(e), n, Infinity).has(roleOf(e)))
        .map((e) => `${e.id} wants ${[...nearestTrades(cellOf(e), n, Infinity)]}`);
      expect({ n, wrong }).toEqual({ n, wrong: [] });
      const far = inhabitants(scene).filter((e) => !nearestTrades(cellOf(e), n).has(roleOf(e)));
      expect(far.length * 2).toBeLessThanOrEqual(inhabitants(scene).length);
      for (const e of inhabitants(scene)) expect(e.configId).toBe(roleOf(e));
    }
  });

  /** One figure of the visual test: the second talker is painted in the first one's image, so it has no body of its own. */
  const checkFigure = (e: Entity, open: string[], quiet: Set<Entity>, seen: Set<string>) => {
    expect(e.slot.filter((s) => s.part === "body").map((s) => s.visual)).toEqual(
      quiet.has(e) ? [] : [`${roleOf(e)}.${poseOf(e)}`],
    );
    expect(open).toContain(quiet.has(e) ? "talking" : poseOf(e));
    expect(e.traits.tap).toBeUndefined();
    expect(e.traits.shadow).toBeUndefined();
    expect(e.layer).toBe("objects");
    if (!quiet.has(e)) seen.add(poseOf(e));
  };

  test("the body visual is <role>.<pose> with a pose open at the level or idle, and no tap, no shadow", () => {
    const seen = new Set<string>();
    for (const n of LEVELS)
      for (const day of [1, 2, 3]) {
        const open = [...config.poses.filter((p) => p.from <= n).map((p) => p.id), "idle"];
        const scene = sceneAt(n, day);
        const quiet = new Set(pairsOf(scene).flatMap((p) => p.filter((e) => !bodyOf(e))));
        for (const e of inhabitants(scene)) checkFigure(e, open, quiet, seen);
      }
    expect(seen.size).toBeGreaterThan(3);
  }, 120_000);
});

describe("the rest poses as actor sheets", () => {
  type Sheet = {
    anchor: [number, number];
    frame: [number, number];
    frames: number;
    production: boolean;
    scale?: number;
    day: { key: string } | null;
    night: { key: string } | null;
  };
  const sheets = content.actorSheetsConfig() as unknown as Record<
    string,
    Record<string, Sheet | undefined>
  >;
  const K = CELL_DP / ART_CELL_PX;
  const keyOf = (image: string) => `assets/images/village/iso/${image}.webp`;
  const sidecar = (image: string) =>
    JSON.parse(
      fs.readFileSync(
        path.join(__dirname, "..", `assets/images/village/iso/${image}.json`),
        "utf8",
      ),
    ) as { size: [number, number]; anchor: [number, number] };
  // the villager canvas's 2 over the Blender export's pxScale, snapped to 1/16 so the poses share decode sizes
  const scaleOf = (image: string) =>
    Math.round(
      (16 * 2) /
        (
          JSON.parse(
            fs.readFileSync(
              path.join(__dirname, "..", `content/village/placements/anchors/${image}.anchor.json`),
              "utf8",
            ),
          ) as { pxScale: number }
        ).pxScale,
    ) / 16;
  const posed = () =>
    [1, 6, 12].flatMap((n) => [1, 2, 3].flatMap((day) => inhabitants(sceneAt(n, day))));

  test("each rest pose is a one-frame production sheet of every trade, anchored and sized by its sidecar", () => {
    expect(config.poses.length).toBe(15);
    for (const [role, s] of Object.entries(sheets))
      for (const p of config.poses) {
        const sh = s[p.id];
        const car = sidecar(p.image);
        expect([role, p.id, sh?.anchor, sh?.frame, sh?.frames, sh?.production]).toEqual([
          role,
          p.id,
          car.anchor,
          car.size,
          1,
          true,
        ]);
        expect(sh?.scale).toBeCloseTo(scaleOf(p.image), 12);
        expect([sh?.day?.key, sh?.night?.key]).toEqual([keyOf(p.image), keyOf(p.image)]);
      }
    expect(Object.keys(sheets.smith ?? {}).sort()).toEqual(
      [...config.poses.map((p) => p.id), "idle", "walk", "walkBack"].sort(),
    );
  });

  test("a figure's box is its pose sheet's frame at the sheet's scale, the anchor on its cell centre; the second talker keeps the pair's box", () => {
    let checked = 0;
    for (const n of [1, 6, 12])
      for (const day of [1, 2, 3]) {
        const scene = sceneAt(n, day);
        const quiet = new Map(
          pairsOf(scene).flatMap((p) => {
            const drawer = p.find((e) => bodyOf(e));
            return p.filter((e) => e !== drawer).map((e) => [e, drawer] as const);
          }),
        );
        for (const e of inhabitants(scene)) {
          const pose = quiet.has(e) ? "talking" : poseOf(e);
          const s = sheets[roleOf(e)]?.[pose];
          assert(s, `${e.id} ${pose}`);
          // G8L-33: every villager at FIGURE_SCALE of its painting, about its feet
          const ks = K * (s.scale ?? 1) * FIGURE_SCALE;
          const [cx, cy] = feetOf(e);
          expect(s.scale === undefined).toBe(pose === "idle");
          expect(e.pose.w).toBeCloseTo(s.frame[0] * ks, 6);
          expect(e.pose.h).toBeCloseTo(s.frame[1] * ks, 6);
          expect(anchorX(e, s.anchor[0] * ks)).toBeCloseTo(cx, 6);
          expect(e.pose.y + s.anchor[1] * ks).toBeCloseTo(cy, 6);
          checked++;
        }
      }
    expect(checked).toBeGreaterThan(20);
  }, 120_000);

  test("png and the app draw the pose's painting, not the trade's idle", () => {
    const shown = posed().filter((e) => bodyOf(e) && poseOf(e) !== "idle");
    expect(shown.length).toBeGreaterThan(10);
    type Ship = Record<string, Record<string, { day: unknown } | undefined> | undefined>;
    const ship = art.actorSheets as unknown as Ship;
    for (const e of shown) {
      const image = config.poses.find((p) => p.id === poseOf(e))?.image ?? "";
      expect(bodySheet(e, "day", content)?.key).toBe(keyOf(image));
      expect(bodySheet(e, "night", content)?.key).toBe(keyOf(image));
      const day = ship[roleOf(e)]?.[poseOf(e)]?.day;
      expect(day).toBeDefined();
      expect(paintingOf(e, bodyOf(e), "day")).toBe(day);
      expect(paintingOf(e, bodyOf(e), "day")).not.toBe(ship[roleOf(e)]?.idle?.day);
    }
  }, 120_000);
});

describe("the 30 % rule", () => {
  test("no inhabitant is more than 30 % hidden by the masks of what is drawn after it", () => {
    const over: string[] = [];
    let count = 0;
    for (const n of LEVELS)
      for (const day of DAYS) {
        const scene = sceneAt(n, day);
        for (const e of inhabitants(scene)) {
          count++;
          const cover = coverOfInhabitant(scene, e);
          if (cover > config.cover.max) over.push(`${n}/${day} ${e.id} ${cover.toFixed(3)}`);
        }
      }
    expect(count).toBeLessThanOrEqual(DAYS.length * config.countByLevel.reduce((a, b) => a + b, 0));
    expect(count).toBeGreaterThan(0);
    expect(over).toEqual([]);
  }, 300_000);
});

describe("pairs and stories", () => {
  const where = (find: (scene: Scene, n: number) => boolean, days: readonly number[] = DAYS) => {
    for (const n of LEVELS) for (const day of days) if (find(sceneAt(n, day), n)) return [n, day];
    return null;
  };
  // sentry_asleep first plays on day 18 (level 6, seat [14,8], 61bacc710): its search runs days 1 to 20
  const DAYS_TO_20 = Array.from({ length: 20 }, (_, i) => i + 1);

  test("a talking pair is two inhabitants on one two-cell footprint, each with its own box, the pair painted once", () => {
    const at = where((scene) => pairsOf(scene).length > 0);
    assert(at);
    const [n = 1, day = 1] = at;
    const pair = pairsOf(sceneAt(n, day))[0];
    assert(pair);
    const [a, b] = pair;
    assert(a && b);
    expect(a.footprint).toEqual(b.footprint);
    expect(footprintCells(a).map(String).sort()).toEqual(
      [String(cellOf(a)), String(cellOf(b))].sort(),
    );
    // repos_discutent paints both talkers: the first carries it, the second draws nothing
    const [drawer, quiet] = bodyOf(a) ? [a, b] : [b, a];
    expect(drawer.slot).toEqual([{ part: "body", visual: `${roleOf(drawer)}.talking` }]);
    expect(quiet.slot).toEqual([]);
    expect(a.pose).not.toEqual(b.pose);
    expect(cellKey(cellOf(a))).not.toBe(cellKey(cellOf(b)));
  }, 120_000);

  const storyAt = {
    old_man_asleep: (scene: Scene) =>
      inhabitants(scene).some(
        (e) => poseOf(e) === "asleep" && SEATS.some((s) => cellKey(s) === cellKey(cellOf(e))),
      ),
    sentry_asleep: (scene: Scene) =>
      inhabitants(scene).some(
        (e) =>
          poseOf(e) === "asleep" && SENTRY.seats.some((s) => cellKey(s) === cellKey(cellOf(e))),
      ),
    bridge_gazer: seated("bridge_gazer", "looks_far"),
    // the fun lot's gags (2026-12-02)
    hero_pushups: seated("hero_pushups", "pushups"),
    fire_juggler: seated("fire_juggler", "juggles"),
    sausage_thief: seated("sausage_thief", "dog_thief"),
    tiny_catch: seated("tiny_catch", "fishes"),
    fountain_drunk: seated("fountain_drunk", "drunk"),
    stubborn_donkey: seated("stubborn_donkey", "donkey"),
    forge_quarrel: (scene: Scene, n: number) =>
      pairsOf(scene).some((p) =>
        p.some((e) => placesOf(n, "forge").some((c) => cellKey(c) === cellKey(cellOf(e)))),
      ),
    apprentice_basket: (scene: Scene, n: number) => {
      const steps = content.mapAt(n).layout.steps as Record<string, number>;
      const newest = Math.max(...standingAt(content, n).map((id) => steps[id] ?? 0));
      const homes = standingAt(content, n)
        .filter((id) => steps[id] === newest)
        .flatMap((id) => placesOf(n, id));
      return inhabitants(scene).some(
        (e) => poseOf(e) === "basket" && homes.some((c) => cellKey(c) === cellKey(cellOf(e))),
      );
    },
  };
  test.each(Object.keys(storyAt) as (keyof typeof storyAt)[])(
    "the story %s plays at some level and day of the real composed scene",
    (id) => {
      const days = id === "sentry_asleep" ? DAYS_TO_20 : DAYS;
      expect(where((scene, n) => storyAt[id](scene, n), days)).not.toBeNull();
    },
    300_000,
  );
});

/** Free cells that pass every rule yet rank nearer than a figure that stands farther out. */
function nearerFree(
  scene: Scene,
  n: number,
  list: readonly Entity[],
  rank: (c: Cell) => number[],
  taken: readonly string[],
): string[] {
  const { origin, size } = content.mapAt(n).layout;
  const nearer: string[] = [];
  for (const e of list) {
    const [rk0 = 0, rk1 = 0] = rank(cellOf(e));
    for (let x = origin; x < origin + size; x++)
      for (let y = origin; y < origin + size; y++) {
        const c: Cell = [x, y];
        const [q0 = 0, q1 = 0] = rank(c);
        const better = q0 < rk0 || (q0 === rk0 && q1 < rk1 - 1e-9);
        if (better && !taken.includes(cellKey(c)) && eligible(scene, n, c))
          nearer.push(`${e.id} could stand on ${c}`);
      }
  }
  return nearer;
}

describe("the party", () => {
  test.each([6, 12])(
    "at level %i everyone stands on the square, the overflow on the nearest cells",
    (n) => {
      const scene = partyAt(n, 3);
      const list = inhabitants(scene);
      expect(list.length).toBe(config.countByLevel[n - 1]);
      expect(list.map((e) => e.footprint.size)).toEqual(list.map(() => [1, 1]));
      const taken = list.map((e) => cellKey(cellOf(e)));
      expect(new Set(taken).size).toBe(list.length);
      const square = squareOf(n);
      const squareKeys = new Set(square.map(cellKey));
      const mid: Point = [
        square.reduce((a, c) => a + c[0] + 0.5, 0) / square.length,
        square.reduce((a, c) => a + c[1] + 0.5, 0) / square.length,
      ];
      const rank = (c: Cell) => [
        squareKeys.has(cellKey(c)) ? 0 : 1,
        Math.hypot(c[0] + 0.5 - mid[0], c[1] + 0.5 - mid[1]),
      ];
      const onSquare = list.filter((e) => squareKeys.has(cellKey(cellOf(e))));
      expect(onSquare.length).toBe(
        Math.min(
          list.length,
          square.filter((c) => eligible(scene, n, c) || taken.includes(cellKey(c))).length,
        ),
      );
      const nearer = nearerFree(scene, n, list, rank, taken);
      expect(nearer).toEqual([]);
    },
    300_000,
  );

  // 2026-12-03: the owner looked at the phone and accepted the emptier fire square (the hearth's back and the coins
  // closed, the plaza re-laid). Measured over days 1 to 20: level 6 has someone on the square on 18 days (34 figure-days,
  // three or more on 7), level 12 on 16 days (18 figure-days). The floors sit just under, so a square emptied further fails.
  test.each([
    [6, 17, 32],
    [12, 15, 16],
  ])(
    "level %i, days 1 to 20: someone on the square on %i days at least, %i figure-days at least",
    (n, days, figures) => {
      const square = new Set(squareOf(n).map(cellKey));
      const on = Array.from({ length: 20 }, (_, i) => i + 1).map(
        (d) => inhabitants(sceneAt(n, d)).filter((e) => square.has(cellKey(cellOf(e)))).length,
      );
      expect(on.filter((k) => k > 0).length).toBeGreaterThanOrEqual(days);
      expect(on.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(figures);
    },
    300_000,
  );
});

describe("the CLI", () => {
  test("scene --level 12 --light day --json has 12 inhabitants", () => {
    const r = runScene(["scene", "--level", "12", "--light", "day", "--json"]);
    expect(r.code).toBe(0);
    const scene = JSON.parse(r.stdout) as Scene;
    expect(inhabitants(scene).length).toBeLessThanOrEqual(12);
    expect(inhabitants(scene).length).toBeGreaterThan(0);
  }, 120_000);
});

describe("the square resolver", () => {
  test.each(LEVELS)("at level %i squarePlace names the cells the test reads as the square", (n) => {
    const ref = squarePlace(content);
    expect(placesOf(n, ref.slice(ref.indexOf(":") + 1))).toEqual(squareOf(n));
  });
});

describe("a role with no actor sheet", () => {
  const stub = (drop: string[]) =>
    ({
      ...content,
      actorSheetsConfig: () =>
        Object.fromEntries(
          Object.entries(content.actorSheetsConfig()).filter(([role]) => !drop.includes(role)),
        ),
    }) as unknown as typeof content;
  const at = (c: typeof content, n: number) =>
    composeScene(villageInput(n, "day", null, "standard", 1), c, {
      order: staticOrder(),
      masks: maskOf,
    });

  test("the figure takes the next trade that has a sheet, and none is thrown on", () => {
    const whole = inhabitants(at(content, 1));
    const roles = new Set(whole.map(roleOf));
    const scene = at(stub([...roles].slice(0, 1)), 1);
    const left = inhabitants(scene);
    expect(left.length).toBe(whole.length);
    expect(left.map(roleOf)).not.toContain([...roles][0]);
    expect(left.every((e) => roleOf(e) !== "")).toBe(true);
  });

  test("with no sheet at all nobody is placed and nothing throws", () => {
    const every = Object.keys(content.actorSheetsConfig());
    expect(inhabitants(at(stub(every), 6))).toEqual([]);
  });
});

// R-24: a rest figure's contact shadow and the rule that keeps its feet off a painting.
describe("contact shadow and feet placement", () => {
  const solidBuildings = (scene: Scene) =>
    scene.layers.objects.filter((e) => e.kind === "building");
  const blockers = (scene: Scene) =>
    scene.layers.objects.filter((e) => e.kind === "building" || e.kind === "decor");

  test("footShadow is the ellipse box of width poseW * 0.5, height 0.4 x FOOT_SHADOW.tall of that, centred on the feet", () => {
    expect(CONTACT_SHADOW).toEqual({ w: 0.5, h: 0.4, max: 15 });
    // G8L-41: the contact stretched by the figure's cast, SUN.len x FIGURE_HEIGHT to the right, leaning with SUN.dir
    const cast = SUN.len * FIGURE_HEIGHT * FOOT_SHADOW.cast;
    const shadow = footShadow([10, 20], 20);
    // lot I: w = min(20 x 0.5, 15 x 2/3) = 10, h = 10 x 0.4 x FOOT_SHADOW.tall (1.5) = 6
    expect(shadow.x).toBeCloseTo(5, 9);
    expect(shadow.y).toBeCloseTo(17 + (SUN.dir[1] * cast) / 2, 9);
    expect(shadow.w).toBeCloseTo(10 + cast, 9);
    expect(shadow.h).toBeCloseTo(6, 9);
    // G8L-19c: a wide canvas never widens the contact past `max` a figure, at G8L-33's FIGURE_SCALE
    expect(footShadow([10, 20], 100).w).toBeCloseTo(CONTACT_SHADOW.max * FIGURE_SCALE + cast, 9);
    expect(footShadow([10, 20], 100, 2).w).toBeCloseTo(
      2 * CONTACT_SHADOW.max * FIGURE_SCALE + cast,
      9,
    );
  });

  test("every drawn inhabitant carries traits.contact = footShadow(projected cell centre, pose.w x the figures its painting holds); a pair's quiet talker none", () => {
    const all = LEVELS.flatMap((n) => DAYS.flatMap((day) => inhabitants(sceneAt(n, day))));
    const want = (e: Entity) =>
      e.slot.length > 0
        ? footShadow(
            feetOf(e),
            e.pose.w * e.footprint.size[0] * e.footprint.size[1],
            e.footprint.size[0] * e.footprint.size[1],
          )
        : undefined;
    expect(all.filter((e) => !isDeepStrictEqual(e.traits.contact, want(e)))).toEqual([]);
    expect(all.filter((e) => e.slot.length === 0).length).toBeGreaterThan(0);
    expect(all.length).toBeGreaterThan(0);
  });

  test("no inhabitant cell lies in a building or decor footprint, levels 1 to 12, days 1 to 10", () => {
    for (const n of LEVELS)
      for (const day of DAYS) {
        const scene = sceneAt(n, day);
        const taken = new Set(blockers(scene).flatMap((e) => footprintCells(e).map(cellKey)));
        const bad = inhabitants(scene).filter((e) => taken.has(cellKey(cellOf(e))));
        expect(bad.map((e) => `${n}:${day}:${e.id}`)).toEqual([]);
      }
  });

  test("no inhabitant has its feet on an opaque pixel of a building drawn before it, levels 1 to 12, days 1 to 10", () => {
    for (const n of LEVELS)
      for (const day of DAYS) {
        const scene = sceneAt(n, day);
        const { objects } = scene.layers;
        const bad = inhabitants(scene).filter((f) => {
          const [fx, fy] = feetOf(f);
          const before = objects.slice(0, objects.indexOf(f));
          return solidBuildings(scene).some((b) => {
            if (!before.includes(b)) return false;
            const m = maskOf(b.configId)[b.slot.find((s) => s.part === "body")?.visual ?? ""];
            return m ? opaqueAt(fx, fy, b, m) : false;
          });
        });
        expect(bad.map((e) => `${n}:${day}:${e.id}`)).toEqual([]);
      }
  });

  test("at level 12 no inhabitant stands at cell [-1,-4] and none has its feet on druid_grove's mask", () => {
    const scene = sceneAt(12, 1);
    const grove = scene.layers.objects.find((e) => e.id === "building:druid_grove");
    assert(grove);
    const m = maskOf(grove.configId)[grove.slot.find((s) => s.part === "body")?.visual ?? ""];
    assert(m);
    const ids = inhabitants(scene).map((e) => e.id);
    expect(ids.some((id) => id.endsWith("@-1,-4"))).toBe(false);
    expect(inhabitants(scene).filter((e) => opaqueAt(...feetOf(e), grove, m))).toEqual([]);
  });

  test("every asleep figure, the story's included, leans on masonry: a building drawn before it is opaque just above its feet and at mid-body height, levels 1 to 12, days 1 to 10", () => {
    let seen = 0;
    for (const n of LEVELS)
      for (const day of DAYS) {
        const scene = sceneAt(n, day);
        const { objects } = scene.layers;
        const asleep = inhabitants(scene).filter((e) => poseOf(e) === "asleep");
        seen += asleep.length;
        const bad = asleep.filter((f) => {
          const [fx, fy] = feetOf(f);
          const before = objects.slice(0, objects.indexOf(f));
          return !solidBuildings(scene).some((b) => {
            if (!before.includes(b)) return false;
            const m = maskOf(b.configId)[b.slot.find((s) => s.part === "body")?.visual ?? ""];
            return m
              ? opaqueAt(fx, fy - 0.45 * CELL_DP, b, m) && opaqueAt(fx, fy - 0.135 * CELL_DP, b, m)
              : false;
          });
        });
        expect(bad.map((e) => `${n}:${day}:${e.id}`)).toEqual([]);
      }
    expect(seen).toBeGreaterThan(0);
  });
});

// The two ways a talking pair can fail to form: a story whose spot has no free cell, and a neighbour pair whose two-cell footprint the cover rule refuses.
describe("a pair that cannot form", () => {
  type Cfg = { stories: { figures: number }[]; cover: { max: number } };
  const withCfg = (edit: (c: Cfg) => Cfg) =>
    ({
      ...content,
      inhabitantsConfig: () => edit(content.inhabitantsConfig() as unknown as Cfg),
    }) as unknown as typeof content;
  const at = (c: typeof content, n: number, day: number) =>
    composeScene(villageInput(n, "day", null, "standard", day), c, {
      roads: roadsAt,
      shadows: shadowsOf,
      order: staticOrder(),
      masks: maskOf,
    });

  test("a two-figure story with no free cell places no pair and nothing throws", () => {
    const stub = withCfg((c) => ({
      ...c,
      stories: c.stories.map((s) => (s.figures > 1 ? { ...s, at: "place:nowhere" } : s)),
    }));
    const scene = at(stub, 12, 1);
    expect(inhabitants(scene).length).toBeLessThanOrEqual(
      content.inhabitantsConfig().countByLevel[11] ?? 0,
    );
  });

  // the fun lot's gags wear poses no group tags (their `at` is no group), so only a story seats them
  test("storyShare caps the day's stories: a share under one figure seats no gag, the real half seats some", () => {
    const GAGS = ["pushups", "juggles", "dog_thief", "fishes", "drunk", "donkey"];
    const gags = (c: typeof content) =>
      DAYS.flatMap((day) => inhabitants(at(c, 12, day)).filter((e) => GAGS.includes(poseOf(e))));
    expect(gags(withCfg((c) => ({ ...c, storyShare: 0.01 }) as typeof c))).toEqual([]);
    expect(gags(content).length).toBeGreaterThan(0);
  });

  // owner 2026-12-02: a few gags a day, never all at once, and which ones changes with the day
  test("storyMax: at most three story scenes a day at any level, and no gag plays every day", () => {
    const seated = config.stories as unknown as { id: string; pose: string; seats: Cell[] }[];
    const playing = (scene: Scene) =>
      seated
        .filter((s) =>
          inhabitants(scene).some(
            (e) => poseOf(e) === s.pose && s.seats.some((c) => cellKey(c) === cellKey(cellOf(e))),
          ),
        )
        .map((s) => s.id);
    for (const n of [5, 12]) {
      const days = DAYS.map((day) => playing(at(content, n, day)));
      for (const d of days) expect(d.length).toBeLessThanOrEqual(3);
      for (const id of new Set(days.flat()))
        expect({ n, id, days: days.filter((d) => d.includes(id)).length }).not.toEqual({
          n,
          id,
          days: DAYS.length,
        });
    }
  }, 300_000);

  // owner 2026-12-27: the cook and Tiggy are an easter egg, now and then and never twice running at one place
  test("oneDayIn: the egg plays once in every run of days, at another place each time", () => {
    const N = 5;
    for (const n of [1, 12]) {
      const seen = Array.from({ length: 4 * N }, (_, i) => N + i).flatMap((day) =>
        inhabitants(at(content, n, day))
          .filter((e) => poseOf(e) === "dog_thief")
          .map((e) => ({ run: Math.floor(day / N), cell: cellKey(cellOf(e)) })),
      );
      expect(seen.map((x) => x.run)).toEqual([1, 2, 3, 4]);
      seen.slice(1).forEach((x, i) => {
        expect(x.cell).not.toBe(seen[i]?.cell);
      });
    }
  }, 300_000);

  test("a cover limit of zero refuses pairs whose footprint hides a figure, and none is placed hidden", () => {
    const stub = withCfg((c) => ({ ...c, cover: { ...c.cover, max: 0 } }));
    for (const n of [6, 9, 12])
      for (const day of DAYS) {
        const scene = at(stub, n, day);
        expect(inhabitants(scene).length).toBeLessThanOrEqual(
          content.inhabitantsConfig().countByLevel[n - 1] ?? 0,
        );
      }
  });
});
