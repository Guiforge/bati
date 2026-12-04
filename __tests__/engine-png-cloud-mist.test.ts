/** @jest-environment node */
// draw.ts's cloud layer, on the path png() calls (drawScene on a composed rich scene, the quality the CLI never asks
// for): a misty day's patches whiten the ground under them.
import { dayMood } from "@/src/engine/behaviour/mood";
import { isMist } from "@/src/engine/lighting/entities";
import { drawScene, type PngInput } from "@/tools/engine/png/draw";
import { sceneOf } from "@/tools/engine/scene-cmd";

const days = Array.from({ length: 30 }, (_, i) => i + 1);
const misty = days.find((d) => dayMood(d) === "misty") ?? 1;
const plain = days.find((d) => dayMood(d) !== "misty") ?? 1;
const scene = (day: number) =>
  sceneOf({ n: 12, light: "day", quality: "rich", day, band: null } as never);
const draw = (s: ReturnType<typeof scene>, ground = true) => {
  const input: PngInput = { light: "day", ground: [], scene: s, ambiance: null, scale: 0.05 };
  return drawScene(input, () => null, undefined, undefined).data.slice(0, ground ? undefined : 0);
};
const lit = (a: Uint8Array) => a.reduce((n, v) => n + (v > 0 ? 1 : 0), 0);

test("a misty day paints its patches over the bare ground", () => {
  const m = scene(misty);
  const p = scene(plain);
  expect(m.layers.cloudShadows.some(isMist)).toBe(true);
  expect(p.layers.cloudShadows.some(isMist)).toBe(false);
  const bare = (s: typeof m) => ({ ...s, layers: { ...s.layers, cloudShadows: [] } });
  expect(lit(draw(m))).toBeGreaterThan(lit(draw(bare(m))));
});
