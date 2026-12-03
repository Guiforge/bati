/** @jest-environment node */
import fs from "node:fs";
import type { Cell } from "@/src/engine/core/grid";
import type { CostGrid } from "@/src/engine/nav/astar";
import { doorTargets, type Unreachable, unreachableOf } from "@/tools/engine/roads-cmd";
import { run } from "@/tools/engine/run";

const FIX = "__tests__/fixtures/engine/content";
const roads = JSON.parse(fs.readFileSync("content/village/map/roads.json", "utf8")) as {
  camp: { kind: string; maxCells: number };
  kinds: Record<string, { width: number }>;
  rank: { steps: [number, string][]; else: string };
};
const places = JSON.parse(fs.readFileSync("content/village/map/places.json", "utf8")) as {
  roadRank: Cell;
};

type Report = {
  camp: boolean;
  square: string;
  edges: { from: Cell; to: Cell; kind: string }[];
  footpaths: { id: string; door: [number, number]; to: Cell }[];
  ends: unknown[];
  exits: unknown[];
  unreachable: Unreachable[];
};
const report = (level: string): Report => {
  const r = run(["roads", "--level", level, "--json"]);
  expect(r.code).toBe(0);
  return JSON.parse(r.stdout);
};
const rank = (c: Cell): string => {
  const d = Math.max(Math.abs(c[0] - places.roadRank[0]), Math.abs(c[1] - places.roadRank[1]));
  return roads.rank.steps.find(([limit]) => d <= limit)?.[1] ?? roads.rank.else;
};
const wider = (a: string, b: string) =>
  (roads.kinds[a]?.width ?? 0) >= (roads.kinds[b]?.width ?? 0) ? a : b;
const envelope = (argv: string[]) => {
  const r = run(argv);
  return { code: r.code, body: JSON.parse(r.stdout || r.stderr) };
};

describe("engine roads --level", () => {
  test("level 6 lists its edges, each of a known kind and the rank rule's kind", () => {
    const r = report("6");
    expect(r.camp).toBe(false);
    expect(r.edges.length).toBeGreaterThan(0);
    for (const e of r.edges) {
      expect(["earth", "stones", "paving"]).toContain(e.kind);
      expect(e.kind).toBe(wider(rank(e.from), rank(e.to)));
    }
  });

  test("level 6 has footpaths with an id, a door and a street cell, and the square's kind", () => {
    const r = report("6");
    expect(r.footpaths.length).toBeGreaterThan(0);
    for (const f of r.footpaths) {
      expect(typeof f.id).toBe("string");
      expect(f.door).toHaveLength(2);
      expect(f.to).toHaveLength(2);
    }
    expect(r.square).toBe(rank(places.roadRank));
    expect(Array.isArray(r.ends)).toBe(true);
    expect(Array.isArray(r.exits)).toBe(true);
  });

  test("level 1 is a camp, every edge of the camp kind", () => {
    const r = report("1");
    expect(r.camp).toBe(true);
    expect(r.edges.length).toBeGreaterThan(0);
    for (const e of r.edges) expect(e.kind).toBe(roads.camp.kind);
  });

  test("every door and every walk-target cell is reachable from the fire at every level", () => {
    for (let level = 1; level <= 12; level++) expect(report(String(level)).unreachable).toEqual([]);
  });

  test("without --json it prints a summary with the edge count", () => {
    const r = run(["roads", "--level", "6"]);
    const n = report("6").edges.length;
    expect(r.code).toBe(0);
    expect(r.stderr).toBe("");
    expect(r.stdout).toContain(`${n} edges`);
    expect(r.stdout.startsWith("{")).toBe(false);
  });

  test.each([["0"], ["13"], ["x"], ["1.5"]])("--level %s is bad input, exit 2", (level) => {
    expect(envelope(["roads", "--level", level, "--json"])).toEqual({
      code: 2,
      body: {
        ok: false,
        errors: [{ path: "level", expected: "an integer from 1 to 12", found: level }],
      },
    });
  });

  test("a missing --level is bad input, exit 2, on stderr without --json", () => {
    expect(run(["roads"])).toEqual({
      code: 2,
      stdout: "",
      stderr: `${JSON.stringify({ path: "level", expected: "an integer from 1 to 12", found: null })}\n`,
    });
    expect(envelope(["roads", "--json"]).code).toBe(2);
  });

  test("a --level with no value and an unknown flag are bad input, exit 2", () => {
    expect(envelope(["roads", "--level"]).code).toBe(2);
    const r = envelope(["roads", "--level", "6", "--nope", "--json"]);
    expect(r.code).toBe(2);
    expect(r.body.errors[0].path).toBe("flag");
    expect(r.body.errors[0].found).toBe("--nope");
  });
});

// A 4x3 grid at origin [0,0], every cell cost 1 but the wall column x=2 (Infinity) except y=2.
const grid = (wall: Cell[]): CostGrid => {
  const data = new Float32Array(12).fill(1);
  for (const [x, y] of wall) data[y * 4 + x] = Number.POSITIVE_INFINITY;
  return { origin: [0, 0], size: [4, 3], data };
};
const t = (kind: "door" | "place", id: string, cell: Cell): Unreachable => ({ kind, id, cell });

describe("unreachableOf", () => {
  test("lists the targets no fire cell reaches, in order, and keeps the reachable out", () => {
    const wall: Cell[] = [
      [2, 0],
      [2, 1],
      [2, 2],
    ];
    const targets = [t("place", "a", [1, 1]), t("door", "b", [3, 1]), t("place", "c", [3, 0])];
    expect(unreachableOf(grid(wall), [[0, 0]], targets)).toEqual([targets[1], targets[2]]);
  });

  test("a fire cell on the far side is enough, and an open grid lists nothing", () => {
    const wall: Cell[] = [
      [2, 0],
      [2, 1],
      [2, 2],
    ];
    const target = t("place", "a", [3, 1]);
    expect(
      unreachableOf(
        grid(wall),
        [
          [0, 0],
          [3, 2],
        ],
        [target],
      ),
    ).toEqual([]);
    expect(unreachableOf(grid([]), [[0, 0]], [target])).toEqual([]);
  });

  test("a target on a closed cell is unreachable", () => {
    const target = t("place", "statue", [2, 1]);
    expect(unreachableOf(grid([[2, 1]]), [[0, 0]], [target])).toEqual([target]);
  });
});

describe("doorTargets", () => {
  test("a door with a footpath targets its end, a closed cell included", () => {
    const r = report("6");
    // d37dec605 moved the archery range one cell east: its door is at [6, 6]
    expect(r.footpaths[0]).toEqual({ id: "archery_range", door: [6, 6], to: [4, 6] });
    expect(doorTargets({ archery_range: [5, 6] }, r.footpaths, [[0, 0]], {})).toEqual([
      t("door", "archery_range", [4, 6]),
    ]);
  });

  test("a door with no footpath takes the nearest open street cell, else its plot cell", () => {
    const doors = { a: [5.5, 5.5] as Cell };
    expect(
      doorTargets(
        doors,
        [],
        [
          [9, 9],
          [5, 6],
        ],
        { a: [1, 1] },
      ),
    ).toEqual([t("door", "a", [5, 6])]);
    expect(doorTargets(doors, [], [], { a: [1, 1] })).toEqual([t("door", "a", [1, 1])]);
  });
});

describe("validate places over the engine's walker costs", () => {
  test("a walk target on the statue cell is one error at that cell", () => {
    const r = envelope(["validate", `${FIX}/places.bad-unreachable.json`, "--json"]);
    expect(r).toEqual({
      code: 1,
      body: {
        ok: false,
        errors: [
          {
            path: "places.cells.square.cells.7",
            expected: "a cell reachable from the fire over roads.json costs",
            found: "[13,12]",
          },
        ],
      },
    });
  });

  test("a statue moved onto a walk-target cell is one error at that cell", () => {
    expect(envelope(["validate", `${FIX}/places.statue-on-target.json`, "--json"])).toEqual({
      code: 1,
      body: {
        ok: false,
        errors: [
          {
            path: "places.cells.square.cells.2",
            expected: "a cell reachable from the fire over roads.json costs",
            found: "[11,10]",
          },
        ],
      },
    });
  });

  test("the whole repo validates", () => {
    expect(envelope(["validate", "--json"])).toEqual({ code: 0, body: { ok: true, errors: [] } });
  });
});
