/** @jest-environment node */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { renderInstalled } from "@/tools/engine/png/index";
import { run } from "@/tools/engine/run";

// Bakes and decodes PNGs, which CI runs once the render libraries are installed.
jest.setTimeout(60_000);

const withRender = renderInstalled() ? test : test.skip;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "engine-cli-png-edge-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

const paeth = (a: number, u: number, c: number) => {
  const p = a + u - c;
  const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - u), Math.abs(p - c)];
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? u : c;
};

/** Undo png filter `f` of one row, given the row above. */
function unfilter(row: Buffer, up: Buffer | undefined, f: number, bpp: number): Buffer {
  for (let i = 0; i < row.length; i++) {
    const a = row[i - bpp] ?? 0;
    const u = up?.[i] ?? 0;
    const c = up?.[i - bpp] ?? 0;
    const adds = [0, a, u, (a + u) >> 1, paeth(a, u, c)];
    row[i] = ((row[i] ?? 0) + (adds[f] ?? 0)) & 255;
  }
  return row;
}

/** Pixels of an 8-bit, non-interlaced RGB/RGBA png: [w, h, bytes per pixel, rows]. */
function decode(file: string) {
  const b = fs.readFileSync(file);
  const w = b.readUInt32BE(16);
  const h = b.readUInt32BE(20);
  const bpp = b[25] === 6 ? 4 : 3;
  const parts: Buffer[] = [];
  for (let o = 8; o < b.length; o += 12 + b.readUInt32BE(o)) {
    if (b.toString("latin1", o + 4, o + 8) === "IDAT")
      parts.push(b.subarray(o + 8, o + 8 + b.readUInt32BE(o)));
  }
  const raw = zlib.inflateSync(Buffer.concat(parts));
  const stride = w * bpp;
  const rows: Buffer[] = [];
  for (let y = 0; y < h; y++) {
    const at = y * (stride + 1);
    const row = Buffer.from(raw.subarray(at + 1, at + 1 + stride));
    rows.push(unfilter(row, rows[y - 1], raw[at] ?? 0, bpp));
  }
  return { w, h, bpp, rows };
}

/** Summed RGB delta above which an edge pixel is not its inner neighbour: painted ground stays under it. */
const SEAM = 24;

/** How many pixels of the last column / last row differ from their inner neighbour by more than SEAM. */
function oddEdges({ w, h, bpp, rows }: ReturnType<typeof decode>) {
  const delta = (x: number, y: number, x2: number, y2: number) => {
    let d = 0;
    for (let c = 0; c < 3; c++)
      d += Math.abs((rows[y]?.[x * bpp + c] ?? 0) - (rows[y2]?.[x2 * bpp + c] ?? 0));
    return d > SEAM;
  };
  const right = Array.from({ length: h }, (_, y) => delta(w - 1, y, w - 2, y));
  const bottom = Array.from({ length: w }, (_, x) => delta(x, h - 1, x, h - 2));
  return { right: right.filter(Boolean).length / h, bottom: bottom.filter(Boolean).length / w };
}

describe("oddEdges", () => {
  // Two painted tiles side by side: a fine texture that never repeats a pixel exactly.
  const pixel = (x: number, y: number, w: number, h: number, seam: boolean) => {
    if (seam && (x === w - 1 || y === h - 1)) return [0, 0, 0];
    const base = x < w / 2 ? [92, 120, 60] : [130, 110, 80];
    return base.map((v, c) => v + ((x * 7 + y * 13 + c * 5) % 7));
  };
  const painted = (w: number, h: number, seam: boolean) => {
    const rows = Array.from({ length: h }, (_, y) =>
      Buffer.from(Array.from({ length: w }, (_, x) => pixel(x, y, w, h, seam)).flat()),
    );
    return { w, h, bpp: 3, rows };
  };

  test("reads painted ground as painted, and still flags an unpainted strip at the edge", () => {
    expect({
      painted: oddEdges(painted(40, 30, false)),
      seam: oddEdges(painted(40, 30, true)),
    }).toEqual({
      painted: { right: 0, bottom: 0 },
      // every edge pixel but the corner, whose inner neighbour is the strip too
      seam: { right: 29 / 30, bottom: 39 / 40 },
    });
  });
});

describe("engine png --level leaves no unpainted last row or column", () => {
  withRender.each(
    [1, 6, 12].flatMap((n) => (["day", "night"] as const).map((l) => [n, l] as const)),
  )(
    "level %i %s: fewer than half the edge pixels differ from their inner neighbour by more than SEAM, at scale 1 and 2",
    (n, light) => {
      for (const scale of [1, 2]) {
        const out = path.join(tmp, `l${n}-${light}-${scale}.png`);
        expect(
          run([
            "png",
            "--level",
            String(n),
            "--light",
            light,
            "--scale",
            String(scale),
            "--out",
            out,
            "--json",
          ]).code,
        ).toBe(0);
        // an unpainted strip differs from its neighbour in (nearly) every pixel
        const odd = oddEdges(decode(out));
        expect(odd.right).toBeLessThan(0.5);
        expect(odd.bottom).toBeLessThan(0.5);
      }
    },
  );
});
