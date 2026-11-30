// Rampart: the 17 wall cells of castle_wall (docs/architecture/engine/questions/G4-07.md).
import type { Cell } from "../core/grid";
import { project } from "../core/projection";
import { type ComposeOptions, drawnStage } from "./buildings";
import type { OnIsland } from "./fields";
import { entityId } from "./ids";
import { KINDS } from "./kinds";
import { artPose } from "./poses";
import type {
  Blocks,
  BuildingId,
  Content,
  Entity,
  Footprint,
  RampartPiece,
  SceneInput,
} from "./types";

// +gx, -gx, +gy, -gy links: one or none is an end, opposite links a run, anything else a corner.
const PIECES: Record<string, RampartPiece> = {
  "0000": "end",
  "1000": "end",
  "0100": "end_mgx",
  "0010": "end_pgy",
  "1100": "run_gx",
  "0011": "run_gy",
  // no end_mgy art: the wall ends flush at the bridge corner on the plain run (a corner would draw an arm that is not there)
  "0001": "run_gy",
};

const cellsOf = (content: Content, villageLevel: number): Cell[] =>
  content.mapAt(villageLevel).layout.rampart;
const isBuildingId = (content: Content, id: string): id is BuildingId =>
  (content.buildingIds as readonly string[]).includes(id);
/** The building the rampart belongs to, or undefined when `rampart.owner` names none. */
const ownerId = (content: Content): BuildingId | undefined => {
  const { owner } = content.rampartConfig();
  const id = owner.slice(owner.indexOf(":") + 1);
  return isBuildingId(content, id) ? id : undefined;
};

/** The piece a wall cell takes from its neighbours on the line (rampart cells and the owner's footprint). */
export function rampartPiece(content: Content, cell: Cell, villageLevel: number): RampartPiece {
  const line = new Set(cellsOf(content, villageLevel).map(([x, y]) => `${x},${y}`));
  const id = ownerId(content);
  const fp = id && content.footprints[id];
  const plot = id && content.mapAt(villageLevel).layout.plots[id];
  if (fp && plot)
    for (let x = 0; x < fp[0]; x++)
      for (let y = 0; y < fp[1]; y++) line.add(`${plot[0] + x},${plot[1] + y}`);
  const has = (dx: number, dy: number) => line.has(`${cell[0] + dx},${cell[1] + dy}`);
  const bits = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]
    .map(([dx = 0, dy = 0]) => Number(has(dx, dy)))
    .join("");
  return PIECES[bits] ?? "corner";
}

/** The wall entities on show: the owner is drawn and the cell is on the island. */
export function rampartEntities(
  input: SceneInput,
  content: Content,
  buildings: readonly Entity[],
  on?: OnIsland,
  options?: ComposeOptions,
): Entity[] {
  const rampart = content.rampartConfig();
  const owner = buildings.find((e) => e.id === rampart.owner);
  const id = ownerId(content);
  if (!id || !owner) return [];
  const rank = input.drawn[id] ?? 0;
  const base = options?.bases?.[id] ?? 0;
  const stage = drawnStage(content.buildingOf(id), rank, base, input.light, options?.index)?.stage;
  const { pieces } = rampart;
  const stretch = stage === undefined ? undefined : rampart.stretches[stage];
  if (stretch === undefined) return [];
  const kind = KINDS.wall;
  const config = id;
  return cellsOf(content, input.village.villageLevel)
    .filter(([x, y]) => !on || on(x, y))
    .flatMap((cell) => {
      const piece = rampartPiece(content, cell, input.village.villageLevel);
      const art = pieces[stretch]?.[piece];
      if (!art) return [];
      return {
        id: entityId("wall", config, cell),
        kind: "wall",
        layer: kind.layer,
        owner: owner.id,
        footprint: { corner: cell, size: [1, 1] },
        slot: [{ part: "body", visual: `${stretch}_${piece}` }],
        rankRule: kind.rankRule,
        blocks: kind.blocks,
        pose: artPose(art, project([cell[0] + 1, cell[1] + 1]), input.light),
        configId: config,
        traits: { a11yDoor: kind.a11yDoor, minHitDp: kind.minHitDp },
      } satisfies Entity;
    });
}

/** The 17 cells walkers never cross, drawn or not. */
export function rampartBlocks(
  content: Content,
  villageLevel: number,
): { footprint: Footprint; blocks: Blocks }[] {
  return cellsOf(content, villageLevel).map((corner) => ({
    footprint: { corner, size: [1, 1] },
    blocks: KINDS.wall.blocks,
  }));
}
