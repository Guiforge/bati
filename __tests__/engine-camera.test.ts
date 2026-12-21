/**
 * @jest-environment node
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildingOf } from "@/content/village/generated/buildings";
import { mapMeta } from "@/content/village/generated/config";
import { groundAt } from "@/content/village/generated/ground";
import * as content from "@/content/village/generated/index.node";
import { mapAt } from "@/content/village/generated/map";
import { maskOf } from "@/content/village/generated/masks";
import {
  type Area,
  type Camera,
  type CameraLimits,
  cameraLimits,
  clampAxis,
  clampCamera,
  clampZoom,
  coverOf,
  DROP_MAX,
  decayOffset,
  type FrameZoom,
  fitZoom,
  focusOn,
  frameScene,
  holdView,
  OPENING_FLOOR,
  openingBox,
  openingCover,
  pinchCentre,
  reframeTarget,
  slantedBandLength,
  zoomBy,
  zoomLevelOf,
} from "@/src/engine/core/camera";
import type { Rect } from "@/src/engine/core/projection";
import { rngFromKey } from "@/src/engine/core/rng";
import type { Entity, Scene } from "@/src/engine/scene/types";
import { innerWorld } from "@/src/engine/scene/world";
import { APP_BAND, PHONE_AREA } from "@/tools/engine/png/resolve";
import { sceneOf } from "@/tools/engine/scene-cmd";

const layout = JSON.parse(
  fs.readFileSync(path.join(__dirname, "../content/village/map/layout.json"), "utf8"),
) as { zoom: FrameZoom };
const zoom = layout.zoom;
const MARGIN = 0.95;
const framing = { ...zoom, frameMargin: MARGIN };
const steps = zoom.steps;
const h = zoom.hysteresis;
const last = steps.length - 1;
const top = steps[last] ?? 0;

const island: Rect = { x: 100, y: 50, w: 600, h: 400 };
const area: Area = { w: 400, h: 800 };
const frame: Camera = { zoom: 0.5, x: 400, y: 250 };
const floor = 0.3;
// A box for the scalar clamps below (a quarter of the island's w and h cut off on each side).
const playable: Rect = { x: 250, y: 150, w: 300, h: 200 };
const limits: CameraLimits = { island: playable, area, zmin: floor, zmax: top };

describe("engine camera limits", () => {
  test("the limits keep the whole island box, the floor and the last step", () => {
    expect(cameraLimits(island, area, steps, floor, frame.zoom)).toEqual({
      island,
      area,
      zmin: floor,
      zmax: top,
    });
  });

  test("a framing below the floor stays reachable", () => {
    expect(cameraLimits(island, area, steps, floor, 0.2).zmin).toBe(0.2);
  });
});

describe("engine camera scalars", () => {
  test("clampZoom holds a zoom inside its bounds", () => {
    expect(clampZoom(1, 0.3, 2.5)).toBe(1);
    expect(clampZoom(0.1, 0.3, 2.5)).toBe(0.3);
    expect(clampZoom(9, 0.3, 2.5)).toBe(2.5);
  });

  test("clampAxis keeps half the view on a big island", () => {
    // span 300 from 250, view 400: m = 200, centre in [250, 550]
    expect(clampAxis(400, 250, 300, 400)).toBe(400);
    expect(clampAxis(-5000, 250, 300, 400)).toBe(250);
    expect(clampAxis(5000, 250, 300, 400)).toBe(550);
  });

  test("clampAxis keeps a small island whole when the view is wider", () => {
    // span 300, view 1000: m = 300, centre in [250 + 300 - 500, 550 - 300 + 500] = [50, 750]
    expect(clampAxis(0, 250, 300, 1000)).toBe(50);
    expect(clampAxis(9999, 250, 300, 1000)).toBe(750);
    expect(clampAxis(400, 250, 300, 1000)).toBe(400);
  });

  test("pinchCentre keeps the map point under the focal", () => {
    expect(pinchCentre(400, 50, 1, 1.5)).toBeCloseTo(400 + 50 - 50 / 1.5, 9);
    expect(pinchCentre(400, 0, 1, 1.5)).toBe(400);
    expect(pinchCentre(400, -50, 2, 2)).toBe(400);
  });
});

describe("engine camera clamp", () => {
  test("a camera already inside is returned with the same values", () => {
    const cam = { zoom: 1, x: 300, y: 200 };
    expect(clampCamera(cam, limits)).toEqual(cam);
  });

  test("a far centre is pulled to the exact edge of each axis", () => {
    // zoom 1: view 400 x 800 on the middle half, so x in [250, 550] and y in [-50, 550]
    expect(clampCamera({ zoom: 1, x: 5000, y: -5000 }, limits)).toEqual({
      zoom: 1,
      x: 550,
      y: -50,
    });
    expect(clampCamera({ zoom: 1, x: -5000, y: 5000 }, limits)).toEqual({
      zoom: 1,
      x: 250,
      y: 550,
    });
  });

  test("the zoom is held at both ends, the centre then judged at the held zoom", () => {
    expect(clampCamera({ zoom: 100, x: 400, y: 250 }, limits)).toEqual({
      zoom: top,
      x: 400,
      y: 250,
    });
    expect(clampCamera({ zoom: 0.01, x: 400, y: 250 }, limits)).toEqual({
      zoom: floor,
      x: 400,
      y: 250,
    });
  });

  describe("seeded property", () => {
    const N = 100;
    const build = () => {
      const rnd = rngFromKey("camera-clamp");
      return Array.from({ length: 500 }, () => {
        const box = {
          x: rnd() * 1000 - 500,
          y: rnd() * 1000 - 500,
          w: 50 + rnd() * 2000,
          h: 50 + rnd() * 2000,
        };
        const a = { w: 100 + rnd() * 900, h: 100 + rnd() * 1500 };
        const l = cameraLimits(box, a, steps, floor, 0.4);
        const z = l.zmin + rnd() * (l.zmax - l.zmin);
        const wild = { zoom: z, x: (rnd() - 0.5) * 20000, y: (rnd() - 0.5) * 20000 };
        return { box, a, l, z, wild, c: clampCamera(wild, l), r: [rnd(), rnd()] as const };
      });
    };
    const axes = (k: ReturnType<typeof build>[number], c: Camera) =>
      [
        [c.x, k.l.island.x, k.l.island.w, k.a.w / c.zoom],
        [c.y, k.l.island.y, k.l.island.h, k.a.h / c.zoom],
      ] as const;

    test("the view overlaps the playable span by min(half the view, the span) on each axis", () => {
      const cases = build();
      const short = cases.flatMap((k) =>
        axes(k, k.c).map(([pos, lo, span, view]) => {
          const overlap = Math.min(lo + span, pos + view / 2) - Math.max(lo, pos - view / 2);
          return Math.min(view / 2, span) - overlap;
        }),
      );
      expect(Math.max(...short)).toBeLessThanOrEqual(1e-9);
      expect(cases.every((k) => k.c.zoom === k.z)).toBe(true);
    });

    // 1f5b8fb8c (owner's phone): the centre may reach the island's whole box, not only its middle half, so a view at a
    // corner of the box can hold less than half the diamond; "half the diamond or a quarter of the view" is no longer a
    // rule. What holds is the overlap above, and holdView keeps the view on the painted rows (holdView tests).

    test("clamping twice is clamping once", () => {
      const cases = build();
      expect(cases.map((k) => clampCamera(k.c, k.l))).toEqual(cases.map((k) => k.c));
    });

    test("a camera already meeting the rule comes back unchanged", () => {
      const cases = build();
      const inside = cases.map((k) => {
        const [cx, cy] = axes(k, { ...k.wild, x: 0, y: 0 }).map(([, lo, span, view], n) => {
          const m = Math.min(view / 2, span);
          const from = lo + m - view / 2;
          return from + (lo + span - m + view / 2 - from) * (k.r[n] ?? 0);
        });
        return { zoom: k.z, x: cx ?? 0, y: cy ?? 0 };
      });
      expect(cases.map((k, i) => clampCamera(inside[i] ?? k.wild, k.l))).toEqual(inside);
    });
  });
});

describe("engine camera framing", () => {
  // The frame is the margin times the zoom that fits the box: the box fills 95% of the binding axis.
  // screen y of a map y under a camera, in the 400 x 800 area
  const screenY = (f: Camera, y: number) => area.h / 2 + (y - f.y) * f.zoom;

  test("a wide box is framed by its width at the margin, centred across, dropped by the cap", () => {
    const box = { x: 100, y: -50, w: 1000, h: 500 };
    const f = frameScene(box, area, framing);
    expect([f.zoom, f.x]).toEqual([MARGIN * 0.4, 600]);
    // 190 dp tall in 800: the foot would want 285 dp of drop, the cap allows 15 % of 800
    expect(screenY(f, 200)).toBeCloseTo(400 + DROP_MAX * 800, 9);
  });

  test("a tall box is framed by its height at the margin", () => {
    const box = { x: 0, y: 0, w: 200, h: 2000 };
    expect(frameScene(box, area, framing)).toEqual({ zoom: MARGIN * 0.4, x: 100, y: 1000 });
  });

  // G8L-09: never the last step. G8L-26: the third, no longer the second, so the starting camp can open near 1.4
  // (on the 1.75 decode tier); each level's openingSpan sets how close it really comes
  test("a tiny box is capped at the third step, margin or not", () => {
    const f = frameScene({ x: 0, y: 0, w: 10, h: 10 }, area, framing);
    expect([f.zoom, f.x]).toEqual([steps[2], 5]);
    expect(screenY(f, 5)).toBeCloseTo(400 + DROP_MAX * 800, 9);
  });

  test("a band fits the box in what it leaves and centres it there", () => {
    // 400 x 800 less 100 at the top and 300 at the foot: a 400 x 400 band, its middle at screen y 300
    const box = { x: 0, y: 0, w: 200, h: 400 };
    const band = { top: 100, bottom: 300 };
    const f = frameScene(box, area, framing, band);
    expect(f.zoom).toBeCloseTo(MARGIN * 1, 12);
    expect(f.x).toBe(100);
    expect(area.h / 2 + (box.y + box.h / 2 - f.y) * f.zoom).toBeCloseTo(300, 9);
  });

  // G8L-09b: the slack of a short box goes above it, so what is under the village is the band's foot, not filler
  test("a short box's foot sits at the band's foot, inset as the margin insets it", () => {
    const band = { top: 100, bottom: 300 };
    const box = { x: 0, y: 0, w: 400, h: 300 };
    const f = frameScene(box, area, framing, band);
    expect(f.zoom).toBeCloseTo(MARGIN, 12);
    // band 100..500, the margin's inset is 2.5 % of 400 = 10
    expect(screenY(f, box.y + box.h)).toBeCloseTo(490, 9);
  });

  test("a shorter box drops no more than the cap below the band's middle", () => {
    const band = { top: 100, bottom: 300 };
    const box = { x: 0, y: 0, w: 400, h: 100 };
    const f = frameScene(box, area, framing, band);
    expect(screenY(f, box.y + box.h / 2)).toBeCloseTo(300 + DROP_MAX * 400, 9);
  });

  test("an unmeasured area under a band frames at zoom 0 with no lift", () => {
    expect(
      frameScene({ x: 0, y: 0, w: 10, h: 20 }, { w: 0, h: 0 }, framing, { top: 72, bottom: 184 }),
    ).toEqual({ zoom: 0, x: 5, y: 10 });
  });

  test("a margin of 1 frames the box edge to edge", () => {
    const box = { x: 100, y: -50, w: 1000, h: 500 };
    const f = frameScene(box, area, { ...zoom, frameMargin: 1 });
    expect([f.zoom, f.x]).toEqual([0.4, 600]);
    expect(screenY(f, 200)).toBeCloseTo(400 + DROP_MAX * 800, 9);
  });

  // G8L-38 replaced G8L-34's "a village too big to open whole opens on its heart at the floor": the opening is the
  // closest zoom, from the cap down to OPENING_FLOOR, where no trophy is cut, the heart and the newest whole; the
  // built extent's middle is the target across and down (G8L-52). Only when no zoom is clean does it stop at the floor.
  describe("the opening rule", () => {
    // 400 x 800 less 100 at the top and 300 at the foot: a 400 x 400 band, screen y 100 to 500
    const band = { top: 100, bottom: 300 };
    const F = OPENING_FLOOR;
    const cap = steps[2] ?? 0;
    const heart = { x: 480, y: 900, w: 40, h: 40 };
    const big = { x: 0, y: 0, w: 1000, h: 2000, heart };
    const box = (x: number, y: number, w = 20, h = 20) => ({ x, y, w, h });
    // a trophy wider than the floor's screen (400 / F), over the heart's rows: cut at every zoom, whole or out nowhere
    const wide = (y: number) => box(100, y, 800, 40);
    /** The map y at the band's middle (screen y 300). */
    const middle = (f: Camera) => f.y + (300 - area.h / 2) / f.zoom;
    const side = (f: Camera) => 400 / f.zoom;
    /** Whole on the screen across and in the band down, at the opening inset. */
    const whole = (f: Camera, r: Rect) => {
      const [l, rt] = [area.w / 2 + (r.x - f.x) * f.zoom, area.w / 2 + (r.x + r.w - f.x) * f.zoom];
      const [t, b] = [screenY(f, r.y), screenY(f, r.y + r.h)];
      return l >= 0 && rt <= area.w && t >= 100 && b <= 500;
    };

    test("a village the band holds at the cap opens at the cap, its extent centred", () => {
      const small = { x: 400, y: 800, w: 200, h: 300, heart };
      const f = frameScene(small, area, framing, band);
      expect(f.zoom).toBe(cap);
      expect(f.x).toBe(500);
      expect(middle(f)).toBeCloseTo(950, 9);
    });

    test("a trophy no zoom shows whole opens at the floor, the extent's middle across and down", () => {
      const f = frameScene({ ...big, trophies: [wide(880)] }, area, framing, band);
      expect(f.zoom).toBe(F);
      expect(f.x).toBe(500);
      expect(middle(f)).toBeCloseTo(1000, 9);
      expect(whole(f, heart)).toBe(true);
    });

    test("down, the band stays on the box: no land above its top or below its foot", () => {
      const at = (y: number) =>
        frameScene(
          { ...big, heart: { ...heart, y }, trophies: [wide(y - 20)] },
          area,
          framing,
          band,
        );
      const top = at(30);
      expect(middle(top) - side(top) / 2).toBeGreaterThanOrEqual(-1e-9);
      const foot = at(1950);
      expect(middle(foot) + side(foot) / 2).toBeLessThanOrEqual(2000 + 1e-9);
    });

    test("a box shorter than the band at the floor is centred in it, the heart whole across", () => {
      const short = { x: 0, y: 0, w: 2000, h: 300, heart: box(480, 100, 40, 40) };
      const f = frameScene({ ...short, trophies: [wide(90)] }, area, framing, band);
      expect(f.zoom).toBe(F);
      expect(middle(f)).toBeCloseTo(150, 9);
      expect(whole(f, short.heart)).toBe(true);
    });

    test("trophies near the heart are whole at the cap, those far off are out and do not move the band", () => {
      const trophies = [box(490, 900), box(490, 950), box(400, 980), box(490, 1500)];
      const f = frameScene({ ...big, trophies }, area, framing, band);
      expect(f.zoom).toBe(cap);
      expect(trophies.slice(0, 3).every((t) => whole(f, t))).toBe(true);
      expect(whole(f, box(490, 1500))).toBe(false);
      // a trophy off the screen across does not count, so it does not move the band
      const away = [box(0, 1800)];
      expect(middle(frameScene({ ...big, trophies: away }, area, framing, band))).toBeCloseTo(
        1000,
        9,
      );
    });

    test("the heart and the newest are whole together, and shifted the least across", () => {
      const f = frameScene({ ...big, newest: [box(495, 1100)] }, area, framing, band);
      expect([heart, box(495, 1100)].every((r) => whole(f, r))).toBe(true);
      // a newest building past the screen's right edge: the least shift across that brings it in, one inset from the edge
      const right = box(790, 900, 40, 20);
      const r = frameScene({ ...big, newest: [right] }, area, framing, band);
      expect(whole(r, heart)).toBe(true);
      expect(area.w / 2 + (right.x + right.w - r.x) * r.zoom).toBeCloseTo(400 - 12, 9);
      // one that cannot fit across leaves the extent centred
      const out = frameScene({ ...big, newest: [box(0, 900, 1000, 20)] }, area, framing, band);
      expect(out.x).toBe(500);
    });
  });

  test("a double tap goes back to the frame, and does nothing while a growth plays", () => {
    const cam = { zoom: 2, x: 10, y: 20 };
    expect(reframeTarget(cam, frame, false)).toEqual(frame);
    expect(reframeTarget(cam, frame, true)).toEqual(cam);
  });
});

describe("engine camera focus", () => {
  test("focusing a pose inside the island centres it at the current zoom", () => {
    const pose = { x: 300, y: 200, w: 40, h: 20 };
    expect(focusOn({ zoom: 1, x: 0, y: 0 }, pose, limits)).toEqual({ zoom: 1, x: 320, y: 210 });
  });

  test("an explicit zoom replaces the current one", () => {
    const pose = { x: 300, y: 200, w: 40, h: 20 };
    expect(focusOn({ zoom: 1, x: 0, y: 0 }, pose, limits, 2)).toEqual({ zoom: 2, x: 320, y: 210 });
  });

  test("a pose past the island edge is clamped", () => {
    const pose = { x: 790, y: 0, w: 20, h: 20 };
    // x: the playable span 250..550 is wider than half the 400 dp view, so the centre stops at 550.
    expect(focusOn({ zoom: 1, x: 0, y: 0 }, pose, limits)).toEqual({ zoom: 1, x: 550, y: 10 });
  });
});

describe("engine camera pinch", () => {
  test("the map point under the focal stays under it", () => {
    const cam = { zoom: 1, x: 400, y: 250 };
    const f = [50, -30] as const;
    const next = zoomBy(cam, f, 1.5, limits);
    expect(next.zoom).toBeCloseTo(1.5, 9);
    expect(next.x + f[0] / next.zoom).toBeCloseTo(cam.x + f[0] / cam.zoom, 9);
    expect(next.y + f[1] / next.zoom).toBeCloseTo(cam.y + f[1] / cam.zoom, 9);
  });

  test("the zoom is clamped at the last step and at the floor", () => {
    const cam = { zoom: 1, x: 400, y: 250 };
    const f = [50, -30] as const;
    const hi = zoomBy(cam, f, 100, limits);
    expect(hi.zoom).toBe(top);
    expect(hi.x).toBeCloseTo(400 + 50 - 50 / top, 9);
    expect(hi.y).toBeCloseTo(250 - 30 + 30 / top, 9);
    const lo = zoomBy(cam, [0, 0], 0.0001, limits);
    expect(lo).toEqual({ zoom: floor, x: 400, y: 250 });
  });

  test("the pan clamp applies after the zoom", () => {
    // unclamped x is 700 - 200 + 400 = 900; at zoom 0.5 the view is 800 wide, x in [150, 650]
    expect(zoomBy({ zoom: 1, x: 700, y: 250 }, [-200, 0], 0.5, limits)).toEqual({
      zoom: 0.5,
      x: 650,
      y: 250,
    });
  });
});

describe("engine camera decay", () => {
  const decay = 0.985; // k = 0.0015 per ms

  test("no time, no travel", () => {
    expect(decayOffset(1000, 0, decay)).toBeCloseTo(0, 12);
  });

  test("a finite time gives the continuous rigid decay offset", () => {
    expect(decayOffset(1000, 1000, decay)).toBeCloseTo(517.9132, 3);
    expect(decayOffset(1000, 1, decay)).toBeCloseTo(0.99925, 5);
  });

  test("the travel grows with time and tends to velocity / 1000 / k", () => {
    let prev = 0;
    for (const ms of [50, 100, 200, 400, 800, 1600]) {
      const d = decayOffset(1000, ms, decay);
      expect(d).toBeGreaterThan(prev);
      prev = d;
    }
    expect(decayOffset(1000, 1e6, decay)).toBeCloseTo(666.6667, 3);
  });

  test("the sign follows the velocity", () => {
    expect(decayOffset(-1000, 1000, decay)).toBeCloseTo(-517.9132, 3);
  });
});

describe("engine camera zoom level", () => {
  test("a fresh level covers zoom up to its step, and one past it is the next", () => {
    for (let i = 0; i <= last; i++) {
      const s = steps[i] ?? 0;
      expect(zoomLevelOf(s, -1, zoom)).toBe(i);
      expect(zoomLevelOf(s + 1e-7, -1, zoom)).toBe(i);
      expect(zoomLevelOf(s + 1e-3, -1, zoom)).toBe(Math.min(i + 1, last));
    }
  });

  test("the current level is kept just above its step, and left past the widened band", () => {
    const s1 = steps[1] ?? 0;
    expect(zoomLevelOf(s1 * (1 + h) - 1e-3, 1, zoom)).toBe(1);
    expect(zoomLevelOf(s1 * (1 + h) + 1e-3, 1, zoom)).toBe(2);
  });

  test("the current level is kept just below the previous step, and left past the widened band", () => {
    const s0 = steps[0] ?? 0;
    expect(zoomLevelOf(s0 * (1 - h) + 1e-3, 1, zoom)).toBe(1);
    expect(zoomLevelOf(s0 * (1 - h) - 1e-3, 1, zoom)).toBe(0);
  });

  test("level 0 has no lower bound", () => {
    expect(zoomLevelOf(0.01, 0, zoom)).toBe(0);
  });

  test("a current level out of range is recomputed fresh", () => {
    const s2 = steps[2] ?? 0;
    expect(zoomLevelOf(s2 - 0.01, 9, zoom)).toBe(2);
    expect(zoomLevelOf(s2 - 0.01, -1, zoom)).toBe(2);
  });

  test("above every step is the last level", () => {
    expect(zoomLevelOf(top * 5, last, zoom)).toBe(last);
    expect(zoomLevelOf(top * 5, 0, zoom)).toBe(last);
  });

  test("seeded property: after a change, sweeping the zoom around that boundary changes nothing", () => {
    const rnd = rngFromKey("camera-level");
    let level = 0;
    let z = 1;
    const entered: { from: number; to: number }[] = [];
    for (let i = 0; i < 500; i++) {
      z = Math.min(5, Math.max(0.1, z * Math.exp((rnd() - 0.5) * 0.6)));
      const to = zoomLevelOf(z, level, zoom);
      if (Math.abs(to - level) === 1) entered.push({ from: level, to });
      level = to;
    }
    expect(entered.some((e) => e.to === last)).toBe(true);
    const results = entered.map(({ from, to }) => {
      const s = steps[Math.min(from, to)] ?? 0;
      let l = to;
      const seen: number[] = [];
      for (let t = 0; t < 60; t++) {
        const f = t % 3 === 0 ? (t % 6 === 0 ? 0.999 : -0.999) : Math.sin(t * 1.3);
        l = zoomLevelOf(s * (1 + h * 0.999 * f), l, zoom);
        seen.push(l);
      }
      return seen.every((v) => v === to);
    });
    expect(results.every(Boolean)).toBe(true);
    expect(results.length).toBeGreaterThan(10);
  });
});

describe("engine camera opening box", () => {
  const levels = Array.from({ length: 12 }, (_, i) => i + 1);
  const sceneAt = (n: number) => sceneOf({ n, light: "day", quality: "standard", day: 1 });
  // read from the decoded masks, not from the generated `opaque` boxes compose reads: the two must agree
  const maskBox = (e: Entity): Rect => {
    const key = e.traits.tap ?? e.slot.find((p) => p.part === "body")?.visual;
    const m = key === undefined ? undefined : maskOf(e.configId)[key];
    if (!m) return e.pose;
    let [c0, r0, c1, r1] = [m.w, m.h, -1, -1];
    m.bits.forEach((bit, i) => {
      if (bit !== 1) return;
      const [c, r] = [i % m.w, Math.floor(i / m.w)];
      [c0, c1, r0, r1] = [Math.min(c0, c), Math.max(c1, c), Math.min(r0, r), Math.max(r1, r)];
    });
    const u = e.pose.w / m.w;
    return {
      x: e.pose.x + c0 * u,
      y: e.pose.y + r0 * u,
      w: (c1 - c0 + 1) * u,
      h: (r1 - r0 + 1) * u,
    };
  };
  // G8L-26: and the landmarks' poses (the monument), which the opening frames whole like a building
  const painted = (scene: Scene) =>
    scene.layers.objects
      .filter(
        (e) =>
          e.kind === "building" ||
          (e.kind === "decor" && (mapMeta.zoom.landmarks ?? []).includes(e.configId)),
      )
      .map((e) => ({ id: e.id, box: e.kind === "building" ? maskBox(e) : e.pose }));
  const frameAt = (n: number) =>
    frameScene(openingBox(sceneAt(n)), PHONE_AREA, mapMeta.zoom, APP_BAND);
  // 2026-12-01 (6fc0d3640, 52c3c049d): the floor is per level (layout.json zoom.openingFloor), 0.69 to level 7, lower from 8
  const floorAt = (n: number) => mapMeta.zoom.openingFloor?.[n - 1] ?? OPENING_FLOOR;

  test("the generated content carries the frame margin", () => {
    expect(mapMeta.zoom.frameMargin).toBe(MARGIN);
  });

  test("the opening box is the union of the building poses, or the bounds when none shows", () => {
    const pose = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
    const entity = (kind: string, p: Rect) => ({ kind, pose: p });
    const bounds = pose(-100, -100, 200, 200);
    const layers = (objects: unknown[]) => ({ objects }) as never;
    expect(
      openingBox({
        bounds,
        layers: layers([
          entity("building", pose(10, 20, 30, 40)),
          entity("statue", pose(-90, -90, 5, 5)),
          entity("building", pose(-20, 0, 10, 100)),
        ]),
      }),
    ).toEqual({ x: -20, y: 0, w: 60, h: 100 });
    expect(openingBox({ bounds, layers: layers([entity("statue", pose(0, 0, 1, 1))]) })).toEqual(
      bounds,
    );
  });

  test("the built extent compose measured wins over the poses", () => {
    const opening = { x: 1, y: 2, w: 3, h: 4 };
    const bounds = { x: -100, y: -100, w: 200, h: 200 };
    const layers = { objects: [{ kind: "building", pose: bounds }] } as never;
    expect(openingBox({ bounds, layers, opening })).toBe(opening);
  });

  const unlockOf = mapAt(12).layout.steps as Record<string, number>;
  const spans = mapMeta.zoom.openingSpan ?? [];
  const bandFoot = PHONE_AREA.h - APP_BAND.bottom;
  /** A painted box on the reference screen at the level's opening frame: left, top, right, bottom. */
  const onScreen = (f: Camera, b: Rect) => ({
    l: PHONE_AREA.w / 2 + (b.x - f.x) * f.zoom,
    t: PHONE_AREA.h / 2 + (b.y - f.y) * f.zoom,
    r: PHONE_AREA.w / 2 + (b.x + b.w - f.x) * f.zoom,
    b: PHONE_AREA.h / 2 + (b.y + b.h - f.y) * f.zoom,
  });

  // G8L-09b: the opening frames the level's span across the painted extent's height, not the 140 x 180 canvases
  test.each(levels)(
    "level %i: the opening box is the level's span, at the painted extent's height",
    (n) => {
      // G8L-52: a building's painted box reaches its turning parts' boxes (the windmill's sails)
      const turns = sceneAt(n).layers.objects.flatMap((e) =>
        e.kind === "building" ? e.slot.flatMap((s) => (s.pivot && s.box ? [s.box] : [])) : [],
      );
      const boxes = [...painted(sceneAt(n)).map((p) => p.box), ...turns];
      const y0 = Math.min(...boxes.map((b) => b.y));
      const o = openingBox(sceneAt(n));
      // the table's span, or the built extent when that is wider (compose.ts openingOf: sails at 4 to 8, the
      // observatory's move at 7 to 12, and level 3 since the armory and the dragon lair moved, 846e8aab1)
      const x0 = Math.min(...boxes.map((b) => b.x));
      const x1 = Math.max(...boxes.map((b) => b.x + b.w));
      expect(o.w).toBeGreaterThanOrEqual(spans[n - 1] ?? 0);
      expect(o.w === spans[n - 1] || Math.abs(o.w - (x1 - x0)) < 0.002).toBe(true);
      const y1 = Math.max(...boxes.map((b) => b.y + b.h));
      // the extent rounded outward to the scene's 0.001 (invariant 4): never inside the painted boxes, at most 0.001 past them
      expect(o.y).toBeLessThanOrEqual(y0);
      expect(o.y).toBeGreaterThan(y0 - 0.001);
      expect(o.y + o.h).toBeGreaterThanOrEqual(y1 - 1e-9);
      expect(o.y + o.h).toBeLessThan(y1 + 0.002);
    },
  );

  // G8L-09b's reward curve (15 % into levels 2 to 4, 8 % after) was a table of spans. Since G8L-38 the zoom is the
  // closest one where no trophy is cut, down to OPENING_FLOOR (0.69, G8L-52), so it is pinned as measured; what stays
  // a rule is its shape: a bigger village never opens closer. 2 to 3 and 3 to 4 now pull back 21 % and 18 %, past the
  // old 15 %. Owner, 2026-11-29: keep the curve (nothing cut off at opening, G8L-38/52) and raise the rule's ceiling
  // on a step into levels 2 to 4 to 25 %.
  test("the opening zoom is the closest no-cut one: 1.36 at level 1, down to the floor from level 7", () => {
    expect(spans).toHaveLength(12);
    const zooms = levels.map((n) => frameAt(n).zoom);
    expect(zooms.map((z) => Math.round(z * 1e3) / 1e3)).toEqual([
      // 2026-12-01: the high road on the stream (option A) leaves the south edge: 9 to 12 open at 0.635, not 0.63
      // 61af3e4f7 (a085f6efc, five buildings drawn smaller): 1.485, 1.32, 0.885, 0.77, 0.76 -> 1.51, 1.33, 0.9, 0.775,
      // 0.77; c4652de00 (the windmill's sails recentred on their hub): 0.77, 0.715 -> 0.775, 0.72 at 5 and 6;
      // 69b3fef61 (the rough and solid sails on their hub too, ranks 1 to 4): 0.775 -> 0.805 at 4
      1.51,
      1.33, 0.9, 0.805, 0.775, 0.72, 0.69, 0.635, 0.635, 0.635, 0.635, 0.635,
    ]);
    expect(zooms.every((z, i) => z >= floorAt(i + 1) - 1e-9 && z <= (steps[2] ?? 1))).toBe(true);
    const ratios = levels.slice(1).map((n) => ({
      n,
      ratio: (zooms[n - 1] ?? 0) / (zooms[n - 2] ?? 1),
    }));
    // 0.635 at 8 to 12 is computed per level, so equal zooms may differ in the last bit
    expect(ratios.filter((r) => r.ratio > 1 + 1e-9)).toEqual([]);
    // The one exception, 2026-12-04 (lead's call): 2f6982457 made the armory a level-3 building, so the step into 3
    // pulls back 32 % (1.33 -> 0.9). Pinned at its measured ratio, shrink-only: it may get closer to 0.75, never
    // further. No other level gets one.
    const floorFor = (n: number) => (n === 3 ? 0.676 : n <= 4 ? 0.75 : 0.92);
    expect(ratios.filter((r) => r.ratio < floorFor(r.n)).map((r) => r.n)).toEqual([]);
  });

  // An opening just above a decode tier's start decodes the whole tier for a few % of size: within 8 % of the
  // start of tier 1 (zoom 0.6) it would open on tier 0 instead. G8L-18b: the portrait layout opens every level at
  // 0.70 or closer, all on tier 1, an accepted cost (owner, 2026-11-25); before, level 4 sat near and 8 to 12 on tier 0.
  // G8L-26: the same for tier 2's start (1:1); levels 1 and 2 open on tier 2 (the camp, 1.345 and 1.144), 3 to 12 on
  // tier 1 (all 12 were on tier 1 before)
  // 52c3c049d (owner): levels 8 to 12 may pull back to 0.625 and 0.615, inside that 8 % of tier 1's start, still on
  // tier 1; the rule binds the levels whose own floor leaves it room.
  test("no opening sits less than 8 % above the start of tier 1 or tier 2, unless its level's floor is inside it", () => {
    const near = levels.filter((n) => {
      const z = frameAt(n).zoom;
      return [steps[0] ?? 0, steps[1] ?? 0].some(
        (start) => z > start && z < start * 1.08 && floorAt(n) >= start * 1.08,
      );
    });
    expect(near).toEqual([]);
    expect(levels.filter((n) => zoomLevelOf(frameAt(n).zoom, -1, mapMeta.zoom) === 1)).toEqual(
      levels.slice(2),
    );
    expect(levels.filter((n) => zoomLevelOf(frameAt(n).zoom, -1, mapMeta.zoom) === 2)).toEqual([
      1, 2,
    ]);
  });

  // G8L-34 (owner, 2026-11-26) replaces G8L-18b's "every earned building whole in the opening": a village that
  // fits the band at OPENING_FLOOR still opens whole, a bigger one opens on its heart at the floor, the newest whole,
  // the band filled, the most trophies whole; the player pans to the rest.
  const wholeIn = (f: Camera, b: Rect) => {
    const s = onScreen(f, b);
    return s.l >= 0 && s.r <= PHONE_AREA.w && s.t >= APP_BAND.top && s.b <= bandFoot;
  };
  const bandH = bandFoot - APP_BAND.top;
  const heartOf = (n: number) => maskBoxOf(sceneAt(n), "campfire");
  const maskBoxOf = (scene: Scene, id: string) => {
    const e = scene.layers.objects.find((o) => o.kind === "building" && o.configId === id);
    assert(e);
    return maskBox(e);
  };
  /** The level's earnings: the buildings it unlocks or crowns now (the keep from 7, the campfire's monument at 10 to 12), else the landmarks standing. */
  const newestOf = (n: number) => {
    const scene = sceneAt(n);
    const crownedNow = (e: Entity) =>
      e.traits.crown !== undefined &&
      buildingOf(e.configId).crowns.find((c) => c.visual === e.traits.crown)?.from === n;
    const fresh = scene.layers.objects.filter(
      (e) => e.kind === "building" && (unlockOf[e.configId] === n || crownedNow(e)),
    );
    return fresh.length > 0
      ? fresh.map((e) => ({ id: e.id, box: maskBox(e) }))
      : painted(scene).filter((p) => !p.id.startsWith("building:"));
  };
  const atFloor = levels.filter((n) => frameAt(n).zoom === floorAt(n));

  // 52c3c049d: from 8 the floor is lower (0.625, then 0.615) and the closest no-cut zoom, 0.635, sits above it
  test("levels 1 to 6 open above the floor, 7 at it, 8 to 12 above their own lower floor (0.85 until G8L-52)", () => {
    expect(OPENING_FLOOR).toBe(0.69);
    expect(atFloor).toEqual([7]);
    expect(levels.filter((n) => frameAt(n).zoom > floorAt(n))).toEqual([
      1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12,
    ]);
  });

  // Owner, 2026-11-28 (observatory moved to (-6, 4)): the hull is wider than the screen less two insets at the floor, so
  // across the inset yields to the width and the spare is shared: the observatory (west) and the watchtower (east)
  // both whole, the same margin each side, the zoom still the floor.
  test.each([7, 8, 9, 10, 11, 12])(
    "level %i: the hull is whole across at or above its floor, level-margined",
    (n) => {
      const f = frameAt(n);
      const sides = painted(sceneAt(n))
        .filter((p) => p.id.startsWith("building:"))
        .map(({ box }) => onScreen(f, box));
      const left = Math.min(...sides.map((s) => s.l));
      const right = PHONE_AREA.w - Math.max(...sides.map((s) => s.r));
      expect(f.zoom).toBeGreaterThanOrEqual(floorAt(n));
      expect(left).toBeGreaterThan(0);
      expect(left).toBeCloseTo(right, 1);
    },
  );

  test.each(levels)("level %i: the level's newest earnings are whole inside the band", (n) => {
    const f = frameAt(n);
    const newest = newestOf(n);
    expect(newest.length).toBeGreaterThan(0);
    expect(newest.filter(({ box }) => !wholeIn(f, box)).map(({ id }) => id)).toEqual([]);
  });

  test.each(levels.slice(0, 3))(
    "level %i: a village that fits the band at the floor opens with every building whole",
    (n) => {
      const f = frameAt(n);
      expect(
        painted(sceneAt(n))
          .filter(({ box }) => !wholeIn(f, box))
          .map(({ id }) => id),
      ).toEqual([]);
    },
  );

  // G8L-52: the built extent's middle is the target, not the heart (which sat at 58 % of the band in G8L-38)
  test.each(levels)("level %i: across, the built extent is centred, the heart on screen", (n) => {
    const f = frameAt(n);
    const s = onScreen(f, openingBox(sceneAt(n)));
    const h = onScreen(f, heartOf(n));
    expect((s.l + s.r) / 2).toBeCloseTo(PHONE_AREA.w / 2, 6);
    expect(h.l >= 0 && h.r <= PHONE_AREA.w).toBe(true);
  });

  test.each(levels)(
    "level %i: down, the built extent is shorter than the band and centred in it, raised by the level's lift",
    (n) => {
      const f = frameAt(n);
      const s = onScreen(f, openingBox(sceneAt(n)));
      const mid = (APP_BAND.top + bandFoot) / 2;
      expect(s.b - s.t).toBeLessThan(bandH);
      // the lift is screen dp (compose.ts moves the target by lift / zoom map dp), so it is not scaled by the zoom
      const lift = mapMeta.zoom.openingLift?.[n - 1] ?? 0;
      const off = (s.t + s.b) / 2 - mid;
      // lifted as far as no trophy is cut (G8L-82): up, by no more than the lift; unlifted, centred
      expect(lift === 0 ? Math.abs(off) < 1e-6 : off < -1e-6 && off >= -lift).toBe(true);
    },
  );

  test.each(levels.slice(3))(
    "level %i: no other filling of the band keeps more trophies whole, the newest whole",
    (n) => {
      const f = frameAt(n);
      const trophies = painted(sceneAt(n)).filter((p) => p.id.startsWith("building:"));
      const newest = newestOf(n);
      const count = (c: Camera) => trophies.filter(({ box }) => wholeIn(c, box)).length;
      const o = openingBox(sceneAt(n));
      const half = bandH / (2 * f.zoom);
      const shift = (APP_BAND.top + bandH / 2 - PHONE_AREA.h / 2) / f.zoom;
      // every band middle that keeps the band on the built extent, every half dp
      const [lo, hi] =
        o.h * f.zoom >= bandH ? [o.y + half, o.y + o.h - half] : [f.y + shift, f.y + shift];
      let best = 0;
      for (let m = lo; m <= hi; m += 0.5) {
        const c = { ...f, y: m - shift };
        if (newest.every(({ box }) => wholeIn(c, box))) best = Math.max(best, count(c));
      }
      expect(count(f)).toBeGreaterThanOrEqual(best);
      expect(count(f)).toBeGreaterThan(0);
    },
  );

  test.each(levels)(
    "level %i: from the opening zoom, a pan inside the limits brings every trophy whole into the band",
    (n) => {
      const l = cameraLimits(
        groundAt(n).area,
        PHONE_AREA,
        mapMeta.zoom.steps,
        steps[0] ?? 0,
        fitZoom(groundAt(n).area, PHONE_AREA),
      );
      const f = frameAt(n);
      const shift = (APP_BAND.top + bandH / 2 - PHONE_AREA.h / 2) / f.zoom;
      for (const { id, box } of painted(sceneAt(n))) {
        const c = clampCamera(
          { zoom: f.zoom, x: box.x + box.w / 2, y: box.y + box.h / 2 - shift },
          l,
        );
        expect({ id, whole: wholeIn(c, box) }).toEqual({ id, whole: true });
      }
    },
  );

  // owner's phone, 2026-12: pinched in, the pan reached less far than zoomed out (the walking town clamp, removed)
  test.each(levels)(
    "level %i: closer than the opening, every building's middle comes to the band's middle",
    (n) => {
      const f = frameAt(n);
      const l = cameraLimits(
        groundAt(n).area,
        PHONE_AREA,
        mapMeta.zoom.steps,
        steps[0] ?? 0,
        f.zoom,
        innerWorld(content, n),
      );
      const mid = APP_BAND.top + bandH / 2;
      for (const z of [1, ...steps].filter((s) => s > f.zoom))
        for (const { id, box } of painted(sceneAt(n))) {
          const want = {
            zoom: z,
            x: box.x + box.w / 2,
            y: box.y + box.h / 2 - (mid - PHONE_AREA.h / 2) / z,
          };
          const c = clampCamera(want, l);
          const off = Math.max(Math.abs(c.x - want.x), Math.abs(c.y - want.y));
          expect({ id, z, centred: off < 1e-6 }).toEqual({ id, z, centred: true });
        }
    },
  );

  test.each(levels)("level %i: the reframe gesture returns to the opening", (n) => {
    const f = frameAt(n);
    const l = cameraLimits(
      groundAt(n).area,
      PHONE_AREA,
      mapMeta.zoom.steps,
      steps[0] ?? 0,
      fitZoom(groundAt(n).area, PHONE_AREA),
    );
    const away = clampCamera({ zoom: 2, x: -1e6, y: 1e6 }, l);
    expect(clampCamera(reframeTarget(away, f, false), l)).toEqual(f);
  });

  // probed on the reference implementation: the opening frame sits inside the island at every level
  test.each(levels)("level %i: the island clamp leaves the opening frame where it is", (n) => {
    const f = frameAt(n);
    const l = cameraLimits(
      groundAt(n).area,
      PHONE_AREA,
      mapMeta.zoom.steps,
      steps[0] ?? 0,
      fitZoom(groundAt(n).area, PHONE_AREA),
    );
    expect(clampCamera(f, l)).toEqual(f);
  });

  test.each(levels)(
    "level %i: the opening view and every pan extreme at its zoom stay on the painted world tiles",
    (n) => {
      const scene = sceneAt(n);
      const tiles = scene.layers.world.map((e) => e.pose);
      const f = frameAt(n);
      // the app's limits: the centre on the whole island, the view on the painted rows (VillageMap passes innerWorld)
      const l = cameraLimits(
        groundAt(n).area,
        PHONE_AREA,
        mapMeta.zoom.steps,
        steps[0] ?? 0,
        fitZoom(groundAt(n).area, PHONE_AREA),
        innerWorld(content, n),
      );
      const far = 1e6;
      for (const c of [
        f,
        ...[-far, far].flatMap((x) => [-far, far].map((y) => clampCamera({ ...f, x, y }, l))),
      ]) {
        const view = coverOf(c, PHONE_AREA, scene.bounds);
        expect(view.x).toBeGreaterThanOrEqual(Math.min(...tiles.map((t) => t.x)));
        expect(view.y).toBeGreaterThanOrEqual(Math.min(...tiles.map((t) => t.y)));
        expect(view.x + view.w).toBeLessThanOrEqual(Math.max(...tiles.map((t) => t.x + t.w)));
        expect(view.y + view.h).toBeLessThanOrEqual(Math.max(...tiles.map((t) => t.y + t.h)));
      }
    },
  );
});

describe("engine camera cover", () => {
  const areas: [string, Area][] = [
    ["portrait", { w: 1080 / 2.625, h: 2400 / 2.625 }],
    ["landscape", { w: 2400 / 2.625, h: 1080 / 2.625 }],
    ["short", { w: 1080 / 2.625, h: 900 / 2.625 }],
  ];
  const boundsList: [string, Rect][] = [
    ["wide", { x: -500, y: 100, w: 2000, h: 300 }],
    ["tall", { x: 40, y: -900, w: 300, h: 2400 }],
    ["island-like", { x: -310.5, y: -42.25, w: 1480, h: 905 }],
  ];
  const cases = areas.flatMap(([an, a]) => boundsList.map(([bn, b]) => [an, bn, a, b] as const));
  const eps = 1e-6;

  test.each(cases)(
    "%s area, %s bounds: the cover contains the bounds, keeps the area aspect and is centred on the frame",
    (_an, _bn, a, b) => {
      for (const z of [zoom, { ...zoom, steps: [0.01, 0.02] }]) {
        const f = frameScene(b, a, z);
        const c = coverOf(f, a, b);
        expect(c.x).toBeLessThanOrEqual(b.x + eps);
        expect(c.y).toBeLessThanOrEqual(b.y + eps);
        expect(c.x + c.w).toBeGreaterThanOrEqual(b.x + b.w - eps);
        expect(c.y + c.h).toBeGreaterThanOrEqual(b.y + b.h - eps);
        expect(c.w / c.h).toBeCloseTo(a.w / a.h, 6);
        expect(c.x + c.w / 2).toBeCloseTo(f.x, 6);
        expect(c.y + c.h / 2).toBeCloseTo(f.y, 6);
      }
    },
  );

  test("the cover of a camera is the area divided by its zoom around its centre", () => {
    expect(coverOf({ zoom: 0.5, x: 100, y: 200 }, { w: 400, h: 800 }, island)).toEqual({
      x: -300,
      y: -600,
      w: 800,
      h: 1600,
    });
  });

  test.each([[{ w: 0, h: 0 }], [{ w: 300, h: 0 }], [{ w: 0, h: 300 }]])(
    "an unmeasured area %j gives the bounds back",
    (a) => {
      expect(coverOf(frame, a, island)).toEqual(island);
    },
  );
});

describe("engine camera opening cover and slanted bands", () => {
  test("openingCover is the cover of the frame on the opening box, at every level, with or without a band", () => {
    for (let n = 1; n <= 12; n++) {
      const scene = sceneOf({ n, light: "day", quality: "standard", day: 1 });
      for (const band of [undefined, APP_BAND]) {
        const frame = frameScene(openingBox(scene), PHONE_AREA, mapMeta.zoom, band);
        expect(openingCover(scene, PHONE_AREA, mapMeta.zoom, band)).toEqual(
          coverOf(frame, PHONE_AREA, scene.bounds),
        );
      }
    }
  });

  test.each([
    [398, 120],
    [463, 84],
    [914, 70],
  ])("a band %f tall cover, %f wide: the centred, rotated band touches both edges", (h, w) => {
    const deg = -28;
    const a = (deg * Math.PI) / 180;
    const len = slantedBandLength(h, w, deg);
    // the lowest corner of the rotated rectangle, centred at h / 2
    expect(h / 2 + (w / 2) * Math.abs(Math.sin(a)) + (len / 2) * Math.cos(a)).toBeCloseTo(h, 9);
    // and the highest corner touches the top
    expect(h / 2 - (w / 2) * Math.abs(Math.sin(a)) - (len / 2) * Math.cos(a)).toBeCloseTo(0, 9);
  });

  test("a cover thinner than the band's rise gives a zero length, never negative", () => {
    expect(slantedBandLength(10, 120, -28)).toBe(0);
  });
});

// owner's phone audit 2026-11-30: the outer terrain rows are another hand, the whole view stays off them
describe("holdView", () => {
  const world = { x: -930, y: -852, w: 1771, h: 1997 };
  const area = { w: 400, h: 800 };
  const limits = { island: world, area, zmin: 0.6, zmax: 2.667, world };
  test("a view past the world's edge comes back whole inside it, on both axes", () => {
    const c = holdView({ zoom: 0.6, x: -5000, y: 5000 }, limits);
    expect(c.x - area.w / (2 * c.zoom)).toBeCloseTo(world.x, 6);
    expect(c.y + area.h / (2 * c.zoom)).toBeCloseTo(world.y + world.h, 6);
  });
  test("a view already inside does not move, and no world leaves it alone", () => {
    expect(holdView({ zoom: 1, x: 0, y: 0 }, limits)).toEqual({ zoom: 1, x: 0, y: 0 });
    expect(holdView({ zoom: 1, x: -5000, y: 0 }, { ...limits, world: undefined })).toEqual({
      zoom: 1,
      x: -5000,
      y: 0,
    });
  });
});
