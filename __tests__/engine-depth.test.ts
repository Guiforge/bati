/**
 * @jest-environment node
 */
import { type DepthItem, depthOrder, filterThenInsert, tieBreak } from "@/src/engine/core/depth";
import { behind, type Footprint, overlaps } from "@/src/engine/core/footprint";
import { rngFromKey } from "@/src/engine/core/rng";

const fp = (x: number, y: number, w: number, d: number): Footprint => ({
  corner: [x, y],
  size: [w, d],
});
const item = (
  id: string,
  x: number,
  y: number,
  w: number,
  d: number,
  kindOrder = 0,
  configId = id,
): DepthItem => ({ id, kindOrder, configId, footprint: fp(x, y, w, d) });
const ids = (list: readonly DepthItem[]) => list.map((i) => i.id);

/** Every (a, b) with a behind b where a is drawn after b. */
function violations(list: readonly DepthItem[]): string[] {
  const out: string[] = [];
  list.forEach((a, i) => {
    list.forEach((b, j) => {
      if (i > j && behind(a.footprint, b.footprint)) out.push(`${a.id} behind ${b.id}`);
    });
  });
  return out;
}

/** A seeded set of non-overlapping footprints, corners in [-8, 8), sizes 1 to 4. */
function randomSet(seed: string): DepthItem[] {
  const rng = rngFromKey(seed);
  const int = (lo: number, n: number) => lo + Math.floor(rng() * n);
  const out: DepthItem[] = [];
  const want = int(2, 11);
  for (let k = 0; k < want * 3 && out.length < want; k++) {
    const candidate = item(
      `i${out.length}`,
      int(-8, 16),
      int(-8, 16),
      int(1, 4),
      int(1, 4),
      int(0, 3),
      `cfg${int(0, 3)}`,
    );
    if (!out.some((o) => overlaps(o.footprint, candidate.footprint))) out.push(candidate);
  }
  return out;
}

function shuffled<T>(list: readonly T[], rng: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = out[i];
    const b = out[j];
    if (a !== undefined && b !== undefined) {
      out[i] = b;
      out[j] = a;
    }
  }
  return out;
}

describe("engine depth tie-break", () => {
  test("the smaller far corner goes first whatever the later keys say", () => {
    const a = item("a", 0, 0, 1, 1, 9, "z");
    const b = item("b", 0, 0, 2, 1, 0, "a");
    expect([Math.sign(tieBreak(a, b)), Math.sign(tieBreak(b, a))]).toEqual([-1, 1]);
  });

  test("with equal far corners the smaller kindOrder goes first", () => {
    const a = item("a", 0, 0, 2, 2, 1, "a");
    const b = item("b", 1, 1, 1, 1, 0, "z");
    expect([Math.sign(tieBreak(a, b)), Math.sign(tieBreak(b, a))]).toEqual([1, -1]);
  });

  test("with equal kinds the configId decides by code unit, not by locale", () => {
    const a = item("a", 0, 0, 2, 2, 0, "b");
    const b = item("b", 1, 1, 1, 1, 0, "a");
    const upper = item("u", 0, 0, 2, 2, 0, "Z");
    const lower = item("l", 0, 0, 2, 2, 0, "a");
    expect([
      Math.sign(tieBreak(a, b)),
      Math.sign(tieBreak(b, a)),
      Math.sign(tieBreak(upper, lower)),
    ]).toEqual([1, -1, -1]);
  });

  test("with equal configIds the smaller gx goes first", () => {
    const a = item("a", 0, 1, 2, 1, 0, "c");
    const b = item("b", 1, 0, 1, 2, 0, "c");
    expect([Math.sign(tieBreak(a, b)), Math.sign(tieBreak(b, a))]).toEqual([-1, 1]);
  });

  test("with equal gx the smaller gy goes first", () => {
    const a = item("a", 0, 0, 1, 3, 0, "c");
    const b = item("b", 0, 1, 1, 2, 0, "c");
    expect([Math.sign(tieBreak(a, b)), Math.sign(tieBreak(b, a))]).toEqual([-1, 1]);
  });

  test("fully equal keys return 0 and ids are never compared", () => {
    const a = item("zzz", 0, 0, 1, 1, 0, "c");
    const b = item("aaa", 0, 0, 1, 1, 0, "c");
    expect([tieBreak(a, b), tieBreak(b, a)]).toEqual([0, 0]);
  });
});

describe("engine depthOrder", () => {
  test("a footprint behind another comes first even against the tie-break", () => {
    const far = item("far", 0, 0, 1, 6, 5, "z");
    const near = item("near", 1, 0, 1, 1, 0, "a");
    expect([ids(depthOrder([near, far])), ids(depthOrder([far, near]))]).toEqual([
      ["far", "near"],
      ["far", "near"],
    ]);
  });

  test("side-by-side footprints fall to the tie-break: far corner, then configId", () => {
    const z = item("z", 0, 3, 1, 1);
    const y = item("y", 3, 0, 1, 1);
    const x = item("x", 10, -20, 1, 1);
    expect(ids(depthOrder([z, y, x]))).toEqual(["x", "y", "z"]);
  });

  test("negative coordinates order like positive ones", () => {
    const n = item("n", -1, -1, 1, 1);
    const m = item("m", -3, -3, 1, 1);
    expect(ids(depthOrder([n, m]))).toEqual(["m", "n"]);
  });

  test("an empty set gives an empty order", () => {
    expect(depthOrder([])).toEqual([]);
  });

  test("the order does not depend on the order of the input", () => {
    const base = [
      item("a", 0, 3, 1, 1),
      item("b", 3, 0, 1, 1),
      item("c", 10, -20, 1, 1),
      item("d", -2, -2, 2, 2),
      item("e", 5, 5, 1, 1),
    ];
    const want = ids(depthOrder(base));
    expect([
      ids(depthOrder([...base].reverse())),
      ids(depthOrder([...base.slice(2), ...base.slice(0, 2)])),
    ]).toEqual([want, want]);
    expect(want).toHaveLength(5);
  });

  test("a wide footprint in front of a small one with a smaller corner sum is drawn last", () => {
    const back = item("back", 0, 0, 1, 2);
    const small = item("small", 0, 2, 1, 1);
    const wide = item("wide", 0, 3, 3, 1);
    expect(ids(depthOrder([wide, small, back]))).toEqual(["back", "small", "wide"]);
  });

  test("a cycle of behind relations is still ordered, the same for every input order", () => {
    const set = [
      [3, 4, 1, 5],
      [7, 3, 4, 2],
      [4, 3, 2, 2],
      [0, 5, 5, 4],
      [1, 7, 1, 1],
      [1, 5, 5, 2],
    ].map(([x = 0, y = 0, w = 1, d = 1], k) => item(`p${k}`, x, y, w, d));
    const at = (k: number) => set[k]?.footprint ?? fp(0, 0, 0, 0);
    // The cycle 0 behind 2, 2 behind 5, 5 behind 4, 4 behind 0.
    expect([
      behind(at(0), at(2)),
      behind(at(2), at(5)),
      behind(at(5), at(4)),
      behind(at(4), at(0)),
    ]).toEqual([true, true, true, true]);
    const rng = rngFromKey("cycle");
    const orders = [set, [...set].reverse(), shuffled(set, rng), shuffled(set, rng)].map((l) =>
      ids(depthOrder(l)).join(),
    );
    expect(orders).toEqual(Array(4).fill("p4,p0,p2,p5,p3,p1"));
  });

  test("overlapping footprints still come back once each", () => {
    const list = [item("a", 0, 0, 2, 2), item("b", 1, 1, 2, 2), item("c", 5, 5, 1, 1)];
    expect(ids(depthOrder(list)).sort()).toEqual(["a", "b", "c"]);
  });

  test("300 seeded sets: nothing behind another is drawn after it, in a shuffled input order", () => {
    const bad: { seed: string; pairs: string[]; order: string[] }[] = [];
    for (let n = 0; n < 300; n++) {
      const seed = `depth-${n}`;
      const set = randomSet(seed);
      const order = depthOrder(shuffled(set, rngFromKey(`shuffle-${n}`)));
      const pairs = violations(order);
      const same = ids(order).join() === ids(depthOrder(set)).join();
      const once = [...ids(order)].sort().join() === ids(set).sort().join();
      if (pairs.length > 0 || !same || !once) bad.push({ seed, pairs, order: ids(order) });
    }
    expect(bad).toEqual([]);
  });
});

describe("engine filterThenInsert", () => {
  const a = item("a", 0, 0, 1, 1);
  const b = item("b", 2, 0, 1, 1);
  const c = item("c", 4, 0, 1, 1);
  const d = item("d", 8, 0, 1, 1);

  // Side by side, passed against the tie-break: a re-sort would change the order.
  const sx = item("x", 0, 3, 1, 1, 0, "z");
  const sy = item("y", 3, 0, 1, 1, 0, "a");
  const sz = item("z", 10, -20, 1, 1, 0, "m");
  const sw = item("w", 20, -30, 1, 1, 0, "b");

  test("keeps the shown items in the order given, not re-sorted", () => {
    expect(ids(filterThenInsert([sx, sy, sz, sw], new Set(["x", "z", "w", "zzz"]), []))).toEqual([
      "x",
      "z",
      "w",
    ]);
  });

  test("an insert whose id is also shown appears once", () => {
    expect(ids(filterThenInsert([a, c], new Set(["a", "b", "c"]), [b, a]))).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  test("an insert lands after what is behind it and before what it is behind", () => {
    expect(ids(filterThenInsert([a, c], new Set(["a", "c"]), [b]))).toEqual(["a", "b", "c"]);
  });

  test("inserts behind each other keep that order whatever order they are passed in", () => {
    const shown = new Set(["a", "d"]);
    expect([
      ids(filterThenInsert([a, d], shown, [b, c])),
      ids(filterThenInsert([a, d], shown, [c, b])),
    ]).toEqual([
      ["a", "b", "c", "d"],
      ["a", "b", "c", "d"],
    ]);
  });

  test("nothing shown leaves only the inserts, in depth order", () => {
    expect(ids(filterThenInsert([a, b], new Set(), [c, b]))).toEqual(["b", "c"]);
  });

  test("no inserts and everything shown returns the order unchanged", () => {
    expect(ids(filterThenInsert([sx, sy, sz], new Set(["x", "y", "z"]), []))).toEqual([
      "x",
      "y",
      "z",
    ]);
  });

  test("with no valid rank the result is the depth order of shown items plus inserts", () => {
    // ins must follow i8 (behind it) and precede i2 (it is behind), yet i2 sits before i8.
    const i2 = item("i2", 4, 0, 1, 2);
    const i8 = item("i8", 1, 2, 2, 2);
    const ins = item("ins", 3, 1, 1, 2);
    const result = filterThenInsert([i2, i8], new Set(["i2", "i8"]), [ins]);
    expect({ order: ids(result), violations: violations(result) }).toEqual({
      order: ["i8", "ins", "i2"],
      violations: [],
    });
  });

  test("300 seeded sets: random shown subset and inserts keep every behind pair in order", () => {
    const bad: { seed: string; pairs: string[]; order: string[] }[] = [];
    for (let n = 0; n < 300; n++) {
      const seed = `fti-${n}`;
      const rng = rngFromKey(seed);
      const set = randomSet(seed);
      const global = depthOrder(set);
      const inserts = set.filter(() => rng() < 0.25);
      const insertIds = new Set(ids(inserts));
      const shown = new Set(ids(set).filter((id) => !insertIds.has(id) && rng() < 0.7));
      const result = filterThenInsert(global, shown, shuffled(inserts, rng));
      const want = [...shown, ...insertIds].sort().join();
      const pairs = violations(result);
      if (pairs.length > 0 || [...ids(result)].sort().join() !== want)
        bad.push({ seed, pairs, order: ids(result) });
      // No seed here reaches the fallback, so the shown items keep their global order in every one.
      const kept = global.filter((i) => shown.has(i.id));
      const withoutInserts = result.filter((i) => !insertIds.has(i.id));
      if (ids(withoutInserts).join() !== ids(kept).join())
        bad.push({ seed, pairs: ["shown order changed"], order: ids(result) });
    }
    expect(bad).toEqual([]);
  });
});
