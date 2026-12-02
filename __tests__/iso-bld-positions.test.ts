// The positions of the 21 painted buildings (content/village/buildings/<code>/hand.json): what a pass over the paintings fixes.
// The dp scale: a 2 x 2 building is a 768 px diamond on its canvas and 96 to 192 dp on screen (PROMPT.md section 7), so at the
// farthest zoom 1 dp is 8 canvas px. A gag must keep 10 dp and a teaser 16 dp there.

import { PEINTURES } from "@/components/village/iso/peints";
import type { BuildingCode } from "@/db/schema";

const PX_PAR_DP = 768 / 96;
const GAG_MIN_PX = 10 * PX_PAR_DP;
const TEASER_MIN_PX = 16 * PX_PAR_DP;

type Point = readonly [number, number];
type Sprites = {
  stades: Record<string, { jour: { size: Point; anchor: Point; ailes?: { pivot: Point } } }>;
  elements: Record<string, { size: Point }>;
};

const TOUS: readonly BuildingCode[] = [
  "archery_range",
  "armory",
  "barn",
  "campfire",
  "castle_wall",
  "champion_arena",
  "dragon_lair",
  "druid_grove",
  "farm",
  "forge",
  "fountain",
  "heroes_hall",
  "high_road",
  "observatory",
  "quarry",
  "tent",
  "training_dummy",
  "watchtower",
  "well",
  "windmill",
  "wizard_tower",
];

// G8L-19 re-placed every light on the stages' night paintings: the first rank each kind lights at, per building, read off
// the content; G8L-77b moved the mythic stage from rank 10 to 9, the T12 repaint left the quarry unlit below its mythic and the ranks lot lit the mythic braziers, lanterns and crystals of the high road, the quarry and the archery range, and the finishing lot lit the high road's grand lantern and left the barn's open rough shelter unlit (only the campfire burned from rank 1 before; G8L-19 round 1 lit most windows from the first stage)
const FIRST_LIT: Record<string, Record<string, number>> = {
  archery_range: { fenetre: 9, fire: 9 },
  armory: { fenetre: 1 },
  barn: { fenetre: 2 },
  campfire: { fire: 1 },
  castle_wall: {},
  champion_arena: { fenetre: 1 },
  dragon_lair: { fire: 1 },
  druid_grove: { crystal: 9, fenetre: 1 },
  farm: { fenetre: 3 },
  forge: { fenetre: 5, fire: 3 },
  fountain: { fenetre: 1 },
  heroes_hall: { fenetre: 3, fire: 1 },
  high_road: { fenetre: 5, fire: 9 },
  observatory: { fenetre: 1 },
  quarry: { crystal: 9, fire: 9 },
  tent: { fenetre: 3, fire: 9 },
  training_dummy: { fenetre: 1, fire: 1, glyphe: 9 },
  watchtower: { fenetre: 1 },
  well: { crystal: 9, fenetre: 1, fire: 1 },
  windmill: { fenetre: 1 },
  wizard_tower: { fenetre: 5 },
};

describe.each(TOUS)("%s: positions", (code) => {
  const sprites: Sprites = PEINTURES[code];
  const data = PEINTURES[code].donnees;
  const rough = sprites.stades.rough?.jour;
  const [W, H] = rough?.size ?? [0, 0];
  // The nominal ground line (canvas bottom minus 64): the stage anchors sit on each painting's own foot.
  const ax = rough?.anchor[0] ?? 0;
  const ay = H - 64;
  const dedans = (x: number, y: number) => x >= 0 && x <= W && y >= 0 && y <= H;

  test("the gag stands in the canvas, at or above the ground line, at 10 dp at least", () => {
    expect(data.gag.slot).not.toBeNull();
    for (const b of data.gag.beats) {
      const e = sprites.elements[b.sprite ?? ""];
      expect(e).toBeDefined();
      const [w, h] = e?.size ?? [0, 0];
      expect(Math.max(w, h)).toBeGreaterThanOrEqual(GAG_MIN_PX);
      const [x, y] = b.at ?? data.gag.slot ?? [0, 0];
      expect(dedans(x - w / 2, y - h)).toBe(true);
      expect(dedans(x + w / 2, y)).toBe(true);
      expect(y).toBeLessThanOrEqual(ay + 8);
    }
  });

  test("the teaser stands in the canvas, at 16 dp at least", () => {
    for (const t of data.teasers ?? []) {
      const e = sprites.elements[t.sprite ?? ""];
      expect(e).toBeDefined();
      const [w, h] = e?.size ?? [0, 0];
      expect(Math.max(w, h)).toBeGreaterThanOrEqual(TEASER_MIN_PX);
      const x = ax + t.anchorOffset[0];
      const y = ay + t.anchorOffset[1];
      expect(dedans(x - w / 2, y - h)).toBe(true);
      expect(dedans(x + w / 2, y)).toBe(true);
      expect(y).toBeLessThanOrEqual(ay + 8);
    }
  });

  test("lights and anchors sit on the canvas, and none is the old fallback fire above the anchor", () => {
    for (const p of [...data.lights, ...(data.ancres ?? [])])
      expect(dedans(p.at[0], p.at[1])).toBe(true);
    for (const l of data.lights) {
      expect(Math.abs(l.at[0] - ax) < 4 && Math.abs(l.at[1] - (ay - 100)) < 4).toBe(false);
    }
  });

  test("a light shows from the stage where the painting lights it: each kind from its first lit rank", () => {
    const first: Record<string, number> = {};
    for (const l of data.lights) first[l.kind] = Math.min(first[l.kind] ?? 99, l.fromRank);
    expect(first).toEqual(FIRST_LIT[code]);
  });
});

describe("windmill: the sails turn about the axle's tip", () => {
  // Measured on the paintings (the end of the axle; the disc on the roof for the two first stages), canvas px.
  const MOYEUX = {
    rough: [407, 739],
    solid: [399, 606],
    grand: [367, 600],
    legendary: [361, 481],
    mythic: [455, 473], // repainted with its sails fixed on the painting: the hub is the disc at (455, 473)
  } as const;
  test.each(Object.entries(MOYEUX))("%s", (stade, hub) => {
    expect(
      PEINTURES.windmill.stades[stade as keyof typeof PEINTURES.windmill.stades]?.jour.ailes?.pivot,
    ).toEqual(hub);
  });
});
