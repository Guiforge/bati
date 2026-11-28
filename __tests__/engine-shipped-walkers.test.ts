/** @jest-environment node */
// G8L-28: the shipped choice, pinned once. The owner's rule (WOW-CHECKLIST rule 5, 2026-11-26): nothing may slide or
// hop, so nobody walks until a real painted walk cycle exists; G8L-19c's walk pilot did not convince. What turns it back
// on: a painted walk cycle that passes the owner's look, then quality.json's walkersPerWave back to helpers/walkingContent's
// WALKERS (and this test with it). The walker mechanism keeps its tests, on that walking fixture.
import * as content from "@/content/village/generated/index.node";
import { planWave, waveInputFor } from "@/src/engine/behaviour/plan";
import { composeScene } from "@/src/engine/scene/compose";
import type { QualityLevel } from "@/src/engine/scene/types";
import { villageInput } from "@/tools/engine/scene-cmd";

const QUALITIES: QualityLevel[] = ["lite", "standard", "rich"];

test("the shipped qualities send nobody walking: walkersPerWave 0 everywhere, and a planned wave has no walker", () => {
  for (const q of QUALITIES) {
    expect(content.mapMeta.quality[q].walkersPerWave).toBe(0);
    for (let n = 1; n <= 12; n++) expect(content.mapAt(n).quality[q].walkersPerWave).toBe(0);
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
        expect({ n, light, q, walkers: plan.walkers, walks: walks.map((a) => a.id) }).toEqual({
          n,
          light,
          q,
          walkers: [],
          walks: [],
        });
      }
});
