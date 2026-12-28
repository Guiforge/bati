/**
 * @jest-environment node
 */
import { cycleMs, lifeEnd, lifeTarget, waveStartAt, waveTarget } from "@/src/engine/core/time";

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

describe("engine time", () => {
  test("a cycle is 5000 ms", () => {
    expect(cycleMs()).toBe(5000);
  });

  test("waveTarget is the first rest pose at least 15 s after now", () => {
    expect([0, 1, 4999, 5000, 5001, 12345].map(waveTarget)).toEqual([
      15000, 20000, 20000, 20000, 25000, 30000,
    ]);
  });

  test("lifeTarget is the first rest pose at least 60 s after now", () => {
    expect([0, 1, 5000, 5001, 12345].map((n) => lifeTarget(n, 60_000))).toEqual([
      60000, 65000, 65000, 70000, 75000,
    ]);
  });

  test("both targets are multiples of a cycle and strictly after a non-multiple now", () => {
    const now = 7777;
    expect([waveTarget(now) % 5000, lifeTarget(now, 60_000) % 5000, waveTarget(now) > now]).toEqual(
      [0, 0, true],
    );
  });
});

// Audit finding: fails today; drop `.failing` when it closes.
test.each([
  ["waveTarget", waveTarget],
  ["lifeTarget", lifeTarget],
])("%s is a worklet", (_n, fn) => {
  expect(typeof (fn as { __workletHash?: number }).__workletHash).toBe("number");
});

test("cycleMs is a worklet too", () => {
  expect(typeof (cycleMs as { __workletHash?: number }).__workletHash).toBe("number");
});

const NOWS = (() => {
  const r = mulberry32(7);
  const edges = [0, 1, 4999, 5000, 5001, 14999, 15000, 15001, 59999, 60000, 60001];
  return [...edges, ...Array.from({ length: 2000 }, () => Math.floor(r() * 3_600_000)), 12345.5];
})();

describe("engine time, pins and properties over seeded clocks", () => {
  test("waveTarget over the edges and 2000 seeded clocks digests to its frozen value", () => {
    expect([NOWS.length, digest(NOWS.map(waveTarget))]).toEqual([2012, 1965432753]);
  });

  test("lifeTarget(n, 60000) over the same clocks digests to its frozen value", () => {
    expect(digest(NOWS.map((n) => lifeTarget(n, 60_000)))).toBe(205131368);
  });

  test.each([
    ["waveTarget", waveTarget, 15000],
    ["lifeTarget", (n: number) => lifeTarget(n, 60_000), 60000],
  ])("%s is a multiple of 5000 in [now + window, now + window + 5000)", (_n, fn, win) => {
    const bad = NOWS.filter((n) => {
      const t = fn(n);
      return t % 5000 !== 0 || t < n + win || t - 5000 >= n + win;
    });
    expect(bad).toEqual([]);
  });

  test.each([
    ["waveTarget", waveTarget],
    ["lifeTarget", (n: number) => lifeTarget(n, 60_000)],
  ])("%s never decreases as now grows", (_n, fn) => {
    const sorted = [...NOWS].sort((a, b) => a - b).map(fn);
    expect(sorted.filter((t, i) => i > 0 && t < (sorted[i - 1] ?? 0))).toEqual([]);
  });
});

describe("waveStartAt, the wave running at a clock", () => {
  test("pinned starts on chains from 0, 5000 and 7300", () => {
    expect(
      [
        [0, 60000, 0],
        [0, 60000, 14999],
        [0, 60000, 15000],
        [0, 60000, 29999],
        [0, 60000, 30000],
        [0, 60000, 45000],
        [0, 60000, 59999],
        [0, 60000, 99999],
        [5000, 65000, 19999],
        [5000, 65000, 20000],
        [7300, 100000, 22300],
        [7300, 100000, 24999],
        [7300, 100000, 25000],
        [7300, 100000, 40000],
        [7300, 100000, 55000],
        [0, 15000, 20000],
        [10000, 60000, 5000],
      ].map(([f, e, n]) => waveStartAt(f as number, e as number, n as number)),
    ).toEqual([
      0, 0, 15000, 15000, 30000, 45000, 45000, 45000, 5000, 20000, 7300, 7300, 25000, 40000, 55000,
      0, -1,
    ]);
  });

  test("waveStartAt is a worklet", () => {
    expect(typeof (waveStartAt as { __workletHash?: number }).__workletHash).toBe("number");
  });

  test("over 2000 seeded chains the starts follow waveTarget, last at least 15 s apart, below end, never decreasing", () => {
    const r = mulberry32(99);
    const bad: unknown[] = [];
    for (let i = 0; i < 2000; i++) {
      const first = Math.floor(r() * 3_600_000);
      bad.push(...chainOffenders(first, lifeTarget(first + Math.floor(r() * 120_000), 60_000)));
    }
    expect(bad).toEqual([]);
  });
});

function chainOffenders(first: number, end: number): unknown[] {
  const bad: unknown[] = [];
  const chain = [first];
  for (let next = waveTarget(first); next < end; next = waveTarget(next)) chain.push(next);
  const probe = [first - 1, ...chain.flatMap((s) => [s - 1, s, s + 7]), end, end + 20000];
  const seen: number[] = [];
  for (const n of probe) {
    const got = waveStartAt(first, end, n);
    const k = chain.findLastIndex((s) => s <= n);
    const want = k < 0 ? -1 : (chain[k] as number);
    if (got !== want) bad.push({ first, end, n, got, want });
    if (got >= 0 && seen.at(-1) !== got) seen.push(got);
  }
  if (seen.some((s, k) => k > 0 && s - (seen[k - 1] as number) < 15000))
    bad.push({ first, end, seen });
  return bad;
}

describe("lifeEnd, where a life stops", () => {
  test("is the first wave border of the chain at or after lifeTarget", () => {
    expect([lifeEnd(0, 0, 60_000), lifeEnd(0, 20000, 60_000), lifeEnd(7300, 7300, 60_000)]).toEqual(
      [60000, 90000, 70000],
    );
  });

  test("over 2000 seeded touches it ends a whole number of waves after the chain's first", () => {
    const r = mulberry32(11);
    const bad: unknown[] = [];
    for (let i = 0; i < 2000; i++) {
      const first = Math.floor(r() * 3_600_000);
      const now = first + Math.floor(r() * 600_000);
      const end = lifeEnd(first, now, 60_000);
      const want = lifeTarget(now, 60_000);
      if ((end - waveTarget(first)) % 15000 !== 0 || end < want || end - 15000 >= want)
        bad.push({ first, now, end });
    }
    expect(bad).toEqual([]);
  });

  test("lifeEnd is a worklet", () => {
    expect(typeof (lifeEnd as { __workletHash?: number }).__workletHash).toBe("number");
  });
});
