/** @jest-environment node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as content from "@/content/village/generated/index.node";
import type { Ladder } from "@/content/village/generated/types";
import { ART_CELL_PX, CELL_DP } from "@/src/engine/core/projection";
import { composeScene } from "@/src/engine/scene/compose";
import * as defaults from "@/tools/engine/building-defaults";
import { withBuildingDefaults } from "@/tools/engine/building-defaults";
import { buildings, pointsOf } from "@/tools/engine/generate";
import { villageInput } from "@/tools/engine/scene-cmd";
import { building as buildingSchema } from "@/tools/engine/schema/building";
import raw from "./fixtures/engine/defaults/building.json";
import handJson from "./fixtures/engine/defaults/hand.json";
import masksJson from "./fixtures/engine/defaults/masks.json";

type Points = Record<string, [number, number]>;
const masks = masksJson as unknown as { points: Points };
const hand = handJson as unknown as { points: Points };

// The first entry's `from` is deliberately not rank 1: the lights must copy it, not invent it.
const ladder: Ladder = [
  { stage: "rough", from: { rank: 3, base: 1 } },
  { stage: "solid", from: { rank: 6 } },
];
const chimney = { use: "smoke.chimney", at: "hand:chimney" };
const windows = (...keys: string[]) =>
  keys.map((k) => ({ kind: "window", at: `hand:${k}`, from: { rank: 3, base: 1 } }));

/** What readBuildings does: parse the raw file, then default from the merged points. */
const defaulted = (file: Record<string, unknown>, points: unknown) =>
  withBuildingDefaults(file, buildingSchema.parse(file), points as Points, ladder);

describe("building defaults", () => {
  test("a building stating nothing gets smoke at the chimney and a light per window", () => {
    const b = defaulted(raw, pointsOf(masks, {}).points);
    expect(b.effects).toEqual([chimney]);
    expect(b.lights).toEqual(windows("window0", "window1"));
  });

  // G8L-06: the night sprites paint their own windows, so the default lights stay content and no entity carries them
  test("the default window lights stay in the content, and the composed building carries none at night", () => {
    const b = defaulted(raw, pointsOf(masks, {}).points);
    expect(b.lights).toEqual([
      expect.objectContaining({ kind: "window", at: "hand:window0" }),
      expect.objectContaining({ kind: "window", at: "hand:window1" }),
    ]);
    const real = content.buildingOf("well");
    const patched = {
      ...content,
      buildingOf: (id: string) =>
        id === "well"
          ? { ...real, effects: b.effects, lights: b.lights }
          : content.buildingOf(id as never),
    } as unknown as typeof content;
    const scene = composeScene(villageInput(12, "night", ["well", 12], "standard", 1), patched, {
      bases: { well: 1 },
    });
    const well = Object.values(scene.layers)
      .flat()
      .find((e) => e.kind === "building" && e.configId === "well");
    assert(well);
    expect(well.traits.lights).toBeUndefined();
  });

  test("a file stating effects and lights keeps them exactly", () => {
    const stated = {
      ...raw,
      effects: [{ use: "smoke", at: "hand:chimney", count: 2 }],
      lights: [{ kind: "fire", at: "hand:window0", from: { rank: 9 } }],
    };
    const b = defaulted(stated, pointsOf(masks, {}).points);
    expect(b.effects).toEqual([{ use: "smoke", at: "hand:chimney", count: 2 }]);
    expect(b.lights).toEqual([{ kind: "fire", at: "hand:window0", from: { rank: 9 } }]);
  });

  test("stating an empty list is still stating it", () => {
    const b = defaulted({ ...raw, effects: [], lights: [] }, pointsOf(masks, {}).points);
    expect([b.effects, b.lights]).toEqual([[], []]);
  });

  test("hand.json overriding the chimney keeps the name, and a hand-only window counts", () => {
    const points = pointsOf(masks, hand).points;
    expect(points.chimney).toEqual([111, 222]);
    const b = defaulted(raw, points);
    expect(b.effects).toEqual([chimney]);
    expect(b.lights).toEqual(windows("window0", "window1", "window2"));
  });

  test("a building with no points gets no effects and no lights", () => {
    const b = defaulted(raw, pointsOf({}, {}).points);
    expect([b.effects, b.lights]).toEqual([[], []]);
  });

  test("the default window lights carry no byDay, so none burns by day", () => {
    const b = defaulted(raw, pointsOf(masks, {}).points);
    expect(b.lights.some((l) => "byDay" in (l as object))).toBe(false);
    const real = content.buildingOf("well");
    const patched = {
      ...content,
      buildingOf: (id: string) =>
        id === "well" ? { ...real, lights: b.lights } : content.buildingOf(id as never),
    } as unknown as typeof content;
    const scene = composeScene(villageInput(12, "day", ["well", 12], "standard", 1), patched, {
      bases: { well: 1 },
    });
    const well = Object.values(scene.layers)
      .flat()
      .find((e) => e.kind === "building" && e.configId === "well");
    assert(well);
    expect(well.traits.lights).toBeUndefined();
  });

  test("the generator defaults every building it parses, through this one function", () => {
    // buildings() reads once: no test above this one may warm its cache.
    // A sentinel return proves the generator keeps what the function gives back.
    const sentinel = [{ use: "smoke", at: "hand:sentinel" }];
    const spy = jest
      .spyOn(defaults, "withBuildingDefaults")
      .mockImplementation((_r, d) => ({ ...d, effects: sentinel }));
    const built = buildings();
    const ids = Object.keys(built);
    for (const id of ids) expect(built[id]?.effects).toEqual(sentinel);
    expect(spy.mock.calls.map(([r]) => (r as { id: string }).id)).toEqual(ids);
    expect(ids).toEqual([...content.buildingIds]);
    // The file as written (not the parsed building, which states every field), the merged points, the real ladder.
    for (const [r, data, points, ladder] of spy.mock.calls) {
      const id = (r as { id: string }).id;
      const file = `content/village/buildings/${id}/building.json`;
      expect(r).toEqual(JSON.parse(readFileSync(file, "utf8")));
      expect(data).toEqual(buildingSchema.parse(r));
      expect(points).toEqual(content.buildingOf(id as never).hand.points);
      expect(ladder).toEqual(content.buildingOf(id as never).ladder);
    }
    spy.mockRestore();
  });

  test("the composed building entity's traits.effects name smoke.chimney at the chimney point", () => {
    const points = pointsOf(masks, {}).points;
    const b = defaulted(raw, points);
    expect(b.effects).toEqual([chimney]);
    const real = content.buildingOf("well");
    const patched = {
      ...content,
      buildingOf: (id: string) =>
        id === "well"
          ? { ...real, effects: b.effects, hand: { ...real.hand, points } }
          : content.buildingOf(id as never),
    } as unknown as typeof content;
    const scene = composeScene(villageInput(12, "night", ["well", 12], "standard", 1), patched, {
      bases: { well: 1 },
    });
    const well = Object.values(scene.layers)
      .flat()
      .find((e) => e.kind === "building" && e.configId === "well");
    assert(well);
    const k = (real.scale * CELL_DP) / ART_CELL_PX;
    const r3 = (n: number) => Math.round(n * 1e3) / 1e3;
    const at = [r3(well.pose.x + 100 * k), r3(well.pose.y + 200 * k)];
    const one = (n: number) => ({
      id: `building:well/fx_chimney_smoke_chimney_${n}`,
      use: "smoke.chimney",
      kind: "particles",
      family: "smoke",
      at,
      // G8L-19: a particle field's discs per layer host, the preset's count
      count: 2,
    });
    expect(well.traits.effects).toEqual([one(0), one(1)]);
  });
});
