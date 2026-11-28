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
describe("the high road's falls", () => {
  test("foam slides down the mythic falls, glints on the pool", () => {
    const road = Object.values(sceneOf({ n: 12, light: "day", quality: "standard", day: 1 }).layers)
      .flat()
      .find((e) => e.kind === "building" && e.configId === "high_road");
    const uses = (road?.traits.effects ?? []).map((c) => c.use);
    expect(uses.filter((u) => u === "falls")).toHaveLength(4);
    // G8L-19c: the pool's glints were code-drawn dots (WOW-CHECKLIST rule 2)
    expect(uses).not.toContain("drops");
    const fall = PARTICLE_LOOKS.falls;
    expect(particleAt(fall, "falls", 600, 0, 2, 0.2, "dy")).toBeGreaterThan(0);
    expect(particleAt(fall, "falls", 600, 0, 2, 0.2, "dx")).toBe(0);
  });
});

describe("scenery smoke", () => {
  const smoking = (n: number) =>
    sceneOf({ n, light: "day", quality: "standard", day: 1 }).layers.objects.filter(
      (e) => e.kind === "decor" && (e.traits.effects ?? []).length > 0,
    );
  test("a few houses smoke, one more every four levels, thinner than the forge, and the wave seats them", () => {
    expect(smoking(1).length).toBeLessThanOrEqual(1);
    expect(smoking(12).length).toBeGreaterThan(smoking(1).length);
    const presets = content.effectsConfig() as Record<string, { size?: number; count?: number }>;
    const forge = content.buildingOf("forge").effects.find((e) => e.use === "smoke.forge");
    for (const e of smoking(12))
      for (const c of e.traits.effects ?? []) {
        expect(c.use).toBe("smoke.cottage");
        expect(c.count ?? 0).toBeLessThan(forge?.count ?? 0);
        expect(presets["smoke.cottage"]?.size ?? 0).toBeLessThan(
          presets["smoke.chimney"]?.size ?? 0,
        );
      }
    const seated = new Set(appWave(12, "day").effectsOn.map((f) => f.id));
    expect(
      smoking(12)
        .flatMap((e) => e.traits.effects ?? [])
        .every((c) => seated.has(c.id)),
    ).toBe(true);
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

  // G8L-19c, WOW-CHECKLIST rule 5: nobody walks until a painted walk cycle convinces (6 walked at standard before)
  test("nobody walks: at level 12 by day every villager stands at its post", () => {
    expect(appWave(12, "day").walkers).toEqual([]);
  });
});
