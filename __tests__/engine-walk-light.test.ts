/**
 * @jest-environment node
 */
import * as node from "@/content/village/generated/index.node";
import { decodeArt, renderInstalled } from "@/tools/engine/png";

// The eight poses of a walk come from two paintings laid alternately. 3.7.0 shipped them up to 15 % apart in light, so
// every villager flickered at each step.
const FRONT = 1;
const BACK = 9;
const POSES = 8;
// the cut at the hips is a fixed row, which alone moves the mean by up to 2.3 %; the flicker began at 4.6 %
const APART = 1.03;

type Sheet = { key: string; w: number; h: number };
const walks = Object.values(
  node.actorSheetsConfig() as unknown as Record<
    string,
    Partial<Record<string, { frames: number; day: Sheet }>>
  >,
).flatMap((s) => (s.walk && s.walk.frames === BACK + POSES ? [s.walk.day] : []));
const keys = new Set(walks.map((w) => w.key));
const withRender = renderInstalled() ? test : test.skip;
const art = renderInstalled() ? decodeArt(keys) : new Map<string, never>();

/** The mean light of the painted pixels of one cell, above the hips: the legs move, the body does not. */
function light(key: string, cell: number): number {
  const r = art.get(key);
  if (!r) throw new Error(`${key} is not decoded`);
  const w = r.w / (BACK + POSES);
  let [sum, n] = [0, 0];
  for (let y = 0; y < r.h * 0.6; y++)
    for (let x = cell * w; x < (cell + 1) * w; x++) {
      const i = (y * r.w + x) * 4;
      if ((r.data[i + 3] ?? 0) <= 200) continue;
      sum += 0.299 * (r.data[i] ?? 0) + 0.587 * (r.data[i + 1] ?? 0) + 0.114 * (r.data[i + 2] ?? 0);
      n++;
    }
  return sum / n;
}

test("the seven drawn walks are read", () => {
  expect(keys.size).toBe(7);
});

withRender.each([...keys])("%s keeps one light over the eight poses of each view", (key) => {
  for (const view of [FRONT, BACK]) {
    const poses = Array.from({ length: POSES }, (_, i) => light(key, view + i));
    expect(Math.max(...poses) / Math.min(...poses)).toBeLessThan(APART);
  }
});
