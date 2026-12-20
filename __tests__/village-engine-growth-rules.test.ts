/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import type { BuildingId } from "@/src/engine/scene/types";
import type { VillageEvent } from "@/src/village/events";
import {
  captionMs,
  type Growth,
  type GrowthContext,
  type GrowthEffect,
  step,
} from "@/src/village/growth";

const a = "barn" as BuildingId;
const b = "armory" as BuildingId;
const c = "campfire" as BuildingId;

const claim = (
  ids: BuildingId[],
  stages: BuildingId[] = [],
  via: "map" | "sheet" | "list" = "map",
): VillageEvent => ({ type: "claimRequested", ids, via, stages });
const tick = (now: number): VillageEvent => ({ type: "tick", now });
const idle: Growth = { phase: "idle" };
const T = 1000;

function run(g: Growth, events: [VillageEvent, number][], ctx?: GrowthContext) {
  const effects: GrowthEffect[] = [];
  let cur = g;
  for (const [e, now] of events) {
    const r = step(cur, e, now, ctx);
    cur = r.next;
    effects.push(...r.effects);
  }
  return { g: cur, effects };
}
const of = (fx: GrowthEffect[], type: GrowthEffect["type"]) => fx.filter((x) => x.type === type);
const announces = (fx: GrowthEffect[]) => of(fx, "announce");
const writes = (fx: GrowthEffect[]) => of(fx, "writeClaims");
const done: Growth = { phase: "done", key: `growth@${T}` };

describe("village growth rules", () => {
  test("a screen reader gets one announce and one write, no moment", () => {
    const r = step(idle, claim([a, b], [a], "list"), T, {
      screenReader: true,
      reducedMotion: false,
    });
    expect(r.next).toEqual(done);
    expect(r.effects.map((x) => x.type).sort()).toEqual(["announce", "writeClaims"]);
    expect(announces(r.effects)).toEqual([
      { type: "announce", copyKey: "village.evolve_done_all", ids: [a, b] },
    ]);
    expect(writes(r.effects)).toEqual([
      {
        type: "writeClaims",
        items: [
          { id: a, moment: "stage" },
          { id: b, moment: "rank" },
        ],
      },
    ]);
  });

  test("each no-moment cause alone announces once and writes once", () => {
    const causes: GrowthContext[] = [
      { reducedMotion: true },
      { screenReader: true },
      { fige: true },
      { e2e: true },
      { moment: false },
    ];
    for (const ctx of causes) {
      const one = step(idle, claim([a]), T, ctx);
      expect(one.next).toEqual(done);
      expect(one.effects.map((x) => x.type).sort()).toEqual(["announce", "writeClaims"]);
      expect(announces(one.effects)).toEqual([
        { type: "announce", copyKey: "village.evolve_done", ids: [a] },
      ]);
      const many = step(idle, claim([a, b]), T, ctx);
      expect(many.next).toEqual(done);
      expect(many.effects.map((x) => x.type).sort()).toEqual(["announce", "writeClaims"]);
      expect(announces(many.effects)).toEqual([
        { type: "announce", copyKey: "village.evolve_done_all", ids: [a, b] },
      ]);
    }
  });

  test("a claim of 3 plays 2, and announces the swapped one at the end with the write", () => {
    const start = step(idle, claim([a, b, c], [a]), T).next;
    const pulse = run(start, [[tick(T + 2700), T + 2700]]);
    expect(pulse.g).toMatchObject({ step: "pulse" });
    expect(announces(pulse.effects)).toEqual([]);
    const end = run(pulse.g, [[tick(T + 3700), T + 3700]]);
    expect(end.g).toEqual(done);
    expect(announces(end.effects)).toEqual([
      { type: "announce", copyKey: "village.evolve_done", ids: [c] },
    ]);
    expect(writes(end.effects)).toHaveLength(1);
    const skipped = run(start, [[{ type: "skip" }, T + 100]]);
    expect(announces(skipped.effects)).toEqual([
      { type: "announce", copyKey: "village.evolve_done", ids: [c] },
    ]);
    expect(writes(skipped.effects)).toHaveLength(1);
    const unmounted = run(start, [[{ type: "unmounted" }, T + 100]]);
    expect(announces(unmounted.effects)).toEqual(announces(skipped.effects));
    expect(writes(unmounted.effects)).toHaveLength(1);
  });

  test("motionReduced and screenReaderChanged on end a growth and announce everything", () => {
    const start = step(idle, claim([a, b], [a]), T).next;
    for (const e of [
      { type: "motionReduced" },
      { type: "screenReaderChanged", on: true },
    ] as const) {
      // the runtime steps with the context that already holds the new setting
      const r = step(start, e, T + 100, { reducedMotion: e.type === "motionReduced" });
      expect(r.next).toEqual(done);
      expect(announces(r.effects)).toEqual([
        { type: "announce", copyKey: "village.evolve_done_all", ids: [a, b] },
      ]);
      expect(writes(r.effects)).toHaveLength(1);
    }
  });

  test("a mode change after the moment showed does not announce the played ones", () => {
    const hold = run(step(idle, claim([a, b], [a]), T).next, [[tick(T + 1700), T + 1700]]).g;
    expect(hold).toMatchObject({ step: "hold" });
    const beforeHold = step(step(idle, claim([a, b], [a]), T).next, tick(T + 50), T + 50, {
      reducedMotion: true,
    });
    expect(announces(beforeHold.effects)).toEqual([
      { type: "announce", copyKey: "village.evolve_done_all", ids: [a, b] },
    ]);
    const r = step(hold, { type: "motionReduced" }, T + 1800, { reducedMotion: true });
    expect(r.next).toEqual(done);
    expect(announces(r.effects)).toEqual([]);
    expect(writes(r.effects)).toHaveLength(1);
  });

  test("a tick whose context has a no-moment cause ends the growth", () => {
    const start = step(idle, claim([a, b], [a]), T).next;
    const r = step(start, tick(T + 50), T + 50, { screenReader: true });
    expect(r.next).toEqual(done);
    expect(announces(r.effects)).toEqual([
      { type: "announce", copyKey: "village.evolve_done_all", ids: [a, b] },
    ]);
    expect(writes(r.effects)).toHaveLength(1);
  });

  test("captionMs is 70 ms a character, 1500 ms at least, scaled by the font", () => {
    expect([10, 30, 60].map((n) => captionMs(n, 1))).toEqual([1500, 2100, 4200]);
    expect([10, 30, 60].map((n) => captionMs(n, 1.3))).toEqual([1950, 2730, 5460]);
    expect(captionMs(60, 0.8)).toBe(4200);
  });

  test("a stage rise captions its first building at the start of the hold, and holds that long", () => {
    const ctx: GrowthContext = {
      visualStages: new Map([[a, "solid" as const]]),
      captions: new Map([["village.iso.legende.barn.solid", 30]]),
    };
    const start = step(idle, claim([a, b], [a]), T, ctx).next;
    const r = step(start, tick(T + 700), T + 700, ctx); // to the moment, then
    const h = step(r.next, tick(T + 1700), T + 1700, ctx);
    expect(h.next).toMatchObject({ step: "hold" });
    expect(h.effects).toContainEqual({
      type: "caption",
      copyKey: "village.iso.legende.barn.solid",
      ms: 2100,
    });
    expect(step(h.next, tick(T + 3799), T + 3799, ctx).next).toEqual(h.next);
    expect(step(h.next, tick(T + 3800), T + 3800, ctx).next).toMatchObject({ step: "pulse" });
  });

  test("no caption without its key, or for a rank-only first building", () => {
    const seq: [VillageEvent, number][] = [[tick(T + 1700), T + 1700]];
    const mythic: GrowthContext = {
      visualStages: new Map([[a, "mythic" as const]]),
      captions: new Map([["village.iso.legende.barn.grand", 30]]),
    };
    const m = run(step(idle, claim([a], [a]), T, mythic).next, seq, mythic);
    expect(of(m.effects, "caption")).toEqual([]);
    const noKey: GrowthContext = {
      visualStages: new Map([[a, "legendary" as const]]),
      captions: new Map([["village.iso.legende.barn.grand", 30]]),
    };
    const s1 = run(step(idle, claim([a], [a]), T, noKey).next, seq, noKey);
    expect(of(s1.effects, "caption")).toEqual([]);
    expect(s1.g).toMatchObject({ step: "hold" });
    const rank: GrowthContext = {
      visualStages: new Map([[a, "solid" as const]]),
      captions: new Map([["village.iso.legende.barn.solid", 30]]),
    };
    const s2 = run(step(idle, claim([a, b], [b]), T, rank).next, seq, rank);
    expect(of(s2.effects, "caption")).toEqual([]);
    // no caption: the hold keeps its 1000 ms
    expect(step(s1.g, tick(T + 2699), T + 2699, noKey).next).toEqual(s1.g);
    expect(step(s1.g, tick(T + 2700), T + 2700, noKey).next).toMatchObject({ step: "pulse" });
  });

  test("haptics need hapticsEnabled and cues need soundEnabled, steps still advance", () => {
    const start = step(idle, claim([a, b], [a]), T).next;
    const quiet: GrowthContext = { hapticsEnabled: false, soundEnabled: false };
    const r = step(start, tick(T + 1700), T + 1700, quiet);
    expect(r.next).toMatchObject({ step: "hold" });
    expect(r.effects).toEqual([]);
    const noHaptic = step(start, tick(T + 700), T + 700, { hapticsEnabled: false });
    expect(noHaptic.effects).toEqual([
      { type: "cue", name: "site" },
      { type: "cue", name: "moment" },
    ]);
    const noSound = step(start, tick(T + 700), T + 700, { soundEnabled: false });
    expect(noSound.effects).toEqual([{ type: "haptic" }]);
    expect(noSound.next).toMatchObject({ step: "moment" });
  });

  describe("priming", () => {
    const sess = (key: string, prime?: GrowthContext["prime"]) =>
      step(idle, { type: "sessionCompleted", key }, T, prime ? { prime } : undefined);

    test("primes only the grown, built, unclaimed buildings at their pre-session level", () => {
      const r = sess("s1", {
        buildings: [
          { id: a, level: 3 },
          { id: b, level: 2 },
          { id: c, level: 0 },
        ],
        grown: [
          { id: a, oldLevel: 2 },
          { id: c, oldLevel: 0 },
        ],
        claimed: { [b]: 2 },
      });
      expect(r.effects).toEqual([{ type: "prime", key: "s1", items: [{ id: a, level: 2 }] }]);
      expect(r.next).toEqual(idle);
    });

    test("a building the session built from 0 is not primed, the key empty or not", () => {
      for (const claimed of [{ [b]: 2 }, {}]) {
        const r = sess("s1", {
          buildings: [{ id: c, level: 1 }],
          grown: [{ id: c, oldLevel: 0 }],
          claimed,
        });
        expect(r.effects).toEqual([]);
      }
    });

    test("an unclaimed building is not primed when the claim key knows another", () => {
      const r = sess("s1", {
        buildings: [
          { id: a, level: 3 },
          { id: b, level: 2 },
        ],
        grown: [{ id: a, oldLevel: 1 }],
        claimed: { [c]: 1 },
      });
      expect(r.effects).toEqual([{ type: "prime", key: "s1", items: [{ id: a, level: 1 }] }]);
    });

    test("an empty claim key primes every built building at its level", () => {
      const r = sess("", {
        buildings: [
          { id: a, level: 3 },
          { id: b, level: 2 },
          { id: c, level: 0 },
        ],
        grown: [{ id: a, oldLevel: 2 }],
        claimed: {},
      });
      expect(r.effects).toEqual([
        {
          type: "prime",
          key: "",
          items: [
            { id: a, level: 2 },
            { id: b, level: 2 },
          ],
        },
      ]);
      expect(r.next).toEqual(idle);
    });

    test("nothing to prime gives no effect, and no context gives none either", () => {
      const nothing = sess("s1", {
        buildings: [{ id: a, level: 3 }],
        grown: [{ id: a, oldLevel: 2 }],
        claimed: { [a]: 2 },
      });
      expect(nothing).toEqual({ next: idle, effects: [] });
      expect(
        sess("s1", { buildings: [{ id: a, level: 3 }], grown: [], claimed: {} }).effects,
      ).toEqual([{ type: "prime", key: "s1", items: [{ id: a, level: 3 }] }]);
      expect(sess("s1")).toEqual({ next: idle, effects: [] });
    });

    test("a growth in progress ignores sessionCompleted", () => {
      const g = step(idle, claim([a, b], [a]), T).next;
      const r = step(g, { type: "sessionCompleted", key: "s1" }, T + 10, {
        prime: { buildings: [{ id: a, level: 3 }], grown: [{ id: a, oldLevel: 2 }], claimed: {} },
      });
      expect(r).toEqual({ next: g, effects: [] });
      const after = step(done, { type: "sessionCompleted", key: "s1" }, T + 9000, {
        prime: { buildings: [{ id: a, level: 3 }], grown: [{ id: a, oldLevel: 2 }], claimed: {} },
      });
      expect(after.effects).toEqual([{ type: "prime", key: "s1", items: [{ id: a, level: 2 }] }]);
    });
  });
});

// PR1 item 4: the second priming (`prime`, `sessionCompleted`) is called from nowhere in components, app, src, tools or
// scripts; saveSession's claims are the one door now and `amorce` stays as the net. Its describe("priming") goes with it.
test.failing("the dead priming is gone: no `prime` effect, no `sessionCompleted` event", () => {
  for (const file of ["src/village/growth.ts", "src/village/events.ts"]) {
    expect(readFileSync(file, "utf8")).not.toMatch(/\bprime\b|sessionCompleted/);
  }
});
