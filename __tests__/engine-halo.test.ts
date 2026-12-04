import { haloStops } from "@/src/engine/effects/halo";

describe("haloStops", () => {
  const stops = haloStops(4, 3);
  test("starts at its peak, ends clear, never rises", () => {
    expect(stops).toHaveLength(6);
    expect(stops[0]?.alpha).toBeGreaterThan(0.5);
    expect(stops.at(-1)).toEqual({ at: 1, alpha: 0 });
    stops.slice(1).forEach((s, i) => {
      expect(s.alpha).toBeLessThanOrEqual((stops[i]?.alpha ?? 0) + 1e-9);
    });
  });
  test("is partial at the disc's edge", () => {
    const edge = 4 / (4 + 9);
    const near = stops.reduce((a, b) => (Math.abs(b.at - edge) < Math.abs(a.at - edge) ? b : a));
    expect(near.alpha).toBeGreaterThan(0.1);
    expect(near.alpha).toBeLessThan(0.9);
  });
});
