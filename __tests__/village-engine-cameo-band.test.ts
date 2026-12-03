// Where the Village's figure stands (src/village/cameoAnchor.ts): inside the painting, above the title.
import assert from "node:assert/strict";
import { cameoBand, TITLE_BLOCK } from "@/src/village/cameoAnchor";

describe("cameo band", () => {
  it("stays inside the painting, above the title block, on every window it can be given", () => {
    for (const hero of [390, 520, 700]) {
      const band = cameoBand(hero, 47, hero);
      assert(band);
      expect(band.top).toBeGreaterThanOrEqual(47);
      // The title block: nothing the zone covers is a card or the village name.
      expect(band.top + band.height).toBeLessThanOrEqual(hero - TITLE_BLOCK);
      expect(band.figureHeight).toBeLessThanOrEqual(band.height);
    }
  });

  it("gives no band to a hero too short to hold a figure, rather than one over the title", () => {
    expect(cameoBand(224, 47, 360)).toBeNull();
  });

  it("is a figure, not a takeover: under half the column wide", () => {
    const band = cameoBand(700, 24, 700);
    assert(band);
    expect(band.figureHeight * 0.75).toBeLessThan(700 * 0.5);
  });
});
