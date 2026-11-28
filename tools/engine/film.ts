// `film`: a contact sheet of one view at t, t+step, ... (stub, G7-24).
import { type Raster, stamp } from "./png/draw";
import { drawText } from "./png/font";

/** The gap between cells, px. */
export const FILM_GAP = 2;
/** The label's offset from its cell's top-left, px. */
export const FILM_LABEL_AT: readonly [number, number] = [4, 4];
/** Each font pixel of a label is this many px square. */
export const FILM_LABEL_SIZE = 2;
/** The most frames one sheet holds. */
export const FILM_MAX_FRAMES = 100;

/** from, from + step, ... while <= to. */
export function filmTimes(from: number, to: number, step: number): number[] {
  return Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
}

/** The frames (all one size) laid row-major in ceil(sqrt(n)) columns, each labelled. */
export function contactSheet(frames: Raster[], labels: string[]): Raster {
  const { w, h } = frames[0] ?? { w: 0, h: 0 };
  const cols = Math.ceil(Math.sqrt(frames.length));
  const rows = Math.ceil(frames.length / cols);
  const sheet: Raster = {
    w: cols * w + (cols - 1) * FILM_GAP,
    h: rows * h + (rows - 1) * FILM_GAP,
    data: new Uint8Array(
      (cols * w + (cols - 1) * FILM_GAP) * (rows * h + (rows - 1) * FILM_GAP) * 4,
    ),
  };
  for (let i = 3; i < sheet.data.length; i += 4) sheet.data[i] = 255; // opaque black everywhere else
  frames.forEach((f, k) => {
    const [ox, oy] = [(k % cols) * (w + FILM_GAP), Math.floor(k / cols) * (h + FILM_GAP)];
    for (let y = 0; y < h; y++)
      sheet.data.set(f.data.subarray(y * w * 4, (y + 1) * w * 4), ((oy + y) * sheet.w + ox) * 4);
    const label = labels[k] ?? "";
    const [lx, ly] = [ox + FILM_LABEL_AT[0], oy + FILM_LABEL_AT[1]];
    for (let y = ly - 2; y < ly + 7 * FILM_LABEL_SIZE + 2; y++)
      for (let x = lx - 2; x < lx + label.length * 6 * FILM_LABEL_SIZE; x++)
        stamp(sheet, x, y, "black");
    drawText(sheet, lx, ly, label, "white", FILM_LABEL_SIZE);
  });
  return sheet;
}
