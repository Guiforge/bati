/** @jest-environment node */
// G8L-19c: painted smoke and flames, birds that cross the sky, mixed crowds, torches on the trophies.

import * as content from "@/content/village/generated/index.node";
import { FLIGHT } from "@/src/engine/behaviour/plan";
import { discsAt, FLAME_FRAME_MS, flameCell } from "@/src/engine/effects/motion";
import { PARKED } from "@/src/engine/scene/parked";
import { appWave, lightsAt } from "@/tools/engine/png/lights";
import { sceneOf } from "@/tools/engine/scene-cmd";

const presets = content.effectsConfig() as Parameters<typeof discsAt>[2];
const scene = (n: number, light: "day" | "night") =>
  sceneOf({ n, light, quality: "standard", day: 1 });

// the crossing still exists, parked for the owner (parked.ts PARKED.life): this file plans with it, before appWave caches a plan
PARKED.life.delete("birds");
afterAll(() => PARKED.life.add("birds"));

describe("painted smoke and flames", () => {
  test("smoke draws painted puffs of its sheet, the forge's darker one, no two puffs of a layer alike", () => {
    const forge = scene(12, "day").layers.objects.find(
      (e) => e.kind === "building" && e.configId === "forge",
    );
    const cands = forge?.traits.effects ?? [];
    const on = new Set(cands.map((c) => c.id));
    const puffs = discsAt(cands, on, presets, 1000, "day").filter((d) => d.art);
    expect(puffs.length).toBeGreaterThan(0);
    expect(new Set(puffs.map((d) => d.art))).toContain("fx.smoke.forge");
    const layer = puffs.filter((d) => d.id.startsWith(`${cands[0]?.id}/`));
    expect(new Set(layer.map((d) => d.cell)).size).toBe(layer.length);
  });

  test("a flame cuts through all eight drawings within a cycle, and every fire starts on its own", () => {
    const seen = new Set<number>();
    for (let t = 0; t < 8 * FLAME_FRAME_MS; t += FLAME_FRAME_MS) seen.add(flameCell(t + 1, 0.3));
    expect(seen.size).toBe(8);
    expect(flameCell(0, 0.1)).not.toBe(flameCell(0, 0.6));
  });

  test("every trophy of level 1 burns a painted flame by night, the hall among them", () => {
    const s = scene(1, "night");
    const w = appWave(1, "night");
    const hosts = new Set(
      lightsAt(s, w, "night", w.startMs)
        .filter((l) => l.art === "fx.flame")
        .map((l) => l.host),
    );
    for (const b of ["heroes_hall", "campfire", "tent", "well", "training_dummy"])
      expect([b, hosts.has(`building:${b}`)]).toEqual([b, true]);
  });
});

describe("nothing slides (WOW-CHECKLIST rule 5)", () => {
  // G8L-49 brought the traders' walks back, capped at walkersPerWave; animals still stay put.
  test("no animal leaves its spot, walkers stay under the cap, and the night has no firefly dots", () => {
    for (const n of [1, 6, 12]) {
      const day = appWave(n, "day");
      expect(day.walkers.length).toBeLessThanOrEqual(
        content.mapMeta.quality.standard.walkersPerWave,
      );
      for (const a of day.actors.filter((x) => x.kind === "animal"))
        for (const s of a.segments) expect(s.to).toEqual(s.from);
      expect(appWave(n, "night").actors.filter((a) => a.configId === "fireflies")).toEqual([]);
    }
  });
});

describe("birds", () => {
  test("only their shadows cross the ground, from past one side of the island to past the other", () => {
    const birds = appWave(6, "day").actors.filter((a) => a.configId === "birds");
    expect(birds.length).toBeGreaterThan(0);
    for (const b of birds) {
      expect(b.segments).toHaveLength(1);
      const s = b.segments[0];
      expect(Math.abs((s?.to[0] ?? 0) - (s?.from[0] ?? 0))).toBe(2 * FLIGHT.reach);
    }
  });
});

describe("the crowd", () => {
  test("no two inhabitants side by side wear the same trade where another trade is near", () => {
    const people = scene(12, "night").layers.objects.filter((e) => e.kind === "inhabitant");
    const clones = people.flatMap((a, i) =>
      people
        .slice(i + 1)
        .filter(
          (b) =>
            b.configId === a.configId &&
            Math.max(
              Math.abs(a.footprint.corner[0] - b.footprint.corner[0]),
              Math.abs(a.footprint.corner[1] - b.footprint.corner[1]),
            ) <= 1,
        )
        .map((b) => [a.id, b.id]),
    );
    expect(clones).toEqual([]);
  });
});
