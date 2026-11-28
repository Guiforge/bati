/** @jest-environment node */
// Owner, 2026-11-28: a ready pin keeps off another building's coin. Level 12 with three ready (png --ready 3): the
// archery range's pin hung 13 map dp over the well's medal and read as the well being ready.
import * as content from "@/content/village/generated/index.node";
import { buildingCodes } from "@/db/schema";
import { drawnMedal, drawnPin, PIN_APART } from "@/src/engine/scene/overlay";
import { ranksAt, sceneOf } from "@/tools/engine/scene-cmd";

type R = { x: number; y: number; w: number; h: number };
const gap = (a: R, b: R) =>
  Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), b.y - (a.y + a.h), a.y - (b.y + b.h));

test.each([10, 11, 12])(
  "level %i, three ready: a pin stands PIN_APART off every medal and pin",
  (n) => {
    const ranks = ranksAt(n, "hero");
    const ready = content.buildingIds
      .filter((id) => (buildingCodes as readonly string[]).includes(id) && (ranks[id] ?? 0) >= 1)
      .slice(0, 3);
    const scene = sceneOf({
      n,
      light: "day",
      quality: "standard",
      day: 1,
      state: "hero",
      growth: { masked: [], sites: [], phase: "idle", ready: ready as never },
    });
    const all = Object.values(scene.layers)
      .flat()
      .filter((e) => e.kind === "overlay");
    const pins = all.filter((e) => e.slot[0]?.visual === "hammer");
    expect(pins).toHaveLength(3);
    const others = (id: string | undefined) => [
      ...all
        .filter((e) => e.slot[0]?.visual === "medal" && e.configId !== id)
        .map((m) => drawnMedal(m.pose)),
      ...pins.filter((q) => q.configId !== id).map((q) => drawnPin(q.pose)),
    ];
    for (const p of pins)
      for (const o of others(p.configId))
        expect(gap(drawnPin(p.pose), o)).toBeGreaterThanOrEqual(PIN_APART - 1e-6);
  },
);
