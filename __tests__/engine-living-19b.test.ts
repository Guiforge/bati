/** @jest-environment node */
// G8L-19b: the stream flows downstream, the high road's falls run, a few houses smoke thinly, and every level up adds people.
import * as content from "@/content/village/generated/index.node";
import { tradesShown } from "@/src/engine/behaviour/trade";
import { PARTICLE_LOOKS, particleAt } from "@/src/engine/effects/motion";
import { standingAt } from "@/src/engine/scene/ground";
import type { BuildingId } from "@/src/engine/scene/types";
import { appWave } from "@/tools/engine/png/lights";
import { sceneOf } from "@/tools/engine/scene-cmd";

type P = readonly [number, number];
/** Even-odd point in polygon over the band's outline (an M ... L ... Z path). */
const inside = (poly: readonly P[], [x, y]: P) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i] as P, poly[j] as P];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0])
      hit = !hit;
  }
  return hit;
};

// wave 6: the stream's vector flow (Flow.tsx) is taken out, the stream stays baked; moving water comes back as a painted raster
// PARKED.effects (parked.ts) takes the vector falls out of the scene; the high road's repaint (T12) dropped its two entries,
// and the look table still holds the falls' motion.
describe("the high road's falls", () => {
  test("the mythic falls are parked, the pool has no glints, the falls' look still slides down", () => {
    const road = Object.values(sceneOf({ n: 12, light: "day", quality: "standard", day: 1 }).layers)
      .flat()
      .find((e) => e.kind === "building" && e.configId === "high_road");
    const uses = (road?.traits.effects ?? []).map((c) => c.use);
    expect(uses.filter((u) => u === "falls")).toHaveLength(0);
    // T12 repaint: the bridge no longer has waterfalls, its content holds no falls either
    expect(content.buildingOf("high_road").effects.filter((e) => e.use === "falls")).toHaveLength(
      0,
    );
    // G8L-19c: the pool's glints were code-drawn dots (WOW-CHECKLIST rule 2)
    expect(uses).not.toContain("drops");
    const fall = PARTICLE_LOOKS.falls;
    expect(particleAt(fall, "falls", 600, 0, 2, 0.2, "dy")).toBeGreaterThan(0);
    expect(particleAt(fall, "falls", 600, 0, 2, 0.2, "dx")).toBe(0);
  });
});

// The hamlet's houses are parked with their cottage smoke (PARKED.districts, parked.ts): no decor smokes, at any level.
describe("scenery smoke", () => {
  const smoking = (n: number) =>
    sceneOf({ n, light: "day", quality: "standard", day: 1 }).layers.objects.filter((e) =>
      (e.traits.effects ?? []).some((c) => c.use === "smoke.cottage"),
    );
  test("no house smokes while the districts are parked, and the cottage smoke stays thinner than the chimney's", () => {
    expect(smoking(1)).toEqual([]);
    expect(smoking(12)).toEqual([]);
    const presets = content.effectsConfig() as Record<string, { size?: number }>;
    expect(presets["smoke.cottage"]?.size ?? 0).toBeLessThan(presets["smoke.chimney"]?.size ?? 0);
  });
});

describe("villagers", () => {
  test("every level up to the ninth adds a trade, and every one wears a painted sheet", () => {
    const shown = (n: number) =>
      tradesShown(content, standingAt(content, n) as BuildingId[]).length;
    const counts = Array.from({ length: 12 }, (_, i) => shown(i + 1));
    for (let n = 1; n < 9; n++) expect(counts[n]).toBeGreaterThan(counts[n - 1] ?? 0);
    expect(counts[11]).toBeGreaterThanOrEqual(15);
    for (const a of Object.values(content.actorsConfig()))
      for (const s of Object.values(a.sheets)) expect(s.production).toBe(true);
  });

  // G8L-49 brought the walkers back (G8L-19c had stopped them): standard sends at most three a wave, level 12 sends them.
  test("walkers: at level 12 by day a wave sends some, at most walkersPerWave of standard", () => {
    const walkers = appWave(12, "day").walkers;
    expect(walkers.length).toBeGreaterThan(0);
    expect(walkers.length).toBeLessThanOrEqual(content.mapMeta.quality.standard.walkersPerWave);
  });
});
