/**
 * @jest-environment node
 */
import { EFFECT_KINDS } from "@/src/engine/effects/registry";

// G8L-28: the registry lists the kinds; what each mounts is costs.ts's (engine-scene-kinds, the render audit)
describe("effect registry", () => {
  test("the eight kinds, once each", () => {
    expect([...EFFECT_KINDS]).toEqual([
      "sheet",
      "particles",
      "glow",
      "rotate",
      "sway",
      "shimmer",
      "magic",
      "rig",
    ]);
  });
});
