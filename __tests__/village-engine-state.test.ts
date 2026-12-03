/**
 * @jest-environment node
 */
import * as content from "@/content/village/generated/index.node";
import type { Crest } from "@/db/crest";
import { buildingDefinitions } from "@/db/schema";
import type { BuildingId } from "@/src/engine/scene/types";
import { type ClaimInput, claimableIds, drawnLevels } from "@/src/village/drawn";
import { seedOf, VILLAGE_STATE_VERSION, villageState } from "@/src/village/state";

const id = (s: string) => s as BuildingId;
const evidence = (quarters: ["run", "strength"] | null) =>
  ({ boarQuarters: quarters }) as Crest["evidence"];
const scene = {
  tier: 4,
  buildings: [
    { code: "barn", level: 3 },
    { code: "well", level: 0 },
    { code: "armory", level: 5 },
  ],
} as never;

describe("village engine state", () => {
  test("drawn never exceeds level or claimed, and is the level when unclaimed", () => {
    for (let level = 0; level <= 10; level++) {
      for (const claimed of [undefined, ...Array.from({ length: 11 }, (_, i) => i)]) {
        for (const code of ["barn", "watchtower"]) {
          const out = drawnLevels(
            { [code]: level } as never,
            claimed === undefined ? {} : { [code]: claimed },
          );
          const d = out[id(code)];
          expect(d).toBeLessThanOrEqual(level);
          expect(d).toBe(Math.min(level, claimed ?? level));
        }
      }
    }
  });

  test("a lower level lowers the village and drawn levels but never a claim", () => {
    const claimed = Object.freeze({ barn: 5 }) as Record<string, number>;
    const copy = { ...claimed };
    const high = { tier: 4, buildings: [{ code: "barn", level: 5 }] } as never;
    const low = { tier: 3, buildings: [{ code: "barn", level: 2 }] } as never;
    const a = villageState({ scene: high, crest: null, firstSession: null });
    const b = villageState({ scene: low, crest: null, firstSession: null });
    expect(b.villageLevel).toBe(3);
    expect(a.villageLevel).toBe(4);
    expect(drawnLevels(a.buildings, claimed)).toEqual({ barn: 5 });
    expect(drawnLevels(b.buildings, claimed)).toEqual({ barn: 2 });
    expect(claimed).toEqual(copy);
    const ids = (levels: Record<BuildingId, number>) =>
      claimableIds({
        levels,
        claimed,
        bases: {},
        upgrades: {},
        content: content as unknown as ClaimInput["content"],
      });
    expect(ids(a.buildings)).toEqual([]);
    expect(ids(b.buildings)).toEqual([]);
  });

  test("the same journal gives the same seed on any device", () => {
    const at = new Date(1_700_000_000_000);
    const a = villageState({ scene, crest: null, firstSession: { uuid: "a", performedAt: at } });
    const b = villageState({
      scene: { tier: 1, buildings: [] } as never,
      crest: { animal: "bear", stage: "adult", evidence: evidence(["run", "strength"]) },
      firstSession: { uuid: "a", performedAt: new Date(5) },
    });
    expect(a.seed).toBe(3826002220);
    expect(b.seed).toBe(3826002220);
    expect(seedOf({ uuid: "a", performedAt: at })).toBe(0xe40c292c);
  });

  test("a first session without uuid seeds from its performedAt in ms, none gives 0", () => {
    const at = new Date(1_700_000_000_000);
    expect(seedOf({ uuid: null, performedAt: at })).toBe(
      seedOf({ uuid: "1700000000000", performedAt: new Date(0) }),
    );
    expect(seedOf({ uuid: null, performedAt: at })).not.toBe(0);
    expect(seedOf(null)).toBe(0);
  });

  test("villageState maps tier, buildings, crest and vocation", () => {
    expect(
      villageState({
        scene,
        crest: { animal: "bear", stage: "adult", evidence: evidence(["run", "strength"]) },
        firstSession: { uuid: "a", performedAt: new Date(0) },
      }),
    ).toEqual({
      schemaVersion: VILLAGE_STATE_VERSION,
      villageLevel: 4,
      buildings: { barn: 3, well: 0, armory: 5 },
      crest: { animal: "bear", stage: "adult" },
      vocation: "run",
      seed: 3826002220,
      earned: [],
      residents: [],
    });
    expect(VILLAGE_STATE_VERSION).toBe(1);
  });

  test("no crest gives a null crest and a null vocation", () => {
    const s = villageState({ scene, crest: null, firstSession: null });
    expect(s.crest).toBeNull();
    expect(s.vocation).toBeNull();
    expect(s.seed).toBe(0);
  });

  const input = (levels: Record<string, number>, claimed = {}, bases = {}): ClaimInput => ({
    levels: levels as Record<BuildingId, number>,
    claimed,
    bases,
    upgrades: {},
    content: content as unknown as ClaimInput["content"],
  });

  test("claimableIds by rank: below level ready, equal not, level 0 never, unclaimed not", () => {
    expect(
      claimableIds(
        input({ barn: 3, armory: 2, well: 0, fountain: 4 }, { barn: 2, armory: 2, well: 0 }),
      ),
    ).toEqual(["barn"]);
  });

  test("claimableIds returns ids in levels key order", () => {
    expect(
      claimableIds(input({ well: 3, barn: 3, armory: 3 }, { well: 1, barn: 1, armory: 1 })),
    ).toEqual(["well", "barn", "armory"]);
  });

  describe("rule B on the real watchtower", () => {
    const base = buildingDefinitions.watchtower.prerequisiteBuilding as string;
    const run = (now: number, seen: number): BuildingId[] =>
      claimableIds({
        levels: { watchtower: 3, [base]: now } as Record<BuildingId, number>,
        claimed: { watchtower: 3, [base]: now },
        bases: { watchtower: seen },
        upgrades: { watchtower: id(base) },
        content: content as unknown as ClaimInput["content"],
      }).filter((x) => x === "watchtower");

    test("base 7 never seen makes the legendary stage ready", () => {
      expect(run(7, 0)).toEqual(["watchtower"]);
    });
    test("base 7 already seen at 7 is not ready", () => {
      expect(run(7, 7)).toEqual([]);
    });
    test("base 10 reached after seen 7 is ready", () => {
      expect(run(10, 7)).toEqual(["watchtower"]);
    });
  });

  describe("a marked rank that leaves the stage unchanged", () => {
    const tiny = {
      buildingOf: () => ({
        ladder: [{ from: { rank: 1 }, stage: "rough" }],
        lights: [{ at: "x", from: { base: 2 }, kind: "fire" }],
      }),
    } as unknown as ClaimInput["content"];
    const run = (now: number, seen: number) =>
      claimableIds({
        levels: { barn: 1, well: now } as never,
        claimed: { barn: 1 },
        bases: { barn: seen },
        upgrades: { barn: id("well") },
        content: tiny,
      });
    test("ready when seen 0 and base now 2", () => {
      expect(run(2, 0)).toEqual(["barn"]);
    });
    test("not ready when seen 2", () => {
      expect(run(2, 2)).toEqual([]);
    });
  });

  describe("base gates are bounded by the drawn rank and the direction of the base", () => {
    const hand = (entry: object) =>
      ({ buildingOf: () => entry }) as unknown as ClaimInput["content"];
    const check = (c: ClaimInput["content"], rank: number, now: number | undefined, seen: number) =>
      claimableIds({
        levels: (now === undefined ? { barn: rank } : { barn: rank, well: now }) as never,
        claimed: { barn: rank },
        bases: { barn: seen },
        upgrades: { barn: id("well") },
        content: c,
      });
    const ladder = [{ from: { rank: 1 }, stage: "rough" }];

    test("a lower base after a deleted session is not claimable on the real watchtower", () => {
      const base = buildingDefinitions.watchtower.prerequisiteBuilding as string;
      expect(
        claimableIds({
          levels: { watchtower: 3, [base]: 8 } as never,
          claimed: { watchtower: 3 },
          bases: { watchtower: 10 },
          upgrades: { watchtower: id(base) },
          content: content as unknown as ClaimInput["content"],
        }),
      ).toEqual([]);
    });

    test("a lower base is not claimable on a marked gate", () => {
      const c = hand({ ladder, lights: [{ at: "x", from: { base: 2 }, kind: "fire" }] });
      expect(check(c, 1, 2, 4)).toEqual([]);
    });

    test("a base gate counts only when its rank gate is met at the drawn rank", () => {
      const c = hand({ ladder, lights: [{ at: "x", from: { rank: 3, base: 2 }, kind: "fire" }] });
      expect(check(c, 1, 2, 0)).toEqual([]);
      expect(check(c, 3, 2, 0)).toEqual(["barn"]);
    });

    test("an until base gate marks too", () => {
      const c = hand({ ladder, lights: [{ at: "x", until: { base: 2 }, kind: "fire" }] });
      expect(check(c, 1, 2, 0)).toEqual(["barn"]);
    });

    test("an upgrade whose base is absent from levels is not claimable by base", () => {
      const c = hand({ ladder, lights: [{ at: "x", from: { base: 2 }, kind: "fire" }] });
      expect(check(c, 1, undefined, 0)).toEqual([]);
    });
  });

  test("buildingDefinitions and the generated content name the same buildings", () => {
    // the keep and the monument are crowns the engine draws (G8L-35), not buildings a hero can raise; the campfire wears
    // crowns too since e7d2cbf89, over a ladder of its own
    const crowned = content.buildingIds.filter(
      (id) =>
        content.buildingOf(id).crowns.length > 0 && content.buildingOf(id).ladder.length === 0,
    );
    expect(crowned.sort()).toEqual(["keep", "monument"]);
    expect(Object.keys(buildingDefinitions).sort()).toEqual(
      content.buildingIds.filter((id) => !crowned.includes(id)).sort(),
    );
  });
});
