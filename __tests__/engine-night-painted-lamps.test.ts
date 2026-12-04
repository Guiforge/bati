/** @jest-environment node */
// night-light.ts emittersOf reads the lamps a level's ground paint declares (ground-paint.json `lamps`, G8L-83), and
// schema/groundPaint.ts refuses a lamp whose range runs backwards. The shipped paint declares none today, so the paint is
// replaced here by one that does, on the path the bake calls (emittersOf with the scene's level).
jest.mock("@/tools/engine/ground-paint", () => ({
  ...jest.requireActual("@/tools/engine/ground-paint"),
  loadGroundPaint: () => ({
    day: [],
    night: [],
    lamps: [
      { at: [10, 20], from: 5, until: 9, note: "a lamp among the stalls" },
      { at: [-3, 4], from: 8, until: 12, note: "another" },
    ],
  }),
}));

import { emittersOf } from "@/tools/engine/night-light";
import { validateContent } from "@/tools/engine/validate";

describe("painted lamps", () => {
  test("a level reads the lamps whose range holds it, each a warm pool at its place", () => {
    expect(emittersOf([], 4)).toEqual([]);
    const at6 = emittersOf([], 6);
    expect(at6.map((e) => [e.x, e.y, e.src])).toEqual([[10, 20, "lamp:10,20"]]);
    expect(at6[0]?.r).toBeGreaterThan(0);
    expect(at6[0]?.p).toBeGreaterThan(0);
    expect(emittersOf([], 9).map((e) => e.src)).toEqual(["lamp:10,20", "lamp:-3,4"]);
    expect(emittersOf([], 13)).toEqual([]);
  });

  test("no level, no painted lamp", () => {
    expect(emittersOf([])).toEqual([]);
  });
});

describe("ground-paint schema, lamps", () => {
  const paint = (lamp: object) => ({ day: [], night: [], lamps: [lamp] });

  test("a lamp with a range and a note is accepted", () => {
    expect(
      validateContent("ground-paint", paint({ at: [1, 2], from: 3, until: 3, note: "x" })),
    ).toEqual([]);
  });

  test("a lamp whose range runs backwards is refused, naming until", () => {
    const errors = validateContent(
      "ground-paint",
      paint({ at: [1, 2], from: 4, until: 3, note: "x" }),
    );
    expect(errors.map((e) => e.path)).toContain("ground-paint.lamps.0.until");
  });
});
