/** @jest-environment node */
import * as content from "@/content/village/generated/index.node";
import { AGREE_LEVELS, type AgreeDeps, missingLights, runAgree } from "@/tools/engine/agree";
import type { Scenes } from "@/tools/engine/atelier";
import { drawScene } from "@/tools/engine/png/draw";
import { drawnBoxes, partBoxes } from "@/tools/engine/png/resolve";
import { maxBases, sceneOf } from "@/tools/engine/scene-cmd";

// The app's rule: one light per door stop (probed at its middle instant), plus one per artless air actor.
// G8L-19: the farmer lives at the well and the herbalist at the tent: the night wave stops at the grove, twice at the forge at 6
// wave 6: the fireflies are gone (G8L-19c, WOW rule 2: no code-drawn dot); the standing traders stop twice at the windmill
// at 6, and at 12 at the well and the observatory too (6: windmill, grove, forge x2, 2 fireflies; 12: arena, windmill, grove,
// forge, watchtower, 2 fireflies before)
// G8L-49 (walkers back, capped by quality.json walkersPerWave: standard 3): the stops that light a door are the day-1
// night plan's, 5 at 6 (grove twice, windmill, forge, well) and 4 at 12 (grove, windmill, well twice)
// 2026-12-04: moved by the same door-stop lots as engine-png-lights (from 3c4251db2 on), re-pinned as measured: 6 at
// 6 (the armory's door among them), 3 at 12
// 2026-12-04: 3 at 6 since the resting figures the one-per-building rule dropped move instead (placements.ts
// relocate): the well, the forge and the armory have a resident, so no trader stops at their doors that night
const LIGHTS: Record<number, string[]> = {
  // 2026-12-27: 4 at 6 (3 before), the armory's door again: planTrades keeps a goal shut while another still works on it
  // and prefers clear cells (trade.ts), so the night wave stops elsewhere; with the old trade.ts the old list holds
  // 2026-12-28: the armory's door at 6 and the farm's at 12 before: more places are shared (trade.json sharedPlaces) and
  // a dropped talking pair moves its two talkers (placements.ts relocate), so other cells are free
  6: [
    "building:druid_grove/door",
    "building:druid_grove/door",
    "building:druid_grove/door",
    "building:windmill/door",
  ],
  12: ["building:armory/door", "building:well/door", "building:champion_arena/door"],
};

describe("missingLights: the app's lights against png's drawing", () => {
  test.each([6, 12])("level %i: every light is drawn, none missing", (n) => {
    expect(missingLights(n)).toEqual({ lights: LIGHTS[n]?.length, missing: [] });
  });

  test.each([6, 12])("level %i: a draw that ignores the plan misses every light", (n) => {
    const blind: typeof drawScene = (input, ...rest) => {
      const { plan: _plan, ...without } = input;
      return drawScene(without, ...rest);
    };
    const r = missingLights(n, blind);
    expect([r.lights, r.missing.map((m) => m.id).sort()]).toEqual([
      LIGHTS[n]?.length,
      [...(LIGHTS[n] ?? [])].sort(),
    ]);
  });

  test("runAgree fails with code 1 when png misses a light, the miss in every scene", () => {
    const miss = { id: "x/door", t: 0, at: [0, 0] as [number, number] };
    const area = { w: 1080 / 2.625, h: 2400 / 2.625 };
    const fake: AgreeDeps = {
      draw: (n) => `/tmp/agree-${n}.png`,
      lights: () => ({ lights: 1, missing: [miss] }),
      appBoxes: (levels) => {
        const scenes: Scenes = {};
        for (const n of levels) {
          // 50b1e1f2d: the max hero's bases appWave plans on
          const scene = sceneOf({
            n,
            light: "day",
            quality: "standard",
            day: 1,
            bases: maxBases(n),
          });
          scenes[String(n)] = {
            boxes: { ...drawnBoxes(scene, "day", content), ...partBoxes(scene, "day", content) },
            area,
          };
        }
        return { code: 0, scenes };
      },
    };
    const r = runAgree(["--json"], fake);
    const out = JSON.parse(r.stdout);
    expect([r.code, out.ok]).toEqual([1, false]);
    expect(
      out.scenes.map((s: { level: number; lights: number; missingLights: unknown }) => [
        s.level,
        s.lights,
        s.missingLights,
      ]),
    ).toEqual(AGREE_LEVELS.map((n) => [n, 1, [miss]]));
  });
});
