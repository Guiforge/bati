/** @jest-environment node */
// Before the map's first layout the camera is the raw frame, zoom 0 (useCamera): a medal's 1 / zoom and the coins' fades
// must not reach the native side as Infinity or NaN (village-engine-finite-svg held it on the first render).
import { liveZoom, medalFade, plaqueFade } from "@/src/engine/scene/overlay";

describe("liveZoom", () => {
  test("a zoom the camera holds is kept, an unframed or absent one is 1", () => {
    expect([liveZoom(0.69), liveZoom(1.36)]).toEqual([0.69, 1.36]);
    expect([liveZoom(0), liveZoom(undefined), liveZoom(Number.NaN), liveZoom(-1)]).toEqual([
      1, 1, 1, 1,
    ]);
  });

  test("the fades and the medal's scale are finite on a camera not framed yet", () => {
    const z = liveZoom(0);
    expect(Number.isFinite(1 / z)).toBe(true);
    expect(Number.isFinite(medalFade(z, 0.69, false))).toBe(true);
    expect(Number.isFinite(plaqueFade(z, 0.69, false))).toBe(true);
  });
});
