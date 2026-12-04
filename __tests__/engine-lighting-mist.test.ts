/** @jest-environment node */
// lighting/entities.ts mistEntities, on the path the app calls (composeScene): on a misty day, by day, at rich, three
// mist patches in the cloud layer, off the built area, the same for the same day.

import { dayMood } from "@/src/engine/behaviour/mood";
import { isMist, MIST } from "@/src/engine/lighting/entities";
import type { Scene } from "@/src/engine/scene/types";
import { sceneOf } from "@/tools/engine/scene-cmd";

const days = Array.from({ length: 30 }, (_, i) => i + 1);
const misty = days.filter((d) => dayMood(d) === "misty");
const plain = days.find((d) => dayMood(d) !== "misty") ?? 0;
const at = (day: number, light: "day" | "night" = "day", quality = "rich", n = 12) =>
  sceneOf({ n, light, quality, day, band: null } as never);
const mist = (s: Scene) => s.layers.cloudShadows.filter(isMist);
const meets = (
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test("the first 30 days hold misty days and other days", () => {
  expect(misty.length).toBeGreaterThan(0);
  expect(plain).toBeGreaterThan(0);
});

test.each([1, 6, 12])(
  "level %i, misty days: three patches of MIST's size, none over a building's box",
  (n) => {
    for (const day of misty.slice(0, 3)) {
      const s = at(day, "day", "rich", n);
      const patches = mist(s);
      expect(patches.map((p) => p.configId)).toEqual(["mist_0", "mist_1", "mist_2"]);
      for (const p of patches) expect(p.pose).toMatchObject({ w: MIST.w, h: MIST.h });
      const buildings = s.layers.objects.filter((e) => e.kind === "building");
      expect(buildings.length).toBeGreaterThan(0);
      const hits = patches.flatMap((p) =>
        buildings.filter((b) => meets(p.pose, b.pose)).map((b) => `${p.configId} ${b.id}`),
      );
      expect(hits).toEqual([]);
    }
  },
);

test("a day keeps its mist: the same day composes the same patches", () => {
  const day = misty[0] ?? 0;
  expect(mist(at(day)).map((p) => p.pose)).toEqual(mist(at(day)).map((p) => p.pose));
});

test("no mist on another day, at night, or below rich (no cloud shadows there)", () => {
  const day = misty[0] ?? 0;
  expect(mist(at(plain))).toEqual([]);
  expect(mist(at(day, "night"))).toEqual([]);
  expect(mist(at(day, "day", "standard"))).toEqual([]);
  expect(mist(at(day, "day", "lite"))).toEqual([]);
});
