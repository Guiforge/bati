/** @jest-environment node */

import { depthOrder } from "@/src/engine/core/depth";
import { behind, type Footprint } from "@/src/engine/core/footprint";
import { rngFromKey } from "@/src/engine/core/rng";
import { type ActorFootprint, mergeRanks, slotFits } from "@/src/engine/scene/merge";

const fp = (x: number, y: number, w = 1, d = 1): Footprint => ({ corner: [x, y], size: [w, d] });
const st = (id: string, f: Footprint) => ({ id, footprint: f });
const walker = (id: string, f: Footprint, partner?: string): ActorFootprint => ({
  id,
  rankRule: "perSegment",
  footprint: f,
  ...(partner ? { partner } : {}),
});
const fixed = (id: string, f: Footprint, partner?: string): ActorFootprint => ({
  ...walker(id, f, partner),
  rankRule: "fixedSlot",
});
const ranks = (r: { id: string; rank: number }[]) => r.map((x) => `${x.id}:${x.rank}`);

describe("mergeRanks", () => {
  // S (2,2,2,1) lies behind both A (1,3,2,2) and, along y, B (1,5,1,1) only side by side with it.
  const S = st("s", fp(2, 2, 2, 1));
  const A = fp(1, 3, 2, 2);
  const B = fp(1, 5);

  test("a walker between two buildings ranks right after the one behind it", () => {
    const order = [st("a", fp(0, 0, 2, 2)), st("b", fp(4, 4, 2, 2))];
    expect(mergeRanks(order, [walker("w", fp(2, 2))])).toEqual([{ id: "w", rank: 1 }]);
  });

  test("a walker on an overlapping bridge ranks after it", () => {
    const order = [st("p", fp(0, 0)), st("bridge", fp(3, 3, 2, 1)), st("c", fp(3, 5, 2, 1))];
    expect(mergeRanks(order, [walker("w", fp(3, 3))])).toEqual([{ id: "w", rank: 2 }]);
  });

  test("a walker behind nothing ranks 0 and one in front of everything ranks length", () => {
    const order = [st("a", fp(0, 0, 2, 2)), st("b", fp(4, 4, 2, 2))];
    expect(mergeRanks(order, [walker("back", fp(-3, -3)), walker("front", fp(8, 8))])).toEqual([
      { id: "back", rank: 0 },
      { id: "front", rank: 2 },
    ]);
  });

  test("a walker behind another walker never ranks below it", () => {
    // A (lo 1, S behind it) is behind B, which no static is behind (lo 0 alone).
    expect(mergeRanks([S], [walker("a", A), walker("b", B)])).toEqual([
      { id: "a", rank: 1 },
      { id: "b", rank: 1 },
    ]);
  });

  test("a walker never ranks below a fixed slot behind it", () => {
    expect(mergeRanks([S], [fixed("a", A), walker("b", B)])).toEqual([
      { id: "a", rank: 1 },
      { id: "b", rank: 1 },
    ]);
  });

  // This is the no-fit case the caller must cut (SPEC "a leg is cut when no rank fits").
  test("a fixed slot is not pushed by a walker behind it", () => {
    expect(mergeRanks([S], [walker("a", A), fixed("b", B)])).toEqual([
      { id: "b", rank: 0 },
      { id: "a", rank: 1 },
    ]);
  });

  test("equal ranks are listed by far corner, then id by code unit", () => {
    const out = mergeRanks(
      [],
      [
        fixed("z", fp(0, 0)),
        fixed("a", fp(5, 5)),
        fixed("c", fp(2, 2)),
        fixed("b", fp(2, 2)),
        fixed("B", fp(2, 2)),
      ],
    );
    expect(ranks(out)).toEqual(["z:0", "B:0", "b:0", "c:0", "a:0"]);
  });

  test("a talking pair ranks as one box, both at the same rank", () => {
    // Alone, b would rank 0; the box of a and b has S behind it.
    const out = mergeRanks([S], [fixed("a", A, "b"), fixed("b", B, "a")]);
    expect(ranks(out)).toEqual(["a:1", "b:1"]);
  });

  test("a partner absent from the list is ignored", () => {
    expect(mergeRanks([S], [fixed("b", B, "ghost")])).toEqual([{ id: "b", rank: 0 }]);
  });

  test("no actors give no ranks", () => {
    expect(mergeRanks([S], [])).toEqual([]);
  });

  test("the output does not depend on the order of the input actors", () => {
    const actors = [walker("a", A), walker("b", B), fixed("f", fp(7, 1)), walker("w", fp(0, 9))];
    const expected = mergeRanks([S, st("t", fp(6, 6, 2, 2))], actors);
    expect(expected).toHaveLength(4);
    expect(mergeRanks([S, st("t", fp(6, 6, 2, 2))], [...actors].reverse())).toEqual(expected);
    expect(mergeRanks([S, st("t", fp(6, 6, 2, 2))], actors)).toEqual(expected);
  });

  test("interleaving actors by rank leaves no behind violation with a static (seeded)", () => {
    const bad: string[] = [];
    for (let seed = 0; seed < 300; seed++) {
      const { order, actors } = scenario(seed);
      for (const { id, rank } of mergeRanks(order, actors)) {
        const a = actors.find((x) => x.id === id)?.footprint;
        if (!a) continue;
        order.forEach((s, k) => {
          if (k < rank && behind(a, s.footprint))
            bad.push(`${seed} ${id} before-rank behind ${s.id}`);
          if (k >= rank && behind(s.footprint, a)) bad.push(`${seed} ${s.id} behind ${id} after`);
        });
      }
    }
    expect(bad).toEqual([]);
  });
});

describe("talking pairs among walkers", () => {
  // s (-1,1) is behind the pair box (0,0,1,2) only, so the pair is at rank 1 and a (1,0) alone at 0.
  // The box lies behind a (beforeX, a is not above it), so a never ranks below the pair, and in
  // rank 1 the unit of p and q (topological, then far corner and id) is listed before a.
  // p is listed before q inside the unit (far corner 2 against 3).
  test("a walker the pair box is behind ranks with it and is listed after both", () => {
    const out = mergeRanks(
      [st("s", fp(-1, 1))],
      [walker("a", fp(1, 0)), walker("p", fp(0, 0), "q"), walker("q", fp(0, 1), "p")],
    );
    expect(out).toEqual([
      { id: "p", rank: 1 },
      { id: "q", rank: 1 },
      { id: "a", rank: 1 },
    ]);
  });

  test("on a 3 x 3 board with a static, a walker and a pair: x behind y ranks lower or equal and is listed first", () => {
    expect(pairViolations()).toEqual([]);
  });
});

describe("listing inside one rank and partner links", () => {
  test("inside one rank a fixed slot and a walker are listed by behind, then far corner and id", () => {
    expect(mergeRanks([], [fixed("f", fp(1, 0)), walker("w", fp(0, 0))])).toEqual([
      { id: "w", rank: 0 },
      { id: "f", rank: 0 },
    ]);
    expect(mergeRanks([], [fixed("f", fp(4, 4)), walker("w", fp(0, 0))])).toEqual([
      { id: "w", rank: 0 },
      { id: "f", rank: 0 },
    ]);
  });

  test("the 3 x 3 board sweep holds with a as a fixed slot, for pairs at one rank", () => {
    expect(pairViolations(true)).toEqual([]);
  });

  test("a partner link counts only when it goes both ways", () => {
    const one = mergeRanks([], [walker("b", fp(3, 3), "a"), walker("a", fp(0, 0))]);
    expect(one).toEqual([
      { id: "a", rank: 0 },
      { id: "b", rank: 0 },
    ]);
  });

  test("a chain a to b, b to c, c to b pairs b with c and leaves a alone, each id once", () => {
    const out = mergeRanks(
      [],
      [walker("a", fp(0, 0), "b"), walker("b", fp(5, 5), "c"), walker("c", fp(6, 5), "b")],
    );
    expect(out).toEqual([
      { id: "a", rank: 0 },
      { id: "b", rank: 0 },
      { id: "c", rank: 0 },
    ]);
  });
});

/** The actor pairs (x behind y) the ranks of one board put out of order. */
function outOfOrder(
  s: Footprint,
  w: Footprint,
  p: Footprint,
  q: Footprint,
  aFixed = false,
): string[] {
  const actors = [(aFixed ? fixed : walker)("a", w), walker("p", p, "q"), walker("q", q, "p")];
  const out = mergeRanks([st("s", s)], actors);
  const at = (id: string) => out.findIndex((r) => r.id === id);
  const rank = (id: string) => out[at(id)]?.rank ?? -1;
  const ok = (x: string, y: string) => rank(x) < rank(y) || (rank(x) === rank(y) && at(x) < at(y));
  // A fixed slot is not pushed, so only the listing inside one rank is owed to it.
  const owed = (x: string, y: string) => !aFixed || rank(x) === rank(y);
  return actors.flatMap((x) =>
    actors
      .filter((y) => behind(x.footprint, y.footprint) && owed(x.id, y.id) && !ok(x.id, y.id))
      .map((y) => `s${s.corner} a${w.corner} p${p.corner} q${q.corner}: ${x.id} behind ${y.id}`),
  );
}

/** Every static cell, walker cell and pair placement on a 3 x 3 board. */
function pairViolations(aFixed = false): string[] {
  const cells = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => fp(x, y)));
  return cells.flatMap((s) =>
    cells.flatMap((w) =>
      cells.flatMap((p) =>
        [fp(p.corner[0] + 1, p.corner[1]), fp(p.corner[0], p.corner[1] + 1)].flatMap((q) =>
          outOfOrder(s, w, p, q, aFixed),
        ),
      ),
    ),
  );
}

/** Random non-overlapping statics in depthOrder, and walkers whose box has a rank that suits it (lo <= hi). */
function scenario(seed: number) {
  const rnd = rngFromKey(`merge-${seed}`);
  const n = (k: number) => Math.floor(rnd() * k);
  const boxes: Footprint[] = [];
  for (let i = 0; i < 1 + n(8); i++) {
    const f = fp(n(10), n(10), 1 + n(2), 1 + n(2));
    if (!boxes.some((g) => overlapsFp(f, g))) boxes.push(f);
  }
  const order = depthOrder(
    boxes.map((footprint, i) => ({ id: `s${i}`, kindOrder: 0, configId: "s", footprint })),
  );
  const suits = (w: Footprint) => {
    const lo = order.reduce(
      (m, s, k) => (behind(s.footprint, w) || overlapsFp(s.footprint, w) ? k + 1 : m),
      0,
    );
    const hi = order.findIndex((s) => behind(w, s.footprint));
    return lo <= (hi < 0 ? order.length : hi);
  };
  const actors = Array.from({ length: 1 + n(5) }, (_, i) =>
    walker(`w${i}`, fp(n(10), n(10))),
  ).filter((w) => suits(w.footprint));
  return { order, actors };
}

function overlapsFp(a: Footprint, b: Footprint): boolean {
  return (
    a.corner[0] < b.corner[0] + b.size[0] &&
    b.corner[0] < a.corner[0] + a.size[0] &&
    a.corner[1] < b.corner[1] + b.size[1] &&
    b.corner[1] < a.corner[1] + a.size[1]
  );
}

describe("slotFits", () => {
  const S = st("s", fp(2, 2, 2, 1));

  test("a loop behind nothing fits only from lo, one in front only up to hi", () => {
    // Loop (1,3,2,2): S is behind it (lo 1) and it is behind nothing (hi 1).
    expect([0, 1, 2].map((r) => slotFits([S], r, fp(1, 3, 2, 2)))).toEqual([false, true, false]);
  });

  test("a loop behind the static fits rank 0 and not rank 1", () => {
    expect([0, 1].map((r) => slotFits([S], r, fp(2, 0, 2, 1)))).toEqual([true, false]);
  });

  test("a loop overlapping a static bridge does not fit under it and fits right after", () => {
    const bridge = st("bridge", fp(3, 3, 2, 1));
    expect([0, 1].map((r) => slotFits([bridge], r, fp(3, 3)))).toEqual([false, true]);
  });
});
