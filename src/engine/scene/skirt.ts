// A building's skirt: the earth patch under it and the pieces around it (G7-14).
import type { MapContent } from "../../../content/village/generated/index.node";
import { CELL_DP, type Point, project, type Rect } from "../core/projection";
import { rngFromKey } from "../core/rng";
import { poolOf } from "../lighting/lights";
import { PROP_ANCHOR } from "./art";
import { PROP_CELL_SHARE } from "./decor";
import { entityId } from "./ids";
import { KINDS } from "./kinds";
import { round3 } from "./round";
import { castBox } from "./shadows";
import type { Content, Entity, SceneInput } from "./types";

const centroid = (poly: readonly Point[]): Point => [
  poly.reduce((s, p) => s + p[0], 0) / poly.length,
  poly.reduce((s, p) => s + p[1], 0) / poly.length,
];

/** True when a piece at `at` (grid units, relative to the building's back corner) stands in front of the base: its gx+gy is above the contact polygon centroid's. */
export function skirtInFront(at: Point, contact: readonly Point[]): boolean {
  const c = centroid(contact);
  return at[0] + at[1] > c[0] + c[1];
}

/** The ground kind under the contact polygon's centroid, for a building whose back corner is `corner`; "" off the grid. */
export function skirtGround(
  layout: { origin: number; ground: readonly (readonly string[])[] },
  corner: readonly [number, number],
  contact: readonly Point[],
): string {
  const c = centroid(contact);
  const [gx, gy] = [Math.floor(corner[0] + c[0]), Math.floor(corner[1] + c[1])];
  return layout.ground[gy - layout.origin]?.[gx - layout.origin] ?? "";
}

const box = (poly: readonly Point[]): Rect => {
  const [xs, ys] = [poly.map((p) => p[0]), poly.map((p) => p[1])];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return {
    x: round3(x),
    y: round3(y),
    w: round3(Math.max(...xs) - x),
    h: round3(Math.max(...ys) - y),
  };
};

/**
 * A skirt's pose is its box padded right and down to a multiple of this many dp, transparent, so skirts of near sizes
 * share one decode size (distinctDecodePairs, owner 2026-12-04); `traits.painted` keeps the box the image paints.
 */
const SKIRT_CANVAS_DP = 8;
const padded = (r: Rect): Rect => ({
  ...r,
  w: Math.ceil(r.w / SKIRT_CANVAS_DP) * SKIRT_CANVAS_DP,
  h: Math.ceil(r.h / SKIRT_CANVAS_DP) * SKIRT_CANVAS_DP,
});

const corners = (r: Rect): Point[] => [
  [r.x, r.y],
  [r.x + r.w, r.y + r.h],
];

/** The corners of the box around a building's pool, seeded by its skirt id. */
function poolCorners(footprint: Entity["footprint"], id: string): Point[] {
  const { x, y, w, h } = poolOf(footprint, id).box;
  return [
    [x, y],
    [x + w, y + h],
  ];
}

/** The point at arc length `t` along the closed polygon's edges; past the end it stays on the last edge's end. */
function along(edges: readonly { p: Point; q: Point; len: number }[], t: number): Point {
  let rest = t;
  let e = 0;
  while (e < edges.length - 1 && rest >= (edges[e] as (typeof edges)[number]).len)
    rest -= (edges[e++] as (typeof edges)[number]).len;
  const { p, q, len } = edges[e] as (typeof edges)[number];
  const f = Math.min(rest / (len || 1), 1);
  return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
}

/** One building's skirt: seeded by its id and cell, so a building that has not moved keeps its patch and its pieces. */
function skirtOf(
  b: Entity,
  contact: readonly Point[],
  kit: MapContent["dressing"]["kits"][string],
  art: ReturnType<Content["decorConfig"]>,
) {
  const { corner, size } = b.footprint;
  const [cx, cy] = corner;
  const rng = rngFromKey(`skirt:${b.configId}@${cx},${cy}`);
  const mid = centroid(contact);
  const outward = (p: Point, d: number): Point => {
    const [dx, dy] = [p[0] - mid[0], p[1] - mid[1]];
    const n = Math.sqrt(dx * dx + dy * dy) || 1;
    return [p[0] + (dx / n) * d, p[1] + (dy / n) * d];
  };
  const { margin, jitter } = kit.earth;
  const dp = contact.map((p): Point => {
    const [x, y] = outward(p, margin * (1 + (rng() * 2 - 1) * jitter));
    const [mx, my] = project([cx + x, cy + y]);
    return [round3(mx), round3(my)];
  });
  const base = {
    owner: entityId("building", b.configId),
    configId: b.configId,
  };
  const id = entityId("skirt", b.configId, [cx, cy]);
  // the box holds the pool too (G8L-06), and the building's cast shadow (G8L-41), baked into the same image
  const painted = box([...dp, ...poolCorners(b.footprint, id), ...corners(castBox(b.pose))]);
  const patch: Entity = {
    ...base,
    kind: "skirt",
    layer: KINDS.skirt.layer,
    rankRule: KINDS.skirt.rankRule,
    blocks: KINDS.skirt.blocks,
    id,
    footprint: b.footprint,
    slot: [],
    pose: padded(painted),
    // ponytail: `look` names nothing yet; G7-15 defines where earth looks live and draws the patch with it.
    // G8L-41: the cast shadow is the drawn stage's, so the image is chosen by it (art.ts bodyVisualOf)
    traits: {
      patch: dp,
      look: kit.earth.look,
      painted: [painted.w, painted.h],
      ...(b.traits.shadowStage && { shadowStage: b.traits.shadowStage }),
    },
  };
  const edges = contact.map((p, i) => {
    const q = contact[(i + 1) % contact.length] as Point;
    return { p, q, len: Math.sqrt((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2) };
  });
  const perimeter = edges.reduce((n, e) => n + e.len, 0);
  const count = Math.floor(kit.density * perimeter + rng());
  const pieces: Entity[] = [];
  for (let k = 0; k < count; k++) {
    // Every draw happens before the art decides, so a piece keeps its place when another is dropped.
    const rel = outward(along(edges, rng() * perimeter), margin * rng());
    const name = kit.pieces[Math.floor(rng() * kit.pieces.length)];
    const img = name === undefined ? undefined : art[name];
    if (!name || !img || img.production !== true) continue;
    const foot = project([cx + rel[0], cy + rel[1]]);
    const w = CELL_DP * PROP_CELL_SHARE;
    const px = w / img.day.w;
    const h = img.day.h * px;
    pieces.push({
      ...base,
      kind: "skirtPiece",
      layer: KINDS.skirtPiece.layer,
      rankRule: KINDS.skirtPiece.rankRule,
      blocks: KINDS.skirtPiece.blocks,
      id: entityId("skirtPiece", b.configId, [cx, cy], `p${k}`),
      // A zero-size footprint on the front or back corner sorts the piece after or before the body.
      // shortcut: the piece sorts as if it stood at that corner, so near a neighbour it may cross it wrongly; sort by its own point once G7-15 draws pieces and one overlaps a neighbour.
      footprint: skirtInFront(rel, contact)
        ? { corner: [cx + size[0], cy + size[1]], size: [0, 0] }
        : { corner: [cx, cy], size: [0, 0] },
      slot: [],
      pose: {
        x: round3(foot[0] - PROP_ANCHOR[0] * px),
        y: round3(foot[1] - PROP_ANCHOR[1] * px),
        w: round3(w),
        h: round3(h),
      },
      traits: { at: [round3(cx + rel[0]), round3(cy + rel[1])], piece: name },
    });
  }
  return { patch, pieces };
}

/** The skirt of every building entity: the patch (kind skirt) for the ground layer, the pieces (kind skirtPiece) for objects. */
export function skirtEntities(
  input: SceneInput,
  content: Content,
  buildings: readonly Entity[],
): { ground: Entity[]; objects: Entity[] } {
  const out = { ground: [] as Entity[], objects: [] as Entity[] };
  const { layout, dressing } = content.mapAt(input.village.villageLevel);
  const art = content.decorConfig();
  for (const b of buildings) {
    if (b.kind !== "building") continue;
    const { contact } = content.buildingOf(b.configId);
    const ground = skirtGround(layout, b.footprint.corner, contact);
    const kit = dressing.kits[ground];
    if (!kit) throw new Error(`skirt: no dressing kit for ground "${ground}" under ${b.configId}`);
    const { patch, pieces } = skirtOf(b, contact, kit, art);
    out.ground.push(patch);
    // a crown's painting is dressed already: its yard props would stand on its paving (G8L-35); its patch carries its
    // own painted yard and cast shadow (G8L-48, the monument)
    if (b.traits.crown) continue;
    out.objects.push(...pieces);
  }
  return out;
}
