/** @jest-environment node */
import * as content from "@/content/village/generated/index.node";
import { ART_CELL_PX, CELL_DP } from "@/src/engine/core/projection";
import { resolveEffects } from "@/src/engine/effects/resolve";
import type { BuildingContent, EffectCandidate, Entity } from "@/src/engine/scene/types";

type Presets = ReturnType<typeof content.effectsConfig>;
type Entry = { use: string; at: string; count?: number; from?: object; until?: object };

// G8L-19: a particles preset is a field of layer hosts, so the counting fixtures are sways (a host per count);
// the field has its own test below
const presets = {
  puff: { kind: "sway", count: 3, family: "smoke" },
  spark: { kind: "sway", family: "signal" },
  glow: { kind: "glow", family: "light" },
  smoke: { kind: "particles", particle: "smoke", count: 3, size: 10, family: "smoke" },
} as unknown as Presets;

const entity = { configId: "tower", pose: { x: 100, y: 200, w: 50, h: 50 } } as unknown as Entity;
// scale 2 * CELL_DP / ART_CELL_PX per art px
const k = (2 * CELL_DP) / ART_CELL_PX;
const defOf = (effects: Entry[], points: Record<string, [number, number]> = { a: [10, 20] }) =>
  ({ scale: 2, effects, lights: [], hand: { points } }) as unknown as BuildingContent;
const run = (effects: Entry[], rank = 5, base = 0, points?: Record<string, [number, number]>) =>
  resolveEffects(entity, defOf(effects, points), { rank, base }, presets);
const uses = (l: EffectCandidate[]) => l.map((c) => c.use);

describe("resolveEffects gates", () => {
  test("an entry with no from is a candidate at any rank", () => {
    expect(uses(run([{ use: "spark", at: "hand:a" }], 1))).toEqual(["spark"]);
  });

  test("from rank holds the entry back until that rank", () => {
    const e = [{ use: "spark", at: "hand:a", from: { rank: 4 } }];
    expect([uses(run(e, 3)), uses(run(e, 4))]).toEqual([[], ["spark"]]);
  });

  test("from base holds the entry back until that base, rank alone is not enough", () => {
    const e = [{ use: "spark", at: "hand:a", from: { rank: 2, base: 3 } }];
    expect([uses(run(e, 9, 2)), uses(run(e, 9, 3)), uses(run(e, 1, 3))]).toEqual([
      [],
      ["spark"],
      [],
    ]);
  });

  test("until removes the entry at its rank", () => {
    const e = [{ use: "spark", at: "hand:a", until: { rank: 6 } }];
    expect([uses(run(e, 5)), uses(run(e, 6)), uses(run(e, 7))]).toEqual([["spark"], [], []]);
  });

  test("until with a base removes the entry only once both are reached", () => {
    const e = [{ use: "spark", at: "hand:a", until: { rank: 6, base: 2 } }];
    expect([uses(run(e, 9, 1)), uses(run(e, 9, 2))]).toEqual([["spark"], []]);
  });
});

describe("resolveEffects count, preset and position", () => {
  test("count comes from the entry first", () => {
    expect(run([{ use: "puff", at: "hand:a", count: 2 }]).map((c) => c.id)).toEqual([
      "building:tower/fx_a_puff_0",
      "building:tower/fx_a_puff_1",
    ]);
  });

  test("count falls back to the preset", () => {
    expect(run([{ use: "puff", at: "hand:a" }])).toHaveLength(3);
  });

  test("count defaults to one when neither says", () => {
    expect(run([{ use: "spark", at: "hand:a" }])).toHaveLength(1);
  });

  test("kind and family come from the preset", () => {
    expect(run([{ use: "glow", at: "hand:a" }])).toEqual([
      {
        id: "building:tower/fx_a_glow_0",
        use: "glow",
        kind: "glow",
        family: "light",
        at: [round(100 + 10 * k), round(200 + 20 * k)],
      },
    ]);
  });

  test("ids name the point, the preset and the count, never the entry's index", () => {
    const tail = [
      { use: "puff", at: "hand:a", count: 2 },
      { use: "spark", at: "hand:b" },
    ];
    const ab = { a: [10, 20] as [number, number], b: [30, 40] as [number, number] };
    const l = run([{ use: "spark", at: "hand:a", from: { rank: 99 } }, ...tail], 5, 0, ab);
    expect(l.map((c) => c.id)).toEqual([
      "building:tower/fx_a_puff_0",
      "building:tower/fx_a_puff_1",
      "building:tower/fx_b_spark_0",
    ]);
    // An entry added ahead changes no id, nor does one of the same point and preset whose gate opens.
    expect(run(tail, 5, 0, ab).map((c) => c.id)).toEqual(l.map((c) => c.id));
    const opening = [
      { use: "spark", at: "hand:b", from: { rank: 6 } },
      { use: "spark", at: "hand:b" },
    ];
    expect(run(opening, 5, 0, ab).map((c) => c.id)).toEqual(["building:tower/fx_b_spark_0"]);
    // Both gates open: the same point and preset still give distinct ids.
    expect(run(opening, 6, 0, ab).map((c) => c.id)).toEqual([
      "building:tower/fx_b_spark_0",
      "building:tower/fx_b_spark_1",
    ]);
  });

  test("a dotted preset name becomes underscores in the id", () => {
    const spark = (presets as unknown as Record<string, unknown>).spark;
    const dotted = { ...presets, "smoke.chimney": spark } as unknown as Presets;
    const l = resolveEffects(
      entity,
      defOf([{ use: "smoke.chimney", at: "hand:a" }]),
      { rank: 1, base: 0 },
      dotted,
    );
    expect(l.map((c) => c.id)).toEqual(["building:tower/fx_a_smoke_chimney_0"]);
  });

  test("at is the hand point through the art scale at the entity pose, rounded to 1e-3", () => {
    const [c] = run([{ use: "spark", at: "hand:a" }], 5, 0, { a: [333, 777] });
    expect(c?.at).toEqual([round(100 + 333 * k), round(200 + 777 * k)]);
    expect(c?.at.every((n) => Math.abs(n * 1e3 - Math.round(n * 1e3)) < 1e-6)).toBe(true);
  });

  // G8L-19: the forge's sparks fly off its hearth at every stage, the mythic one at light0; its smoke leaves the chimney
  test("the real mythic forge sparks sit at its light0 point, beside its chimney smoke", () => {
    const forge = content.buildingOf("forge");
    expect(forge.hand.points.light0).toEqual([338, 808]);
    const kf = (forge.scale * CELL_DP) / ART_CELL_PX;
    const e = { configId: "forge", pose: { x: 10, y: 20, w: 1, h: 1 } } as unknown as Entity;
    const l = resolveEffects(e, forge, { rank: 12, base: 1 }, content.effectsConfig());
    // G8L-19c: the tower's own sparks (fx_g8l19c_tower_sparks) are a second field, at the tower's top
    const sparks = l.filter((c) => c.use === "sparks" && c.id.includes("fx_sign_sparks"));
    // a rising field is two layer hosts of `count` discs each
    expect(sparks.map((c) => c.id)).toEqual(
      [0, 1].map((n) => `building:forge/fx_sign_sparks_mythic_sparks_${n}`),
    );
    expect(sparks[0]).toEqual({
      id: "building:forge/fx_sign_sparks_mythic_sparks_0",
      use: "sparks",
      kind: "particles",
      family: "fire",
      at: [round(10 + 338 * kf), round(20 + 808 * kf)],
      count: 3,
    });
    // G8L-19c: the forge's smoke is its own darker preset; life lot 2026-12-02: the chimney's field only, the tower's
    // second column cost two animated nodes for a smoke the chimney already says
    expect(l.filter((c) => c.use === "smoke.forge")).toHaveLength(2);
  });

  test("a missing point or a missing preset gives no candidate", () => {
    const l = run([
      { use: "spark", at: "hand:nope" },
      { use: "ghost", at: "hand:a" },
      { use: "glow", at: "hand:a" },
    ]);
    expect(l.map((c) => [c.id, c.use])).toEqual([["building:tower/fx_a_glow_0", "glow"]]);
  });

  test("a rising particle entry is two layer hosts holding `count` discs each", () => {
    const l = run([{ use: "smoke", at: "hand:a", count: 4 }]);
    expect(l.map((c) => [c.id, c.count])).toEqual([
      ["building:tower/fx_a_smoke_0", 4],
      ["building:tower/fx_a_smoke_1", 4],
    ]);
  });

  test("the same inputs give the same JSON", () => {
    const e = [{ use: "puff", at: "hand:a" }];
    const first = JSON.stringify(run(e));
    expect(first).not.toBe("[]");
    expect(JSON.stringify(run(e))).toBe(first);
  });
});

function round(n: number) {
  return Math.round(n * 1e3) / 1e3;
}
