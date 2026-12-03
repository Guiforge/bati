/** @jest-environment node */

import * as content from "@/content/village/generated/index.node";
import { maskOf } from "@/content/village/generated/masks";
import { FLIGHT, pointAt, type WaveActor, type WavePlan } from "@/src/engine/behaviour/plan";
import { overlaps } from "@/src/engine/core/footprint";
import { type Cell, cellKey } from "@/src/engine/core/grid";
import { CELL_DP, type Point, project, tileAt } from "@/src/engine/core/projection";
import { islandOn } from "@/src/engine/scene/fields";
import type { Entity, Scene } from "@/src/engine/scene/types";
import { appWave } from "@/tools/engine/png/lights";
import { sceneOf } from "@/tools/engine/scene-cmd";

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const DAYS = range(1, 20);
const WAVES = range(0, 3);
const STEP_MS = 250;

type Life = { home: string; walk: { reach: number } };
type Place = { cells: number[][]; walkTarget: boolean };
const lives = content.lifeConfig() as unknown as Record<string, Life>;
const places = content.mapAt(12).places.cells as unknown as Record<string, Place | undefined>;
const placeOf = (home: string) => places[home.slice(home.indexOf(":") + 1)];

// The classes are read from the life file's `home`, never from an id or the light: `perches`, a
// `place:` (an area the animal flies over, the fireflies' forest edge), a `building:` with no cell of
// its own (the wall), one that is not a walk target (the lair), or a building's ground cells.
type Class = "perch" | "air" | "wall" | "lair" | "ground";
function classOf(life: Life): Class {
  if (life.home === "perches") return "perch";
  if (life.home.startsWith("place:")) return "air";
  const p = placeOf(life.home);
  if (!p || p.cells.length === 0) return "wall";
  return p.walkTarget === false ? "lair" : "ground";
}
const animalsOf = (plan: WavePlan, ...classes: Class[]): WaveActor[] =>
  plan.actors.filter((a) => {
    const life = lives[a.configId];
    return a.kind !== "trader" && life !== undefined && classes.includes(classOf(life));
  });

const scenes = new Map<string, Scene>();
const sceneAt = (level: number, light: "day" | "night", day: number): Scene => {
  const key = `${level}/${light}/${day}`;
  const known = scenes.get(key);
  if (known) return known;
  const s = sceneOf({ n: level, light, quality: "standard", day });
  scenes.set(key, s);
  return s;
};

/** Every segment end and every 250 ms inside a segment, in the plan's local ms. */
function instants(a: WaveActor, only?: WaveActor["segments"][number]["state"]): number[] {
  const out: number[] = [];
  for (const s of a.segments) {
    if (only && s.state !== only) continue;
    for (let t = s.t0; t < s.t0 + s.durationMs; t += STEP_MS) out.push(t);
    out.push(s.t0 + s.durationMs);
  }
  return out;
}
const offsetOf = (a: WaveActor): readonly [number, number] => a.offset ?? [0, 0];
const cellOf = (a: WaveActor, t: number): Cell => {
  const [px, py] = pointAt(a, t);
  const [ox, oy] = offsetOf(a);
  return tileAt([px - ox, py - oy]);
};

// 681bf23a2: a building's `passable` cells carry the road (the high road's deck over the stream): open ground.
const carries = (e: Entity, [x, y]: Cell) =>
  (content.passable[e.configId as keyof typeof content.passable] ?? []).some(
    ([i, j]) => e.footprint.corner[0] + i === x && e.footprint.corner[1] + j === y,
  );

// Ground truth from the scene and the content: the island, the water, the footprints that block.
function groundViolations(level: number, light: "day" | "night", day: number, wave: number) {
  const scene = sceneAt(level, light, day);
  const on = islandOn(content, level);
  const water = content.waterConfig();
  const wet = new Set([...water.water, ...water.waterfalls].map((c) => cellKey(c as Cell)));
  const bridged = new Set(water.bridges.map((c) => cellKey(c as Cell)));
  const solid = scene.layers.objects.filter((e) => e.blocks === "cross");
  const plan = appWave(level, light, day, wave);
  const bad: string[] = [];
  let checked = 0;
  for (const a of [
    ...plan.actors.filter((x) => x.kind === "trader"),
    ...animalsOf(plan, "ground"),
  ]) {
    for (const t of instants(a)) {
      const c = cellOf(a, t);
      const here = { corner: c, size: [1, 1] as [number, number] };
      const why = !on(c[0], c[1])
        ? "off the island"
        : wet.has(cellKey(c)) && !bridged.has(cellKey(c))
          ? "in water"
          : solid.find((e) => overlaps(e.footprint, here) && !carries(e, c))?.id;
      checked++;
      if (why) bad.push(`${level}/${light}/d${day}/w${wave} ${a.id} t${t} cell ${c} ${why}`);
    }
  }
  return { bad, checked };
}
function groundSweep(levels: number[], light: "day" | "night", days: number[]) {
  const all = levels.flatMap((l) =>
    days.flatMap((d) => WAVES.map((w) => groundViolations(l, light, d, w))),
  );
  return {
    bad: all.flatMap((r) => r.bad).slice(0, 5),
    checked: all.reduce((n, r) => n + r.checked, 0),
  };
}

describe("engine behaviour feet: every wave actor stands on its own ground", () => {
  // Ground actors: traders and hens and mice, which the plan already keeps on open ground.
  test("by day, traders and ground animals stand on open island ground at levels 1 to 6", () => {
    const r = groundSweep(range(1, 6), "day", DAYS);
    expect(r.bad).toEqual([]);
    expect(r.checked).toBeGreaterThan(1000);
  }, 120000);
  test("by day, traders and ground animals stand on open island ground at levels 7 to 12", () => {
    const r = groundSweep(range(7, 12), "day", DAYS);
    expect(r.bad).toEqual([]);
    expect(r.checked).toBeGreaterThan(1000);
  }, 120000);
  test("by night, traders and ground animals stand on open island ground, levels 1 to 12", () => {
    const r = groundSweep(range(1, 12), "night", DAYS);
    expect(r.bad).toEqual([]);
    expect(r.checked).toBeGreaterThan(1000);
  }, 120000);

  // Wall animal: the cat on its wall top.
  const wallPieces = (scene: Scene, configId: string) =>
    scene.layers.objects.filter((e) => e.kind === "wall" && e.configId === configId);
  const footCells = (e: Entity): Cell[] =>
    Array.from(
      { length: e.footprint.size[0] * e.footprint.size[1] },
      (_, i): Cell => [
        e.footprint.corner[0] + (i % e.footprint.size[0]),
        e.footprint.corner[1] + Math.floor(i / e.footprint.size[0]),
      ],
    );

  test("a cat is planned at level 12, day 3, wave 0", () => {
    const cats = animalsOf(appWave(12, "day", 3, 0), "wall");
    expect(cats.map((a) => a.id)).toEqual(["animal:cat@4,16"]);
  });

  /** What is wrong with a wall animal at plan time `t`: its cell is no wall cell, or its rank is not after that piece's. */
  function wallFault(a: WaveActor, t: number, pieces: Entity[], order: Entity[]): string | null {
    const c = cellOf(a, t);
    const piece = pieces.find((e) => footCells(e).some((f) => cellKey(f) === cellKey(c)));
    if (!piece) return `t${t} cell ${c} is no wall cell`;
    // raised onto the piece's painting, not merely above the ground
    const [fx, fy] = pointAt(a, t);
    const p = piece.pose;
    if (fx < p.x || fx > p.x + p.w || fy < p.y || fy > p.y + p.h)
      return `t${t} feet ${fx.toFixed(1)},${fy.toFixed(1)} outside ${piece.id}'s box`;
    const seg = a.segments.find((s) => t >= s.t0 && t <= s.t0 + s.durationMs) ?? a.segments.at(-1);
    const at = order.findIndex((e) => e.id === piece.id);
    return (seg?.rank ?? -1) > at ? null : `t${t} rank ${seg?.rank} not after ${piece.id} (${at})`;
  }
  function wallFaults(level: number, day: number, wave: number): string[] {
    const scene = sceneAt(level, "day", day);
    const order = scene.layers.objects.filter((e) => e.rankRule === "static");
    return animalsOf(appWave(level, "day", day, wave), "wall").flatMap((a) => {
      const pieces = wallPieces(scene, lives[a.configId]?.home.slice("building:".length) ?? "");
      const raised =
        (a.offset?.[1] ?? 0) < 0 ? [] : [`offset ${JSON.stringify(a.offset)} is not raised`];
      const faults = [
        ...raised,
        ...instants(a)
          .map((t) => wallFault(a, t, pieces, order))
          .filter((f) => f),
      ];
      return faults.map((f) => `${level}/d${day}/w${wave} ${a.id} ${f}`);
    });
  }

  test("a wall animal stands on a wall piece, raised, drawn after that piece", () => {
    const all = range(1, 12).flatMap((l) =>
      DAYS.flatMap((d) => WAVES.flatMap((w) => wallFaults(l, d, w))),
    );
    expect(all.slice(0, 5)).toEqual([]);
    const cats = range(6, 12).flatMap((l) =>
      WAVES.flatMap((w) => animalsOf(appWave(l, "day", 1, w), "wall")),
    );
    expect(cats.length).toBeGreaterThan(5);
  }, 120000);

  // G8L-19c and G8L-25 (WOW-CHECKLIST rules 2 and 5): a bird is never drawn, it never lands on a roof nor skims the grass.
  // By day it is only its shadow gliding over the ground, one straight crossing of the whole wave from past one side of
  // its cell to past the other (FLIGHT.reach either way), so the jump between two waves is never seen; by night none.
  const HORIZON = content.tradeConfig().horizonMs;
  // the glide is centred on the bird's cell: its middle, FLIGHT.reach from either end, the slope within FLIGHT.rise
  const glideFault = (a: WaveActor): boolean => {
    const [g, ...more] = a.segments;
    if (!g || more.length > 0 || a.kind !== "air" || a.offset !== undefined) return true;
    const x = (g.from[0] + g.to[0]) / 2;
    const away = (p: Point) => Math.abs(Math.abs(p[0] - x) - FLIGHT.reach);
    const whole = g.state === "walk" && g.t0 === 0 && g.durationMs === HORIZON;
    return (
      !whole ||
      away(g.from) > 0.01 ||
      away(g.to) > 0.01 ||
      Math.abs(g.from[1] - g.to[1]) > FLIGHT.rise
    );
  };
  test("by day every bird is only its shadow crossing: one glide over the whole wave, FLIGHT.reach past its cell each way", () => {
    const sweep = range(1, 12).flatMap((l) => range(1, 6).map((d) => [l, d] as const));
    const birds = sweep.flatMap(([l, d]) =>
      WAVES.flatMap((w) => animalsOf(appWave(l, "day", d, w), "perch")),
    );
    expect(birds.length).toBeGreaterThan(5);
    const bad = birds.filter(glideFault);
    expect(bad.map((a) => a.id).slice(0, 5)).toEqual([]);
  }, 120000);

  test("by night no bird flies, not even its shadow", () => {
    const night = range(1, 12).flatMap((l) =>
      range(1, 6).flatMap((d) =>
        WAVES.flatMap((w) => animalsOf(appWave(l, "night", d, w), "perch")),
      ),
    );
    expect(night.map((a) => a.id)).toEqual([]);
    // witness: the same sweep by day has birds
    expect(range(1, 12).some((l) => animalsOf(appWave(l, "day", 1, 0), "perch").length > 0)).toBe(
      true,
    );
  }, 120000);

  // Air and lair animals: free of the ground rule, still within reach of home.
  test("air and lair animals stay within their walk reach of a home cell, walking or still", () => {
    const bad: string[] = [];
    let seen = 0;
    const check = (level: number, light: "day" | "night", day: number, wave: number) => {
      for (const a of animalsOf(appWave(level, light, day, wave), "air", "lair")) {
        const life = lives[a.configId] as Life;
        const reach = Math.ceil(life.walk.reach);
        const home = (placeOf(life.home)?.cells ?? []) as unknown as Cell[];
        for (const t of instants(a)) {
          const c = cellOf(a, t);
          seen++;
          if (!home.some((h) => Math.max(Math.abs(h[0] - c[0]), Math.abs(h[1] - c[1])) <= reach))
            bad.push(
              `${level}/${light}/d${day}/w${wave} ${a.id} t${t} cell ${c} beyond reach ${reach}`,
            );
        }
      }
    };
    for (const level of range(1, 12))
      for (const day of DAYS)
        for (const wave of WAVES) {
          check(level, "day", day, wave);
          check(level, "night", day, wave);
        }
    expect(bad.slice(0, 5)).toEqual([]);
    expect(seen).toBeGreaterThan(20);
  }, 120000);
});

// Inhabitants: no feet on the top edge of a painting drawn in front.
type Rest = { id: string; on: string };
const quarterOf = () =>
  (CELL_DP *
    (content.inhabitantsConfig() as unknown as { cover: { box: { w: number } } }).cover.box.w) /
  4;
const opaque = (b: Entity, x: number, y: number): boolean => {
  const m = maskOf(b.configId ?? "")[b.slot.find((s) => s.part === "body")?.visual ?? ""];
  if (!m) return false;
  const k = (m.w * m.pas) / b.pose.w;
  const col = Math.floor(((x - b.pose.x) * k) / m.pas);
  const row = Math.floor(((y - b.pose.y) * k) / m.pas);
  return col >= 0 && col < m.w && row >= 0 && row < m.h && m.bits[row * m.w + col] === 1;
};
/** Feet point (fx, fy) on a painting `b`'s opaque pixel (`under`) or on its top edge. */
const restsOn = (b: Entity, fx: number, fy: number, under = false): boolean => {
  const p = b.pose;
  if (b.kind !== "building" || fx < p.x || fx >= p.x + p.w || fy < p.y || fy >= p.y + p.h)
    return false;
  if (under) return opaque(b, fx, fy);
  const quarter = quarterOf();
  return [fx - quarter, fx, fx + quarter].some(
    (x) => opaque(b, x, fy + 2) && !opaque(b, x, fy - 2),
  );
};
/** `under`: the feet point itself on an opaque pixel of the painting in front (the quarry's stone covers the feet at level 12, where no opaque edge sits within 2 dp of them). */
function restingOn(level: number, day: number, under = false): Rest[] {
  const objects = sceneAt(level, "day", day).layers.objects;
  return objects.flatMap((e, i): Rest[] => {
    const at = /@(-?\d+),(-?\d+)$/.exec(e.id);
    if (e.kind !== "inhabitant" || !at) return [];
    const [fx, fy] = project([Number(at[1]) + 0.5, Number(at[2]) + 0.5]);
    return objects
      .slice(i + 1)
      .filter((b) => restsOn(b, fx, fy, under))
      .map((b) => ({ id: e.id, on: b.id }));
  });
}
const sweepRest = (levels: number[]) =>
  levels.flatMap((l) =>
    DAYS.flatMap((d) =>
      [...restingOn(l, d), ...restingOn(l, d, true)].map((r) => `${l}/d${d} ${r.id} on ${r.on}`),
    ),
  );

describe("engine behaviour feet: inhabitants do not rest on a painting's top edge", () => {
  test("level 12, day 3: no inhabitant at -1,-4 stands on the quarry's painting", () => {
    expect(
      restingOn(12, 3, true).filter((r) => r.id.endsWith("@-1,-4") && r.on === "building:quarry"),
    ).toEqual([]);
  });
  test("levels 1 to 6, days 1 to 20: no inhabitant rests on a painting drawn in front", () => {
    expect(sweepRest(range(1, 6)).slice(0, 5)).toEqual([]);
  }, 120000);
  test("levels 7 to 12, days 1 to 20: no inhabitant rests on a painting drawn in front", () => {
    expect(sweepRest(range(7, 12)).slice(0, 5)).toEqual([]);
  }, 120000);
});

// Ground animals: a hen or a mouse never stands on a painting drawn in front of it (the well crane's hook).
function animalRest(level: number, day: number, wave: number): string[] {
  const order = sceneAt(level, "day", day).layers.objects.filter((e) => e.rankRule === "static");
  return animalsOf(appWave(level, "day", day, wave), "ground").flatMap((a) =>
    instants(a).flatMap((t) => {
      const [fx, fy] = pointAt(a, t);
      const seg =
        a.segments.find((g) => t >= g.t0 && t <= g.t0 + g.durationMs) ?? a.segments.at(-1);
      return order
        .slice(seg?.rank ?? 0)
        .filter((b) => restsOn(b, fx, fy) || restsOn(b, fx, fy, true))
        .map((b) => `${level}/d${day}/w${wave} ${a.id} t${t} on ${b.id}`);
    }),
  );
}
describe("engine behaviour feet: ground animals do not stand on a painting drawn in front", () => {
  test("levels 3 to 12, days 1 to 20, waves 0 to 3", () => {
    const all = range(3, 12).flatMap((l) =>
      DAYS.flatMap((d) => WAVES.flatMap((w) => animalRest(l, d, w))),
    );
    expect(
      [...new Set(all.map((x) => `${x.split(" ")[1]} ${x.split(" ").at(-1)}`))].slice(0, 12),
    ).toEqual([]);
  }, 120000);
});
