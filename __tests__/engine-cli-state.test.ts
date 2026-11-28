/** @jest-environment node */
import { buildingCeiling } from "@/constants/buildingLevels";
import { buildingDefinitions } from "@/db/schema";
import { run } from "@/tools/engine/run";
import { ranksAt } from "@/tools/engine/scene-cmd";

const ceilingOf = (id: string) =>
  buildingCeiling({
    tier: buildingDefinitions[id as keyof typeof buildingDefinitions].tier,
    code: id,
  });

test.each([1, 6, 12])("player ranks at level %i are allowed and never above max", (n) => {
  const [max, player] = [ranksAt(n, "max"), ranksAt(n, "player")];
  expect(Object.keys(player)).toEqual(Object.keys(max));
  for (const [id, rank] of Object.entries(player)) {
    expect(rank).toBeGreaterThanOrEqual(1);
    expect(rank).toBeLessThanOrEqual(Math.max(1, Math.min(max[id] ?? 0, ceilingOf(id))));
  }
  expect(JSON.stringify(player) !== JSON.stringify(max)).toBe(n > 1);
});

test("a bad --state exits 2", () => {
  expect(run(["png", "--level", "1", "--state", "nope", "--out", "x.png"]).code).toBe(2);
});
