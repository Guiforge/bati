// L6-T21: the view the iso map keeps when the area turns.
import { type Limites, ramener, vueApresRedimension } from "@/components/village/iso/navigation";

const limites = (w: number, h: number): Limites => ({
  ile: { x0: -300, x1: 300, y0: -200, y1: 200 },
  w,
  h,
  zmin: 0.5,
  zmax: 3,
});

describe("vueApresRedimension", () => {
  const ancien = { zoom: 1, x: 0, y: -20 };
  const nouveau = { zoom: 0.7, x: 0, y: 0 };
  it("an untouched view takes the new framing", () => {
    expect(vueApresRedimension({ ...ancien, x: 0.2 }, ancien, nouveau, limites(500, 300))).toEqual(
      nouveau,
    );
  });
  it("a moved view keeps its point and zoom when they fit the new area", () => {
    const v = { zoom: 1.5, x: 40, y: 30 };
    expect(vueApresRedimension(v, ancien, nouveau, limites(500, 300))).toEqual(v);
  });
  it("a moved view is held inside the new limits", () => {
    const v = { zoom: 5, x: 4000, y: 0 };
    const l = limites(500, 300);
    const r = vueApresRedimension(v, ancien, nouveau, l);
    expect(r).toEqual(ramener(v, l));
    expect(r.zoom).toBe(3);
    expect(r.x).toBeLessThan(4000);
  });
});
