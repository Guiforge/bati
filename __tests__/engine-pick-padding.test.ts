// G8L-13: every building is padded to a 48 dp tap target at the opening zoom of its level, on the
// real picking path. The expected values are read from the masks and poses alone, never from
// pick's priority code: a point is "free" when no target's own shape holds it (painted pixels, a
// wall or statue box, a villager's feet box) and a target's 48 dp reach does. When several reach
// it, the one whose box centre is nearest owns it, the front one on a tie (G8L-29: never nobody).
import * as content from "@/components/village/engine/content";
import {
  type Area,
  cameraLimits,
  clampCamera,
  fitZoom,
  frameScene,
  openingBox,
} from "@/src/engine/core/camera";
import { CELL_DP, type Point } from "@/src/engine/core/projection";
import { type PickView, pick, type StageMask } from "@/src/engine/pick/pick";
import { composeScene } from "@/src/engine/scene/compose";
import type { Entity, Rect, Scene } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

const portrait: Area = { w: 400, h: 800 };
const MIN = 48;

const levels = new Map<number, ReturnType<typeof composeLevel>>();
const level = (n: number) => {
  const hit = levels.get(n) ?? composeLevel(n);
  levels.set(n, hit);
  return hit;
};

function composeLevel(n: number) {
  const input = villageInput(n, "day", null, "standard", 1);
  const scene: Scene = composeScene(input, content, {
    shadows: content.shadowsOf,
    masks: content.maskOf,
    order: content.staticOrder(),
  });
  const ground = content.groundAt(n).area;
  const z = content.mapMeta.zoom;
  const limits = cameraLimits(
    ground,
    portrait,
    z.steps,
    z.steps[0] ?? 0,
    fitZoom(ground, portrait),
  );
  const zoom = clampCamera(frameScene(openingBox(scene), portrait, z), limits).zoom;
  const view: PickView = { zoom, masks: content.maskOf };
  return { scene, zoom, view, limits };
}

const maskFor = (e: Entity): StageMask | undefined => {
  if (e.kind !== "building") return undefined;
  const key = e.traits.tap ?? e.slot.find((p) => p.part === "body")?.visual;
  return key === undefined ? undefined : content.maskOf(e.configId)[key];
};
const opaque = (e: Entity, [x, y]: Point) => {
  const m = maskFor(e);
  if (!m) return false;
  const u = e.pose.w / m.w;
  const c = Math.floor((x - e.pose.x) / u);
  const r = Math.floor((y - e.pose.y) / u);
  return c >= 0 && r >= 0 && c < m.w && r < m.h && m.bits[r * m.w + c] === 1;
};
/** The opaque cells' bounding box of a masked building, its pose otherwise. */
const boxOf = (e: Entity): Rect => {
  const m = maskFor(e);
  if (!m) return e.pose;
  let [c0, r0, c1, r1] = [m.w, m.h, -1, -1];
  m.bits.forEach((b, i) => {
    if (b !== 1) return;
    const [c, r] = [i % m.w, Math.floor(i / m.w)];
    [c0, c1, r0, r1] = [Math.min(c0, c), Math.max(c1, c), Math.min(r0, r), Math.max(r1, r)];
  });
  const u = e.pose.w / m.w;
  return { x: e.pose.x + c0 * u, y: e.pose.y + r0 * u, w: (c1 - c0 + 1) * u, h: (r1 - r0 + 1) * u };
};
const feetBox = (e: Entity): Rect => ({
  x: e.pose.x + e.pose.w / 2 - CELL_DP / 4,
  y: e.pose.y + e.pose.h - CELL_DP * 0.9,
  w: CELL_DP / 2,
  h: CELL_DP * 0.9,
});
const inside = (r: Rect, [x, y]: Point) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
const reach = (r: Rect, [x, y]: Point, zoom: number) => {
  const gx = Math.max(MIN / zoom - r.w, 0) / 2;
  const gy = Math.max(MIN / zoom - r.h, 0) / 2;
  return x >= r.x - gx && x <= r.x + r.w + gx && y >= r.y - gy && y <= r.y + r.h + gy;
};
const centre = (r: Rect): Point => [r.x + r.w / 2, r.y + r.h / 2];

type Target = { id: string; shape: (p: Point) => boolean; box: Rect };
function targets(scene: Scene): Target[] {
  const out: Target[] = [];
  for (const e of scene.layers.objects) {
    if (e.kind === "inhabitant")
      out.push({ id: e.id, shape: (p) => inside(feetBox(e), p), box: feetBox(e) });
    else if (e.traits.a11yDoor === undefined || e.kind === "animal") continue;
    else if (maskFor(e)) out.push({ id: e.id, shape: (p) => opaque(e, p), box: boxOf(e) });
    else out.push({ id: e.id, shape: (p) => inside(e.pose, p), box: e.pose });
  }
  // A hammer answers with its visual as part.
  for (const e of scene.layers.overlay) {
    const ui = e.slot.find((p) => p.part === "ui");
    if (ui) out.push({ id: ui.visual, shape: (p) => inside(e.pose, p), box: e.pose });
  }
  return out;
}

/** The one target a free point must resolve to (null: in nobody's reach), undefined when not free. */
const freeOwner = (all: Target[], p: Point, zoom: number) => {
  if (all.some((t) => t.shape(p))) return undefined;
  const reached = all.filter((t) => reach(t.box, p, zoom));
  if (reached.length === 0) return null;
  const dist = (t: Target) => Math.hypot(...centre(t.box).map((c, i) => c - (p[i] ?? 0)));
  const d = Math.min(...reached.map(dist));
  const nearest = reached.filter((t) => dist(t) - d < 1e-9);
  // A tie between buildings goes to the front one (targets are in draw order); any other tie is left undecided.
  if (nearest.length > 1 && !nearest.every((t) => t.id.startsWith("building:"))) return undefined;
  return nearest.at(-1)?.id;
};
const owner = (scene: Scene, view: PickView, p: Point) => {
  const t = pick(p, scene, null, 0, scene.layers.overlay, view);
  // A wall piece answers for its owner; the free-point rule names the piece itself.
  return t ? (t.partId ?? t.ownerId) : null;
};

// 1 dp inside each edge of the 48 dp square centred on the opaque box.
const edges = (e: Entity, zoom: number): Point[] => {
  const [cx, cy] = centre(boxOf(e));
  const h = (MIN / 2 - 1) / zoom;
  return [
    [cx - h, cy],
    [cx + h, cy],
    [cx, cy - h],
    [cx, cy + h],
  ];
};
const buildingsOf = (scene: Scene) => scene.layers.objects.filter((e) => e.kind === "building");
/** Something other than a building's paint holds the point: a villager, a wall or statue box, a hammer. */
const heldByNonPaint = (all: Target[], p: Point) =>
  all.some((t) => !t.id.startsWith("building:") && t.shape(p));
/** The front-most building painted at the point, as the masks say. */
const frontPaint = (buildings: Entity[], p: Point) => buildings.filter((b) => opaque(b, p)).pop();

type Case = { at: string; got: string | null; want: string | null };
/** Edge points the rule decides without pick's code: own or neighbour paint, or a free point. */
function edgeCases(n: number, zoom = level(n).zoom): Case[] {
  const { scene } = level(n);
  const view: PickView = { zoom, masks: content.maskOf };
  const all = targets(scene);
  const buildings = buildingsOf(scene);
  const out: Case[] = [];
  for (const e of buildings)
    for (const p of edges(e, zoom)) {
      const want = heldByNonPaint(all, p)
        ? undefined
        : (frontPaint(buildings, p)?.id ?? freeOwner(all, p, zoom));
      if (want !== undefined) out.push({ at: e.id, got: owner(scene, view, p), want });
    }
  return out;
}

/** Points on another building's paint inside a building's 48 dp reach. */
function neighbourPaintCases(n: number): Case[] {
  const { scene, zoom, view } = level(n);
  const all = targets(scene);
  const buildings = buildingsOf(scene);
  const out: Case[] = [];
  for (const e of buildings) {
    const b = boxOf(e);
    const g = MIN / zoom / 2;
    for (let x = b.x - g; x <= b.x + b.w + g; x += 4)
      for (let y = b.y - g; y <= b.y + b.h + g; y += 4) {
        const p: Point = [x, y];
        const front = frontPaint(buildings, p);
        if (!front || front === e || !reach(b, p, zoom) || heldByNonPaint(all, p)) continue;
        out.push({ at: e.id, got: owner(scene, view, p), want: front.id });
      }
  }
  return out;
}

/** Points on decor: what pick gives, and what the rule wants when the point is free. */
function decorCases(n: number) {
  const { scene, zoom, view } = level(n);
  const all = targets(scene);
  const decor = scene.layers.objects.filter(
    (e) => e.traits.a11yDoor === undefined && e.kind !== "inhabitant" && e.pose.w > 0,
  );
  const out: (Case & { decor: string })[] = [];
  for (const d of decor)
    for (const [i, j] of [1, 2, 3].flatMap((a) => [1, 2, 3].map((b) => [a, b] as const))) {
      const p: Point = [d.pose.x + (d.pose.w * i) / 4, d.pose.y + (d.pose.h * j) / 4];
      const want = freeOwner(all, p, zoom);
      out.push({ at: d.id, decor: d.id, got: owner(scene, view, p), want: want ?? "(any)" });
    }
  return out;
}

/** Each opaque cell of `id` that nothing drawn in front covers, with what pick gives there. */
function visibleCells(n: number, id: string): Case[] {
  const { scene, view } = level(n);
  const all = targets(scene);
  const objs = scene.layers.objects;
  const i = objs.findIndex((e) => e.id === id);
  const e = objs[i];
  const m = e && maskFor(e);
  if (!e || !m) throw new Error(`${id} has no mask at level ${n}`);
  const u = e.pose.w / m.w;
  const front = objs.slice(i + 1);
  const out: Case[] = [];
  m.bits.forEach((bit, k) => {
    const p: Point = [e.pose.x + ((k % m.w) + 0.5) * u, e.pose.y + (Math.floor(k / m.w) + 0.5) * u];
    if (bit !== 1 || front.some((o) => opaque(o, p)) || heldByNonPaint(all, p)) return;
    out.push({ at: id, got: owner(scene, view, p), want: id });
  });
  return out;
}

const wrong = (cases: Case[]) => cases.filter((c) => c.got !== c.want);

describe.each([1, 6, 12])("level %i at the opening zoom", (n) => {
  test("a tap at each edge of a building's 48 dp target goes to the paint under it, else to the building whose reach alone holds it", () => {
    const cases = edgeCases(n);
    expect(wrong(cases)).toEqual([]);
    // The rule is not vacuous: most edges are decided, and many fall in padding.
    expect(cases.filter((c) => c.want === c.at).length).toBeGreaterThan(
      buildingsOf(level(n).scene).length,
    );
  });

  test("a tap on a neighbour's painted pixels inside a building's padding goes to the neighbour", () => {
    const cases = neighbourPaintCases(n);
    expect(wrong(cases)).toEqual([]);
    // G8L-14 spread the level 1 camp: no building's padding reaches a neighbour's paint there any more
    expect(cases.length === 0).toBe(n === 1);
  });

  test("decor is never a target: a tap on it goes to the building whose reach holds it, or to nothing", () => {
    const cases = decorCases(n);
    expect(cases.filter((c) => c.got === c.decor)).toEqual([]);
    const decided = cases.filter((c) => c.want !== "(any)");
    expect(wrong(decided)).toEqual([]);
    // G8L-14 spread the level 1 camp and it opens at 1.32, where 48 dp is little map: no decor point falls in a reach
    expect(decided.some((c) => c.want?.startsWith("building:"))).toBe(n !== 1);
  });
});

test("the thin buildings the audit named reach 48 dp on every edge no neighbour paints, at their opening zoom", () => {
  const all = (n: number, id: string) => edgeCases(n).filter((c) => c.at === id && c.want === id);
  // the west edge of the dummy was held by the champion's feet box at day 1 (inhabitant:champion@4,2); since the dummy
  // moved to (3,0) (f421a68e3) nobody stands there on day 1, and all four edges answer
  expect(all(1, "building:training_dummy")).toHaveLength(4);
  // 2026-12-04: at 6 and 12 the tower's west edge lies on the druid grove's painting, which wins it (the neighbour rule
  // above), so three edges are the tower's own and the fourth the grove's; measured, not bisected (the grove moved at
  // e4b252cdb and was repainted since)
  for (const n of [6, 12]) {
    const tower = edgeCases(n).filter((c) => c.at === "building:wizard_tower");
    expect(tower.map((c) => c.want)).toEqual(
      expect.arrayContaining(["building:druid_grove", "building:wizard_tower"]),
    );
    expect(tower.filter((c) => c.want === c.at)).toHaveLength(3);
    expect(wrong(tower)).toEqual([]);
  }
  expect(all(6, "building:windmill")).toHaveLength(4);
  expect(all(12, "building:observatory").length).toBeGreaterThanOrEqual(3);
});

test("a free point two paddings claim goes to the nearer building, never to nobody (G8L-29)", () => {
  const contested = [1, 6, 12].flatMap((n) => {
    const { scene, zoom, view } = level(n);
    const all = targets(scene);
    return buildingsOf(scene).flatMap((e) =>
      edges(e, zoom)
        .filter((p) => !all.some((t) => t.shape(p)))
        .filter((p) => all.filter((t) => reach(t.box, p, zoom)).length > 1)
        .map((p) => ({ n, at: e.id, got: owner(scene, view, p), want: freeOwner(all, p, zoom) })),
    );
  });
  expect(contested.filter((c) => c.got === null || c.got !== c.want)).toEqual([]);
  // the case that sent G8L-29 was the wizard tower's left edge at 12 inside the sacred grove's reach, at 0.677.
  // G8L-34 opened 12 at 0.85, where the two no longer met; G8L-52's floor of 0.69 brought the contest back, and the
  // grove's move to (0,-7) (e4b252cdb) with the 0.635 opening took it away again. Not vacuous: contests remain, seven
  // at 2026-12-03 (the watchtower at 6, the grove, observatory, quarry, high road, forge and campfire at 12)
  expect(contested.filter((c) => c.n === 12).length).toBeGreaterThan(0);
});

describe("the heroes' hall and the castle gate", () => {
  test.each([6, 12])("level %i: every painted cell nothing draws over resolves to them", (n) => {
    for (const id of ["building:heroes_hall", "building:castle_wall"]) {
      const cases = visibleCells(n, id);
      expect(wrong(cases)).toEqual([]);
      expect(cases.length).toBeGreaterThan(0);
    }
  });
});

describe("zoomed out to the minimum", () => {
  test.each([1, 6, 12])("level %i: the reach is in screen dp, so free edges still resolve", (n) => {
    const cases = edgeCases(n, level(n).limits.zmin);
    expect(wrong(cases)).toEqual([]);
    expect(cases.some((c) => c.want === c.at)).toBe(true);
  });
});
