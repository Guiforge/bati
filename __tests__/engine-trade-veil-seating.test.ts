/** @jest-environment node */

import * as content from "@/content/village/generated/index.node";
import { planWave, waveInputFor } from "@/src/engine/behaviour/plan";
import { maxBases, sceneOf, villageInput } from "@/tools/engine/scene-cmd";

// the veil keeps traders off the fire's hidden cells; it must not seat fewer of them (the apprentice and the mason
// vanished when every place dodged veiled cells, because a moved stop lands on a host another figure already rests by)
const seated = (level: number, light: "day" | "night", veil: boolean) => {
  const full = sceneOf({ n: level, light, quality: "standard", day: 1, bases: maxBases(level) });
  const scene = veil ? full : { ...full, veil: undefined };
  const wave = planWave(
    waveInputFor({
      content,
      input: villageInput(level, light, null, "standard", 1),
      scene,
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

// Since 6ed44e655 a trader never spends a wave on a roof's veil (1) or a body mostly painted over (3), and since
// a82cca3da never under a rank coin (VEIL_COIN): the veil now decides which traders a wave can seat, so "the same
// traders" no longer holds (first at 6ed44e655: the porter out at 9 and 12). Pinned as measured on 2026-12-04, after
// a82cca3da; a change here is read before it is re-pinned.
const VEIL_MOVES: Record<number, { out: string[]; in: string[] }> = {
  1: { out: [], in: [] },
  // 2026-12-04, re-pinned as measured: the dropped resting figures move instead (placements.ts relocate) and take
  // other hosts from the traders
  6: { out: ["porter"], in: ["gleaner"] },
  9: { out: ["mason", "sage"], in: ["porter"] },
  12: { out: ["apprentice", "mason", "sage"], in: ["porter"] },
};
test.each([1, 6, 9, 12].flatMap((n) => [[n, "day"] as const, [n, "night"] as const]))(
  "level %i %s: the veil moves only the pinned traders",
  (level, light) => {
    const withVeil = seated(level, light, true);
    const without = seated(level, light, false);
    const name = (id: string) => id.replace("trader:", "");
    expect({
      out: without.filter((id) => !withVeil.includes(id)).map(name),
      in: withVeil.filter((id) => !without.includes(id)).map(name),
    }).toEqual(VEIL_MOVES[level]);
  },
);
