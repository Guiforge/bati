// Scene to PNG: a TrueType reader small enough for the app mock's few lines of text (`--ui app`), drawn with fillMask.
// shortcut: no kerning, no ligatures, no hinting, glyf fonts only (no CFF); enough for a judge's still, upgrade if a mock
// ever needs exact line widths.

import fs from "node:fs";
import path from "node:path";
import { at0 } from "../at0";
import { ROOT } from "../format";
import { blend, colour, fillMask, type Pt, type Raster } from "./draw";

type Font = {
  upm: number;
  ascender: number;
  descender: number;
  glyph: (cp: number) => { advance: number; contours: Pt[][] };
};

const fonts = new Map<string, Font>();

/** The font at a repo-relative path (under node_modules/@expo-google-fonts), parsed once. */
export function fontAt(file: string): Font {
  const hit = fonts.get(file);
  if (hit) return hit;
  const d = fs.readFileSync(path.join(ROOT, file));
  const u16 = (o: number) => d.readUInt16BE(o);
  const i16 = (o: number) => d.readInt16BE(o);
  const tables = new Map<string, number>();
  for (let i = 0; i < u16(4); i++)
    tables.set(d.toString("latin1", 12 + 16 * i, 16 + 16 * i), d.readUInt32BE(20 + 16 * i));
  const at = (tag: string) => {
    const o = tables.get(tag);
    if (o === undefined) throw new Error(`${file}: no ${tag} table (glyf fonts only)`);
    return o;
  };
  const [head, hhea, hmtx, loca, glyf, cmap] = [
    at("head"),
    at("hhea"),
    at("hmtx"),
    at("loca"),
    at("glyf"),
    at("cmap"),
  ];
  const upm = u16(head + 18);
  const longLoca = i16(head + 50) === 1;
  const metrics = u16(hhea + 34);
  const offsetOf = (g: number) =>
    glyf + (longLoca ? d.readUInt32BE(loca + 4 * g) : 2 * u16(loca + 2 * g));
  const advanceOf = (g: number) => u16(hmtx + 4 * Math.min(g, metrics - 1));
  // cmap: the Windows Unicode BMP subtable, format 4
  let sub = -1;
  for (let i = 0; i < u16(cmap + 2); i++) {
    const r = cmap + 4 + 8 * i;
    if (u16(r) === 3 && u16(r + 2) === 1) sub = cmap + d.readUInt32BE(r + 4);
  }
  if (sub < 0 || u16(sub) !== 4) throw new Error(`${file}: no format 4 cmap`);
  const segs = u16(sub + 6) / 2;
  const [ends, starts, deltas, ranges] = [14, 16 + 2 * segs, 16 + 4 * segs, 16 + 6 * segs].map(
    (o) => sub + o,
  ) as [number, number, number, number];
  const indexOf = (cp: number): number => {
    for (let s = 0; s < segs; s++) {
      if (cp > u16(ends + 2 * s)) continue;
      if (cp < u16(starts + 2 * s)) return 0;
      const ro = u16(ranges + 2 * s);
      if (ro === 0) return (cp + i16(deltas + 2 * s)) & 0xffff;
      const g = u16(ranges + 2 * s + ro + 2 * (cp - u16(starts + 2 * s)));
      return g === 0 ? 0 : (g + i16(deltas + 2 * s)) & 0xffff;
    }
    return 0;
  };
  const outline = (g: number, depth = 0): Pt[][] => {
    const o = offsetOf(g);
    if (o === offsetOf(g + 1) || depth > 4) return [];
    return d.readInt16BE(o) < 0
      ? compositeGlyph(d, o, (part) => outline(part, depth + 1))
      : simpleGlyph(d, o);
  };
  const font: Font = {
    upm,
    ascender: i16(hhea + 4),
    descender: i16(hhea + 6),
    glyph: (cp) => {
      const g = indexOf(cp);
      return { advance: advanceOf(g), contours: outline(g) };
    },
  };
  fonts.set(file, font);
  return font;
}

/** A composite glyph at `o`: each component's outline, moved by its x, y offsets and its 2x2 scale. */
function compositeGlyph(d: Buffer, o: number, outline: (g: number) => Pt[][]): Pt[][] {
  const [u16, i16] = [(q: number) => d.readUInt16BE(q), (q: number) => d.readInt16BE(q)];
  const f2 = (q: number) => i16(q) / 16384;
  const out: Pt[][] = [];
  let p = o + 10;
  for (let more = true; more; ) {
    const flags = u16(p);
    const part = u16(p + 2);
    const words = flags & 1;
    const [dx, dy] = words ? [i16(p + 4), i16(p + 6)] : [d.readInt8(p + 4), d.readInt8(p + 5)];
    p += words ? 8 : 6;
    let [a, b, c, e] = [1, 0, 0, 1];
    if (flags & 8) [a, e, p] = [f2(p), f2(p), p + 2];
    else if (flags & 0x40) [a, e, p] = [f2(p), f2(p + 2), p + 4];
    else if (flags & 0x80) [a, b, c, e, p] = [f2(p), f2(p + 2), f2(p + 4), f2(p + 6), p + 8];
    // shortcut: point-matched components (flag 2 clear) are placed at 0, 0; none in the mock's text
    const [tx, ty] = flags & 2 ? [dx, dy] : [0, 0];
    for (const poly of outline(part))
      out.push(poly.map(([x, y]): Pt => [a * x + c * y + tx, b * x + e * y + ty]));
    more = (flags & 0x20) !== 0;
  }
  return out;
}

/** A simple glyph at `o`: its contours as flat polygons, in font units. */
function simpleGlyph(d: Buffer, o: number): Pt[][] {
  const n = d.readInt16BE(o);
  const u16 = (q: number) => d.readUInt16BE(q);
  const endPts = Array.from({ length: n }, (_, i) => u16(o + 10 + 2 * i));
  const count = (endPts[n - 1] ?? -1) + 1;
  let p = o + 10 + 2 * n;
  p += 2 + u16(p);
  const flags: number[] = [];
  while (flags.length < count) {
    const f = d.readUInt8(p++);
    flags.push(f);
    if (f & 8) for (let r = d.readUInt8(p++); r > 0; r--) flags.push(f);
  }
  const coords = (short: number, same: number) => {
    let v = 0;
    return flags.map((f) => {
      if (f & short) v += f & same ? d.readUInt8(p++) : -d.readUInt8(p++);
      else if (!(f & same)) {
        v += d.readInt16BE(p);
        p += 2;
      }
      return v;
    });
  };
  const xs = coords(2, 16);
  const ys = coords(4, 32);
  let first = 0;
  return endPts.map((last) => {
    const pts = Array.from({ length: last - first + 1 }, (_, i) => ({
      x: at0(xs, first + i),
      y: at0(ys, first + i),
      on: (at0(flags, first + i) & 1) === 1,
    }));
    first = last + 1;
    return contour(pts);
  });
}

/** A quadratic contour (on- and off-curve points, implied on-points between two off ones) as a flat polygon. */
function contour(pts: { x: number; y: number; on: boolean }[]): Pt[] {
  if (pts.length === 0) return [];
  const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    on: true,
  });
  const k = pts.findIndex((q) => q.on);
  const ring =
    k < 0
      ? [mid(pts[0] as never, pts[1] ?? (pts[0] as never)), ...pts]
      : [...pts.slice(k), ...pts.slice(0, k)];
  const start = ring[0] as { x: number; y: number };
  const out: Pt[] = [[start.x, start.y]];
  let cur = start;
  for (let i = 1; i <= ring.length; i++) {
    const q = ring[i % ring.length] as { x: number; y: number; on: boolean };
    if (q.on) {
      out.push([q.x, q.y]);
      cur = q;
      continue;
    }
    const nx = ring[(i + 1) % ring.length] as { x: number; y: number; on: boolean };
    const end = nx.on ? nx : mid(q, nx);
    for (let s = 1; s <= 6; s++) {
      const t = s / 6;
      out.push([
        (1 - t) ** 2 * cur.x + 2 * (1 - t) * t * q.x + t * t * end.x,
        (1 - t) ** 2 * cur.y + 2 * (1 - t) * t * q.y + t * t * end.y,
      ]);
    }
    cur = end;
    if (nx.on) i++;
  }
  return out;
}

/** The advance of `text` at `size` px. */
export function textWidth(file: string, text: string, size: number): number {
  const f = fontAt(file);
  return (
    [...text].reduce((w, ch) => w + f.glyph(ch.codePointAt(0) ?? 32).advance, 0) * (size / f.upm)
  );
}

const SS = 4;

/** The share of the SS x SS block at (x, y) the mask (`w` wide) covers. */
function coverage(mask: Uint8Array, w: number, x: number, y: number): number {
  let n = 0;
  for (let v = 0; v < SS; v++) for (let u = 0; u < SS; u++) n += at0(mask, (y + v) * w + x + u);
  return n / (SS * SS);
}

/** Draws `text` from x with its baseline at y, `size` px tall (em), in the rawColors name `name`, anti-aliased 4x4; returns its advance. */
export function drawTtf(
  r: Raster,
  file: string,
  text: string,
  x: number,
  y: number,
  size: number,
  name: string,
): number {
  const f = fontAt(file);
  const s = size / f.upm;
  const polys: Pt[][] = [];
  let pen = 0;
  for (const ch of text) {
    const g = f.glyph(ch.codePointAt(0) ?? 32);
    for (const c of g.contours) polys.push(c.map(([gx, gy]): Pt => [pen + gx * s, -gy * s]));
    pen += g.advance * s;
  }
  // the text's box in canvas px, and its mask at SS times that
  const x0 = Math.floor(x);
  const y0 = Math.floor(y - f.ascender * s);
  const w = Math.ceil(pen) + 2;
  const h = Math.ceil((f.ascender - f.descender) * s) + 2;
  const big = polys.map((p) => p.map(([px, py]): Pt => [(px + x - x0) * SS, (py + y - y0) * SS]));
  const mask = fillMask(w * SS, h * SS, big);
  const { c, a } = colour(name);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const [X, Y] = [x0 + i, y0 + j];
      if (X < 0 || Y < 0 || X >= r.w || Y >= r.h) continue;
      const n = coverage(mask, w * SS, i * SS, j * SS);
      if (n > 0) blend(r, (Y * r.w + X) * 4, c, a * n);
    }
  return pen;
}
