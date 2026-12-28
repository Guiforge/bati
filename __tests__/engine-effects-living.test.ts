/** @jest-environment node */
// G8L-19: the living village. A building's night lights and its trophy signs (smoke, sparks, water) resolve at the
// right levels, are seated by the wave, and png draws them at a rest pose that is never empty.

import * as content from "@/content/village/generated/index.node";
import { cycleMs } from "@/src/engine/core/time";
import {
  breathScale,
  discsAt,
  flameSwell,
  greatFlame,
  lightAlpha,
  PARTICLE_LOOKS,
  particleAt,
  sailTurn,
  TUG,
  tugLean,
} from "@/src/engine/effects/motion";
import type { Entity } from "@/src/engine/scene/types";
import { appWave } from "@/tools/engine/png/lights";
import { sceneOf } from "@/tools/engine/scene-cmd";

const buildingsOf = (n: number, light: "day" | "night") =>
  Object.values(sceneOf({ n, light, quality: "standard", day: 1 }).layers)
    .flat()
    .filter((e) => e.kind === "building");
const usesOf = (b: Entity | undefined) => (b?.traits.effects ?? []).map((c) => c.use);
const at = (bs: Entity[], id: string) => bs.find((b) => b.configId === id);

describe("night lights", () => {
  test("by night every lit building carries its lights, grouped by kind; by day none does", () => {
    for (const n of [1, 6, 12]) {
      const night = buildingsOf(n, "night");
      const lit = night.filter((b) => usesOf(b).some((u) => u.startsWith("light.")));
      expect(lit.length).toBeGreaterThan(0);
      for (const b of lit) {
        const groups = usesOf(b).filter((u) => u.startsWith("light."));
        expect(new Set(groups).size).toBe(groups.length);
      }
      // by day only a light written byDay burns: the mythic hall's great doors, the campfire's flame
      const day = buildingsOf(n, "day").flatMap((b) =>
        usesOf(b)
          .filter((u) => u.startsWith("light."))
          .map((u) => `${b.configId}:${u}`),
      );
      // 8db8e51e0 (the campfire's hearth) writes light.hearth as an effect, not a light, so it rides by day too; it is
      // inert there: no glow draws by day (Effects.tsx nightLight, motion.ts) and effectCost counts it as nothing
      const byDay = ["heroes_hall:light.fire", "campfire:light.fire", "campfire:light.hearth"];
      expect(day.filter((u) => !byDay.includes(u))).toEqual([]);
    }
  });

  test("a light shows at its own stage only: the forge's solid hearth is gone at the grand stage", () => {
    const def = content.buildingOf("forge");
    const solid = def.lights.filter((l) => l.at.startsWith("hand:lit_solid_"));
    expect(solid.length).toBeGreaterThan(0);
    expect(solid.every((l) => l.from.rank === 3 && l.until?.rank === 5)).toBe(true);
  });

  test("a window holds still, a fire flickers, both stay lit", () => {
    // over 20 s: a crystal and a beam glint rarely (A10)
    const at = (kind: string) =>
      Array.from({ length: 200 }, (_, i) => lightAlpha(kind, i * 100, 0.3));
    for (const kind of ["fire", "crystal", "glyph", "beam"]) {
      const a = at(kind);
      expect(Math.min(...a)).toBeGreaterThan(0.3);
      expect(Math.max(...a)).toBeLessThanOrEqual(1.0001);
      expect(Math.max(...a) - Math.min(...a)).toBeGreaterThan(0.05);
    }
    // owner's lot 2026-12-02: a window's breathing cost an animated node for a swing no phone shows
    expect(new Set(at("window"))).toEqual(new Set([0.86]));
  });
});

describe("the great fire's flame", () => {
  // owner 2026-12-01: the mythic campfire's painted flame sways itself, as painted at every rest pose
  test("stands as painted at every multiple of 5 s, and moves between them", () => {
    for (const t of [0, 5000, 35000])
      for (const tip of [false, true]) {
        expect(greatFlame(t, tip, "sx")).toBeCloseTo(1, 6);
        expect(greatFlame(t, tip, "sy")).toBeCloseTo(1, 6);
        expect(greatFlame(t, tip, "skew")).toBeCloseTo(0, 6);
      }
    const sy = Array.from({ length: 50 }, (_, i) => greatFlame(i * 100, true, "sy"));
    expect(Math.max(...sy) - Math.min(...sy)).toBeGreaterThan(0.05);
    expect(Math.max(...sy)).toBeLessThan(1.2);
  });

  test("its light on the paving swells with it", () => {
    const at = (t: number) => lightAlpha("hearth", t, 0.3);
    // the swell's peak and trough within the first second
    const ts = Array.from({ length: 50 }, (_, i) => i * 20);
    const hi = ts.reduce((a, b) => (flameSwell(b) > flameSwell(a) ? b : a));
    const lo = ts.reduce((a, b) => (flameSwell(b) < flameSwell(a) ? b : a));
    expect(at(hi)).toBeGreaterThan(at(lo));
  });
});

describe("trophy signs", () => {
  // G8L-19c (WOW-CHECKLIST rule 2): the campfire burns a painted flame instead of spark dots, the well's glints are gone
  // PARKED.effects (parked.ts) takes the vector sparks out of every building: the forge keeps its painted smoke and brazier.
  test("the forge smokes, the campfire burns a painted flame, the hall smokes, at levels 1, 6 and 12", () => {
    for (const n of [1, 6, 12]) {
      const day = buildingsOf(n, "day");
      expect(usesOf(at(day, "forge") ?? at(day, "campfire"))).toEqual(
        expect.arrayContaining([expect.stringMatching(/^(sparks|brazier)/)]),
      );
      // its mythic stage burns its own painting's flame, cut out and swaying (flame.great.*)
      expect(usesOf(at(day, "campfire"))).toEqual(
        expect.arrayContaining([expect.stringMatching(/^(brazier|flame\.great)/)]),
      );
      expect(usesOf(at(day, "well"))).not.toContain("drops");
    }
    // the hall smokes from its solid stage (rank 3, the open rough shelter has no hearth, A9) until its mythic one
    expect(usesOf(at(buildingsOf(3, "day"), "heroes_hall"))).toEqual(
      expect.arrayContaining(["smoke.chimney"]),
    );
    expect(usesOf(at(buildingsOf(12, "day"), "forge"))).toEqual(
      expect.arrayContaining(["smoke.forge", "brazier"]),
    );
  });

  test("the wave seats every sign and every light the standard quality affords", () => {
    for (const light of ["day", "night"] as const) {
      const plan = appWave(12, light);
      const seated = new Set(plan.effectsOn.map((f) => f.id));
      const cands = buildingsOf(12, light).flatMap((b) => b.traits.effects ?? []);
      const drawn = cands.filter(
        (c) => c.use.startsWith("light.") || ["smoke.chimney", "sparks", "drops"].includes(c.use),
      );
      expect(drawn.length).toBeGreaterThan(0);
      expect(drawn.filter((c) => !seated.has(c.id))).toEqual([]);
    }
  });

  test("a light is a night's: by day no light disc is drawn, by night each point is", () => {
    const cands = buildingsOf(12, "day").flatMap((b) => b.traits.effects ?? []);
    const lights = cands.filter((c) => c.use.startsWith("light."));
    expect(lights.length).toBeGreaterThan(0);
    const presets = content.effectsConfig() as Parameters<typeof discsAt>[2];
    const seated = new Set(lights.map((c) => c.id));
    expect(discsAt(lights, seated, presets, 0, "day")).toEqual([]);
    expect(discsAt(lights, seated, presets, 0, "night").length).toBeGreaterThan(0);
  });

  test("a rest pose is a full frame: the particles of an effect are spread over their loop", () => {
    for (const [particle, look] of Object.entries(PARTICLE_LOOKS)) {
      const shown = [0, 1, 2].map((i) => particleAt(look, particle, 0, i, 3, 0, "alpha"));
      expect(shown.filter((a) => a > 0.05).length).toBeGreaterThanOrEqual(2);
    }
    const plan = appWave(12, "night");
    const seated = new Set(plan.effectsOn.flatMap((f) => (f.id ? [f.id] : [])));
    const forge = at(buildingsOf(12, "night"), "forge");
    const discs = discsAt(
      forge?.traits.effects ?? [],
      seated,
      content.effectsConfig() as Parameters<typeof discsAt>[2],
      0,
      "night",
    );
    expect(discs.filter((d) => d.alpha > 0.05).length).toBeGreaterThan(6);
  });
});

// air showed between a chimney and its smoke: the old puff had left before the new one could be seen
test("a smoke puff is whole a sixth of a loop after its birth, and drifts little while low", () => {
  const smoke = PARTICLE_LOOKS.smoke;
  const at = (share: number, field: "alpha" | "dx") =>
    particleAt(smoke, "smoke", smoke.periodMs * share, 0, 1, 0, field);
  expect(at(1 / 6, "alpha")).toBeCloseTo((smoke.alpha * 5) / 6);
  // half way: a quarter of the drift, less the wobble (3.5 dp to the left at this phase)
  expect(at(0.5, "dx")).toBeCloseTo(smoke.drift / 4 - 3.5);
});

describe("round 2: work, animals, sails", () => {
  test("a trader who does not walk this wave works at its own place, not idles", () => {
    const plan = appWave(12, "day");
    const still = plan.actors.filter(
      (a) => a.kind === "trader" && a.segments.every((s) => s.state === "act"),
    );
    expect(still.length).toBeGreaterThan(0);
    expect(still.filter((a) => a.segments.some((s) => s.work)).length).toBeGreaterThan(
      still.length / 2,
    );
  });

  // the hall's cat and, since 91d228f37, the guardian's eyes on the stream bank are the hero's, there from level 1: the
  // village's own animals are the rest
  test("each level up adds animals: none at 1 beyond birds, the cat on the wall by 6", () => {
    const animals = (n: number) =>
      appWave(n, "day").actors.filter(
        (a) =>
          a.kind === "animal" && a.configId !== "cat_hall" && !a.configId.startsWith("guardian_"),
      );
    expect(animals(1)).toEqual([]);
    expect(animals(6).length).toBeGreaterThan(animals(1).length);
    expect(animals(6).some((a) => a.configId === "cat")).toBe(true);
    expect(animals(12).length).toBeGreaterThanOrEqual(animals(6).length);
  });

  test("the windmill's sails turn a quarter in 2.5 s and stand as painted at a rest pose", () => {
    expect([sailTurn(0), sailTurn(5000), sailTurn(1250)]).toEqual([0, 0, 45]);
    const mill = at(buildingsOf(6, "day"), "windmill");
    expect(mill?.slot.some((p) => p.pivot)).toBe(true);
    // PR4: the golden mill's (mythic, ranks 9 and 10) sails were painted into its body and stood still
    const golden = at(buildingsOf(9, "day"), "windmill");
    expect(golden?.slot.some((p) => p.pivot)).toBe(true);
  });

  // the sails turned clockwise on screen with a rising angle: they must turn the other way, with no jump
  test("the windmill's sails turn the other way, still 0 at every multiple of 5 s and with no jump", () => {
    const mod90 = (x: number) => ((x % 90) + 90) % 90;
    // the signed step from a to b on a circle of 90 degrees, in (-45, 45]
    const step = (a: number, b: number) => {
      const d = mod90(b - a);
      return d > 45 ? d - 90 : d;
    };
    for (const k of [0, 1, 2, 7, 1000]) expect(sailTurn(k * 5000)).toBe(0);
    // a quarter of the way through a quarter turn: 22.5 before, a step back of 22.5 now
    expect(mod90(sailTurn(625))).toBeCloseTo(67.5, 6);
    // every step forward in time moves the angle backward, whatever the seam
    for (const t of [0, 100, 2400, 2450, 4900, 7400, 12450]) {
      expect(step(sailTurn(t), sailTurn(t + 50))).toBeCloseTo(-90 * (50 / 2500), 6);
    }
    // continuous over the seam of the modulo
    expect(Math.abs(step(sailTurn(2499.9), sailTurn(2500.1)))).toBeLessThan(0.2);
    expect(Math.abs(step(sailTurn(4999.9), sailTurn(5000.1)))).toBeLessThan(0.2);
  });

  // G8L-19c: its sparks went (rule 2), two torches burn by its doors
  test("the mythic hall is not the quietest: smoke from its roof fire, torches by its doors, its great doors breathe", () => {
    const day = usesOf(at(buildingsOf(12, "day"), "heroes_hall"));
    expect(day).toEqual(expect.arrayContaining(["torch", "smoke.small", "light.fire"]));
    expect(day).not.toContain("sparks");
  });
});

describe("round 3: light on the ground, villagers from level 1", () => {
  test("by night the forge, the campfire and the mythic hall cast a pool of firelight on the ground", () => {
    const night = buildingsOf(12, "night");
    for (const id of ["forge", "campfire", "heroes_hall"])
      expect(usesOf(at(night, id))).toEqual(expect.arrayContaining(["light.pool"]));
    expect(buildingsOf(12, "day").flatMap(usesOf)).not.toContain("light.pool");
  });

  // wave 6: the farmer and the herbalist went home (the owner's call, 2026-11-26): level 1's people are the minstrel and
  // the three workers of G8L-25b (the woman at the well, the cook, the soldier), three traders before
  test("level 1 has the minstrel and three workers, every one on a painted sprite (no walk-back blockout)", () => {
    const traders = appWave(1, "day").actors.filter((a) => a.kind === "trader");
    expect(traders.map((a) => a.id)).toEqual(["trader:minstrel"]);
    const rigs = Object.values(sceneOf({ n: 1, light: "day", quality: "standard", day: 1 }).layers)
      .flat()
      .flatMap((e) => (e.traits.effects ?? []).filter((c) => c.kind === "rig"));
    expect(rigs).toHaveLength(3);
    // walking away a villager stays on its walk's one painted strip: the back sheets were unpainted blockouts (A1, A5)
    for (const a of Object.values(
      content.actorSheetsConfig() as Record<string, Record<string, { day: unknown }>>,
    ))
      expect(a.walkBack?.day).toEqual(a.walk?.day);
  });

  test("no two lights share one rhythm: each source has its own period and phase", () => {
    const series = (seed: number) =>
      Array.from({ length: 40 }, (_, i) => lightAlpha("fire", i * 250, seed));
    expect(series(0.1)).not.toEqual(series(0.6));
  });
});

// owner's phone audit 2026-11-30: still villagers breathe, yet agree's still frame at clock 0 draws them at rest
test("breathScale is 1 at clock 0 for any phase, then swings within 1 to 1.015", () => {
  for (const phase of [0, 0.25, 0.5, 0.99]) expect(breathScale(0, phase)).toBe(1);
  const later = Array.from({ length: 200 }, (_, i) => breathScale(4000 + i * 37, 0.3));
  expect(Math.min(...later)).toBeGreaterThanOrEqual(1);
  expect(Math.max(...later)).toBeLessThanOrEqual(1.015 + 1e-9);
  expect(Math.max(...later) - Math.min(...later)).toBeGreaterThan(0.01);
});

// owner 2026-12-27: the cook and Tiggy pull on the sausages, each in turn, and a rest pose stands as painted
test("tugLean is 0 at clock 0 and at every rest pose, and leans both ways within its limit", () => {
  for (const cycle of [0, 1, 2, 8]) expect(tugLean(cycle * cycleMs())).toBeCloseTo(0, 9);
  const later = Array.from({ length: 100 }, (_, i) => tugLean(TUG.periodMs * (1 + i / 100)));
  expect(Math.max(...later)).toBeGreaterThan(TUG.deg / 2);
  expect(Math.min(...later)).toBeLessThan(-TUG.deg / 2);
  expect(Math.max(...later.map(Math.abs))).toBeLessThanOrEqual(TUG.deg * 1.1);
});
