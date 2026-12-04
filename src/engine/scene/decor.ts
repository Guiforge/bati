// Decor, forest edge, camp props and the painted forest (docs/architecture/engine/questions/G4-06.md).

import type { MapContent } from "../../../content/village/generated/index.node";
import { ART_CELL_PX, artToMap, CELL_DP, type Point, project, type Rect } from "../core/projection";
import { rngFromKey } from "../core/rng";
import { type ArtIndex, type ComposeOptions, drawnStage } from "./buildings";
import { islandOn, type OnIsland } from "./fields";
import { groundArea } from "./ground";
import { entityId } from "./ids";
import { KINDS } from "./kinds";
import { round3 } from "./round";
import type { BuildingId, Content, Entity, GroundArt, SceneInput } from "./types";

/** Cells the ground under a decor's shadow reaches beyond its footprint, until G4-08 brings polygons. */
export const DECOR_SHADOW_REACH = { edge: 1, prop: 0 } as const;
export const FOREST_REACH = 6;
/** The first village level the forest masses stand at: none since G8L-66 (the four stamps read as one clump repeated;
 * the world tiles' painted woods, mixed and each group its own, carry every level as G8L-62 did for 1 to 3). */
const FOREST_FROM = 13;
/** A prop's width as a share of a cell. */
export const PROP_CELL_SHARE = 0.45;
/** G8L-55: props drawn larger than that share: a street lamp stands taller than a walker (at 1 it was 11 dp, a toy). */
// G8L-62: the banners of 11 and the gold of 12 stand a head above the lamps; the roof pennant is a lamp's size.
const PROP_SCALE: Readonly<Record<string, number>> = {
  lanterne_2: 2.2,
  etendard_1: 3.2,
  etendard_or_1: 3.4,
  fanion_or_1: 3.4,
  // G8L-65: the roof-top beacons of 11, the pennant's size
  // R1-ART-07: 3.4 -> 2.6, the flame read oversized against its pole at the pennant's size
  fanal_1: 2.6,
};
// Canvas anchors: checkDecorCanvases (tools/engine/generate.ts) refuses any image off these canvases, piece_* props aside.
const PROP_ANCHOR: Point = [120, 212];
const PROP_CANVAS: Point = [240, 220];
/** GROWTH quarter pieces (components/village/iso/piecesPosees.ts TOILES_PIECES): their own canvas, drawn at the old village's dp per px. */
export const PIECE_PREFIX = "piece_";
const PIECE_DP_PER_PX = 0.2223;
/** A prop canvas's foot line, as a share of its height. */
const PROP_FOOT_LINE = PROP_ANCHOR[1] / PROP_CANVAS[1];
const EDGE_ANCHOR: Point = [256, 704];
const MASS_SHARE = 1.3125;
const WOODED = 0.68;
/** G8L-11b: a forest mass's size range, its offset off its cell (cells), the stand block (cells), the share of a stand its
 * leading species takes, and the share of stands left open. */
const MASS_SCALE = [0.72, 1.18] as const;
const MASS_JITTER = 0.9;
const STAND_CELLS = 6;
const STAND_LEAD = 0.7;
const CLEARING = 0.2;
const JITTER = 0.12;
/** Legacy roof offsets are dp at 128 per cell. */
const LEGACY_CELL_DP = 128;

type DecorEdge = MapContent["decor"]["edge"][number];
type DecorProp = MapContent["decor"]["props"][number];

const base = (kind: "decor" | "forest") => ({
  kind,
  layer: KINDS[kind].layer,
  rankRule: KINDS[kind].rankRule,
  blocks: KINDS[kind].blocks,
  traits: {},
});

type Ctx = {
  input: SceneInput;
  content: Content;
  on: OnIsland;
  art: GroundArt["decor"];
  camp: GroundArt["camp"];
  base: (id: string) => number;
  index?: ArtIndex;
};

function around(on: OnIsland, cell: readonly number[], size: readonly number[], reach: number) {
  const [cx = 0, cy = 0] = cell;
  for (let x = cx - reach; x < cx + (size[0] ?? 1) + reach; x++)
    for (let y = cy - reach; y < cy + (size[1] ?? 1) + reach; y++) if (!on(x, y)) return false;
  return true;
}

function edgeEntity(c: Ctx, e: DecorEdge): Entity | null {
  const img = c.art[e.name]?.day;
  if (e.building !== null || !img || !around(c.on, e.cell, [1, 1], DECOR_SHADOW_REACH.edge))
    return null;
  const k = CELL_DP / ART_CELL_PX;
  const [x, y] = artToMap([-EDGE_ANCHOR[0], -EDGE_ANCHOR[1]], {
    origin: project([e.cell[0] + 1, e.cell[1] + 1]),
    scale: k,
  });
  return {
    ...base("decor"),
    id: e.id,
    footprint: { corner: e.cell, size: [1, 1] },
    slot: [{ part: "body", visual: e.name }],
    pose: { x: round3(x), y: round3(y), w: round3(img.w * k), h: round3(img.h * k) },
    configId: e.name,
  };
}

/** The roof point of the stage the building entity draws, plus the prop's offset; null when it has none. */
function roofFoot(c: Ctx, p: DecorProp, id: string, buildings: readonly Entity[]) {
  const b = buildings.find((x) => x.id === entityId("building", id));
  if (!b) return null;
  const def = c.content.buildingOf(id);
  const drawn = drawnStage(
    def,
    c.input.drawn[id as BuildingId] ?? 0,
    c.base(id),
    c.input.light,
    c.index,
  );
  const worn = drawn?.stage;
  const imgW = drawn?.img.w;
  const roofPoints = c.content.mapAt(c.input.village.villageLevel).layout.roofPoints;
  const order: string[] = def.ladder.map((l) => l.stage);
  // The highest stage at or below the worn one that has both an offset and a roof point.
  const stage = order
    .slice(0, order.indexOf(worn ?? "") + 1)
    .reverse()
    .find((s) => p.roofOffset?.[s] && roofPoints[`${id}_${s}`]);
  const point = roofPoints[`${id}_${stage}`];
  const off = stage ? p.roofOffset?.[stage] : undefined;
  if (!point || !off || !imgW) return null;
  const [rx, ry] = artToMap(point, { origin: [b.pose.x, b.pose.y], scale: b.pose.w / imgW });
  const foot: Point = [
    rx + (off[0] * CELL_DP) / LEGACY_CELL_DP,
    ry + (off[1] * CELL_DP) / LEGACY_CELL_DP,
  ];
  return { foot, b };
}

/** Whether a prop's time, building and ground allow it at this scene. */
function propShown(c: Ctx, p: DecorProp) {
  const level = c.input.village.villageLevel;
  if (level < p.from || (p.until !== null && level >= p.until)) return false;
  if (p.building !== null && (c.input.drawn[p.building as keyof SceneInput["drawn"]] ?? 0) < 1)
    return false;
  return p.offIsland
    ? c.input.layers.paintedGround
    : around(c.on, p.cell, p.footprint, DECOR_SHADOW_REACH.prop);
}

function propEntity(c: Ctx, p: DecorProp, buildings: readonly Entity[]): Entity | null {
  const img = (c.camp[p.name] ?? c.art[p.name])?.day;
  if (!img || !propShown(c, p)) return null;
  const roof = p.onTop === null ? undefined : roofFoot(c, p, p.onTop, buildings);
  if (p.onTop !== null && !roof) return null;
  // shortcut: mirror not carried, until Entity has a field for it (G4-17).
  const r = rngFromKey(p.id);
  const foot: Point =
    roof?.foot ??
    project(
      p.foot ?? [
        p.cell[0] + 0.5 + (r() * 2 - 1) * JITTER,
        p.cell[1] + 0.5 + (r() * 2 - 1) * JITTER,
      ],
    );
  // Every prop's foot is centred on its canvas's 212/220 line; a GROWTH piece keeps the size the old village drew it at.
  const k = p.name.startsWith(PIECE_PREFIX)
    ? PIECE_DP_PER_PX
    : ((CELL_DP * PROP_CELL_SHARE) / PROP_CANVAS[0]) * (PROP_SCALE[p.name] ?? 1);
  const w = img.w * k;
  const anchor: Point = [img.w / 2, img.h * PROP_FOOT_LINE];
  return {
    ...base("decor"),
    id: p.id,
    footprint: roof?.b.footprint ?? { corner: p.cell, size: p.footprint },
    ...(roof ? { onTop: roof.b.id } : {}),
    ...(p.until === null ? {} : { cyclic: true as const }),
    slot: [{ part: "body", visual: p.name }],
    pose: {
      x: round3(foot[0] - anchor[0] * k),
      y: round3(foot[1] - anchor[1] * k),
      w: round3(w),
      h: round3(img.h * k),
    },
    configId: p.name,
  };
}

export function decorEntities(
  input: SceneInput,
  content: Content,
  buildings: readonly Entity[],
  on: OnIsland = islandOn(content, input.village.villageLevel),
  options?: ComposeOptions,
): Entity[] {
  const { edge, props } = content.mapAt(input.village.villageLevel).decor;
  const c: Ctx = {
    input,
    content,
    on,
    art: content.decorConfig(),
    camp: content.campConfig(),
    base: (id) => options?.bases?.[id as BuildingId] ?? 0,
    index: options?.index,
  };
  return [
    ...edge.map((e) => edgeEntity(c, e)),
    ...props.map((p) => propEntity(c, p, buildings)),
  ].filter((e) => e !== null);
}

/** Chebyshev distance from a cell to the nearest island cell within FOREST_REACH, else infinity. */
function islandDistance(on: OnIsland, gx: number, gy: number) {
  let d = Number.POSITIVE_INFINITY;
  for (let x = gx - FOREST_REACH; x <= gx + FOREST_REACH; x++)
    for (let y = gy - FOREST_REACH; y <= gy + FOREST_REACH; y++)
      if (on(x, y)) d = Math.min(d, Math.max(Math.abs(x - gx), Math.abs(y - gy)));
  return d;
}

const inside = (r: Rect, b: Rect) =>
  r.x >= b.x && r.y >= b.y && r.x + r.w <= b.x + b.w && r.y + r.h <= b.y + b.h;

/** G8L-11b: woods grow in stands, one species leading each; undefined for a stand left as a clearing. */
function standMass(masses: readonly string[], gx: number, gy: number, pick: number) {
  const stand = rngFromKey(`stand:${Math.floor(gx / STAND_CELLS)},${Math.floor(gy / STAND_CELLS)}`);
  const [clearing, lead] = [stand(), stand()];
  if (clearing < CLEARING) return undefined;
  const k = pick < STAND_LEAD ? lead : (pick - STAND_LEAD) / (1 - STAND_LEAD);
  return masses[Math.floor(k * masses.length)];
}

/** Off the even grid and each its own size, so no two masses line up as a row of stamps (G8L-11b). */
function massPose(
  gx: number,
  gy: number,
  [jx, jy, grow]: readonly [number, number, number],
  img: { w: number; h: number },
): Rect {
  const [fx, fy] = project([
    gx + 0.5 + (jx - 0.5) * MASS_JITTER,
    gy + 0.5 + (jy - 0.5) * MASS_JITTER,
  ]);
  const w = MASS_SHARE * CELL_DP * (MASS_SCALE[0] + grow * (MASS_SCALE[1] - MASS_SCALE[0]));
  const h = (w * img.h) / img.w;
  return { x: round3(fx - w / 2), y: round3(fy - h), w: round3(w), h: round3(h) };
}

export function forestEntities(
  input: SceneInput,
  content: Content,
  on: OnIsland = islandOn(content, input.village.villageLevel),
): Entity[] {
  // G8L-62 then G8L-66: every level has its woods painted into the world tiles; the four stamped masses read as one clump repeated
  if (!input.layers.paintedForest || input.village.villageLevel < FOREST_FROM) return [];
  const map = content.mapAt(input.village.villageLevel);
  const { origin, size } = map.layout;
  const masses = map.decor.forestMasses;
  const forest: GroundArt["forest"] = content.forestConfig();
  const bounds = groundArea(content, input.village.villageLevel);
  const w = content.waterConfig();
  const stream = new Set([...w.water, ...w.bridges, ...w.waterfalls].map(([x, y]) => `${x},${y}`));
  const out: Entity[] = [];
  const first = origin - FOREST_REACH + ((origin - FOREST_REACH) % 2 === 0 ? 0 : 1);
  for (let gx = first; gx < origin + size + FOREST_REACH; gx += 2)
    for (let gy = first; gy < origin + size + FOREST_REACH; gy += 2) {
      const r = rngFromKey(`forest:${gx},${gy}`);
      const [wooded, pick, jx, jy, grow] = [r(), r(), r(), r(), r()];
      const mass = standMass(masses, gx, gy, pick);
      const img = mass && forest[mass]?.day;
      if (wooded >= WOODED || !mass || !img || on(gx, gy) || stream.has(`${gx},${gy}`)) continue;
      const d = islandDistance(on, gx, gy);
      const pose = massPose(gx, gy, [jx, jy, grow], img);
      if (d < 2 || d > FOREST_REACH || !inside(pose, bounds)) continue;
      out.push({
        ...base("forest"),
        id: entityId("forest", mass, [gx, gy]),
        footprint: { corner: [gx, gy], size: [1, 1] },
        slot: [{ part: "body", visual: mass }],
        pose,
        configId: mass,
        cyclic: true,
      });
    }
  return out.sort((a, b) => {
    const [ca, cb] = [a.footprint.corner, b.footprint.corner];
    return ca[0] + ca[1] - (cb[0] + cb[1]) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });
}
