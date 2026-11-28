/** @jest-environment node */

import assert from "node:assert/strict";
import * as content from "@/content/village/generated/index.node";
import {
  EASE_MS,
  GESTURE_MS,
  type Gesture,
  gestureOf,
  gestureTransform,
  REST,
  STEP_BOB,
  STEP_LEAN,
} from "@/src/engine/behaviour/gestures";
import type { TradeSegment } from "@/src/engine/behaviour/trade";
import { rngFromKey } from "@/src/engine/core/rng";

const all = Object.keys(GESTURE_MS) as Gesture[];
const actors = content.actorsConfig() as unknown as Record<
  string,
  { system?: string; gesture?: string }
>;

const segment = (rng: () => number, over: Partial<TradeSegment> = {}): TradeSegment => ({
  state: "act",
  from: [0, 0],
  to: [0, 0],
  t0: Math.floor(rng() * 50000),
  durationMs: 10000,
  work: true,
  ...over,
});
const pickG = (rng: () => number): Gesture => all[Math.floor(rng() * all.length)] as Gesture;

describe("engine gestures", () => {
  test("is deterministic and rounded to 1e-3", () => {
    const rng = rngFromKey("gestures-deterministic");
    for (let i = 0; i < 500; i++) {
      const g = pickG(rng);
      const seg = segment(rng, {
        state: rng() < 0.3 ? "walk" : "act",
        durationMs: 500 + Math.floor(rng() * 12000),
      });
      const t = seg.t0 + Math.floor(rng() * (seg.durationMs + 400)) - 200 + rng();
      const a = gestureTransform(g, seg, t);
      expect(gestureTransform(g, seg, t)).toEqual(a);
      for (const v of Object.values(a)) expect(Math.round(v * 1000) / 1000).toBe(v);
    }
  });

  test("repeats itself every gesture duration away from the envelope", () => {
    const rng = rngFromKey("gestures-periodic");
    for (const g of all) {
      const seg = segment(rng);
      const lo = seg.t0 + EASE_MS;
      const hi = seg.t0 + seg.durationMs - EASE_MS - GESTURE_MS[g];
      for (let i = 0; i < 100; i++) {
        const t = lo + rng() * (hi - lo);
        expect(gestureTransform(g, seg, t + GESTURE_MS[g])).toEqual(gestureTransform(g, seg, t));
      }
    }
  });

  // G8L-19c: a walk steps (a bob and a lean onto each foot, left then right), it never swings a tool
  test("a walking segment steps and swings no tool", () => {
    const rng = rngFromKey("gestures-walk");
    let left = 0;
    let right = 0;
    for (let i = 0; i < 300; i++) {
      const seg = segment(rng, { state: "walk" });
      const r = gestureTransform(pickG(rng), seg, seg.t0 + rng() * seg.durationMs);
      expect(Math.abs(r.rotate)).toBeLessThanOrEqual(STEP_LEAN);
      expect(r.translateY).toBeGreaterThanOrEqual(-STEP_BOB);
      expect(r.translateY).toBeLessThanOrEqual(0);
      expect(r.scale).toBe(1);
      if (r.rotate < -1) left++;
      if (r.rotate > 1) right++;
    }
    expect(left).toBeGreaterThan(50);
    expect(right).toBeGreaterThan(50);
  });

  test("rests outside the segment, without work, and at both ends", () => {
    const rng = rngFromKey("gestures-rest");
    for (const g of all) {
      const seg = segment(rng);
      const end = seg.t0 + seg.durationMs;
      for (const t of [seg.t0 - 1, seg.t0 - 5000, end + 1, end + 5000, seg.t0, end]) {
        expect(gestureTransform(g, seg, t)).toEqual(REST);
      }
      const idle: TradeSegment = { ...seg };
      delete idle.work;
      for (let i = 0; i < 50; i++) {
        expect(gestureTransform(g, idle, seg.t0 + rng() * seg.durationMs)).toEqual(REST);
      }
    }
  });

  test("every gesture moves somewhere inside a work segment", () => {
    const seg = segment(rngFromKey("gestures-moves"));
    for (const g of all) {
      let moved = false;
      for (let t = seg.t0; t <= seg.t0 + seg.durationMs; t += 10) {
        if (JSON.stringify(gestureTransform(g, seg, t)) !== JSON.stringify(REST)) moved = true;
      }
      expect(moved).toBe(true);
    }
  });

  test("every trade actor resolves to a known gesture and an unknown one throws", () => {
    const ids = Object.keys(actors).filter((id) => actors[id]?.system === "trade");
    assert(ids.length > 0);
    for (const id of ids) {
      expect(Object.keys(GESTURE_MS)).toContain(gestureOf(content, id));
      expect(gestureOf(content, id)).toBe(actors[id]?.gesture);
    }
    expect(new Set(ids.map((id) => gestureOf(content, id))).size).toBeGreaterThan(1);
    const missing = `${ids.join("+")}-not-an-actor`;
    expect(() => gestureOf(content, missing)).toThrow();
  });

  test("moves smoothly, with no jump between two frames", () => {
    const rng = rngFromKey("gestures-smooth");
    for (const g of all) {
      for (const seg of [segment(rng), segment(rng, { state: "walk", durationMs: 3137 })]) {
        let prev = gestureTransform(g, seg, seg.t0);
        const ds = [];
        for (let d = 16; d < seg.durationMs; d += 16) ds.push(d);
        ds.push(seg.durationMs);
        for (const d of ds) {
          const cur = gestureTransform(g, seg, seg.t0 + d);
          expect(Math.abs(cur.rotate - prev.rotate)).toBeLessThanOrEqual(3);
          expect(Math.abs(cur.translateY - prev.translateY)).toBeLessThanOrEqual(1.5);
          expect(Math.abs(cur.scale - prev.scale)).toBeLessThanOrEqual(0.05);
          prev = cur;
        }
        expect(prev).toEqual(REST);
      }
    }
  });
});
