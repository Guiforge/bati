/** @jest-environment node */
// GAIT: a villager walks on eight painted poses. The pose is the ground covered, so the feet never skate.
import * as content from "@/content/village/generated/index.node";
import { STEP_DP, sheetOf, standsStill, WALK, walkCell } from "@/src/engine/behaviour/gait";
import type { WaveSegment } from "@/src/engine/behaviour/plan";

const seg = (o: Partial<WaveSegment>): WaveSegment => ({
  state: "walk",
  from: [0, 0],
  to: [4 * STEP_DP, 0],
  t0: 0,
  durationMs: 2000,
  rank: 0,
  rankFrom: 0,
  ...o,
});
const pose = (cell: number) => (cell - WALK.front) % WALK.poses;
const cells = (s: WaveSegment, every = 5) => {
  const out: number[] = [];
  for (let t = s.t0; t < s.t0 + s.durationMs; t += every) out.push(walkCell(s, t));
  return out;
};
const PASSING = [2, 6];

describe("walkCell", () => {
  test("four steps play the eight poses twice, in order, none skipped", () => {
    const played = cells(seg({})).filter((c, i, all) => c !== all[i - 1]);
    expect(played.map(pose)).toEqual([2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2]);
  });

  test("a pose is a length of ground, whatever the pace: a quick walker plays the same poses in less time", () => {
    const [slow, quick] = [seg({ durationMs: 3000 }), seg({ durationMs: 1000 })];
    for (let u = 0; u < 1; u += 0.01)
      expect(walkCell(slow, u * 3000)).toBe(walkCell(quick, u * 1000));
  });

  test("a walk of any length starts and ends on a passing pose, so it stops on two feet", () => {
    for (let dp = 3; dp < 90; dp += 1.7) {
      const s = seg({ to: [dp, 0] });
      expect(PASSING).toContain(pose(walkCell(s, 0)));
      expect(PASSING).toContain(pose(walkCell(s, s.durationMs - 1e-6)));
    }
  });

  test("a leg's pieces play one walk: no pose jumps where the leg turns or changes rank", () => {
    const leg = { legT0: 500, legMs: 3000 };
    const [a, b] = [
      seg({ t0: 500, durationMs: 1100, to: [22, 0], ...leg }),
      seg({ t0: 1600, durationMs: 1900, from: [22, 0], to: [22, 38], ...leg }),
    ];
    expect(walkCell(b, 1600)).toBe(walkCell(a, 1600 - 1e-6));
    expect(PASSING).toContain(pose(walkCell(b, 3500 - 1e-6)));
  });

  test("the front down the screen or level, the back up it, the rest cell at a stop", () => {
    const up = cells(seg({ to: [20, -10] }));
    expect([Math.min(...up), Math.max(...up)]).toEqual([WALK.back, WALK.back + WALK.poses - 1]);
    for (const to of [
      [34, 17],
      [34, 0],
      [-34, 17],
    ] as const) {
      const down = cells(seg({ to: [...to] }));
      expect([Math.min(...down), Math.max(...down)]).toEqual([
        WALK.front,
        WALK.front + WALK.poses - 1,
      ]);
    }
    expect(walkCell(seg({ state: "act" }), 100)).toBe(WALK.rest);
    expect(walkCell(undefined, 100)).toBe(WALK.rest);
  });
});

test("a drawn walk stays on its one strip, a still one turns its back going away", () => {
  const [away, near, stop] = [seg({ to: [0, -9] }), seg({ to: [0, 9] }), seg({ state: "act" })];
  expect([away, near, stop].map((s) => sheetOf("trader", s, true))).toEqual([
    ".walk",
    ".walk",
    ".walk",
  ]);
  expect([away, near, stop].map((s) => sheetOf("trader", s, false))).toEqual([
    ".walkBack",
    ".walk",
    ".idle",
  ]);
  expect(sheetOf("animal", away, false)).toBe("");
});

test("only a trader with one act and no work stands still all wave", () => {
  const act = seg({ state: "act" });
  expect(standsStill([act])).toBe(true);
  expect(standsStill([{ ...act, work: true }])).toBe(false);
  expect(standsStill([seg({}), act])).toBe(false);
});

test("every villager walks on a strip of its own painting's height, its feet inside the cell", () => {
  type Sheet = {
    frames: number;
    frame: [number, number];
    anchor: [number, number];
    scale?: number;
  };
  const roles = content.actorSheetsConfig() as unknown as Record<string, Record<string, Sheet>>;
  for (const [role, sheets] of Object.entries(roles)) {
    const { walk, walkBack } = sheets;
    expect([role, walk?.frames, walkBack]).toEqual([role, WALK.frames, walk]);
    // 8 px per map dp: 12 for a figure's painting, over the strip's scale
    expect(walk?.scale).toBe(1.5);
    expect(walk?.anchor[1]).toBeLessThan(walk?.frame[1] ?? 0);
  }
});
