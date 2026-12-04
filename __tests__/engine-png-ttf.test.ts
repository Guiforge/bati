/** @jest-environment node */
// png/ttf.ts reads a font's own cmap: a letter has an advance and draws pixels, a character the font does not hold
// (past its last segment, or in a gap) falls back to the font's missing glyph.
import fs from "node:fs";
import { drawTtf, textWidth } from "@/tools/engine/png/ttf";

const FONT = "node_modules/@expo-google-fonts/noto-sans/700Bold/NotoSans_700Bold.ttf";
const withFont = fs.existsSync(FONT) ? test : test.skip;
const blank = (w: number, h: number) => ({ w, h, data: new Uint8Array(w * h * 4) });
const lit = (r: { data: Uint8Array }) =>
  r.data.filter((_, i) => i % 4 === 3 && r.data[i] !== 0).length;

describe("ttf glyph lookup", () => {
  withFont("a letter is wider than nothing, and draws", () => {
    expect(textWidth(FONT, "A", 20)).toBeGreaterThan(5);
    const r = blank(40, 40);
    drawTtf(r, FONT, "A", 4, 30, 20, "text");
    expect(lit(r)).toBeGreaterThan(20);
  });

  withFont(
    "a code point beyond the font's last segment is the missing glyph, drawn at its advance",
    () => {
      const missing = "\u{10FFFF}";
      expect(textWidth(FONT, missing, 20)).toBe(textWidth(FONT, "\u{10FFFE}", 20));
      const r = blank(40, 40);
      drawTtf(r, FONT, missing, 4, 30, 20, "text");
      expect(drawTtf(r, FONT, missing, 4, 30, 20, "text")).toBe(textWidth(FONT, missing, 20));
    },
  );
});
