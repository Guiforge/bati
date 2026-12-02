/**
 * @jest-environment node
 */
import layout from "@/content/village/map/layout.json";
import {
  type Cell,
  cellIndex,
  cellKey,
  forEachCell,
  type GridArray,
  getCell,
  gridCells,
  gridFromRows,
  inGrid,
  makeGrid,
  setCell,
} from "@/src/engine/core/grid";

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a 32-bit over the four bytes of each value: order sensitive, exact. */
function digest(values: readonly number[]): number {
  let h = 2166136261;
  for (const v of values)
    for (let s = 0; s < 32; s += 8) h = Math.imul(h ^ ((v >>> s) & 255), 16777619);
  return h >>> 0;
}

describe("engine grid", () => {
  test("a cell at a negative coordinate reads back what was written", () => {
    const g = makeGrid(Int16Array, [-9, -9], [29, 29]);
    expect(setCell(g, [-9, -9], 7)).toBe(true);
    expect(setCell(g, [-3, 4], 5)).toBe(true);
    expect([getCell(g, [-9, -9]), getCell(g, [-3, 4]), getCell(g, [0, 0])]).toEqual([7, 5, 0]);
  });

  test("inGrid is true on the origin and the last cell, false one step outside", () => {
    const g = makeGrid(Uint8Array, [-2, 1], [4, 3]);
    expect(
      [
        [-2, 1],
        [1, 3],
        [-3, 1],
        [2, 1],
        [1, 4],
        [-2, 0],
      ].map((c) => inGrid(g, [c[0] ?? 0, c[1] ?? 0])),
    ).toEqual([true, true, false, false, false, false]);
  });

  test("cellIndex is row-major from the origin and -1 outside", () => {
    const g = makeGrid(Uint8Array, [-2, 1], [4, 3]);
    expect([
      cellIndex(g, [-2, 1]),
      cellIndex(g, [1, 1]),
      cellIndex(g, [-2, 2]),
      cellIndex(g, [1, 3]),
      cellIndex(g, [2, 1]),
    ]).toEqual([0, 3, 4, 11, -1]);
  });

  test("setCell outside the grid writes nothing and returns false", () => {
    const g = makeGrid(Uint8Array, [0, 0], [2, 2]);
    expect(setCell(g, [2, 0], 9)).toBe(false);
    expect(Array.from(g.data)).toEqual([0, 0, 0, 0]);
  });

  test("cellKey is gx,gy with the sign kept", () => {
    expect([cellKey([3, 4]), cellKey([-1, 0])]).toEqual(["3,4", "-1,0"]);
  });

  test("gridCells lists every cell gy outer, gx inner, from the origin", () => {
    const g = makeGrid(Uint8Array, [-1, -1], [2, 2]);
    expect(gridCells(g)).toEqual([
      [-1, -1],
      [0, -1],
      [-1, 0],
      [0, 0],
    ]);
  });

  test("forEachCell visits each cell once with its value", () => {
    const g = makeGrid(Uint8Array, [-1, 0], [2, 1]);
    setCell(g, [0, 0], 3);
    const seen: [number, number, number][] = [];
    forEachCell(g, ([x, y], v) => seen.push([x, y, v]));
    expect(seen).toEqual([
      [-1, 0, 0],
      [0, 0, 3],
    ]);
  });

  test("gridFromRows reads row 0 at origin gy and column 0 at origin gx", () => {
    const g = gridFromRows(Uint8Array, [-1, -2], ["ab", "ca"], (ch) => ch.charCodeAt(0) - 96);
    expect([
      getCell(g, [-1, -2]),
      getCell(g, [0, -2]),
      getCell(g, [-1, -1]),
      getCell(g, [0, -1]),
    ]).toEqual([1, 2, 3, 1]);
  });
});

describe("engine grid, edge cases", () => {
  const g = () => makeGrid(Uint8Array, [0, 0], [4, 4]);

  test("inGrid is false for a non-integer cell inside the bounds", () => {
    expect(inGrid(g(), [0.5, 0])).toBe(false);
  });

  test("cellIndex is -1 for a non-integer cell", () => {
    expect(cellIndex(g(), [0.5, 0])).toBe(-1);
  });

  test("setCell returns false for a non-integer cell and writes nothing", () => {
    const grid = g();
    expect(setCell(grid, [0.5, 0], 9)).toBe(false);
    expect(Array.from(grid.data)).toEqual(new Array(16).fill(0));
  });

  test("gridFromRows throws on ragged rows", () => {
    expect(() => gridFromRows(Uint8Array, [0, 0], ["ab", "a"], () => 1)).toThrow();
  });

  test("gridFromRows reads a row by code point", () => {
    const grid = gridFromRows(Uint8Array, [0, 0], ["😀x"], (ch) => (ch === "x" ? 2 : 1));
    expect([grid.size[0], Array.from(grid.data)]).toEqual([2, [1, 2]]);
  });

  test.each([[300], [Number.POSITIVE_INFINITY]])(
    "gridFromRows throws when the reader returns %p, which a Uint8Array cannot hold",
    (v) => {
      expect(() => gridFromRows(Uint8Array, [0, 0], ["a"], () => v)).toThrow();
    },
  );
});

const KINDS = [Uint8Array, Int8Array, Int16Array, Int32Array, Float32Array] as const;
const ORIGINS: Cell[] = [
  [-9, -9],
  [-30, 4],
  [5, -17],
  [0, 0],
  [3, 8],
];

describe("engine grid, property tests over seeded random grids", () => {
  const cases = KINDS.flatMap((ctor) => ORIGINS.map((o) => [ctor.name, ctor, o] as const));

  test.each(cases)("%s at %p: storage is dense and typed", (_n, ctor, origin) => {
    const r = mulberry32(origin[0] * 31 + origin[1] + 99);
    const size = [1 + Math.floor(r() * 12), 1 + Math.floor(r() * 12)] as const;
    const g = makeGrid<GridArray>(ctor, origin, size);
    expect([
      g.data instanceof ctor,
      g.data.length,
      Object.keys(g.data).length,
      Object.keys(g.data).every((k, i) => k === String(i)),
    ]).toEqual([true, size[0] * size[1], size[0] * size[1], true]);
  });

  test.each(cases)("%s at %p: setCell then getCell round-trips every cell", (_n, ctor, origin) => {
    const r = mulberry32(origin[0] * 17 + origin[1] + 5);
    const g = makeGrid<GridArray>(ctor, origin, [
      1 + Math.floor(r() * 12),
      1 + Math.floor(r() * 12),
    ]);
    const want = gridCells(g).map(() => Math.floor(r() * 100) - 20);
    const wrote = gridCells(g).map((c, i) => setCell(g, c, want[i] ?? 0));
    const back = gridCells(g).map((c) => getCell(g, c));
    const signed = ctor === Uint8Array ? want.map((v) => v & 255) : want;
    expect([wrote.every(Boolean), back]).toEqual([true, signed]);
  });

  test.each(cases)(
    "%s at %p: cellIndex is a bijection onto 0..n-1 in gridCells order",
    (_n, ctor, origin) => {
      const r = mulberry32(origin[0] + origin[1] * 13 + 3);
      const g = makeGrid<GridArray>(ctor, origin, [
        1 + Math.floor(r() * 12),
        1 + Math.floor(r() * 12),
      ]);
      const cells = gridCells(g);
      const idx = cells.map((c) => cellIndex(g, c));
      expect(idx).toEqual(cells.map((_c, i) => i));
      expect(cells.map((_c, i) => cells[idx[i] ?? -1])).toEqual(cells);
    },
  );

  test.each(cases)("%s at %p: inGrid agrees with a direct bounds check", (_n, ctor, origin) => {
    const r = mulberry32(origin[0] * 7 + origin[1] + 41);
    const w = 1 + Math.floor(r() * 12);
    const h = 1 + Math.floor(r() * 12);
    const g = makeGrid<GridArray>(ctor, origin, [w, h]);
    const probes = Array.from(
      { length: 300 },
      (): Cell => [
        origin[0] - 4 + Math.floor(r() * (w + 8)),
        origin[1] - 4 + Math.floor(r() * (h + 8)),
      ],
    );
    const direct = (c: Cell) =>
      c[0] >= origin[0] && c[0] < origin[0] + w && c[1] >= origin[1] && c[1] < origin[1] + h;
    expect(probes.map((c) => inGrid(g, c))).toEqual(probes.map(direct));
    expect(probes.map((c) => cellIndex(g, c) >= 0)).toEqual(probes.map(direct));
  });

  test.each(ORIGINS)("gridFromRows from random values at %p reads each cell back", (...origin) => {
    const o: Cell = [origin[0], origin[1]];
    const r = mulberry32(o[0] * 3 + o[1] + 1234);
    const w = 1 + Math.floor(r() * 10);
    const h = 1 + Math.floor(r() * 10);
    const digits = Array.from({ length: h }, () =>
      Array.from({ length: w }, () => Math.floor(r() * 10)),
    );
    const g = gridFromRows(
      Int16Array,
      o,
      digits.map((row) => row.join("")),
      Number,
    );
    const got = digits.map((row, y) => row.map((_v, x) => getCell(g, [o[0] + x, o[1] + y])));
    expect([g.size, got]).toEqual([[w, h], digits]);
  });
});

describe("engine grid, the real village layout", () => {
  test("layout.json levels digest to the frozen value", () => {
    const g = gridFromRows(
      Uint8Array,
      [-9, -9],
      layout.levels.map((r) => r.map((l) => String.fromCharCode(l ?? 0)).join("")),
      (ch) => ch.charCodeAt(0),
    );
    expect([g.size, digest(Array.from(g.data))]).toEqual([[29, 29], 439481403]); // heroes_hall back to (7, 3): (10, 2) level 5 -> 1, digest computed by hand (FNV-1a, same function) because the head value 332260806 no longer matched the committed levels; 2026-11-29: 1025963494 -> 332260806, paliers.py after the observatory moved to (-6, 4) (14d07b7dd); G8L-26: 1210972296 -> 1025963494, final layout levels; G8L-18b: paliers.py on the portrait plots (was 1534181937); G8L-10c: G8L-10/14 rewrote the levels with paliers.py (was 900189500)
  });
});
