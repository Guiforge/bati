/** @jest-environment node */
// G8L-33: the map's villagers and animals at two thirds of their painting, about their feet, their shadow with them;
// png's figures and the composer's residents read the same scale (the app's Actor reads figureScale too, agree holds it).
import * as content from "@/content/village/generated/index.node";
import { WALK } from "@/src/engine/behaviour/gait";
import { ART_CELL_PX, CELL_DP } from "@/src/engine/core/projection";
import {
  AIR_SCALE,
  CONTACT_SHADOW,
  FIGURE_HEIGHT,
  FIGURE_SCALE,
  FOOT_SHADOW,
  figureScale,
  footShadow,
} from "@/src/engine/scene/art";
import { SUN } from "@/src/engine/scene/shadows";
import { actorArt, actorsAt } from "@/tools/engine/png/actors";
import { appWave } from "@/tools/engine/png/lights";
import { sceneOf } from "@/tools/engine/scene-cmd";

const k = CELL_DP / ART_CELL_PX;

test("two thirds, birds aside", () => {
  expect(FIGURE_SCALE).toBeCloseTo(2 / 3, 10);
  expect([figureScale("trader"), figureScale("animal"), figureScale("air")]).toEqual([
    FIGURE_SCALE,
    FIGURE_SCALE,
    AIR_SCALE,
  ]);
});

test("a contact shadow is two thirds of a full figure's, cap included", () => {
  const full = (w: number) => Math.min(w * CONTACT_SHADOW.w, CONTACT_SHADOW.max);
  // G8L-41: the box is the contact stretched by the figure's cast (SUN.len x its height), so the contact is what is left
  const cast = SUN.len * FIGURE_HEIGHT * FOOT_SHADOW.cast;
  for (const w of [20, 40, 90])
    expect(footShadow([0, 0], w * FIGURE_SCALE).w - cast).toBeCloseTo(full(w) * FIGURE_SCALE, 6);
});

test("png's traders stand at two thirds of their painting", () => {
  const plan = appWave(12, "day");
  const traders = actorsAt(plan, "day", plan.startMs).filter((d) => d.kind === "trader");
  expect(traders.length).toBeGreaterThan(0);
  for (const d of traders) {
    // GAIT: the walk's strip is stored at 8 px per dp, its scale brings it back to the figures' 12
    const sheet = actorArt(d, "day")?.sheet;
    expect(sheet?.frames).toBe(WALK.frames);
    expect(d.box.h).toBeCloseTo((sheet?.frame[1] ?? 0) * k * (sheet?.scale ?? 1) * FIGURE_SCALE, 2);
  }
});

test("the residents stand at two thirds of their sheet", () => {
  const sheets = content.actorSheetsConfig() as unknown as Record<
    string,
    { idle: { day: { h: number }; scale?: number } }
  >;
  const residents = sceneOf({
    n: 12,
    light: "day",
    quality: "standard",
    day: 1,
  }).layers.objects.filter((e) => e.kind === "inhabitant" && e.slot[0]?.visual.endsWith(".idle"));
  expect(residents.length).toBeGreaterThan(0);
  for (const e of residents) {
    const s = sheets[e.configId]?.idle;
    expect(e.pose.h).toBeCloseTo((s?.day.h ?? 0) * k * (s?.scale ?? 1) * FIGURE_SCALE, 2);
  }
});
