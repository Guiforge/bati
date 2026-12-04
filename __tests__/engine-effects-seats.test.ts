/** @jest-environment node */

import { familiesConfig, mapMeta } from "@/content/village/generated/index.node";
import { rngFromKey } from "@/src/engine/core/rng";
import type { EffectKind } from "@/src/engine/effects/registry";
import {
  ANIMAL_AND_BIRD_FAMILIES,
  type Families,
  type SeatWave,
  seatEffects,
  TRADE_EFFECTS_MAX,
} from "@/src/engine/effects/seats";
import type { EffectCandidate } from "@/src/engine/scene/types";

const families: Families = familiesConfig();
const level = (q: "rich" | "standard" | "lite") => mapMeta.quality[q];
const rich = level("rich");
const lite = level("lite");
const W = (day: number, wave: number): SeatWave => ({ day, wave });

const cand = (
  family: string,
  owner = "building:b0",
  kind: EffectKind = "glow",
  n = 0,
): EffectCandidate => ({
  id: `${owner}/fx_${family}_${n}`,
  use: `${family}_${n}`,
  kind,
  family,
  at: [0, 0],
});
const famsOf = (s: readonly { family: string }[]) => [...new Set(s.map((x) => x.family))];
const ownerOf = (id: string) => id.split("/")[0] as string;
const ALL = families.families;
const everyFamily = ALL.map((f) => cand(f));

describe("seatEffects, determinism and order", () => {
  test("same input gives the same output, in input candidate order", () => {
    const input = [
      cand("wind"),
      cand("water"),
      cand("fire", "building:b1"),
      cand("water", "building:b2", "glow", 1),
    ];
    const a = seatEffects(input, families, rich, W(3, 2));
    expect(seatEffects(input, families, rich, W(3, 2))).toEqual(a);
    expect(a.map((s) => s.id)).toEqual(input.map((c) => c.id));
  });

  test("the config reads as the brief says", () => {
    expect(families.always).toEqual([
      "water",
      "fire",
      "smoke",
      "lights",
      "scenery",
      "villagers",
      "animals",
      "birds",
      "wind",
    ]);
    expect(families.rotation).toEqual(["signal", "fireflies", "mill"]);
    expect(families.growth).toBe("growth");
    expect([rich.familiesAtOnce, level("standard").familiesAtOnce, lite.familiesAtOnce]).toEqual([
      6, 6, 4,
    ]);
    expect(lite.animalsAndBirds).toBe(false);
    expect([rich.animalsAndBirds, level("standard").animalsAndBirds]).toEqual([true, true]);
    expect(ANIMAL_AND_BIRD_FAMILIES).toEqual(["animals", "birds"]);
  });
});

describe("seatEffects, seating order", () => {
  // G8L-27: rich seats the busiest level's 6 families (levels 10 to 12, day and night); with every family a candidate,
  // the first 6 of always order
  test("rich with every family: the first 6 always families, in always order", () => {
    const s = seatEffects(everyFamily, families, rich, W(1, 0));
    expect(famsOf(s)).toEqual(["water", "fire", "smoke", "villagers", "lights", "scenery"]);
  });

  // G8L-27, the designed degradation: lite keeps the fires, the lights and the earned buildings' smoke; the workers'
  // rigs and the cottages' smoke are the first families it drops
  test("lite with every family: water, fire, smoke and lights, never rigs or scenery smoke", () => {
    const s = seatEffects(everyFamily, families, lite, W(1, 0));
    expect(famsOf(s).sort()).toEqual(["fire", "lights", "smoke", "water"]);
  });

  test("only the first familiesAtOnce families of always order are seated, whatever the candidate order", () => {
    const s = seatEffects([...everyFamily].reverse(), families, level("standard"), W(1, 0));
    expect(famsOf(s).sort()).toEqual(["fire", "lights", "scenery", "smoke", "villagers", "water"]);
  });

  test("growth comes after the always families and before the rotation", () => {
    const input = [cand("signal"), cand("growth"), cand("water")];
    expect(
      famsOf(
        seatEffects(input, families, { familiesAtOnce: 2, animalsAndBirds: true }, W(1, 0)),
      ).sort(),
    ).toEqual(["growth", "water"]);
  });

  test.each([
    [0, "signal"],
    [1, "fireflies"],
    [2, "mill"],
    [3, "signal"],
    [7, "fireflies"],
  ])("one seat, rotation candidates only: wave %i seats %s", (wave, want) => {
    const input = [cand("mill"), cand("signal"), cand("fireflies")];
    const s = seatEffects(
      input,
      families,
      { familiesAtOnce: 1, animalsAndBirds: true },
      W(1, wave),
    );
    expect(famsOf(s)).toEqual([want]);
  });

  test("two seats at wave 1 with all rotation families: fireflies then mill", () => {
    const input = [cand("signal"), cand("fireflies"), cand("mill")];
    const s = seatEffects(input, families, { familiesAtOnce: 2, animalsAndBirds: true }, W(1, 1));
    expect(famsOf(s)).toEqual(["fireflies", "mill"]);
  });

  test("every candidate of a seated family is returned, none of an unseated one", () => {
    const input = [
      cand("water", "building:b0", "glow", 0),
      cand("water", "building:b1", "glow", 1),
      cand("fire", "building:b2"),
      cand("smoke", "building:b3"),
    ];
    const s = seatEffects(input, families, { familiesAtOnce: 2, animalsAndBirds: true }, W(1, 0));
    expect(s.map((x) => x.id)).toEqual([input[0]?.id, input[1]?.id, input[2]?.id]);
  });

  test("an empty candidate list seats nothing", () => {
    expect(seatEffects([], families, rich, W(1, 0))).toEqual([]);
  });
});

describe("seatEffects, unknown families and quality", () => {
  test("a family unknown to families.json is never seated", () => {
    const s = seatEffects([cand("dragons"), cand("water")], families, rich, W(1, 0));
    expect(famsOf(s)).toEqual(["water"]);
  });

  test("lite seats no animals or birds and they take no seat", () => {
    const input = [
      cand("water"),
      cand("animals"),
      cand("birds"),
      cand("fire"),
      cand("smoke"),
      cand("villagers"),
    ];
    const s = seatEffects(input, families, lite, W(1, 0));
    expect(famsOf(s)).toEqual(["water", "fire", "smoke", "villagers"]);
  });

  test("rich seats animals and birds", () => {
    const s = seatEffects([cand("animals"), cand("birds")], families, rich, W(1, 0));
    expect(famsOf(s)).toEqual(["animals", "birds"]);
  });
});

describe("seatEffects, trade effects", () => {
  const trade = (family: string, owner: string, n = 0) => cand(family, owner, "particles", n);
  const keep = (day: number, wave: number, owners: string[]) =>
    owners
      .map((o) => ({ o, r: rngFromKey(`${day}:${wave}:effect:${o}`)() }))
      .sort((a, b) => a.r - b.r || (a.o < b.o ? -1 : 1))
      .slice(0, TRADE_EFFECTS_MAX)
      .map((x) => x.o);
  const owners = ["building:b0", "building:b1", "building:b2", "building:b3", "building:b4"];

  test("TRADE_EFFECTS_MAX is 2", () => {
    expect(TRADE_EFFECTS_MAX).toBe(2);
  });

  test.each([
    [1, 0],
    [2, 1],
    [9, 4],
  ])(
    "day %i wave %i keeps the 2 owners with the lowest rng, all their trade candidates",
    (day, wave) => {
      const input = owners.flatMap((o) => [trade("signal", o, 0), trade("signal", o, 1)]);
      const s = seatEffects(input, families, rich, W(day, wave));
      const kept = keep(day, wave, owners);
      expect([...new Set(s.map((x) => x.owner))].sort()).toEqual([...kept].sort());
      expect(s).toHaveLength(4);
    },
  );

  test("non-trade effects of an owner without trade seats are untouched by trimming", () => {
    const input = [
      ...owners.map((o) => trade("signal", o)),
      cand("water", "building:b9"),
      cand("signal", "building:b8", "glow"),
    ];
    const s = seatEffects(input, families, rich, W(1, 0));
    expect(s.map((x) => x.id)).toEqual(
      expect.arrayContaining(["building:b9/fx_water_0", "building:b8/fx_signal_0"]),
    );
    expect(s).toHaveLength(2 + 2);
  });

  test("particles of an always family are not trade effects", () => {
    const input = owners.map((o) => cand("fire", o, "particles"));
    expect(seatEffects(input, families, rich, W(1, 0))).toHaveLength(5);
  });

  test("a family trimmed to nothing takes no seat, the next family gets it", () => {
    // 1 seat, rotation wave 0 starts at signal, but its only owner is trimmed away: fireflies gets the seat.
    const day = 1;
    const wave = 0;
    const os = ["building:b0", "building:b1", "building:b2", "building:b3"];
    const kept = keep(day, wave, os);
    const dropped = os.filter((o) => !kept.includes(o));
    const input = os.map((o) => trade(o === dropped[0] ? "signal" : "fireflies", o));
    const s = seatEffects(
      input,
      families,
      { familiesAtOnce: 1, animalsAndBirds: true },
      W(day, wave),
    );
    expect(famsOf(s)).toEqual(["fireflies"]);
    expect(s).toHaveLength(2);
  });
});

describe("seatEffects, the seated shape", () => {
  test("owner is the entity id without its part, id the candidate id, kind and family carried", () => {
    const c = cand("fire", "building:forge", "particles", 0);
    const s = seatEffects(
      [{ ...c, id: "building:forge/fx_hearth_sparks_0" }],
      families,
      rich,
      W(1, 0),
    );
    expect(s).toEqual([
      {
        id: "building:forge/fx_hearth_sparks_0",
        owner: "building:forge",
        kind: "particles",
        family: "fire",
      },
    ]);
  });
});

describe("seatEffects, 1 000 seeds", () => {
  const pool = [...ALL, "animals", "birds"];
  const kinds: EffectKind[] = ["particles", "glow", "rotate"];
  const gen = (i: number): EffectCandidate[] => {
    const r = rngFromKey(String(i));
    const n = 1 + Math.floor(r() * 24);
    return Array.from({ length: n }, (_, k) => {
      const family = pool[Math.floor(r() * pool.length)] as string;
      const kind = kinds[Math.floor(r() * kinds.length)] as EffectKind;
      return cand(family, `building:b${Math.floor(r() * 6)}`, kind, k);
    });
  };
  const isTrade = (c: { kind: string; family: string }) =>
    c.kind === "particles" && families.rotation.includes(c.family);

  test.each(["rich", "standard", "lite"] as const)(
    "%s: the seat invariants hold for every seed",
    (q) => {
      const quality = level(q);
      const without = quality.animalsAndBirds ? [] : ANIMAL_AND_BIRD_FAMILIES;
      for (let i = 0; i < 1000; i++) {
        const input = gen(i);
        const wave = W(i, i % 7);
        const out = seatEffects(input, families, quality, wave);
        expect(seatEffects(input, families, quality, wave)).toEqual(out);
        const fams = famsOf(out);
        expect(fams.length).toBeLessThanOrEqual(quality.familiesAtOnce);
        expect(fams.filter((f) => without.includes(f))).toEqual([]);
        const tradeOwners = new Set(
          out.filter((s) => isTrade({ kind: s.kind, family: s.family })).map((s) => s.owner),
        );
        expect(tradeOwners.size).toBeLessThanOrEqual(2);
        const wanted = famsOf(input).filter(
          (f) => families.always.includes(f) && !without.includes(f),
        );
        const firstAlways = families.always
          .filter((f) => wanted.includes(f))
          .slice(0, quality.familiesAtOnce);
        expect(famsOf(out.filter((s) => families.always.includes(s.family))).sort()).toEqual(
          [...firstAlways].sort(),
        );
        expect(out.every((s) => families.families.includes(s.family))).toBe(true);
        expect(out.map((s) => ownerOf(s.id))).toEqual(out.map((s) => s.owner));
      }
    },
  );
});

test("an animal or bird family families.json does not know throws instead of seating it", () => {
  const renamed = { ...families, families: families.families.filter((f) => f !== "birds") };
  expect(() =>
    seatEffects([], renamed, { familiesAtOnce: 3, animalsAndBirds: false }, W(1, 0)),
  ).toThrow("animalsAndBirds: unknown family birds");
});
