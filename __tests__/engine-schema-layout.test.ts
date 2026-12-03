/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateContent } from "@/tools/engine/validate";

// `found` is the JSON text of the offending value (`"lava"` keeps its quotes), null when the key is missing.
const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, "fixtures/engine/content", name), "utf8"));
const errorsOf = (name: string) => validateContent("layout", fixture(name));

// The zoom block every layout carries; each test replaces the fixture's own.
const ZOOM = {
  frameMargin: 0.95,
  openingSpan: [291, 342, 402, 472, 477, 518, 562, 562, 578, 578, 578, 578], // G8L-26: [386,386,431,442,480,521,562x6] -> new span, final layout and landmarks
  openingFloor: [0.69, 0.69, 0.69, 0.69, 0.69, 0.69, 0.69, 0.625, 0.615, 0.615, 0.615, 0.615], // 52c3c049d: levels 8 to 12 may pull back further
  openingLift: [30, 0, 0, 0, 0, 0, 8, 14, 25, 25, 25, 25], // lot D, 2026-12-01: a ramp from 7 (the keep extends the town south) to 25 dp at 9, where it saturates; 30 at 1 lifts the camp off the title
  groundPxPerDp: 4,
  steps: [0.6, 1, 1.75, 2.667],
  decode: [0.636, 0.7, 1.75, 2.2], // perf plan, DECISIONS row 10: level 1 at 0.7, native at the opening zoom 0.69
  hysteresis: 0.06,
  worldDecode: { outer: 0.5, inner: 0.7, innerNight: 0.5 }, // perf plan 1.2, DECISIONS rows 2 and 7: world tiles decoded smaller
};
const withZoom = (zoom: unknown) => ({ ...(fixture("layout.json") as object), zoom });

describe("layout.json zoom", () => {
  test("a layout with the zoom block has no error", () => {
    expect(validateContent("layout", withZoom(ZOOM))).toEqual([]);
  });

  test("a frame margin of 1 is accepted", () => {
    expect(validateContent("layout", withZoom({ ...ZOOM, frameMargin: 1 }))).toEqual([]);
  });

  test.each([0, 1.01])("a frame margin of %s is reported at frameMargin", (m) => {
    expect(validateContent("layout", withZoom({ ...ZOOM, frameMargin: m }))).toEqual([
      { path: "layout.zoom.frameMargin", expected: expect.any(String), found: String(m) },
    ]);
  });

  test("a zoom block without frameMargin is reported at frameMargin with found null", () => {
    const { frameMargin: _m, ...bare } = ZOOM;
    expect(validateContent("layout", withZoom(bare))).toEqual([
      { path: "layout.zoom.frameMargin", expected: expect.any(String), found: null },
    ]);
  });

  test("a decode list of another length than steps is reported at decode", () => {
    expect(validateContent("layout", withZoom({ ...ZOOM, decode: [0.636, 1.06, 1.75] }))).toEqual([
      { path: "layout.zoom.decode", expected: expect.any(String), found: "[0.636,1.06,1.75]" },
    ]);
  });

  test("a step that does not increase is reported at its index", () => {
    expect(validateContent("layout", withZoom({ ...ZOOM, steps: [0.6, 1, 1, 2.667] }))).toEqual([
      { path: "layout.zoom.steps.2", expected: expect.any(String), found: "1" },
    ]);
  });

  test("a single step is reported at steps", () => {
    expect(validateContent("layout", withZoom({ ...ZOOM, steps: [1], decode: [1.06] }))).toEqual([
      { path: "layout.zoom.steps", expected: expect.any(String), found: "[1]" },
    ]);
  });

  test("a hysteresis of 1 is reported at hysteresis", () => {
    expect(validateContent("layout", withZoom({ ...ZOOM, hysteresis: 1 }))).toEqual([
      { path: "layout.zoom.hysteresis", expected: expect.any(String), found: "1" },
    ]);
  });

  test("a layout without zoom is reported at zoom with found null", () => {
    const { zoom: _, ...without } = fixture("layout.json") as Record<string, unknown>;
    expect(validateContent("layout", without)).toContainEqual(
      expect.objectContaining({ path: "layout.zoom", found: null }),
    );
  });

  test("the committed layout.json carries the zoom block and validates clean", () => {
    const real = JSON.parse(
      readFileSync(join(__dirname, "../content/village/map/layout.json"), "utf8"),
    );
    expect(real.zoom).toEqual(ZOOM);
    expect(validateContent("layout", real)).toEqual([]);
  });
});

describe("layout.json zoom.groundPxPerDp", () => {
  const withGround = (zoom: unknown) => ({ ...(fixture("layout.json") as object), zoom });
  test("a zoom block without groundPxPerDp is reported with found null", () => {
    const { groundPxPerDp: _g, ...bare } = ZOOM;
    expect(validateContent("layout", withGround(bare))).toEqual([
      { path: "layout.zoom.groundPxPerDp", expected: expect.any(String), found: null },
    ]);
  });
  test.each([2.5, 0])("a groundPxPerDp of %s is reported at groundPxPerDp", (v) => {
    expect(validateContent("layout", withGround({ ...ZOOM, groundPxPerDp: v }))).toEqual([
      { path: "layout.zoom.groundPxPerDp", expected: expect.any(String), found: String(v) },
    ]);
  });
  test("a groundPxPerDp of 3 is accepted", () => {
    expect(validateContent("layout", withGround({ ...ZOOM, groundPxPerDp: 3 }))).toEqual([]);
  });
});

describe("layout.json schema", () => {
  test("a well-formed layout has no error", () => {
    expect(errorsOf("layout.json")).toEqual([]);
  });

  test("a ground kind outside the eight kinds is reported at its cell", () => {
    expect(errorsOf("layout.unknown-ground.json")).toEqual([
      expect.objectContaining({ path: "layout.ground.1.2", found: '"lava"' }),
    ]);
  });

  test("a ground row of the wrong length is reported at its row", () => {
    expect(errorsOf("layout.short-row.json")).toEqual([
      expect.objectContaining({ path: "layout.ground.2", found: "3" }),
    ]);
  });

  test("a village level above 12 is reported at its cell", () => {
    expect(errorsOf("layout.level-range.json")).toEqual([
      expect.objectContaining({ path: "layout.levels.0.1", found: "13" }),
    ]);
  });

  test("a placement outside the grid is reported at its index", () => {
    expect(errorsOf("layout.plot-outside.json")).toEqual([
      expect.objectContaining({ path: "layout.placements.1.at", found: "[5,0]" }),
    ]);
  });

  test("a building placed twice is reported at layout.placements", () => {
    expect(errorsOf("layout.duplicate-placement.json")).toEqual([
      {
        path: "layout.placements.2.building",
        expected: "a building placed once",
        found: '"forge"',
      },
    ]);
  });

  test("a layout with the old plots record is rejected", () => {
    const { placements: _, ...rest } = fixture("layout.json") as Record<string, unknown>;
    const paths = validateContent("layout", {
      ...rest,
      plots: { campfire: [0, 0], forge: [1, 1] },
    }).map((e) => e.path);
    expect(paths).toContain("layout.placements");
  });

  test("an access path off the drawn paths, or with a gap, is reported at its cell (G8L-18b)", () => {
    const base = fixture("layout.json") as { island: Record<string, unknown> };
    // [0,0] is a path; [1,0] is a tree, next to it; [1,2] is grass, two cells from [1,0]
    const at = (forge: number[][]) =>
      validateContent("layout", { ...base, island: { ...base.island, access: { forge } } });
    expect(at([[0, 0]])).toEqual([]);
    expect(
      at([
        [0, 0],
        [1, 0],
        [1, 2],
      ]),
    ).toEqual([
      expect.objectContaining({ path: "layout.island.access.forge.1", found: '"tree"' }),
      expect.objectContaining({ path: "layout.island.access.forge.2", found: '"grass"' }),
      expect.objectContaining({ path: "layout.island.access.forge.2", found: "[1,2]" }),
    ]);
  });

  test("a size that is not a positive integer is reported at size", () => {
    expect(errorsOf("layout.bad-size.json")).toContainEqual(
      expect.objectContaining({ path: "layout.size", found: "0" }),
    );
  });

  test("a missing key is reported at its path with found null", () => {
    expect(errorsOf("layout.missing-rampart.json")).toContainEqual(
      expect.objectContaining({ path: "layout.rampart", found: null }),
    );
  });

  // Cross-reference rules: one fixture each, built from layout.json.
  const rule = (name: string, fixtureName: string, path: string, found: string) =>
    test(name, () => {
      expect(errorsOf(fixtureName)).toEqual([{ path, expected: expect.any(String), found }]);
    });

  rule(
    "a steps code absent from placements is reported at its code",
    "layout.steps-unknown-code.json",
    "layout.steps.ghost",
    "3",
  );
  rule(
    "an island.access code absent from placements is reported at its code",
    "layout.access-unknown-code.json",
    "layout.island.access.ghost",
    "[[0,1]]",
  );
  rule(
    "a districts.trade code absent from placements is reported at its code",
    "layout.trade-unknown-code.json",
    "layout.districts.trade.ghost",
    '"crafts"',
  );
  rule(
    "an island.access cell outside the grid is reported at its cell",
    "layout.access-outside.json",
    "layout.island.access.forge.1",
    "[5,5]",
  );
  rule(
    "a rampart cell outside the grid is reported at its cell",
    "layout.rampart-outside.json",
    "layout.rampart.1",
    "[7,0]",
  );
  rule(
    "a northStreet cell outside the grid is reported at its cell",
    "layout.north-outside.json",
    "layout.northStreet.cells.1",
    "[0,-9]",
  );
  rule(
    "a grandRoute gate outside the grid is reported at gate",
    "layout.gate-outside.json",
    "layout.grandRoute.gate",
    "[9,0]",
  );
});
