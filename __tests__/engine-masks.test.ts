/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { maskOf } from "@/content/village/generated/masks";
import { opaque } from "@/src/engine/scene/shadows";

type Mask = { pas: number; w: number; h: number; bits: string };
const json = (id: string): Record<string, Mask> =>
  JSON.parse(
    readFileSync(join(__dirname, "..", "content/village/buildings", id, "masks.json"), "utf8"),
  ).masks;

describe("maskOf", () => {
  test.each(["barn", "forge", "farm"])("%s decodes bit for bit what masks.json holds", (id) => {
    const want = json(id);
    const got = maskOf(id);
    expect(Object.keys(got).sort()).toEqual(Object.keys(want).sort());
    for (const [stage, m] of Object.entries(want)) {
      const d = got[stage];
      expect(d?.pas).toBe(m.pas);
      expect(d?.w).toBe(m.w);
      expect(d?.h).toBe(m.h);
      expect(d?.bits).toBeInstanceOf(Uint8Array);
      expect(d?.bits.length).toBe(m.w * m.h);
      const expected = new Uint8Array(m.w * m.h);
      for (let r = 0; r < m.h; r++)
        for (let c = 0; c < m.w; c++)
          expected[r * m.w + c] = opaque(m, c * m.pas, r * m.pas) ? 1 : 0;
      expect(d?.bits).toEqual(expected);
    }
  });

  test("an unknown id has no masks", () => {
    expect(maskOf("no-such-building")).toEqual({});
  });

  test("a second call returns the same object", () => {
    expect(maskOf("forge")).toBe(maskOf("forge"));
    expect(Object.keys(maskOf("forge")).length).toBeGreaterThan(0);
  });
});
