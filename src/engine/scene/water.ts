// Water: stream ribbon, reflections, bridges, waterfalls (docs/architecture/engine/questions/G4-07.md).
import { overlaps } from "../core/footprint";
import type { Cell } from "../core/grid";
import { type Point, project } from "../core/projection";
import type { OnIsland } from "./fields";
import { entityId } from "./ids";
import { KINDS } from "./kinds";
import { artPose, diamondPose } from "./poses";
import { round3 } from "./round";
import { streamCourse } from "./stream";

export { waterChain } from "./stream";

import type { Content, Entity, EntityId, Scene, SceneInput, SquareEntry } from "./types";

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
  // a reflection glides `course` of a cell down the stream's centre line, every other one `margin` off it to a side
  const { chain, centres, dirs } = streamCourse(water);
  const { course, margin } = water.reflections;
  const glide = new Map(
    chain.map(([x, y], i) => {
      const [cx, cy] = centres[i] as Point;
      const [dx, dy] = dirs[i] as Point;
      const side = (i % 2 === 0 ? 1 : -1) * margin;
      const [sx, sy] = [cx - dy * side - (dx * course) / 2, cy + dx * side - (dy * course) / 2];
      const r = (p: Point): Point => [round3(p[0]), round3(p[1])];
      return [
        `${x},${y}`,
        [r(project([sx, sy])), r(project([sx + dx * course, sy + dy * course]))],
      ];
    }),
  );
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
                ...(glide.has(`${x},${y}`) ? { points: glide.get(`${x},${y}`) } : {}),
              },
            ]
          : [],
      },
    } satisfies Entity;
  });
}

/** The bridges and the waterfall pieces of the objects layer; a bridge piece gives way to a drawn building standing on its cell (the high road carries the route over it). */
export function waterPieceEntities(
  input: SceneInput,
  content: Content,
  on?: OnIsland,
  buildings: readonly Entity[] = [],
): Entity[] {
  const water = content.waterConfig();
  const art = water.pieces;
  const shown = (list: readonly Cell[]) => list.filter(([x, y]) => !on || on(x, y));
  const covered = (corner: Cell) =>
    buildings.some((b) => b.kind === "building" && overlaps(b.footprint, { corner, size: [1, 1] }));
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
    ...shown(water.bridges)
      .filter((c) => !covered(c))
      .map((c) => piece("bridge", "water.bridge", c, undefined, art.bridge)),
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
