/** @jest-environment node */
import * as content from "@/content/village/generated/index.node";
import type { MasksOf } from "@/src/engine/behaviour/placements";
import { composeScene } from "@/src/engine/scene/compose";
import { villageInput } from "@/tools/engine/scene-cmd";

const input = villageInput(12, "day", null, "standard", 1);
const coins = (masks?: MasksOf) =>
  composeScene(input, content, { index: "dev", masks })
    .layers.overlay.filter((e) => e.slot[0]?.visual === "plaque")
    .map((e) => e.configId);

// every building's painting reads as one solid block over its own box
const solid = { w: 1, h: 1, bits: Uint8Array.of(1) };
const everywhere = (() => new Proxy({}, { get: () => solid })) as unknown as MasksOf;

test("a coin whose every spot sits on a neighbour's painting is not shown", () => {
  const free = coins();
  const covered = coins(everywhere);
  expect(free.length).toBeGreaterThan(0);
  expect(covered.length).toBeLessThan(free.length);
});
