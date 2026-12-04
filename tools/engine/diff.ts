// `diff`: render every baseline again and compare it to the stored PNG.

import zlib from "node:zlib";
import { at0 } from "./at0";
import type { Raster } from "./png/draw";

/** A run fails when more than this share of pixels changed by a ΔE76 above 2. */
export const DIFF_LIMIT = 0.001;
/** A pixel changed when its ΔE is above this. */
export const DELTA_E_LIMIT = 2;

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (b: Buffer) => {
  let c = 0xffffffff;
  for (const x of b) c = at0(crcTable, (c ^ x) & 255) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const paeth = (a: number, b: number, c: number) => {
  const [pa, pb, pc] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)];
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/** Undoes the five scanline filters. */
function unfilter(raw: Buffer, h: number, bpp: number, stride: number): Uint8Array[] {
  const rows: Uint8Array[] = [];
  let prev = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const at = y * (stride + 1);
    const f = at0(raw, at);
    if (f > 4) throw new Error(`filter type ${f}`);
    const cur = new Uint8Array(raw.subarray(at + 1, at + 1 + stride));
    for (let i = 0; i < stride; i++) {
      const [a, b, c] = [cur[i - bpp] ?? 0, at0(prev, i), prev[i - bpp] ?? 0];
      const add = [0, a, b, (a + b) >> 1, paeth(a, b, c)][f] ?? 0;
      cur[i] = (at0(cur, i) + add) & 255;
    }
    rows.push(cur);
    prev = cur;
  }
  return rows;
}

/** 8-bit RGB or RGBA, not interlaced, to RGBA. */
export function decodePng(buf: Buffer): Raster {
  let [w, h, bpp] = [0, 0, 4];
  const idat: Buffer[] = [];
  for (let p = 8; p < buf.length; ) {
    const len = buf.readUInt32BE(p);
    const type = buf.toString("latin1", p + 4, p + 8);
    const body = buf.subarray(p + 8, p + 8 + len);
    if (type === "IHDR") {
      if (body[8] !== 8 || (body[9] !== 2 && body[9] !== 6) || body[12] !== 0)
        throw new Error(`bit depth ${body[8]}, colour type ${body[9]}, interlace ${body[12]}`);
      [w, h, bpp] = [body.readUInt32BE(0), body.readUInt32BE(4), body[9] === 2 ? 3 : 4];
    }
    if (type === "IDAT") idat.push(body);
    p += 12 + len;
  }
  const rows = unfilter(zlib.inflateSync(Buffer.concat(idat)), h, bpp, w * bpp);
  const data = new Uint8Array(w * h * 4).fill(255);
  rows.forEach((row, y) => {
    for (let x = 0; x < w; x++) data.set(row.subarray(x * bpp, x * bpp + bpp), (y * w + x) * 4);
  });
  return { w, h, data };
}

/** RGBA, filter 0. */
export function encodePng(r: Raster): Buffer {
  const chunk = (type: string, body: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(body.length);
    head.write(type, 4, "latin1");
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), body])));
    return Buffer.concat([head, body, tail]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(r.w);
  ihdr.writeUInt32BE(r.h, 4);
  ihdr.set([8, 6], 8);
  const rows = Buffer.alloc(r.h * (r.w * 4 + 1));
  for (let y = 0; y < r.h; y++)
    rows.set(r.data.subarray(y * r.w * 4, (y + 1) * r.w * 4), y * (r.w * 4 + 1) + 1);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const LINEAR = Array.from({ length: 256 }, (_, v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
/** A changed pixel is opaque red, the others the base at a third of its brightness. */
function paint(out: Uint8Array, base: Uint8Array, i: number, hit: boolean): void {
  for (let k = 0; k < 3; k++)
    out[i + k] = hit ? (k === 0 ? 255 : 0) : Math.round(at0(base, i + k) / 3);
  out[i + 3] = 255;
}
const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 / 116) * t + 16 / 116);

/** CIE Lab (D65) of the RGB at `i`, written into `out`. */
function lab(d: Uint8Array, i: number, out: Float64Array, at: number): void {
  const [r, g, b] = [
    LINEAR[d[i] ?? 0] ?? 0,
    LINEAR[d[i + 1] ?? 0] ?? 0,
    LINEAR[d[i + 2] ?? 0] ?? 0,
  ];
  const x = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047);
  const y = f(0.2126729 * r + 0.7151522 * g + 0.072175 * b);
  const z = f((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883);
  out.set([116 * y - 16, 500 * (x - y), 200 * (y - z)], at);
}

// shortcut: alpha is ignored, the atelier's screenshots are opaque; compare it if a capture ever has transparency
// ΔE is CIE76: the Euclidean distance between the two colours in CIE Lab (D65)
export function compare(base: Raster, next: Raster): { changedShare: number; diff: Raster } {
  const diff: Raster = { w: base.w, h: base.h, data: new Uint8Array(base.data.length) };
  const same = base.w === next.w && base.h === next.h;
  const l = new Float64Array(6);
  const d = (k: number) => at0(l, k) - at0(l, k + 3);
  let changed = 0;
  for (let i = 0; i < base.data.length; i += 4) {
    lab(base.data, i, l, 0);
    lab(next.data, i, l, 3);
    const hit = !same || Math.hypot(d(0), d(1), d(2)) > DELTA_E_LIMIT;
    changed += hit ? 1 : 0;
    paint(diff.data, base.data, i, hit);
  }
  return { changedShare: same ? changed / (base.w * base.h) : 1, diff };
}

export function baselineArgs(file: string): string[] | null {
  const m = /^level-(\d+)-(?:(day|night)|day-(\d{2})(\d{2}))\.png$/.exec(file);
  if (!m) return null;
  const timed = m[3] ? ["--day-only", "--at", `${m[3]}:${m[4]}`] : ["--light", m[2] ?? ""]; // a time is only defined for the day light (ambiance wins over the clock), so day-HHMM is day-only
  return ["--map", "--level", m[1] ?? "", ...timed];
}
