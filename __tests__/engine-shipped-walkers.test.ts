/** @jest-environment node */
// G8L-28 pinned that nobody walks (WOW-CHECKLIST rule 5, 2026-11-26: no walk cycle convinced). G8L-49 brought the
// walkers back: quality.json's walkersPerWave is 2 on lite, 3 on standard, 4 on rich, and a planned wave sends no more
// than that. The walker mechanism keeps its own tests, on helpers/walkingContent's fixture.
import * as content from "@/content/village/generated/index.node";
import { planWave, waveInputFor } from "@/src/engine/behaviour/plan";
import { composeScene } from "@/src/engine/scene/compose";
import type { QualityLevel } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

const QUALITIES: QualityLevel[] = ["lite", "standard", "rich"];
const WALKERS: Record<QualityLevel, number> = { lite: 2, standard: 3, rich: 4 };

test("the shipped qualities send walkersPerWave 2, 3 and 4 everywhere, and a planned wave sends no more", () => {
  for (const q of QUALITIES) {
    expect(content.mapMeta.quality[q].walkersPerWave).toBe(WALKERS[q]);
    for (let n = 1; n <= 12; n++)
      expect(content.mapAt(n).quality[q].walkersPerWave).toBe(WALKERS[q]);
  }
  for (const n of [1, 6, 12])
    for (const light of ["day", "night"] as const)
      for (const q of QUALITIES) {
        const input = villageInput(n, light, null, q, 1);
        const scene = composeScene(input, content);
        const plan = planWave(
          waveInputFor({
            content,
            input,
            scene,
            startMs: 0,
            waveSinceMount: 0,
            start: {},
            party: false,
            favoured: null,
          }),
        );
        const walks = plan.actors.filter(
          (a) => a.kind === "trader" && a.segments.some((s) => s.state === "walk"),
        );
        expect(plan.walkers.length).toBeLessThanOrEqual(WALKERS[q]);
        expect({ n, light, q, walks: walks.map((a) => a.id).sort() }).toEqual({
          n,
          light,
          q,
          walks: [...plan.walkers].sort(),
        });
      }
});
