/**
 * @jest-environment node
 */
import fs from "node:fs";
import path from "node:path";
import { daySeed, rngFromKey } from "@/src/engine/core/rng";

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

describe("engine rng", () => {
  test("the empty key and a salted key give their frozen first three values", () => {
    const a = rngFromKey("");
    const b = rngFromKey("smith:12");
    expect([a(), a(), a()]).toEqual([0.6112444521859288, 0.4935242917854339, 0.7740248835179955]);
    expect([b(), b(), b()]).toEqual([0.6949860013555735, 0.11090211942791939, 0.11229536938481033]);
  });

  test("two generators from the same key replay the same sequence", () => {
    const a = rngFromKey("wave:3");
    const b = rngFromKey("wave:3");
    const seq = (r: () => number) => Array.from({ length: 50 }, r);
    expect(seq(a)).toEqual(seq(b));
  });

  test("a different key gives a different first value", () => {
    expect(rngFromKey("wave:3")()).not.toBe(rngFromKey("wave:4")());
  });

  test("every value is in [0, 1)", () => {
    const r = rngFromKey("range");
    const bad = Array.from({ length: 1000 }, r).filter((v) => !(v >= 0 && v < 1));
    expect(bad).toEqual([]);
  });

  test("daySeed folds characters as h = (h * 31 + code) % 10007 from 7, then % 10000", () => {
    expect([daySeed(""), daySeed("a"), daySeed("ab")]).toEqual([7, 314, 9832]);
  });
});

// Seeded pins, frozen from the legacy hasard and graine (the retired equivalence tests).
const ALPHABET = "abcXYZ019:-_ éèàç漢字😀";
function keys(count: number): string[] {
  const r = mulberry32(2026);
  return Array.from({ length: count }, () => {
    const units = [...ALPHABET];
    return Array.from(
      { length: Math.floor(r() * 25) },
      () => units[Math.floor(r() * units.length)],
    ).join("");
  });
}

describe("engine rng, seeded determinism", () => {
  test("rngFromKey over 304 keys x 20 values digests to its frozen value", () => {
    const all = ["", "smith:12", "farmer:3:wave", "2026-11-06", ...keys(300)];
    const bits = all.flatMap((k) => {
      const r = rngFromKey(k);
      return Array.from({ length: 20 }, () => Math.round(r() * 2 ** 32));
    });
    expect([all.length, digest(bits)]).toEqual([304, 306344932]);
  });

  test("every value is a multiple of 2^-32 in [0, 1) over the seeded keys", () => {
    const bad = keys(300).flatMap((k) => {
      const r = rngFromKey(k);
      return Array.from({ length: 20 }, r).filter(
        (v) => !(v >= 0 && v < 1 && Number.isInteger(v * 2 ** 32)),
      );
    });
    expect(bad).toEqual([]);
  });

  test("daySeed over 2005 keys digests to its frozen value and stays in 0..9999", () => {
    const all = ["", "a", "ab", "2026-11-06", "smith", ...keys(2000)];
    const seeds = all.map(daySeed);
    expect([all.length, digest(seeds), seeds.every((s) => s >= 0 && s <= 9999)]).toEqual([
      2005,
      2009277958,
      true,
    ]);
  });

  test("an astral emoji key counts by its high surrogate, an accented key by its code", () => {
    const first3 = (k: string) => {
      const r = rngFromKey(k);
      return [r(), r(), r()];
    };
    expect([
      first3("😀"),
      first3("é"),
      first3("😀é漢"),
      daySeed("😀"),
      daySeed("é"),
      daySeed("😀é漢"),
    ]).toEqual([
      [0.7216069169808179, 0.3148738560266793, 0.6823927848599851],
      [0.4557567301671952, 0.10960493236780167, 0.8526678562629968],
      [0.6959995687939227, 0.7462801563087851, 0.25466177170164883],
      5539,
      450,
      4907,
    ]);
  });
});

// Math.sin, hypot, exp and the like are not bit-equal between V8 and Hermes, and time and
// randomness come only from time.ts and rng.ts: every Math use is an exact integer operation.
describe("grid, rng and time read no clock and no inexact Math", () => {
  const EXACT = /^Math\.(imul|ceil|floor|round|trunc|max|min|abs|sign)$/;
  test.each(["grid", "rng", "time"])("%s.ts", (m) => {
    const code = fs
      .readFileSync(path.join(__dirname, "..", "src/engine/core", `${m}.ts`), "utf8")
      .replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ""); // comments may name them
    const inexact = (code.match(/\bMath\b(\s*\.\s*\w+)?/g) ?? []).filter((u) => !EXACT.test(u));
    expect([inexact, code.match(/\b(Date|performance|globalThis)\b/g)]).toEqual([[], null]);
  });
});
