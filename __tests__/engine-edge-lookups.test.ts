/** @jest-environment node */
// The edges of four small lookups: a stage mask with nothing painted, a keyed channel read past its last key, a
// gradient read past its last stop, and the painting of a skirt piece.
import * as content from "@/content/village/generated/index.node";
import { maskTop } from "@/src/engine/behaviour/ritual";
import { keyed } from "@/src/engine/effects/motion";
import { artEntryOf } from "@/src/engine/scene/art";
import { GLOW_STOPS, stopsAt } from "@/src/engine/scene/overlay";
import type { Content, Entity } from "@/src/engine/scene/types";

describe("maskTop", () => {
  const pose = { x: 0, y: 100, w: 40, h: 60 };
  test("the first painted row, in map dp; none when nothing is painted", () => {
    expect(maskTop(pose, { pas: 1, w: 2, h: 2, bits: [0, 0, 0, 1] })).toBe(130);
    expect(maskTop(pose, { pas: 1, w: 2, h: 2, bits: [1, 0, 0, 0] })).toBe(100);
    expect(maskTop(pose, { pas: 1, w: 2, h: 2, bits: [0, 0, 0, 0] })).toBeUndefined();
    expect(maskTop(pose, undefined)).toBeUndefined();
  });
});

describe("keyed", () => {
  // keys are (u, value, ease) triples
  const keys = [0.2, 1, 0, 0.6, 5, 0] as const;
  test("holds the first value before the first key, the last after the last, and blends between", () => {
    expect(keyed(keys, 0, 9)).toBe(1);
    expect(keyed(keys, 0.4, 9)).toBeCloseTo(3, 5);
    expect(keyed(keys, 0.95, 9)).toBe(5);
    expect(keyed(undefined, 0.5, 9)).toBe(9);
    expect(keyed([0.1, 2], 0.5, 9)).toBe(9);
  });
});

describe("stopsAt", () => {
  test("reads the glow's profile linearly, and nothing past its last stop", () => {
    expect(stopsAt(GLOW_STOPS, 0.2)).toBe(1);
    expect(stopsAt(GLOW_STOPS, 0.525)).toBeCloseTo(0.64, 5);
    expect(stopsAt(GLOW_STOPS, 1)).toBe(0);
    expect(stopsAt(GLOW_STOPS, 1.4)).toBe(0);
  });
});

describe("artEntryOf", () => {
  test("a skirt piece is read from the decor painting by its visual, and nothing is read for an unknown one", () => {
    const [name] = Object.keys(content.decorConfig());
    const piece = { kind: "skirtPiece" } as Entity;
    expect(artEntryOf(piece, name ?? "", content as unknown as Content)).toBe(
      (content.decorConfig() as Record<string, unknown>)[name ?? ""],
    );
    expect(artEntryOf(piece, "no_such_visual", content as unknown as Content)).toBeUndefined();
  });
});
