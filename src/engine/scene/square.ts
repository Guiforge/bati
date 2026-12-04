// Square: totem statue, vocation set, districts, earned-object slots (docs/architecture/engine/questions/G4-07.md).
import type { MapContent } from "../../../content/village/generated/index.node";
import type { EffectsContent } from "../../../content/village/generated/types";
import type { Cell } from "../core/grid";
import { CELL_DP, project } from "../core/projection";
import { rngFromKey } from "../core/rng";
import { layersOf } from "../effects/motion";
import { islandOn, type OnIsland } from "./fields";
import { entityId } from "./ids";
import { KINDS } from "./kinds";
import { artPose, diamondPose } from "./poses";
import { round3 } from "./round";
import type {
  Blocks,
  Content,
  EarnedKind,
  EffectCandidate,
  Entity,
  Footprint,
  SceneInput,
} from "./types";

const cell1 = (corner: Cell): Footprint => ({ corner, size: [1, 1] });
const centre = ([x, y]: Cell) => project([x + 0.5, y + 0.5]);
const objectCells = (content: Content): Cell[] => content.vocationConfig().objects.cells;
/** Each building where the map puts it: its corner cell (layout.plots) and its footprint size. */
const plots = (content: Content, map: MapContent): Record<string, Footprint> =>
  Object.fromEntries(
    content.buildingIds.map((id) => [
      id,
      { corner: map.layout.plots[id], size: content.footprints[id] },
    ]),
  );
const idOf = (ref: string) => ref.slice(ref.indexOf(":") + 1);

/** The statue and the vocation objects: obstacles whether they are shown or not. */
export function squareBlocks(
  content: Content,
  villageLevel: number,
): { footprint: Footprint; blocks: Blocks }[] {
  return [
    { footprint: cell1(content.mapAt(villageLevel).places.statue), blocks: KINDS.statue.blocks },
    ...objectCells(content).map((c) => ({ footprint: cell1(c), blocks: "cross" as const })),
  ];
}

/** The statue, or null when its cell is off the island. Same id with or without a crest. */
export function statueEntity(input: SceneInput, content: Content, on?: OnIsland): Entity | null {
  const cell = content.mapAt(input.village.villageLevel).places.statue;
  if (on && !on(cell[0], cell[1])) return null;
  const { crest } = input.village;
  const [fx, fy] = centre(cell);
  const kind = KINDS.statue;
  const statue = content.statueConfig();
  const { w, h } = statue.empty;
  const animal = crest && statue.animals[crest.animal];
  return {
    id: entityId("statue", "totem", cell),
    kind: "statue",
    layer: kind.layer,
    footprint: cell1(cell),
    slot:
      crest && animal
        ? [
            { part: "underParts", visual: "plinth" },
            { part: "body", visual: `${crest.animal}.${crest.stage}` },
          ]
        : [{ part: "body", visual: "empty" }],
    rankRule: kind.rankRule,
    blocks: kind.blocks,
    pose:
      crest && animal
        ? artPose(animal, [fx, fy], input.light, statue.plinth[crest.stage])
        : { x: round3(fx - w / 2), y: round3(fy - h - w / 4), w: round3(w), h: round3(h + w / 2) },
    configId: "totem",
    // G8L-71: not drawn (its old painting crowded the hearth; the crest stands on the heroes hall), so no tap target
    // and no a11y door either: an invisible box in front of the fire took its taps. The title crest opens the sheet.
    traits: {},
  };
}

/** The cells a disc of `ground.radius` round the campfire touches, as a box. */
function groundBox(content: Content, map: MapContent): Footprint {
  const [rx, ry] = map.places.roadRank;
  const r = content.vocationConfig().ground.radius;
  const [x0, y0] = [Math.floor(rx + 0.5 - r), Math.floor(ry + 0.5 - r)];
  return {
    corner: [x0, y0],
    size: [Math.floor(rx + 0.5 + r) - x0 + 1, Math.floor(ry + 0.5 + r) - y0 + 1],
  };
}

/** Ground, 2 objects and 2 banners of the vocation; none when the vocation is null. */
export function vocationEntities(input: SceneInput, content: Content, on?: OnIsland): Entity[] {
  const map = content.mapAt(input.village.villageLevel);
  const v = content.vocationConfig();
  const { vocation } = input.village;
  const practice = v.practices[vocation ?? ""];
  if (!practice) return [];
  const prop = KINDS.prop;
  const base = { rankRule: prop.rankRule, traits: {} } as const;
  const box = groundBox(content, map);
  const ground: Entity = {
    id: entityId("ground", "vocation.ground", box.corner),
    kind: "ground",
    layer: KINDS.ground.layer,
    footprint: box,
    slot: [{ part: "body", visual: practice.ground }],
    rankRule: KINDS.ground.rankRule,
    blocks: KINDS.ground.blocks,
    pose: diamondPose(box),
    configId: "vocation.ground",
    traits: {},
  };
  const b = v.objects.box;
  const shown = (c: Cell) => !on || on(c[0], c[1]);
  const objects = objectCells(content).flatMap((cell, i): Entity[] => {
    const visual = practice.objects[i];
    if (visual === undefined || !shown(cell)) return [];
    const [fx, fy] = centre(cell);
    return [
      {
        ...base,
        id: entityId("prop", "vocation.object", cell),
        kind: "prop",
        layer: prop.layer,
        footprint: cell1(cell),
        slot: [{ part: "body", visual }],
        blocks: "cross",
        pose: {
          x: round3(fx - b.left),
          y: round3(fy - b.top),
          w: round3(b.left + b.right),
          h: round3(b.top + b.bottom),
        },
        configId: "vocation.object",
      },
    ];
  });
  const { cloth, pole, feet } = v.banners;
  const banners = feet
    .filter((f) => shown([Math.floor(f[0]), Math.floor(f[1])]))
    .map((foot): Entity => {
      const [fx, fy] = project(foot);
      const cell: Cell = [Math.floor(foot[0]), Math.floor(foot[1])];
      return {
        ...base,
        id: entityId("prop", "vocation.banner", cell),
        kind: "prop",
        layer: prop.layer,
        footprint: cell1(cell),
        onTop: map.places.frameAnchor,
        slot: [
          { part: "body", visual: practice.cloth },
          { part: "front", visual: practice.emblem },
        ],
        blocks: "none",
        pose: {
          x: round3(fx - cloth.w / 2),
          y: round3(fy - pole),
          w: round3(cloth.w),
          h: round3(pole),
        },
        configId: "vocation.banner",
      };
    });
  const [rx, ry] = map.places.roadRank;
  return [...(shown([rx, ry]) ? [ground] : []), ...objects, ...banners];
}

// shortcut: genre names and the size ramp live here, content has no field for them; move them into layout.districts when it gains one.
export const DISTRICT_GENRES = ["house", "shop", "workshop"] as const;
export const DISTRICT_WALL_GENRE = "wall";
export const DISTRICT_SIZE = { base: 0.4, perLevel: 0.05, height: 1.2 } as const;
const GRASS = "grass";
// a bridge is not counted: walkers cross it in a straight line, never turning on it
const PATH = "path";
export const DISTRICT_WALL_REACH = 2;
/** The thin smoke of a few district houses (its own family, scenery, the first smoke lite drops), and how many smoke at a level. */
const COTTAGE_SMOKE = "smoke.cottage";
const COTTAGE_SMOKES = (level: number) => 1 + Math.floor(level / 4);
/** Where a house's chimney sits in its box, as fractions of its width and height (the roof's upper right). */
const COTTAGE_CHIMNEY = [0.64, 0.2] as const;

type Piece = { cell: Cell; genre: string; family: string; join: number; rank: number };
const key = ([x, y]: Cell) => `${x},${y}`;
const joined = (list: readonly Piece[]) =>
  [...list].sort((a, b) => a.join - b.join || a.rank - b.rank);

/** The highest level the map knows: its levels grid, its steps and the district table. The generator is the only caller (mapMeta.levels). */
export function levelsOf({ levels, steps, districts }: MapContent["layout"]): number {
  const grid = levels.flat();
  return Math.max(
    districts.total.length,
    ...Object.values(steps),
    ...grid.filter((n): n is number => n !== null),
  );
}

export const maxLevel = (content: Content): number => content.mapMeta.levels;

/** The cells nothing else may stand on at any level, whatever the vocation or the earned count. */
function reservedCells(content: Content, map: MapContent, defs: Record<string, Footprint>) {
  const taken = new Set<string>();
  const water = content.waterConfig();
  const take = ([gx, gy]: Cell, [w, h]: readonly [number, number] = [1, 1]) => {
    for (let x = gx; x < gx + w; x++) for (let y = gy; y < gy + h; y++) taken.add(`${x},${y}`);
  };
  for (const def of Object.values(defs)) take(def.corner, def.size);
  // Whatever a prop, edge piece or field may show, whenever and whichever building gates it.
  const { edge, props } = map.decor;
  for (const e of edge) take(e.cell);
  for (const p of props) take(p.cell, p.footprint);
  for (const [gx, gy, w, h] of map.layout.fields) take([gx, gy], [w, h]);
  const ground = groundBox(content, map);
  take(ground.corner, ground.size);
  for (const c of [
    ...map.layout.rampart,
    map.places.statue,
    ...objectCells(content),
    ...content.vocationConfig().banners.feet.map((f): Cell => [Math.floor(f[0]), Math.floor(f[1])]),
    ...Object.values(content.earnedSlotsConfig()).flatMap((s) => s.cells),
    // a villager walks to these: a piece there would stand on its feet (G8L-14, the hall moved onto open ground)
    ...Object.values(map.places.cells).flatMap((p) => (p.walkTarget ? p.cells : [])),
    ...water.water,
    ...water.bridges,
    ...water.waterfalls,
  ])
    take(c);
  return taken;
}

const gap = (x: number, y: number, { corner, size: footprint }: Footprint) =>
  Math.max(
    corner[0] - x,
    x - (corner[0] + footprint[0] - 1),
    corner[1] - y,
    y - (corner[1] + footprint[1] - 1),
    0,
  );

/** The trade building nearest a cell (content order breaks a tie) and its distance. */
function nearestTrade(map: MapContent, defs: Record<string, Footprint>, x: number, y: number) {
  let best: { id: string; gap: number } | undefined;
  for (const id of Object.keys(map.layout.districts.trade)) {
    const def = defs[id];
    const g = def ? gap(x, y, def) : Number.POSITIVE_INFINITY;
    if (!best || g < best.gap) best = { id, gap: g };
  }
  return best;
}

type Ctx = {
  content: Content;
  map: MapContent;
  seed: number;
  skin: string | undefined;
  defs: Record<string, Footprint>;
  taken: Set<string>;
  near: Set<string>;
  onAt: OnIsland[];
};

const hallDist2 = (ctx: Ctx, x: number, y: number) => {
  const hall = ctx.defs[idOf(ctx.map.places.frameAnchor)];
  return hall
    ? (x + 0.5 - (hall.corner[0] + hall.size[0] / 2)) ** 2 +
        (y + 0.5 - (hall.corner[1] + hall.size[1] / 2)) ** 2
    : Number.POSITIVE_INFINITY;
};

/**
 * A cell with a path behind it on both axes: a piece there hides the turn, and a walker turning the corner, whose box
 * lies behind it and in front of the building across the path, finds no rank in the static order (G8-04, district.shop@7,11).
 */
export const innerTurn = (
  layout: Pick<MapContent["layout"], "ground" | "origin">,
  x: number,
  y: number,
) =>
  layout.ground[y - 1 - layout.origin]?.[x - layout.origin] === PATH &&
  layout.ground[y - layout.origin]?.[x - 1 - layout.origin] === PATH;

/** The piece a cell could take, and whether it is a wall piece. */
function candidateAt(ctx: Ctx, x: number, y: number): { piece: Piece; wall: boolean } | undefined {
  const { layout } = ctx.map;
  const d = layout.districts;
  const join = ctx.onAt.findIndex((on) => on(x, y)) + 1;
  const grass = layout.ground[y - layout.origin]?.[x - layout.origin];
  const best =
    join > 0 && grass === GRASS && !innerTurn(layout, x, y) && !ctx.taken.has(key([x, y]))
      ? nearestTrade(ctx.map, ctx.defs, x, y)
      : undefined;
  const wall = ctx.near.has(key([x, y]));
  if (!best || (!wall && best.gap > d.reach)) return undefined;
  const home = ctx.skin !== undefined && hallDist2(ctx, x, y) <= d.vocationRadius ** 2;
  const pick = Math.floor(
    rngFromKey(`district:${ctx.seed}:${x},${y}:genre`)() * DISTRICT_GENRES.length,
  );
  return {
    wall,
    piece: {
      cell: [x, y],
      genre: wall ? DISTRICT_WALL_GENRE : (DISTRICT_GENRES[pick] ?? DISTRICT_GENRES[0]),
      family: home ? (ctx.skin ?? "") : (d.trade[best.id] ?? ""),
      join,
      rank: rngFromKey(`district:${ctx.seed}:${x},${y}`)(),
    },
  };
}

// Static per content, seed and vocation: cached so the level changes in Open do not redo the sweep.
const candidateMemo = new WeakMap<
  Content,
  Map<
    string,
    { readonly walls: readonly Readonly<Piece>[]; readonly trade: readonly Readonly<Piece>[] }
  >
>();

/** Every cell a piece could stand on once the island is whole, split into wall and trade pieces. */
export function districtCandidates(input: SceneInput, content: Content) {
  const memoKey = `${input.village.seed}:${input.village.vocation}`;
  let byContent = candidateMemo.get(content);
  if (!byContent) {
    byContent = new Map();
    candidateMemo.set(content, byContent);
  }
  const hit = byContent.get(memoKey);
  if (hit) return hit;
  const map = content.mapAt(input.village.villageLevel);
  const d = map.layout.districts;
  const { vocation } = input.village;
  const { origin, size } = map.layout;
  const defs = plots(content, map);
  const ctx: Ctx = {
    content,
    map,
    seed: input.village.seed,
    skin: d.vocation[vocation ?? ""]?.family,
    defs,
    taken: reservedCells(content, map, defs),
    onAt: Array.from({ length: content.mapMeta.levels }, (_, l) => islandOn(content, l + 1)),
    near: new Set(
      map.layout.rampart.flatMap(([rx, ry]) =>
        Array.from(
          { length: 2 * DISTRICT_WALL_REACH + 1 },
          (_, i) => i - DISTRICT_WALL_REACH,
        ).flatMap((dx) =>
          Array.from(
            { length: 2 * DISTRICT_WALL_REACH + 1 },
            (_, j) => j - DISTRICT_WALL_REACH,
          ).map((dy) => key([rx + dx, ry + dy])),
        ),
      ),
    ),
  };
  const walls: Piece[] = [];
  const trade: Piece[] = [];
  for (let x = origin; x < origin + size; x++)
    for (let y = origin; y < origin + size; y++) {
      const c = candidateAt(ctx, x, y);
      if (c) (c.wall ? walls : trade).push(c.piece);
    }
  const out = { walls: joined(walls), trade: joined(trade) };
  byContent.set(memoKey, out);
  return out;
}

/** The districts' pieces, seeded by `VillageState.seed`. */
export function districtEntities(
  input: SceneInput,
  content: Content,
  _buildings: readonly Entity[],
  on?: OnIsland,
): Entity[] {
  const d = content.mapAt(input.village.villageLevel).layout.districts;
  const { villageLevel: level } = input.village;
  const i = Math.max(0, Math.min(level, d.total.length) - 1);
  const { walls, trade } = districtCandidates(input, content);
  // Candidates are sorted by the level their cell joins the island, so a level's pieces are a prefix.
  const upto = (list: readonly Piece[], n: number, at: number) =>
    list.filter((p) => p.join <= at).slice(0, n);
  // A wall quota the island cannot seat yet goes to the trade pieces, which never fall below the
  // level before's count.
  let tradeN = 0;
  let wallPieces: readonly Piece[] = [];
  for (let l = 1; l <= i + 1; l++) {
    wallPieces = upto(walls, d.rampart[l - 1] ?? 0, l);
    tradeN = Math.max(tradeN, (d.total[l - 1] ?? 0) - wallPieces.length);
  }
  const w = round3(CELL_DP * (DISTRICT_SIZE.base + DISTRICT_SIZE.perLevel * level));
  const h = round3(w * DISTRICT_SIZE.height);
  const kind = KINDS.decor;
  const pieces = [...wallPieces, ...upto(trade, tradeN, level)].filter(
    ({ cell }) => !on || on(cell[0], cell[1]),
  );
  // a few houses smoke, thinner than any trophy (G8L-19b): one more every four levels, the same houses as the village grows
  const smoking = new Set(
    pieces
      .filter((p) => p.genre === "house")
      .sort((a, b) => a.rank - b.rank)
      .slice(0, COTTAGE_SMOKES(level))
      .map((p) => key(p.cell)),
  );
  const smoke = (content.effectsConfig() as Record<string, EffectsContent | undefined>)[
    COTTAGE_SMOKE
  ];
  return pieces.map(({ cell, genre, family }): Entity => {
    const [fx, fy] = centre(cell);
    const pose = { x: round3(fx - w / 2), y: round3(fy - h), w, h };
    const effects: EffectCandidate[] =
      smoke?.kind === "particles" && smoking.has(key(cell))
        ? Array.from({ length: layersOf(smoke.particle) }, (_, n) => ({
            id: entityId("decor", `district.${genre}`, cell, `fx_smoke_${n}`),
            use: COTTAGE_SMOKE,
            kind: smoke.kind,
            family: smoke.family,
            at: [round3(pose.x + COTTAGE_CHIMNEY[0] * w), round3(pose.y + COTTAGE_CHIMNEY[1] * h)],
            count: smoke.count,
          }))
        : [];
    return {
      id: entityId("decor", `district.${genre}`, cell),
      kind: "decor",
      layer: kind.layer,
      footprint: cell1(cell),
      slot: [{ part: "body", visual: family }],
      rankRule: kind.rankRule,
      blocks: kind.blocks,
      pose,
      configId: `district.${genre}`,
      traits: effects.length > 0 ? { effects } : {},
    };
  });
}

/** Earned objects in their slots, gated by `from`, capped by the slot's cells. */
export function earnedEntities(input: SceneInput, content: Content, on?: OnIsland): Entity[] {
  const { earned, villageLevel } = input.village;
  return Object.entries(content.earnedSlotsConfig()).flatMap(([slotKey, slot]) => {
    if (villageLevel < slot.from) return [];
    const count = earned
      .filter((e) => e.kind === (slotKey as EarnedKind))
      .reduce((sum, e) => sum + e.count, 0);
    const kind = KINDS[slot.kind];
    const config = slotKey.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
    return slot.cells
      .slice(0, count)
      .filter(([x, y]) => !on || on(x, y))
      .map(
        (cell): Entity => ({
          id: entityId(slot.kind, config, cell),
          kind: slot.kind,
          layer: kind.layer,
          footprint: cell1(cell),
          slot: [{ part: "body", visual: config }],
          rankRule: kind.rankRule,
          blocks: kind.blocks,
          pose: diamondPose(cell1(cell)),
          configId: config,
          traits: { a11yDoor: kind.a11yDoor, minHitDp: kind.minHitDp },
        }),
      );
  });
}
