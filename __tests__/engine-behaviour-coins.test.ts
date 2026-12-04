/** @jest-environment node */
import assert from "node:assert/strict";
// The rank coins and the figures under them: overlay coinDrawn gives a coin's drawn box, placements coinCells the cells
// whose figure it covers, veilCoins marks them VEIL_COIN in scene.veil, and trade keeps every stop off them.

import * as content from "@/content/village/generated/index.node";
import { coinCells, veilCoins } from "@/src/engine/behaviour/placements";
import { planTrades, VEIL_COIN } from "@/src/engine/behaviour/trade";
import { cellKey, makeGrid } from "@/src/engine/core/grid";
import { project } from "@/src/engine/core/projection";
import { coinDrawn } from "@/src/engine/scene/overlay";
import type { BuildingId, Entity } from "@/src/engine/scene/types";
import { sceneOf } from "@/tools/engine/scene-cmd";

const coin = (mark?: Entity["traits"]["mark"]) =>
  ({ pose: { x: 100, y: 200, w: 30, h: 30 }, traits: mark ? { mark } : {} }) as unknown as Entity;

describe("coinDrawn", () => {
  test("a plain coin is its square pose", () => {
    expect(coinDrawn(coin())).toEqual({ x: 100, y: 200, w: 30, h: 30 });
  });

  test("the top rank's laurel is a centred box of its own width, the ticks of a short ladder reach below the disc", () => {
    const top = coinDrawn(coin({ rank: 5, stage: "mythic", top: true }));
    expect(top.x + top.w / 2).toBeCloseTo(115);
    expect(top.y + top.h / 2).toBeCloseTo(215);
    const ticks = coinDrawn(coin({ rank: 2, stage: "solid", of: 5 }));
    expect(ticks).toMatchObject({ x: 100, y: 200, w: 30 });
    expect(ticks.h).toBeGreaterThanOrEqual(30);
  });
});

describe("coinCells", () => {
  const over = { origin: [0, 0] as const, size: [6, 6] as const };
  const feet = (gx: number, gy: number) => project([gx + 0.5, gy + 0.5]);

  test("no coin, no cell", () => {
    expect(coinCells([], over)).toEqual(new Set());
  });

  test("a zero figure is its feet point: only the cell whose feet lie in the box", () => {
    const [fx, fy] = feet(2, 3);
    expect(coinCells([{ x: fx - 1, y: fy - 1, w: 2, h: 2 }], over)).toEqual(new Set(["2,3"]));
  });

  test("a figure's box adds the cells whose head, not feet, meets the coin", () => {
    const [fx, fy] = feet(2, 3);
    const box = { x: fx - 1, y: fy - 1, w: 2, h: 2 };
    const tall = coinCells([box], over, { w: 4, h: 200 });
    expect(tall.has("2,3")).toBe(true);
    // the cells drawn lower on screen than the coin reach up into it with their head
    expect(tall.size).toBeGreaterThan(1);
    for (const k of tall) {
      const [gx = 0, gy = 0] = k.split(",").map(Number);
      expect(feet(gx, gy)[1]).toBeGreaterThanOrEqual(fy - 1);
    }
  });
});

describe("veilCoins", () => {
  test("marks VEIL_COIN over 0 and 2, keeps a hidden figure's 1 and 3, and leaves cells off the coins", () => {
    const veil = makeGrid(Uint8Array, [0, 0], [5, 1]);
    veil.data.set([0, 1, 2, 3, 0]);
    veilCoins(veil, new Set(["0,0", "1,0", "2,0", "3,0"]));
    expect([...veil.data]).toEqual([VEIL_COIN, 1, VEIL_COIN, 3, 0]);
  });
});

describe("on the shipped village", () => {
  const scene = sceneOf({ n: 12, light: "day", quality: "rich", day: 1, band: null } as never);
  const veil = scene.veil;
  const standing = Object.keys(content.mapAt(12).layout.steps) as BuildingId[];

  test("level 12 draws coins over some cells, and no trader ends a leg on one over 40 days", () => {
    assert(veil);
    const under = new Set<string>();
    for (let y = 0; y < veil.size[1]; y++)
      for (let x = 0; x < veil.size[0]; x++)
        if (veil.data[y * veil.size[0] + x] === VEIL_COIN)
          under.add(cellKey([veil.origin[0] + x, veil.origin[1] + y]));
    expect(under.size).toBeGreaterThan(0);
    const ends: string[] = [];
    for (let day = 1; day <= 40; day++) {
      const w = planTrades(content, {
        villageLevel: 12,
        standing,
        start: {},
        day,
        wave: 0,
        quality: "rich",
        favoured: null,
        inhabitants: [],
        animals: [],
        veil,
      });
      ends.push(...Object.values(w.ends).map(cellKey));
    }
    expect(ends.length).toBeGreaterThan(0);
    expect(ends.filter((k) => under.has(k))).toEqual([]);
  });
});
