// Dense grids with an explicit origin: negative grid coordinates are ordinary cells.

/** A cell by its grid corner: gx to screen right-down, gy to screen left-down. */
export type Cell = readonly [gx: number, gy: number];

/** The typed arrays a grid may hold. */
export type GridArray = Uint8Array | Int8Array | Int16Array | Int32Array | Float32Array;

/** Row-major storage (gy outer, gx inner) of `size[0] x size[1]` cells whose smallest corner is `origin`. */
export type Grid<A extends GridArray = GridArray> = {
  readonly origin: Cell;
  readonly size: readonly [width: number, height: number];
  readonly data: A;
};

/** A zero-filled grid of `ctor` storage. */
export function makeGrid<A extends GridArray>(
  ctor: new (length: number) => A,
  origin: Cell,
  size: readonly [number, number],
): Grid<A> {
  return { origin, size, data: new ctor(size[0] * size[1]) };
}

/** A grid filled from text rows (equal length in code points; the fit check throws on any value the typed array does not hold exactly, NaN included), row 0 being `origin[1]` and column 0 `origin[0]`. */
export function gridFromRows<A extends GridArray>(
  ctor: new (length: number) => A,
  origin: Cell,
  rows: readonly string[],
  read: (ch: string) => number,
): Grid<A> {
  const cols = rows.map((r) => [...r]);
  const width = cols[0]?.length ?? 0;
  if (cols.some((r) => r.length !== width)) throw new Error("gridFromRows: ragged rows");
  const grid = makeGrid(ctor, origin, [width, rows.length]);
  cols.forEach((row, y) => {
    row.forEach((ch, x) => {
      const v = read(ch);
      grid.data[y * width + x] = v;
      if (grid.data[y * width + x] !== v)
        throw new Error(`gridFromRows: ${v} does not fit ${ctor.name}`);
    });
  });
  return grid;
}

/** Whether the integer cell lies inside the grid. */
export function inGrid(grid: Grid, cell: Cell): boolean {
  if (!Number.isInteger(cell[0]) || !Number.isInteger(cell[1])) return false;
  const x = cell[0] - grid.origin[0];
  const y = cell[1] - grid.origin[1];
  return x >= 0 && y >= 0 && x < grid.size[0] && y < grid.size[1];
}

/** Row-major index of a cell in `data`, -1 outside the grid. */
export function cellIndex(grid: Grid, cell: Cell): number {
  if (!inGrid(grid, cell)) return -1;
  return (cell[1] - grid.origin[1]) * grid.size[0] + (cell[0] - grid.origin[0]);
}

/** A stable string key `"gx,gy"`, for maps and sets that outlive a grid. */
export function cellKey(cell: Cell): string {
  return `${cell[0]},${cell[1]}`;
}

/** The value at a cell, undefined outside the grid. */
export function getCell(grid: Grid, cell: Cell): number | undefined {
  return grid.data[cellIndex(grid, cell)];
}

/** Writes a cell; false (and nothing written) outside the grid. */
export function setCell(grid: Grid, cell: Cell, value: number): boolean {
  const i = cellIndex(grid, cell);
  if (i < 0) return false;
  grid.data[i] = value;
  return true;
}

/** Every cell of the grid in storage order (gy outer, gx inner). */
export function gridCells(grid: Grid): Cell[] {
  const cells: Cell[] = [];
  forEachCell(grid, (c) => cells.push(c));
  return cells;
}

/** Calls `fn` for every cell in storage order with its value. */
export function forEachCell(grid: Grid, fn: (cell: Cell, value: number) => void): void {
  for (let y = 0; y < grid.size[1]; y++)
    for (let x = 0; x < grid.size[0]; x++)
      fn([grid.origin[0] + x, grid.origin[1] + y], grid.data[y * grid.size[0] + x] ?? 0);
}
