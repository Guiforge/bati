// Scene to PNG: the built-in 5x7 pixel font of the overlays.
import { type Raster, stamp } from "./draw";

/** Each glyph is 7 rows of 5 characters, "#" lit and "." unlit. */
export const GLYPHS: Record<string, readonly string[]> = {
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": [".###.", "#...#", "....#", "..##.", "....#", "#...#", ".###."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  "-": [".....", ".....", ".....", ".###.", ".....", ".....", "....."],
  ",": [".....", ".....", ".....", ".....", "..##.", "..#..", ".#..."],
};

/** Draws `text` left to right from (x, y), one font pixel between glyphs, each font pixel a `size` px square, in the rawColors name `colour`. */
export function drawText(
  r: Raster,
  x: number,
  y: number,
  text: string,
  colour: string,
  size = 1,
): void {
  [...text].forEach((ch, n) => {
    (GLYPHS[ch] ?? []).forEach((row, dy) => {
      [...row].forEach((c, dx) => {
        if (c !== "#") return;
        for (let sy = 0; sy < size; sy++)
          for (let sx = 0; sx < size; sx++)
            stamp(r, x + (n * 6 + dx) * size + sx, y + dy * size + sy, colour);
      });
    });
  });
}
