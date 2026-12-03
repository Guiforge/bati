/** @jest-environment node */

import * as content from "@/content/village/generated/index.node";
import { planTrades, tradesShown } from "@/src/engine/behaviour/trade";
import type { BuildingId } from "@/src/engine/scene/types";
import { sceneOf } from "@/tools/engine/scene-cmd";

const scene = sceneOf({
  n: 12,
  light: "night",
  quality: "rich",
  day: 1,
  band: null,
} as never);
const standing = Object.keys(content.mapAt(12).layout.steps) as BuildingId[];
const input = (day: number, veil?: typeof scene.veil) => ({
  villageLevel: 12,
  standing,
  start: {},
  day,
  wave: 0,
  quality: "rich" as const,
  favoured: null,
  inhabitants: [],
  animals: [],
  ...(veil && { veil }),
});

// the campfire's cells behind its bowl (12,10) and (11,11) read as a villager standing under the fire
test("no trader is placed on a cell a painting covers while an open one remains", () => {
  const veil = scene.veil;
  expect(veil).toBeDefined();
  const roles = tradesShown(content, standing);
  expect(roles).toContain("minstrel");
  const behindFire = (c: readonly [number, number]) =>
    (c[0] === 12 && c[1] === 10) || (c[0] === 11 && c[1] === 11);
  const bad = (withVeil: boolean) => {
    let n = 0;
    for (let day = 1; day <= 40; day++) {
      const w = planTrades(content, input(day, withVeil ? veil : undefined));
      for (const c of Object.values(w.ends)) if (behindFire(c)) n++;
    }
    return n;
  };
  // 6ed44e655: those two cells are the heart's back, nobody's goal with or without the veil (roads/costs.ts hearthBack),
  // so the veil-less run no longer places anybody there either; the veil's own rule is the seating suite's
  // (engine-trade-veil-seating)
  expect(bad(false)).toBe(0);
  expect(bad(true)).toBe(0);
});
