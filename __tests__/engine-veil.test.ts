// A2: a figure whose feet a building in front paints over, a roof high, is hidden there, never drawn as if on the roof.
// G8L-19c: these rules hold for walkers; the shipped content walks nobody, so the plan runs on the walking content
jest.mock("@/content/village/generated/index.node", () =>
  require("./helpers/walkingContent").walkingContent(),
);

import assert from "node:assert/strict";
import { maskOf } from "@/content/village/generated/masks";
import { VEIL_RISE_DP } from "@/src/engine/behaviour/placements";
import { pointAt, veilAlpha } from "@/src/engine/behaviour/plan";
import { behind, type Footprint } from "@/src/engine/core/footprint";
import { project, tileAt } from "@/src/engine/core/projection";
import type { Entity } from "@/src/engine/scene/types";
import { appWave } from "@/tools/engine/png/lights";
import { maxBases, sceneOf } from "@/tools/engine/scene-cmd";

/** The y of the footprint's diamond's upper sides at x, by brute force over its back edges. */
const backY = (f: Footprint, x: number) => {
  const [cx, cy] = f.corner;
  const edge = (a: readonly [number, number], b: readonly [number, number]) => {
    const [p, q] = [project(a), project(b)];
    return x >= Math.min(p[0], q[0]) && x <= Math.max(p[0], q[0])
      ? p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0] || 1)
      : Number.POSITIVE_INFINITY;
  };
  const y = Math.min(edge([cx, cy], [cx + f.size[0], cy]), edge([cx, cy], [cx, cy + f.size[1]]));
  return Number.isFinite(y)
    ? y
    : project([
        cx + (x > project([cx, cy])[0] ? f.size[0] : 0),
        cy + (x > project([cx, cy])[0] ? 0 : f.size[1]),
      ])[1];
};

/** A building drawn after the cell that covers its centre, a roof high. */
const roofOver = (objects: readonly Entity[], cell: readonly [number, number]) => {
  const [px, py] = project([cell[0] + 0.5, cell[1] + 0.5]);
  return objects.find((e) => {
    if (e.kind !== "building") return false;
    const m = maskOf(e.configId)[e.slot.find((s) => s.part === "body")?.visual ?? ""];
    if (!m) return false;
    const k = (m.w * m.pas) / e.pose.w;
    const [c, r] = [
      Math.floor(((px - e.pose.x) * k) / m.pas),
      Math.floor(((py - e.pose.y) * k) / m.pas),
    ];
    return (
      c >= 0 &&
      r >= 0 &&
      c < m.w &&
      r < m.h &&
      m.bits[r * m.w + c] === 1 &&
      behind({ corner: cell, size: [1, 1] }, e.footprint) &&
      backY(e.footprint, px) - py >= VEIL_RISE_DP
    );
  });
};

/** Each sample of a ground figure under a roof, and whether it was drawn there. */
const underRoofs = (level: number, light: "day" | "night") => {
  // the scene appWave plans on, buildings at the same rank: the barn of a lower rank has another roof
  const { objects } = sceneOf({
    n: level,
    light,
    quality: "standard",
    day: 1,
    bases: maxBases(level),
  }).layers;
  const out: { at: string; alpha: number }[] = [];
  const ground = [0, 1].flatMap((wave) =>
    appWave(level, light, 1, wave).actors.filter((a) => a.kind !== "air" && !a.offset),
  );
  for (const a of ground)
    for (let t = 0; t < 14000; t += 40) {
      const roof = roofOver(objects, tileAt(pointAt(a, t)));
      if (roof)
        out.push({
          at: `${level} ${light} ${a.id}@${t} on ${roof.id}`,
          alpha: veilAlpha(a.veils, t),
        });
    }
  return out;
};

describe("the veil (A2)", () => {
  test("no ground figure shows while its feet are under a roof in front of it, at levels 1, 6 and 12", () => {
    const all = [1, 6, 12].flatMap((n) => [underRoofs(n, "day"), underRoofs(n, "night")].flat());
    expect(all.filter((s) => s.alpha > 0).map((s) => s.at)).toEqual([]);
    expect(all.length).toBeGreaterThan(0);
  });

  // G8L-19c: walkers keep to the roads (grass costs 12), so which walker passes behind a roof moved: any veiled one
  test("a walker passing behind a roof at level 12 is hidden there, then fades back in", () => {
    const veiled = appWave(12, "day", 1, 0).actors.find((a) => (a.veils?.length ?? 0) > 0);
    const span = veiled?.veils?.[0];
    assert(span);
    expect(veilAlpha(veiled?.veils, (span[0] + span[1]) / 2)).toBe(0);
    expect(veilAlpha(veiled?.veils, span[1] + 80)).toBeCloseTo(0.5);
    expect(veilAlpha(veiled?.veils, span[1] + 400)).toBe(1);
  });
});
