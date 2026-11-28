// Water: stream ribbon, reflections, bridges, waterfalls (docs/architecture/engine/questions/G4-07.md).
import type { Cell } from "../core/grid";
import { project } from "../core/projection";
import type { OnIsland } from "./fields";
import { entityId } from "./ids";
import { KINDS } from "./kinds";
import { artPose, diamondPose } from "./poses";
import { round3 } from "./round";
import type { Content, Entity, EntityId, Scene, SceneInput, SquareEntry } from "./types";

/** Water, bridge and waterfall cells as one chain, end to end (4-neighbours); throws on a gap or a branch. */
export function waterChain(
  water: Pick<ReturnType<Content["waterConfig"]>, "water" | "bridges" | "waterfalls">,
): Cell[] {
  const cells = [...water.water, ...water.bridges, ...water.waterfalls];
  const has = new Set(cells.map(([x, y]) => `${x},${y}`));
  const nbrs = ([x, y]: Cell): Cell[] =>
    (
      [
        [x + 1, y],
        [x - 1, y],
        [x, y + 1],
        [x, y - 1],
      ] as const
    ).filter(([a, b]) => has.has(`${a},${b}`));
  const chain: Cell[] = [];
  const seen = new Set<string>();
  for (let c: Cell | undefined = cells.find((k) => nbrs(k).length <= 1); c; ) {
    seen.add(`${c[0]},${c[1]}`);
    chain.push(c);
    c = nbrs(c).find(([a, b]) => !seen.has(`${a},${b}`));
  }
  const seenAll = new Set(chain.map(([x, y]) => `${x},${y}`));
  const bad =
    cells.find((k) => nbrs(k).length > 2) ?? cells.find(([x, y]) => !seenAll.has(`${x},${y}`));
  if (bad) throw new Error(`waterChain: cell ${bad.join(",")} is a branch or past a gap`);
  return chain;
}

/** The ribbon cells of the ground layer: the whole chain, reflections only on island water. */
export function ribbonEntities(_input: SceneInput, content: Content, on?: OnIsland): Entity[] {
  const water = content.waterConfig();
  const bridges = new Set(water.bridges.map(([x, y]) => `${x},${y}`));
  const open = new Set(water.water.map(([x, y]) => `${x},${y}`));
  const kind = KINDS.ground;
  // Smallest radius beside a bridge, largest elsewhere.
  const presets = Object.entries(content.effectsConfig())
    .flatMap(([id, p]) => (p.family === "water" && p.kind === "shimmer" ? [{ id, p }] : []))
    .sort((a, b) => a.p.radius - b.p.radius);
  // Not waterChain: the ground generator proves the chain, a scene only lists its cells.
  return [...water.water, ...water.bridges, ...water.waterfalls].map(([x, y]) => {
    const ford = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].some(([dx = 0, dy = 0]) => bridges.has(`${x + dx},${y + dy}`));
    const row = ford ? presets[0] : presets[presets.length - 1];
    const reflects = open.has(`${x},${y}`) && (!on || on(x, y)) && row;
    const pose = diamondPose({ corner: [x, y], size: [1, 1] });
    return {
      id: entityId("ground", "water.ribbon", [x, y]),
      kind: "ground",
      layer: kind.layer,
      footprint: { corner: [x, y], size: [1, 1] },
      slot: [{ part: "body", visual: "ribbon" }],
      rankRule: kind.rankRule,
      blocks: kind.blocks,
      pose,
      configId: "water.ribbon",
      traits: {
        effects: reflects
          ? [
              {
                id: entityId("ground", "water.ribbon", [x, y], "fx0_0"),
                use: row.id,
                kind: row.p.kind,
                family: row.p.family,
                at: [round3(pose.x + pose.w / 2), round3(pose.y + pose.h / 2)],
              },
            ]
          : [],
      },
    } satisfies Entity;
  });
}

/** The bridges and the waterfall pieces of the objects layer. */
export function waterPieceEntities(input: SceneInput, content: Content, on?: OnIsland): Entity[] {
  const water = content.waterConfig();
  const art = water.pieces;
  const shown = (list: readonly Cell[]) => list.filter(([x, y]) => !on || on(x, y));
  const piece = (
    kind: "bridge" | "water",
    configId: string,
    cell: Cell,
    part: "edge" | "fall" | undefined,
    a: SquareEntry,
  ): Entity => ({
    id: entityId(kind, configId, cell, part),
    kind,
    layer: KINDS[kind].layer,
    footprint: { corner: cell, size: [1, 1] },
    slot: [{ part: "body", visual: part ?? "bridge" }],
    rankRule: KINDS[kind].rankRule,
    blocks: KINDS[kind].blocks,
    pose: artPose(a, project([cell[0] + 1, cell[1] + 1]), input.light),
    configId,
    traits: {},
  });
  return [
    ...shown(water.bridges).map((c) => piece("bridge", "water.bridge", c, undefined, art.bridge)),
    ...shown(water.waterfalls).flatMap((c) =>
      (["edge", "fall"] as const).map((p) =>
        piece("water", "water.waterfall", c, p, art.waterfall[p]),
      ),
    ),
  ];
}

/** The id of the bridge covering a cell, or null: a walker there sorts `onTop` of it. */
export function bridgeAt(scene: Pick<Scene, "layers">, cell: Cell): EntityId | null {
  return (
    scene.layers.objects.find(
      (e) =>
        e.kind === "bridge" &&
        e.footprint.corner[0] === cell[0] &&
        e.footprint.corner[1] === cell[1],
    )?.id ?? null
  );
}
