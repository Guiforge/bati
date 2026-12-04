// Water: stream ribbon, reflections, bridges, waterfalls (docs/architecture/engine/questions/G4-07.md).
import { overlaps } from "../core/footprint";
import type { Cell } from "../core/grid";
import { type Point, project, unproject } from "../core/projection";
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

/** One stream reflection as StreamGlints draws it: a streak laid from `from` to `to`. */
export type Glint = { id: string; from: Point; to: Point; use?: string };

/**
 * The stream's reflections as StreamGlints mounts them (the ribbon's shimmer candidates): each cell glints twice (the
 * second streak half a cell further), in stream order, dealt into `delays` groups (one animated host each); the
 * wakes below a bridge are still foam, out of the groups. One source for the view and its cost (costs.ts streamCost).
 */
export function streamGlints(
  scene: Pick<Scene, "layers">,
  water: Pick<ReturnType<Content["waterConfig"]>, "bridges" | "reflections">,
): { groups: Glint[][]; foam: Glint[] } {
  const glints: Glint[] = scene.layers.ground.flatMap((e) =>
    (e.traits.effects ?? []).flatMap((c) => {
      const [from, to] = c.points ?? [];
      return c.kind === "shimmer" && from && to ? [{ id: c.id, from, to, use: c.use }] : [];
    }),
  );
  const { delays, course } = water.reflections;
  const bridge = new Set(water.bridges.map(([x, y]) => `${x},${y}`));
  const foam: Glint[] = [];
  // the second streak on the centre line half a cell further (a streak off the line sat on the bank, river pass): a
  // few streaks at once, never one pill alone (round 7), for no extra host
  const twice = glints.flatMap((c) => {
    const [dx, dy] = [(c.to[0] - c.from[0]) / course / 2, (c.to[1] - c.from[1]) / course / 2];
    const at = (k: number, id: string): Glint => ({
      id,
      from: [c.from[0] + k * dx, c.from[1] + k * dy],
      to: [c.to[0] + k * dx, c.to[1] + k * dy],
    });
    // a ford just below a bridge: a third streak half a cell upstream, the wake coming out from under the deck (a
    // streak starts a quarter cell above its cell's centre, so the cell upstream's centre is 1.5 half-steps back)
    const [ux, uy] = unproject([c.from[0] - 1.5 * dx, c.from[1] - 1.5 * dy]);
    if (c.use === "shimmer.ford" && bridge.has(`${Math.floor(ux)},${Math.floor(uy)}`))
      foam.push(at(-1, `${c.id}/foam`));
    return [c, at(1, `${c.id}/echo`)];
  });
  // in stream order, each streak a group later than the one upstream of it: the swell travels downstream with the
  // glide (the old order ran it upstream, against the glide, and the water read as blinking in place)
  const along = (c: Glint) => c.from[0] * (c.to[0] - c.from[0]) + c.from[1] * (c.to[1] - c.from[1]);
  const ordered = [...twice].sort((a, b) => along(a) - along(b));
  const groups = Array.from({ length: delays }, (_, g) =>
    ordered.filter((_, k) => (delays - (k % delays)) % delays === g),
  );
  return { groups, foam };
}
