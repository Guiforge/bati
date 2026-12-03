/** @jest-environment node */

import * as content from "@/content/village/generated/index.node";
import { planWave, waveInputFor } from "@/src/engine/behaviour/plan";
import { maxBases, sceneOf, villageInput } from "@/tools/engine/scene-cmd";

// the veil keeps traders off the fire's hidden cells; it must not seat fewer of them (the apprentice and the mason
// vanished when every place dodged veiled cells, because a moved stop lands on a host another figure already rests by)
const seated = (level: number, light: "day" | "night", veil: boolean) => {
  const scene = sceneOf({ n: level, light, quality: "standard", day: 1, bases: maxBases(level) });
  const wave = planWave(
    waveInputFor({
      content,
      input: villageInput(level, light, null, "standard", 1),
      scene: veil ? scene : { ...scene, veil: undefined },
      startMs: 0,
      waveSinceMount: 0,
      start: {},
      party: false,
      favoured: null,
      last: undefined,
    } as never),
  );
  return wave.actors
    .filter((a) => a.kind === "trader")
    .map((a) => a.id)
    .sort();
};

test.each([1, 6, 9, 12].flatMap((n) => [[n, "day"] as const, [n, "night"] as const]))(
  "level %i %s seats the same traders with the veil as without",
  (level, light) => {
    expect(seated(level, light, true)).toEqual(seated(level, light, false));
  },
);
