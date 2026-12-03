// composeScene: SceneInput and content in, Scene out.

import type { RoadPiece } from "../../../content/village/generated/index.node";
import {
  coinCells,
  crownFront,
  type MasksOf,
  placeInhabitants,
  veilCoins,
  veilOf,
} from "../behaviour/placements";
import { CELL_DP } from "../core/projection";
import { ambiance } from "../lighting/ambiance";
import { ambianceEntities, cloudShadowEntities, mistEntities } from "../lighting/entities";
import { buildOccupancy } from "../nav/occupancy";
import { artEntryOf } from "./art";
import { type ComposeOptions as BuildingOptions, buildingEntities, drawnStage } from "./buildings";
import { decorEntities, forestEntities } from "./decor";
import { fieldEntities, islandOn } from "./fields";
import { GROUND_RASTER, groundArea } from "./ground";
import { entityId } from "./ids";
import { KINDS, LAYERS } from "./kinds";
import { sortObjects } from "./order";
import { coinDrawn, overlayEntities, paintedBox, withSites } from "./overlay";
import { oneResidentPerBuilding, shown, unparked } from "./parked";
import { rampartBlocks, rampartEntities } from "./rampart";
import { roadEntities } from "./roads";
import { round3 } from "./round";
import type { ShadowsOf } from "./shadows";
import { skirtEntities } from "./skirt";
import { withBoxes } from "./slots";
import {
  districtEntities,
  earnedEntities,
  squareBlocks,
  statueEntity,
  vocationEntities,
} from "./square";
import type {
  BuildingId,
  ComposeTimer,
  Content,
  Entity,
  EntityId,
  LayerId,
  Opening,
  Rect,
  Scene,
  SceneInput,
} from "./types";
import { ribbonEntities, waterPieceEntities } from "./water";
import { terrainEntities } from "./world";

export type ComposeOptions = BuildingOptions & {
  shadows?: ShadowsOf;
  /** The building stage masks, injected like `shadows`: the 30 % cover rule of the inhabitants reads them. */
  masks?: MasksOf;
  /** The static draw order (ids, back to front), injected like `shadows`. */
  order?: readonly EntityId[];
  /** The road pieces of a village level, keyed by entity id, injected like `shadows`. */
  roads?: (villageLevel: number) => Readonly<Record<string, RoadPiece>>;
  /** Times each phase of the composition, for `engine profile`. */
  timer?: ComposeTimer;
};

/** The polygons and stage key of the stage each building entity draws, when the caller injects them. */
function withShadows(
  entities: Entity[],
  input: SceneInput,
  content: Content,
  options: ComposeOptions,
): Entity[] {
  const { shadows } = options;
  if (!shadows) return entities;
  return entities.map((e) => {
    // a crown's painting carries its own contact shadow; its skirt bakes its cast one, per crown (G8L-48)
    if (e.traits.crown) return { ...e, traits: { ...e.traits, shadowStage: e.traits.crown } };
    const id = e.configId ?? "";
    const def = id ? content.buildingOf(id) : undefined;
    const stage =
      def &&
      drawnStage(
        def,
        input.drawn[id as BuildingId] ?? 0,
        options.bases?.[id as BuildingId] ?? 0,
        input.light,
        options.index,
      )?.stage;
    const polygons = stage === undefined ? undefined : shadows(id)[stage]?.polygons;
    return polygons ? { ...e, traits: { ...e.traits, shadow: polygons, shadowStage: stage } } : e;
  });
}

/** False for a decor or forest entity whose body art entry is flagged production: false, so png draws what the app ships. */
const inProduction = (content: Content) => (e: Entity) => {
  const v = e.slot.find((s) => s.part === "body")?.visual;
  return v === undefined || artEntryOf(e, v, content)?.production !== false;
};

/** The world layer: the terrain tiles whose art is shipped. */
export function worldLayer(input: SceneInput, content: Content): Entity[] {
  return terrainEntities(input, content).filter(inProduction(content));
}

const direct: ComposeTimer = (_phase, run) => run();

/** Every entity but the districts' pieces, at the level of `input`. */
function parts(input: SceneInput, content: Content, options: ComposeOptions, t: ComposeTimer) {
  const on = t("ground", () => islandOn(content, input.village.villageLevel));
  const base = t("buildings", () => buildingEntities(input, content, options));
  const shadowed = t("shadows", () => withShadows(base.map(unparked), input, content, options));
  const buildings = t("buildings", () =>
    shadowed.map((e) =>
      e.kind === "building" && e.configId
        ? {
            ...e,
            slot: withBoxes(
              e,
              content.buildingOf(e.configId),
              input.light === "night" ? "night" : "day",
            ),
          }
        : e,
    ),
  );
  const statue = t("buildings", () => statueEntity(input, content, on));
  const shipped = inProduction(content);
  return {
    on,
    buildings,
    fields: t("ground", () => fieldEntities(input, content, on)),
    vocation: t("buildings", () => vocationEntities(input, content, on)),
    statue: statue ? [statue] : [],
    water: t("ground", () => waterPieceEntities(input, content, on, buildings)),
    earned: t("buildings", () => earnedEntities(input, content, on)),
    walls: t("buildings", () => rampartEntities(input, content, buildings, on, options)),
    ribbons: t("ground", () => ribbonEntities(input, content, on).map(unparked)),
    decor: t("decor", () =>
      decorEntities(input, content, buildings, on, options).filter(shipped).filter(shown),
    ),
    forest: t("decor", () => forestEntities(input, content, on).filter(shipped)),
    skirts: t("skirts", () => {
      const s = skirtEntities(input, content, buildings);
      return { ground: s.ground, objects: s.objects.filter(shown) };
    }),
  };
}

export function composeScene(
  input: SceneInput,
  content: Content,
  options: ComposeOptions = {},
): Scene {
  const t = options.timer ?? direct;
  const map = t("ground", () => content.mapAt(input.village.villageLevel));
  const { ambiances } = map;
  const view = t("shadows", () => ambiance(ambiances, input.light, input.biome));
  const p = parts(input, content, options, t);
  const { origin, size } = map.layout;
  const layers = Object.fromEntries(LAYERS.map((l) => [l, [] as Entity[]])) as Record<
    LayerId,
    Entity[]
  >;
  const light = input.light === "night" ? "night" : "day";
  const baked = t("ground", () =>
    content.groundRasterAt(input.village.villageLevel, light).tiles.map(
      (tile, i): Entity => ({
        id: entityId("ground", GROUND_RASTER, [i, 0]),
        kind: "ground",
        layer: "ground",
        configId: GROUND_RASTER,
        pose: tile.rect,
        slot: [{ part: "body", visual: tile.key }],
        footprint: { corner: [0, 0], size: [0, 0] },
        rankRule: KINDS.ground.rankRule,
        blocks: KINDS.ground.blocks,
        traits: {},
      }),
    ),
  );
  layers.ground = t("ground", () => [
    ...baked,
    ...p.fields.filter((e) => e.kind === "field"),
    ...p.ribbons,
    ...p.vocation.filter((e) => e.layer === "ground"),
    ...(options.roads ? roadEntities(options.roads(input.village.villageLevel)) : []),
    ...p.skirts.ground,
  ]);
  const sited = t("buildings", () => withSites(p.buildings, input, content));
  const districts = t("buildings", () =>
    districtEntities(input, content, p.buildings, p.on).filter(shown),
  );
  layers.objects = t("order", () =>
    sortObjects(
      [
        ...sited,
        ...p.walls,
        ...p.water,
        ...p.statue,
        ...p.vocation.filter((e) => e.layer === "objects"),
        ...districts,
        ...p.earned,
        ...p.decor,
        ...p.fields.filter((e) => e.kind === "hedge"),
        ...p.skirts.objects,
      ],
      options.order,
    ),
  );
  layers.world = t("ground", () => worldLayer(input, content));
  layers.paintedForest = p.forest;
  layers.overlay = t("order", () =>
    overlayEntities(input, content, p.buildings, options.masks, options.bases, p.walls),
  );
  const bounds = t("ground", () => groundArea(content, input.village.villageLevel));
  // The light drives both layers, so their ids come and go with it.
  const cyclic = (list: Entity[]): Entity[] => list.map((e) => ({ ...e, cyclic: true }));
  layers.ambiance = t("shadows", () => cyclic(ambianceEntities(content, view, bounds)));
  layers.cloudShadows = t("shadows", () =>
    cyclic([
      ...cloudShadowEntities(content, input, view, bounds),
      ...mistEntities(
        content,
        input,
        view,
        p.ribbons,
        p.fields.filter((e) => e.kind === "field"),
        p.buildings,
      ),
    ]),
  );
  const occupancy = t("order", () =>
    buildOccupancy(
      [origin, origin],
      [size, size],
      [
        ...layers.objects,
        ...rampartBlocks(content, input.village.villageLevel),
        ...squareBlocks(content, input.village.villageLevel),
      ],
    ),
  );
  const { mode } = input;
  const { box } = content.inhabitantsConfig().cover;
  const plaques = layers.overlay.filter((e) => e.slot.some((s) => s.visual === "plaque"));
  const coins = coinCells(plaques.map(coinDrawn), occupancy, {
    w: box.w * CELL_DP,
    h: box.h * CELL_DP,
  });
  // Without masks the 30 % cover rule cannot be read, so nobody is placed.
  if (typeof mode !== "object" && options.masks) {
    const { masks } = options;
    layers.objects = t("order", () => {
      const placed = placeInhabitants(input, content, layers.objects, occupancy, masks, coins);
      // G8L-33: one resting figure per building; a party is the crowd on the square, so it keeps everyone
      const kept = input.partyGathering ? placed : oneResidentPerBuilding(placed, layers.objects);
      return sortObjects([...layers.objects, ...kept], options.order);
    });
  }
  let sceneBounds = bounds;
  if (typeof mode === "object") {
    const mine = entityId("building", mode.single);
    const veil = entityId("ambiance", "veil");
    const kept = (e: Entity) =>
      e.id === mine ||
      e.id.startsWith(`${mine}/`) ||
      e.owner === mine ||
      e.onTop === mine ||
      e.id === veil;
    t("order", () => {
      for (const l of LAYERS) layers[l] = layers[l].filter(kept);
    });
    layers.cloudShadows = [];
    sceneBounds = layers.objects.find((e) => e.id === mine)?.pose ?? bounds;
  }
  const opening =
    typeof mode === "object"
      ? undefined
      : openingCore(layers.objects, content, input.village.villageLevel);
  const veil =
    typeof mode !== "object" && options.masks
      ? t("order", () => veilOf(layers.objects, occupancy, options.masks as MasksOf))
      : undefined;
  if (veil) veilCoins(veil, coins);
  const front =
    typeof mode !== "object" && options.masks
      ? crownFront(layers.objects, occupancy, options.masks)
      : [];
  return {
    layers,
    occupancy,
    ...(veil && { veil }),
    ...(front.length > 0 && { crownFront: front }),
    bounds: sceneBounds,
    ...(opening && { opening }),
  };
}

/**
 * What the opening frames (G8L-18b): every standing building whole, and the pose of every decor named in
 * `zoom.landmarks` (G8L-26: the monument). The built extent, widened to the level's `zoom.openingSpan` when narrower, so the zoom is the level's and steps evenly from one level to the next; a village
 * wider than its span (a player's own, or a layout change ahead of the table) is framed whole all the same, closer
 * never; camera.ts openingRule then picks the zoom and the place (G8L-38). Undefined when nothing stands.
 */
function openingCore(
  objects: readonly Entity[],
  content: Content,
  level: number,
): Opening | undefined {
  const landmarks = content.mapMeta.zoom.landmarks ?? [];
  const stands = objects
    .filter((e) => e.kind === "building" || (e.kind === "decor" && landmarks.includes(e.configId)))
    .map((e) => ({ e, box: e.kind === "building" ? paintedBox(e, content) : e.pose }));
  const built = stands.map((s) => s.box);
  if (built.length === 0) return undefined;
  // invariant 4 (every number round3), rounded outward so no painted box is cut by the rounding
  const [fx, fy] = [
    floor3(Math.min(...built.map((b) => b.x))),
    floor3(Math.min(...built.map((b) => b.y))),
  ];
  const w = ceil3(Math.max(...built.map((b) => b.x + b.w)) - fx);
  const h = ceil3(Math.max(...built.map((b) => b.y + b.h)) - fy);
  const span = Math.max(content.mapMeta.zoom.openingSpan?.[level - 1] ?? 0, w);
  // G8L-34: what the opening rule reads (camera.ts openingAt). The newest: the buildings the level unlocks or crowns
  // (G8L-35: the campfire's monument stages at 10, 11, 12), else the landmarks standing.
  const map = content.mapAt(level);
  const unlock: Record<string, number> = map.layout.steps;
  const trophies = stands.filter((s) => s.e.kind === "building");
  // the heart: the building standing on the fire place (the campfire), read from places so no id is written here
  const [fx0, fy0] = map.places.cells.fire?.cells[0] ?? [];
  const cells: Record<string, { cells: readonly (readonly number[])[] }> = map.places.cells;
  const heart = trophies.find((s) =>
    cells[s.e.configId]?.cells.some(([x, y]) => x === fx0 && y === fy0),
  )?.box;
  const crownedNow = (e: Entity) =>
    e.traits.crown !== undefined &&
    content.buildingOf(e.configId).crowns.find((c) => c.visual === e.traits.crown)?.from === level;
  const fresh = trophies.filter((s) => unlock[s.e.configId] === level || crownedNow(s.e));
  const newest = (fresh.length > 0 ? fresh : stands.filter((s) => s.e.kind === "decor")).map((s) =>
    outward(s.box),
  );
  const lift = content.mapMeta.zoom.openingLift?.[level - 1] ?? 0;
  const floor = content.mapMeta.zoom.openingFloor?.[level - 1];
  // span = w gives x = fx exactly; a wider span leaves slack on both sides, so rounding cannot cut
  return {
    x: span === w ? fx : round3(fx + w / 2 - span / 2),
    y: fy,
    w: span,
    h,
    ...(heart && { heart: outward(heart), trophies: trophies.map((s) => outward(s.box)), newest }),
    ...(lift > 0 && { lift }),
    ...(floor !== undefined && { floor }),
  };
}
const outward = (b: Rect): Rect => {
  const [x, y] = [floor3(b.x), floor3(b.y)];
  return { x, y, w: ceil3(b.x + b.w - x), h: ceil3(b.y + b.h - y) };
};
const floor3 = (n: number) => Math.floor(n * 1e3) / 1e3 + 0;
const ceil3 = (n: number) => Math.ceil(n * 1e3) / 1e3 + 0;
