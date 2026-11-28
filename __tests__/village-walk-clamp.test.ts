// G8L-93: pinched in, the town's lowest foot never sits higher than 85 % of the map area (camera.ts townInto).
import { townInto } from "@/src/engine/core/camera";

const area = { w: 412, h: 775 };
const town = { box: { x: -200, y: -300, w: 400, h: 600 }, opening: 0.7, bottom: 80 };
/** The foot's screen y, in dp from the area's top, for a camera at (zoom, y). */
const footAt = (c: { zoom: number; y: number }) =>
  c.zoom * (town.box.y + town.box.h - c.y) + area.h / 2;

describe("townInto, the foot rule", () => {
  test("a camera panned south is brought back until the foot sits at 85 % of the area", () => {
    const c = townInto({ zoom: 1.15, x: 0, y: 380 }, town, area);
    expect(footAt(c)).toBeCloseTo(0.85 * area.h, 6);
  });

  test("a camera with the foot already low is left where it is", () => {
    expect(townInto({ zoom: 1.15, x: 0, y: 0 }, town, area).y).toBe(0);
  });

  test("at the opening only the island clamps", () => {
    expect(townInto({ zoom: 0.7, x: 0, y: 380 }, town, area).y).toBe(380);
  });

  test("the north limit wins over the foot when the two cannot both hold", () => {
    // a low flat town under a tall title: the view's top stays on the town's grown box, the foot sits higher than 85 %
    const flat = { ...town, box: { x: -200, y: 0, w: 400, h: 20 }, bottom: 400 };
    const c = townInto({ zoom: 3, x: 0, y: 500 }, flat, area);
    const vh = (area.h - flat.bottom) / 3;
    const north = flat.box.y - 0.15 * vh + (flat.box.h + 0.3 * vh) - vh / 2 + flat.bottom / 6;
    expect(c.y).toBeCloseTo(north, 6);
    expect(c.zoom * (20 - c.y) + area.h / 2).toBeLessThan(0.85 * area.h);
  });
});
