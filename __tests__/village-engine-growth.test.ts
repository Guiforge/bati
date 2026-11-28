/**
 * @jest-environment node
 */
import assert from "node:assert/strict";
import type { BuildingId } from "@/src/engine/scene/types";
import type { VillageEvent } from "@/src/village/events";
import { type Growth, type GrowthEffect, step } from "@/src/village/growth";

const a = "barn" as BuildingId;
const b = "armory" as BuildingId;
const c = "campfire" as BuildingId;

const claim = (ids: BuildingId[], stages: BuildingId[] = []): VillageEvent => ({
  type: "claimRequested",
  ids,
  via: "map",
  stages,
});
const tick = (now: number): VillageEvent => ({ type: "tick", now });
const idle: Growth = { phase: "idle" };

/** Feed events (each at its own time) and collect every effect. */
function run(g: Growth, events: [VillageEvent, number][]) {
  const effects: GrowthEffect[] = [];
  let cur = g;
  for (const [e, now] of events) {
    const r = step(cur, e, now);
    cur = r.next;
    effects.push(...r.effects);
  }
  return { g: cur, effects };
}
const ticks = (...ts: number[]): [VillageEvent, number][] => ts.map((t) => [tick(t), t]);
const writes = (fx: GrowthEffect[]) => fx.filter((x) => x.type === "writeClaims");

describe("village growth reducer", () => {
  test("claimRequested from idle starts the camera step", () => {
    const r = step(idle, claim([a, b], [a]), 1000);
    expect(r.next).toEqual({
      phase: "playing",
      key: "growth@1000",
      items: [
        { id: a, moment: "stage" },
        { id: b, moment: "rank" },
      ],
      step: "camera",
      t0: 1000,
    });
    expect(r.effects).toEqual([{ type: "camera", ids: [a], ms: 700 }]);
  });

  test("claimRequested from ready starts the same growth", () => {
    const ev = claim([a, b], [a]);
    const r = step({ phase: "ready", ids: [a, b] }, ev, 1000);
    expect(r).toEqual(step(idle, ev, 1000));
    expect(r.next.phase).toBe("playing");
  });

  test("claimRequested from done starts a new growth", () => {
    const r = step({ phase: "done", key: "growth@1" }, claim([a, b], [a]), 5000);
    expect(r.next).toMatchObject({
      phase: "playing",
      key: "growth@5000",
      step: "camera",
      t0: 5000,
    });
    expect(r.effects).toEqual([{ type: "camera", ids: [a], ms: 700 }]);
  });

  test("an unrelated event while playing changes nothing", () => {
    const g = step(idle, claim([a, b], [a]), 1000).next;
    for (const e of [
      { type: "tap", point: [0, 0] },
      { type: "levelUp" },
      { type: "focus" },
    ] as const) {
      expect(step(g, e, 1100)).toEqual({ next: g, effects: [] });
    }
  });

  test("duplicate ids are played and written once", () => {
    const r = step(idle, claim([a, a, b], [a]), 1000);
    const items = [
      { id: a, moment: "stage" },
      { id: b, moment: "rank" },
    ];
    expect(r.next).toMatchObject({ phase: "playing", items });
    expect(r.effects).toEqual([{ type: "camera", ids: [a], ms: 700 }]);
    const { effects } = run(r.next, ticks(9000));
    expect(writes(effects)).toEqual([{ type: "writeClaims", items }]);
  });

  test("a tick before the camera ends changes nothing", () => {
    const { next } = step(idle, claim([a, b], [a]), 1000);
    const r = step(next, tick(1119), 1119);
    expect(r.next).toEqual(next);
    expect(r.effects).toEqual([]);
  });

  test("ticks at each boundary walk camera, site, moment, hold, pulse", () => {
    let g = step(idle, claim([a, b], [a]), 1000).next;
    const expected: [number, string, number, GrowthEffect[]][] = [
      [1120, "site", 1120, [{ type: "cue", name: "site" }]],
      [1700, "moment", 1700, [{ type: "cue", name: "moment" }, { type: "haptic" }]],
      [2700, "hold", 2700, [{ type: "cue", name: "hold" }]],
      [3700, "pulse", 3700, [{ type: "cue", name: "pulse" }]],
    ];
    for (const [now, stepName, t0, fx] of expected) {
      const r = step(g, tick(now), now);
      expect(r.next).toMatchObject({ phase: "playing", step: stepName, t0 });
      expect(r.effects).toEqual(fx);
      g = r.next;
    }
    const end = step(g, tick(4700), 4700);
    expect(end.next).toEqual({ phase: "done", key: "growth@1000" });
    expect(end.effects).toEqual([
      {
        type: "writeClaims",
        items: [
          { id: a, moment: "stage" },
          { id: b, moment: "rank" },
        ],
      },
    ]);
  });

  test("one big tick runs every step, effects in order", () => {
    const g = step(idle, claim([a, b], [a]), 1000).next;
    const r = step(g, tick(9000), 9000);
    expect(r.next).toEqual({ phase: "done", key: "growth@1000" });
    expect(r.effects).toEqual([
      { type: "cue", name: "site" },
      { type: "cue", name: "moment" },
      { type: "haptic" },
      { type: "cue", name: "hold" },
      { type: "cue", name: "pulse" },
      {
        type: "writeClaims",
        items: [
          { id: a, moment: "stage" },
          { id: b, moment: "rank" },
        ],
      },
    ]);
  });

  test("exactly one writeClaims over a whole run", () => {
    const { effects } = run(idle, [
      [claim([a, b], [a]), 1000],
      ...ticks(1120, 1700, 2700, 3700, 4700, 5000),
    ]);
    expect(writes(effects)).toHaveLength(1);
  });

  test("a rank-only claim has a 450 ms moment", () => {
    const g = step(idle, claim([a, b]), 0).next;
    const m = step(g, tick(700), 700).next; // camera 120 + site 580
    expect(m).toMatchObject({ step: "moment", t0: 700 });
    expect(step(m, tick(1149), 1149).next).toEqual(m);
    expect(step(m, tick(1150), 1150).next).toMatchObject({
      step: "hold",
      t0: 1150,
    });
  });

  test("a third id swaps, is not framed, and is written with the rest", () => {
    const r = step(idle, claim([a, b, c], [a]), 1000);
    assert(r.next.phase === "playing");
    expect(r.next.items).toEqual([
      { id: a, moment: "stage" },
      { id: b, moment: "rank" },
      { id: c, moment: "swap" },
    ]);
    expect(r.effects).toEqual([{ type: "camera", ids: [a], ms: 700 }]);
    const { effects } = run(r.next, ticks(9000));
    expect(writes(effects)).toEqual([{ type: "writeClaims", items: r.next.items }]);
  });

  test("skip at every step writes the claim once and ends", () => {
    for (const at of [1100, 1500, 2000, 3000, 4400]) {
      const { g, effects } = run(idle, [
        [claim([a, b], [a]), 1000],
        ...ticks(...[1120, 1700, 2700, 3700].filter((t) => t <= at)),
        [{ type: "skip" }, at],
        ...ticks(at + 5000),
      ]);
      expect(g).toEqual({ phase: "done", key: "growth@1000" });
      expect(writes(effects)).toEqual([
        {
          type: "writeClaims",
          items: [
            { id: a, moment: "stage" },
            { id: b, moment: "rank" },
          ],
        },
      ]);
    }
  });

  test("skip returns exactly one writeClaims and ticks after give nothing", () => {
    const g = step(idle, claim([a, b], [a]), 1000).next;
    const r = step(g, { type: "skip" }, 1100);
    expect(r.effects).toEqual([
      {
        type: "writeClaims",
        items: [
          { id: a, moment: "stage" },
          { id: b, moment: "rank" },
        ],
      },
    ]);
    expect(step(r.next, tick(9000), 9000).effects).toEqual([]);
  });

  test("unmounted mid-growth writes the claim once, again gives nothing", () => {
    const g = step(idle, claim([a, b], [a]), 1000).next;
    const r = step(g, { type: "unmounted" }, 1100);
    expect(r.next).toEqual({ phase: "done", key: "growth@1000" });
    expect(r.effects).toEqual([
      {
        type: "writeClaims",
        items: [
          { id: a, moment: "stage" },
          { id: b, moment: "rank" },
        ],
      },
    ]);
    expect(step(r.next, { type: "unmounted" }, 1200)).toEqual({
      next: r.next,
      effects: [],
    });
  });

  test("motionReduced mid-growth behaves like skip", () => {
    const g = step(idle, claim([a, b], [a]), 1000).next;
    expect(step(g, { type: "motionReduced" }, 1100)).toEqual(step(g, { type: "skip" }, 1100));
    expect(step(g, { type: "motionReduced" }, 1100).next.phase).toBe("done");
  });

  test("claimRequested while playing is ignored", () => {
    const g = step(idle, claim([a, b], [a]), 1000).next;
    const r = step(g, claim([c]), 1200);
    expect(r.next).toEqual(g);
    expect(r.effects).toEqual([]);
  });

  test("claimRequested with no ids keeps idle and emits nothing", () => {
    expect(step(idle, claim([]), 1000)).toEqual({ next: idle, effects: [] });
  });

  test("tick, skip and unmounted from idle change nothing", () => {
    for (const e of [tick(5), { type: "skip" }, { type: "unmounted" }] as const) {
      expect(step(idle, e, 5)).toEqual({ next: idle, effects: [] });
    }
  });

  test("the same events twice give identical effects", () => {
    const seq: [VillageEvent, number][] = [
      [claim([a, b, c], [a]), 1000],
      ...ticks(1120, 1700, 2700, 3700, 4700),
    ];
    expect(JSON.stringify(run(idle, seq).effects)).toBe(JSON.stringify(run(idle, seq).effects));
    expect(run(idle, seq).effects.length).toBeGreaterThan(0);
  });
});
