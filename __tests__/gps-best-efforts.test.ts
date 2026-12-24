import assert from "node:assert/strict";
import type { LocationFix } from "@/modules/bati-location";
import { bestEfforts, cooperEffort, vo2max } from "@/src/gps/trace";

// One fix a second, east along lat 43.6. The start gate takes the first three seconds.
// Metres per degree the reducer measures with (`metresBetween`, a 6 371 km Earth).
const LON_PER_METRE = 1 / (111_194.93 * Math.cos((43.6 * Math.PI) / 180));

type Leg = { s: number; mps: number; silentS?: number };

/** `silentS`: seconds with no fix before the leg, which breaks the run past 30. */
function run(legs: Leg[], unreliableS = 0): LocationFix[] {
  const out: LocationFix[] = [];
  let t = 0;
  let metres = 0;
  const push = (distFromPrev: number) => {
    metres += distFromPrev;
    out.push({
      t,
      lat: 43.6,
      lon: 1.44 + metres * LON_PER_METRE,
      ele: 110,
      baro: null,
      // Too coarse for the reducer's start gate until then.
      acc: t < unreliableS * 1000 ? 30 : 4,
      speed: distFromPrev,
      distFromPrev,
    });
  };
  push(0);
  for (const { s, mps, silentS = 0 } of legs) {
    t += silentS * 1000;
    for (let i = 0; i < s; i++) {
      t += 1000;
      push(mps);
    }
  }
  return out;
}

/** The slow answer: every start a twentieth of a second apart, the first moment `d` is covered. */
function naiveBest(fixes: LocationFix[], d: number): number {
  // What the reducer credits: nothing up to the fix that opens the gate (index 3).
  let sum = 0;
  const covered = fixes.map((f, i) => {
    if (i > 3) sum += f.distFromPrev;
    return sum;
  });
  const times = fixes.map((f) => f.t);
  let best = Number.POSITIVE_INFINITY;
  let k = 0;
  const at = (t: number) => {
    let i = 0;
    while (i < times.length - 2 && (times[i + 1] ?? 0) < t) i++;
    const [t0 = 0, t1 = 0] = [times[i], times[i + 1]];
    const [c0 = 0, c1 = 0] = [covered[i], covered[i + 1]];
    return c0 + ((c1 - c0) * (t - t0)) / (t1 - t0);
  };
  for (let s = 0; s < (times.at(-1) ?? 0); s += 50) {
    const goal = at(s) + d;
    while (k < covered.length - 1 && (covered[k] ?? 0) < goal) k++;
    if ((covered[k] ?? 0) < goal) break;
    const [c0 = 0, c1 = 0] = [covered[k - 1], covered[k]];
    const end = (times[k - 1] ?? 0) + ((goal - c0) / (c1 - c0)) * 1000;
    best = Math.min(best, end - s);
  }
  return best / 1000;
}

describe("best efforts", () => {
  test("match a naive search on a trace of uneven pace with stops", () => {
    let seed = 7;
    const random = () => {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed / 2_147_483_647;
    };
    const legs = Array.from({ length: 40 }, () => ({
      s: 10 + Math.floor(random() * 40),
      mps: random() < 0.15 ? 0 : 2 + random() * 3,
    }));
    const fixes = run(legs);
    const [one, , ten] = bestEfforts(fixes);
    assert(one !== null);
    expect(Math.abs(one - naiveBest(fixes, 1000))).toBeLessThan(0.6);
    expect(ten).toBeNull();
  });

  test("find a fast 5 km inside an 8 km run", () => {
    const fixes = run([
      { s: 500, mps: 3 },
      { s: 1250, mps: 4 },
      { s: 500, mps: 3 },
    ]);
    const [, five] = bestEfforts(fixes);
    expect(five).toBe(1250);
  });

  test("count a 60 s stop, start anywhere", () => {
    const fixes = run([
      { s: 130, mps: 4 },
      { s: 60, mps: 0 },
      { s: 130, mps: 4 },
    ]);
    const [one] = bestEfforts(fixes);
    // 1000 m is 250 s of running plus the 60 s stop, which cannot be left out (and the reducer
    // gives up a couple of seconds of the ramp after it).
    assert(one !== null);
    expect(one).toBeGreaterThanOrEqual(310);
    expect(one).toBeLessThan(315);
  });

  test("never cross a hole in the trace", () => {
    const fixes = run([
      { s: 150, mps: 4 },
      { s: 150, mps: 4, silentS: 31 },
    ]);
    expect(bestEfforts(fixes)).toEqual([null, null, null]);
  });
});

describe("the 12 minute test", () => {
  test("2.4 km in 12 minutes is an estimated 42", () => {
    const effort = cooperEffort(run([{ s: 750, mps: 10 / 3 }]));
    assert(effort.status === "ok");
    expect(effort.metres).toBeCloseTo(2400, 0);
    expect(vo2max(effort.metres)).toBe(42);
  });

  test("warm-up and cool-down do not matter", () => {
    const effort = cooperEffort(
      run([
        { s: 300, mps: 2 },
        { s: 720, mps: 4 },
        { s: 200, mps: 1.5 },
      ]),
    );
    assert(effort.status === "ok");
    expect(effort.metres).toBeCloseTo(2880, 0);
  });

  test("31 s of silence in the middle leaves no result", () => {
    const fixes = run([
      { s: 400, mps: 3 },
      { s: 400, mps: 3, silentS: 31 },
    ]);
    expect(cooperEffort(fixes).status).toBe("cut");
  });

  test("a hole before a whole window still gives a result", () => {
    const fixes = run([
      { s: 100, mps: 3 },
      { s: 730, mps: 3, silentS: 40 },
    ]);
    expect(cooperEffort(fixes).status).toBe("ok");
  });

  test("11 min 50 is incomplete", () => {
    expect(cooperEffort(run([{ s: 710, mps: 3 }])).status).toBe("incomplete");
  });

  test("under 1 km is no result", () => {
    expect(cooperEffort(run([{ s: 750, mps: 1.2 }])).status).toBe("short");
  });

  test("nothing counts before the GPS is reliable", () => {
    // 12:06 on the clock, a minute of it without a position worth counting.
    expect(cooperEffort(run([{ s: 721, mps: 10 / 3 }], 60)).status).toBe("incomplete");
    const effort = cooperEffort(run([{ s: 840, mps: 10 / 3 }], 60));
    assert(effort.status === "ok");
    expect(effort.metres).toBeCloseTo(2400, 0);
  });

  test("best times are the same whenever the GPS came good", () => {
    expect(bestEfforts(run([{ s: 400, mps: 4 }], 60))).toEqual([250, null, null]);
  });

  test("no fix at all is incomplete", () => {
    expect(cooperEffort([]).status).toBe("incomplete");
  });
});
