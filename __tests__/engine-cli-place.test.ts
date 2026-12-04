/** @jest-environment node */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkPlacement, type Decor, placeCells } from "@/tools/engine/placement-check";
import type { LayoutData } from "@/tools/engine/places-check";
import { run } from "@/tools/engine/run";

const FIX = "__tests__/fixtures/engine/content";
const read = <T>(file: string): T => JSON.parse(fs.readFileSync(file, "utf8"));
const world = () => ({
  layout: read<LayoutData>("content/village/map/layout.json"),
  decor: read<Decor>("content/village/map/decor.json"),
});
const cellsOf = (argv: string[]) =>
  (JSON.parse(run(argv).stdout) as { cells: [number, number][] }).cells;
const has = (cells: [number, number][], x: number, y: number) =>
  cells.some((c) => c[0] === x && c[1] === y);

describe("engine place: where a building fits", () => {
  test("place forge --json prints the building and a cell list holding its own cell", () => {
    const r = run(["place", "forge", "--json"]);
    const out = JSON.parse(r.stdout) as { building: string; cells: [number, number][] };
    expect(r.code).toBe(0);
    expect(r.stderr).toBe("");
    expect(out.building).toBe("forge");
    expect(has(out.cells, 12, 7)).toBe(true);
    expect(r.stdout).toBe(`${JSON.stringify(out)}\n`);
  });

  test("a cell under another building is not listed (well 8,9, heroes_hall 8,5)", () => {
    const cells = cellsOf(["place", "forge", "--json"]);
    // G8L-26: well 7,14 -> 8,9, the final layout moved it
    expect(has(cells, 8, 9)).toBe(false);
    // G8L-10c: the hall moved from (8,7) to (7,4) in G8L-14
    expect(has(cells, 8, 5)).toBe(false);
    expect(checkPlacement("forge", [8, 9], world(), "p")).toContainEqual({
      rule: "plot",
      path: "p",
      message: "cell 8,9 overlaps well",
    });
    expect(checkPlacement("forge", [8, 5], world(), "p")).toContainEqual({
      rule: "plot",
      path: "p",
      message: "cell 8,5 overlaps heroes_hall",
    });
  });

  test("a cell off the island is not listed (-9,-9 has a null level)", () => {
    expect(has(cellsOf(["place", "forge", "--json"]), -9, -9)).toBe(false);
    expect(checkPlacement("forge", [-9, -9], world(), "p")).toContainEqual({
      rule: "plot",
      path: "p",
      message: "cell -9,-9 is off the island",
    });
  });

  test("a rampart cell is not listed, and the placement there is a plot error", () => {
    expect(has(cellsOf(["place", "forge", "--json"]), 17, 12)).toBe(false);
    expect(checkPlacement("forge", [17, 12], world(), "p")).toContainEqual({
      rule: "plot",
      path: "p",
      message: "cell 17,12 overlaps rampart",
    });
  });

  test("a places.json place cell is not listed, and the placement there is a plot error", () => {
    // archery_range's place cell 5,3 (16,13 before G8L-14 moved the range west) is under the range's own plot now
    // (2026-12-04, measured), so the forge's footprint at 5,3 (2x2) is read on its 6,4, heroes_hall's place cell
    expect(has(cellsOf(["place", "forge", "--json"]), 5, 3)).toBe(false);
    expect(checkPlacement("forge", [5, 3], world(), "p")).toContainEqual({
      rule: "plot",
      path: "p",
      message: "cell 6,4 overlaps place:heroes_hall",
    });
  });

  test("a walk target's cell is a place too: the forge at 7,10 would cover the well's 8,10", () => {
    // G8L-26: forge 5,13 -> 7,10 and cell 6,14 -> 8,10, the well moved to 8,9
    expect(has(cellsOf(["place", "forge", "--json"]), 7, 10)).toBe(false);
    expect(checkPlacement("forge", [7, 10], world(), "p").filter((e) => e.rule === "plot")).toEqual(
      [
        { rule: "plot", path: "p", message: "cell 8,10 overlaps place:well" },
        // G8L-79: a street lamp row at 7,11 (parked in the scene, still a decor.json row)
        { rule: "plot", path: "p", message: "cell 7,11 overlaps decor" },
      ],
    );
  });

  test("a cell whose shadow touches the well is not listed (watchtower at 7,10)", () => {
    // G8L-26: 6,15 -> 7,10, the well moved to 8,9; decor crowds the square, so the shadow
    // is read in a world without decor (the listing below is the real one)
    // 7,10 overlaps nothing, but the tower's shadow reaches the well at 8,9
    expect(has(cellsOf(["place", "watchtower", "--json"]), 7, 10)).toBe(false);
    const bare = { ...world(), decor: { props: [], edge: [] } };
    const errors = checkPlacement("watchtower", [7, 10], bare, "layout.placements.17.at");
    expect(errors.filter((e) => e.rule === "plot")).toEqual([]);
    // without a per-stage path, each stage's error names its stage
    expect(errors.filter((e) => e.rule === "shadow").map((e) => e.message)).toEqual([
      "the rough shadow overlaps building:well",
      "the solid shadow overlaps building:well",
      "the legendary shadow overlaps building:well",
      "the mythic shadow overlaps building:well", // the top stage's shadow reaches the well too since its repaint
    ]);
    expect(errors.every((e) => e.path === "layout.placements.17.at")).toBe(true);
  });

  // G8L-10c: 12,5 before; the G8L-10/14 paths give its door a road, 11,4 has none
  // G8L-18b: the observatory stands on 11,4's cells now; 7,2 is a cell whose door alone fails
  test("a cell whose door reaches no road from the fire is not listed (forge at 7,2)", () => {
    expect(has(cellsOf(["place", "forge", "--json"]), 7, 2)).toBe(false);
    expect(checkPlacement("forge", [7, 2], world(), "p")).toEqual([
      {
        rule: "door",
        path: "p",
        message: "the forge at 7,2: its door reaches no road from the fire",
      },
    ]);
  });

  test("the cells are sorted by x then y, numerically, and two runs give the same bytes", () => {
    const a = run(["place", "forge", "--json"]);
    expect(run(["place", "forge", "--json"])).toEqual(a);
    const cells = cellsOf(["place", "forge", "--json"]);
    expect(cells.length).toBeGreaterThan(1);
    const sorted = [...cells].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    expect(cells).toEqual(sorted);
    expect(placeCells("forge")).toEqual(cells);
  });

  test("an unknown building exits 2 with a building envelope", () => {
    const r = run(["place", "nosuch", "--json"]);
    expect(r.code).toBe(2);
    expect(r.stderr).toBe("");
    const body = JSON.parse(r.stdout) as { ok: boolean; errors: { path: string; found: string }[] };
    expect(body.ok).toBe(false);
    expect(body.errors).toHaveLength(1);
    expect(body.errors[0]?.path).toBe("building");
    expect(body.errors[0]?.found).toBe("nosuch");
  });

  test("place with no building exits 2", () => {
    const r = run(["place", "--json"]);
    expect(r.code).toBe(2);
    expect(JSON.parse(r.stdout)).toEqual({
      ok: false,
      errors: [{ path: "building", expected: expect.any(String), found: null }],
    });
    expect(run(["place"]).code).toBe(2);
  });
});

describe("engine place: checkPlacement and validate share the rules", () => {
  test("the forge at its own shipped cell has no placement error", () => {
    expect(checkPlacement("forge", [12, 7], world(), "p")).toEqual([]);
  });

  test("a building on another's cell fails validate at layout.placements.<i>.at", () => {
    // layout.bad-overlap.json is the shipped layout with the tent (placement 15) moved onto the well's cell 7,14
    const r = run(["validate", `${FIX}/layout.bad-overlap.json`, "--json"]);
    const body = JSON.parse(r.stdout) as {
      ok: boolean;
      errors: { path: string; expected: string; found: string | null }[];
    };
    expect(r.code).toBe(1);
    expect(body.ok).toBe(false);
    const mine = body.errors.filter((e) => e.path === "layout.placements.15.at");
    expect(mine.length).toBeGreaterThan(0);
    expect(mine).toContainEqual({
      path: "layout.placements.15.at",
      expected: "cell 7,14 overlaps well",
      found: null,
    });
    expect(mine.every((e) => e.found === null)).toBe(true);
  });

  test("a placement of a building with no building.json is an error at its building, not a crash", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bati-layout-"));
    const layout = read<LayoutData>("content/village/map/layout.json");
    layout.placements.push({ building: "nosuch", at: [0, 0] });
    const file = path.join(dir, "layout.json");
    fs.writeFileSync(file, JSON.stringify(layout));
    const r = run(["validate", file, "--json"]);
    fs.rmSync(dir, { recursive: true });
    expect(r.code).toBe(1);
    expect(JSON.parse(r.stdout)).toEqual({
      ok: false,
      errors: [
        {
          path: `layout.placements.${layout.placements.length - 1}.building`,
          expected: "a building of buildingCodes with a building.json",
          found: '"nosuch"',
        },
      ],
    });
  });

  test("validate --json on the repo stays ok", () => {
    expect(run(["validate", "--json"])).toEqual({
      code: 0,
      stdout: '{"ok":true,"errors":[]}\n',
      stderr: "",
    });
  });
});
