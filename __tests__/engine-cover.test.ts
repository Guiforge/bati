/** @jest-environment node */
import { coverAt } from "@/tools/engine/cover";
import { renderInstalled } from "@/tools/engine/png/index";

// Bakes and decodes PNGs, which CI runs once the render libraries are installed.
jest.setTimeout(60_000);

// The share of a building's painted pixels later sprites may hide, at any level (G8L-14). A ratchet: set at the
// measured worst after the layout fix (quarry at levels 10 to 12, behind the training ground, the archery range and
// the hall). Lower it when a move frees a trophy, never raise it to let one pass.
const CEILING = 0.187;

// CI does not run `npm run render:setup`: this reads the decoded art, so it runs wherever the renderer is installed.
const withRender = renderInstalled() ? test : test.skip;

describe("no trophy hides behind another sprite (G8L-14)", () => {
  withRender.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])(
    "level %i: no building has more than CEILING of its painted pixels hidden",
    (level) => {
      const all = Object.entries(coverAt(level));
      const over = all
        .filter(([, c]) => c.hidden > CEILING)
        .map(([id, c]) => ({ id, hidden: c.hidden, by: c.by }));
      // the measure sees every standing building, each with pixels of its own
      expect([all.length >= 5, all.every(([, c]) => c.px > 0), over]).toEqual([true, true, []]);
    },
  );
});
