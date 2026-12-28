/** @jest-environment node */
// G8L-25, G8L-25b: villagers at work as cut-outs, a painted figure in parts (legs, a body that leans, a tool carried by
// it) turned about their joints by the clock.
import * as content from "@/content/village/generated/index.node";
import {
  discsAt,
  RIG_CURVES,
  RIG_IMPACT,
  RIG_LOOPS,
  rigBurst,
  rigCell,
  rigPeriod,
  rigPose,
  seedOf,
} from "@/src/engine/effects/motion";
import { appWave } from "@/tools/engine/png/lights";

type Part = { at: number[]; motion: string; parent?: number };
const pose = (parts: Part[], k: number, t: number, seed: number) =>
  ([0, 1, 2] as const).map((f) => rigPose(parts, k, t, seed, f));

import { maskOf } from "@/content/village/generated/masks";
import water from "@/content/village/map/water.json";
import { unproject } from "@/src/engine/core/projection";
import { composeScene } from "@/src/engine/scene/compose";
import type { SceneInput } from "@/src/engine/scene/types";
import { maxBases, sceneOf, villageInput } from "@/tools/engine/scene-cmd";

const presets = content.effectsConfig() as Parameters<typeof discsAt>[2];
const rigPresets = Object.entries(
  presets as Record<string, { kind: string; parts?: Part[] }>,
).filter(([, p]) => p.kind === "rig");
const rigsAt = (n: number, light: "day" | "night") => {
  const scene = sceneOf({ n, light, quality: "standard", day: 1 });
  const seated = new Set(appWave(n, light).effectsOn.flatMap((f) => (f.id ? [f.id] : [])));
  return scene.layers.objects.flatMap((e) =>
    e.kind === "building"
      ? (e.traits.effects ?? [])
          .filter((c) => c.kind === "rig" && seated.has(c.id))
          .map((c) => ({ building: e.configId, use: c.use, c }))
      : [],
  );
};

describe("who works where", () => {
  const at = (n: number) => rigsAt(n, "day").map((r) => `${r.building} ${r.use}`);
  test("level 1: the soldier at his dummy, the woman at the well, the cook; level 12: the smith, and nobody poking the paving under the great fire's bowl", () => {
    expect(at(1)).toEqual(
      expect.arrayContaining([
        "training_dummy rig.spar",
        "well rig.water.left",
        "campfire rig.cook",
      ]),
    );
    expect(at(12)).toEqual(expect.arrayContaining(["forge rig.smith.left"]));
    // the bowl burns far above a poker's reach: he stoked the stone beside a pedestal
    expect(at(12).filter((x) => x.startsWith("campfire "))).toEqual([]);
  });

  // The fountain's water carrier is a rig.water.left entry per stage; the mythic stage (base 9 and 10) has none.
  test("the fountain's water carrier stays at every base, mythic included", () => {
    const carried = (base: number) =>
      sceneOf({
        n: 12,
        light: "day",
        quality: "standard",
        day: 1,
        bases: { ...maxBases(12), fountain: base },
      })
        .layers.objects.find((e) => e.id === "building:fountain")
        ?.traits.effects?.some((c) => c.use.startsWith("rig.water"));
    const without = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((base) => !carried(base));
    expect(without).toEqual([]);
  });

  // The painted bank runs about half a cell past the river's cells: the soldier at his dummy stood in the water at ranks
  // 1 and 2. A worker on his building's own painted ground is dry.
  test("no worker stands in the river, at any rank", () => {
    const river = [...water.water, ...water.bridges];
    const wet = ([gx, gy]: readonly [number, number]) =>
      river.some(
        ([cx = 0, cy = 0]) => Math.abs(gx - (cx + 0.5)) < 1 && Math.abs(gy - (cy + 0.5)) < 1,
      );
    const inRiver = content.buildingIds.flatMap((id) =>
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((rank) => {
        const input = {
          ...villageInput(9, "day", null, "standard", 1),
          drawn: { [id]: rank },
        } as SceneInput;
        const entity = composeScene(input, content, { bases: { [id]: rank } }).layers.objects.find(
          (e) => e.id === `building:${id}`,
        );
        const mask = maskOf(id)[entity?.slot.find((p) => p.part === "body")?.visual ?? ""];
        const onPaint = ([x, y]: readonly [number, number]) => {
          if (!entity || !mask) return false;
          const c = Math.floor(((x - entity.pose.x) / entity.pose.w) * mask.w);
          const r = Math.floor(((y - entity.pose.y) / entity.pose.h) * mask.h);
          return (mask.bits[r * mask.w + c] ?? 0) === 1;
        };
        return (entity?.traits.effects ?? [])
          .filter((c) => c.kind === "rig" && wet(unproject(c.at)) && !onPaint(c.at))
          .map((c) => `${id}@${rank} ${c.use}`);
      }),
    );
    expect(inRiver).toEqual([]);
  });

  test("the workers switched off in pass 2 do not draw (their presets stay for a repaint)", () => {
    const off = /rig\.(drill|elder|wrestlers|mower)\b/;
    for (const n of [1, 6, 12]) expect(at(n).filter((x) => off.test(x))).toEqual([]);
    expect(presets["rig.elder"]).toBeDefined();
  });
});

describe("the motion", () => {
  test("at a rest pose every part of every rig stands as painted, whatever its phase", () => {
    expect(rigPresets.length).toBeGreaterThan(0);
    // 23f3b1ee0 stretches a rig's loop by its seed (rigPeriod), so its rest poses fall at whole periods of that length,
    // no longer at 5 s and 20 s for every seed
    const curves = RIG_CURVES as Record<
      string,
      { loop: Parameters<typeof rigPeriod>[0] } | undefined
    >;
    const loopOf = (p: { parts?: Part[] }) =>
      (p.parts ?? []).map((x) => curves[x.motion]?.loop).find(Boolean) ?? "strike";
    const cases = rigPresets.flatMap(([, p]) =>
      [0, 0.37, 0.99].flatMap((seed) =>
        [0, 2, 8]
          .map((m) => m * rigPeriod(loopOf(p), seed))
          .flatMap((t) => (p.parts ?? []).map((_, k) => ({ p, seed, t, k }))),
      ),
    );
    for (const { p, seed, t, k } of cases)
      expect(pose(p.parts ?? [], k, t, seed).map((v) => Math.round(v * 1e6) / 1e6 + 0)).toEqual([
        0, 0, 0,
      ]);
  });

  test("the knight's six painted poses play once a loop, and the hit lands as the dummy starts to rock", () => {
    const at = (u: number) => rigCell("spar.blow", u * rigPeriod("spar", 0), 0);
    const seen = Array.from({ length: 1000 }, (_, k) => at(k / 1000));
    expect(seen.filter((c, k) => c !== seen[k - 1])).toEqual([0, 1, 2, 3, 4, 5, 0]);
    const rock = (u: number) =>
      rigPose([{ at: [0, 0], motion: "spar.target" }], 0, u * rigPeriod("spar", 0), 0, 2);
    const hit = seen.indexOf(4) / 1000;
    expect(Math.abs(rock(hit))).toBeLessThan(0.5);
    expect(rock(hit + 0.05)).toBeGreaterThan(15);
    // the row of paintings holds every pose the curve names
    const sheet = presets["fx.rig.soldier.blow"] as { columns?: number } | undefined;
    expect(sheet?.columns).toBe(Math.max(...seen) + 1);
  });

  test("the hammer lifts slowly, falls fast and throws its sparks at the anvil", () => {
    const periodMs = rigPeriod("strike", 0);
    const one = [{ at: [0, 0], motion: "strike.tool" }];
    const deg = (u: number) => rigPose(one, 0, u * periodMs, 0, 2);
    // the fall (0.45 to 0.58 of the loop) is faster than the lift (0.64 to 1)
    expect((deg(0.58) - deg(0.45)) / 0.13).toBeGreaterThan(3 * (deg(0.64) / 0.36));
    expect(rigBurst("strike", 0.57 * periodMs, 0, "alpha")).toBe(0);
    expect(rigBurst("strike", 0.6 * periodMs, 0, "alpha")).toBeGreaterThan(0.5);
    // no hop: at 60 fps the fastest frame of the fall turns the hammer under a fifth of its swing
    for (let t = 0; t < periodMs; t += 16)
      expect(Math.abs(deg((t + 16) / periodMs) - deg(t / periodMs))).toBeLessThan(156 / 5);
  });

  test("a tool goes with the body it hangs on: its joint swings about the hips and its turn adds the body's", () => {
    const parts: Part[] = [
      { at: [0, -100], motion: "strike.body" },
      { at: [50, -130], motion: "strike.tool", parent: 0 },
    ];
    const t = (RIG_IMPACT.strike ?? 0) * rigPeriod("strike", 0);
    const body = rigPose(parts, 0, t, 0, 2);
    const [dx, dy, tool] = pose(parts, 1, t, 0);
    const own = rigPose([{ at: [0, 0], motion: "strike.tool" }], 0, t, 0, 2);
    expect(body).toBeGreaterThan(10);
    expect(tool).toBeCloseTo(body + own, 6);
    // leaning right (clockwise) about the hips carries the grip, 50 px right and 30 up of them, down and to the right
    expect(dx).toBeGreaterThan(0);
    expect(dy).toBeGreaterThan(0);
  });

  test("every curve starts and ends in the painted pose", () => {
    for (const c of Object.values(RIG_CURVES))
      for (const keys of [c.deg, c.dx, c.dy].filter((x) => x !== undefined))
        expect([keys[0], keys[1], keys.at(-3), keys.at(-2)]).toEqual([
          RIG_LOOPS[c.loop].hold,
          0,
          1,
          0,
        ]);
  });

  test("png draws a rig's parts as the app mounts them, the hammer under the leaning body", () => {
    const smith = rigsAt(6, "day").find((r) => r.use === "rig.smith.left");
    expect(smith).toBeDefined();
    const c = smith?.c ? [smith.c] : [];
    const at = (t: number) => discsAt(c, new Set(c.map((x) => x.id)), presets, t, "day");
    // the impact of this smith's own loop: his phase shifts it inside the hold
    const seed = seedOf(smith?.c.id ?? "");
    const t = ((RIG_IMPACT.strike ?? 0) - seed * RIG_LOOPS.strike.hold) * rigPeriod("strike", seed);
    // its contact shadow first, then its parts in order
    const [shadow, legs, hammer, body] = at(t);
    expect(shadow?.token).toBe("isoShadowVeil");
    expect([legs?.art, hammer?.art, body?.art]).toEqual([
      "fx.rig.smith.legs",
      "fx.rig.smith.tool",
      "fx.rig.smith.body",
    ]);
    // mirrored: the figure faces left, so the hammer, down on the anvil, is turned the other way, the body's lean in it
    expect(hammer?.deg).toBeCloseTo(-120, 0);
    expect(body?.deg).toBeCloseTo(-14, 0);
    expect(Math.abs(legs?.deg ?? 1)).toBe(0);
  });
});
