// The positions of the 21 painted buildings (content/village/buildings/<code>/hand.json): what a pass over the paintings fixes.

import { PEINTURES } from "@/components/village/paintedBuildings";
import type { BuildingCode } from "@/db/schema";

type Point = readonly [number, number];
type Sprites = {
  stades: Record<string, { jour: { size: Point; anchor: Point; ailes?: { pivot: Point } } }>;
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
  well: { fenetre: 1, fire: 1 }, // 50b8be62a: no crystal over the well water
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
