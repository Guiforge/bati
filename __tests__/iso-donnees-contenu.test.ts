import assert from "node:assert/strict";
/** @jest-environment node */
// donneesDepuisContenu on the real content: the legacy constants/buildings data, rebuilt from
// the generated entry + hand.json. The expected literals are the legacy dump.

import { donneesDepuisContenu } from "@/components/village/iso/donneesContenu";
import campfireBuilding from "@/content/village/buildings/campfire/building.json";
import campfireHand from "@/content/village/buildings/campfire/hand.json";
import campfireMasks from "@/content/village/buildings/campfire/masks.json";
import watchtowerBuilding from "@/content/village/buildings/watchtower/building.json";
import watchtowerHand from "@/content/village/buildings/watchtower/hand.json";
import watchtowerMasks from "@/content/village/buildings/watchtower/masks.json";
import { buildingOf } from "@/content/village/generated/index.node";

// The parsed entries the app reads (defaults applied), masks.json's measure and points, hand.json over
// them; the raw building.json gives only the beat text, a painter prompt the generated entry drops.
const campfire = buildingOf("campfire");
const watchtower = buildingOf("watchtower");

const CAMPFIRE = {
  code: "campfire",
  mesure: {
    sommet: 46,
    contact: [
      [0, 0.3],
      [0.05, 0],
      [0.95, 0],
      [1, 0.05],
      [1, 0.95],
      [0.95, 1],
      [0.1, 1],
      [0.05, 0.95],
      [0, 0.8],
    ],
  },
  placeholder: false,
  addOns: [],
  gag: {
    slot: [228, 1048],
    beats: [
      {
        rank: 2,
        beat: "A long stick with a slice of bread on its tip, planted in the ground.",
        sprite: "elements/gag_2",
      },
      {
        rank: 4,
        beat: "A stick with a sausage on it, planted beside a wooden bowl.",
        sprite: "elements/gag_4",
      },
      {
        rank: 6,
        beat: "A low roasting spit with a dark roasted joint, a dog's bowl beside it.",
        sprite: "elements/gag_6",
      },
      {
        rank: 8,
        beat: "An empty stick and a dog's bowl with a sausage end in it.",
        sprite: "elements/gag_8",
      },
      {
        rank: 9,
        beat: "A dog asleep curled on a folded sack, round belly.",
        sprite: "elements/gag_9",
      },
      {
        rank: 10,
        beat: "A low wooden table with two full bowls, a dog asleep under it.",
        sprite: "elements/gag_10",
      },
    ],
  },
  // G8L-19: the campfire's lights re-placed per stage on its night paintings (one fire at (455, 955) before); the legacy
  // data has no until, so a stage's lights stay on at the next ones
  lights: [
    { kind: "fire", at: [435, 975], fromRank: 1 },
    { kind: "fire", at: [466, 954], fromRank: 1 },
    { kind: "fire", at: [432, 957], fromRank: 3 },
    { kind: "fire", at: [456, 925], fromRank: 3 },
    { kind: "fire", at: [425, 991], fromRank: 3 },
    { kind: "fire", at: [472, 948], fromRank: 5 },
    { kind: "fire", at: [469, 686], fromRank: 7 },
    { kind: "fire", at: [475, 924], fromRank: 7 },
    { kind: "fire", at: [465, 505], fromRank: 7 },
    { kind: "fire", at: [463, 612], fromRank: 7 },
    { kind: "fire", at: [472, 736], fromRank: 7 },
    { kind: "fire", at: [441, 757], fromRank: 7 },
    { kind: "fire", at: [356, 821], fromRank: 10 },
    { kind: "fire", at: [448, 877], fromRank: 10 },
    { kind: "fire", at: [433, 925], fromRank: 10 },
    { kind: "fire", at: [526, 787], fromRank: 10 },
    { kind: "fire", at: [493, 732], fromRank: 10 },
    { kind: "fire", at: [444, 839], fromRank: 10 },
    { kind: "fire", at: [455, 955], fromRank: 1, parJour: true },
  ],
  clanMark: null,
  teasers: [
    {
      fromRank: 2,
      untilRank: 3,
      sprite: "elements/teaser_r2",
      anchorOffset: [233, -40],
    },
    {
      fromRank: 4,
      untilRank: 5,
      sprite: "elements/teaser_r4",
      anchorOffset: [233, -40],
    },
    {
      fromRank: 6,
      untilRank: 7,
      sprite: "elements/teaser_r6",
      anchorOffset: [233, -40],
    },
    {
      fromRank: 8,
      untilRank: 9,
      sprite: "elements/teaser_r8",
      anchorOffset: [233, -40],
    },
    {
      fromRank: 9,
      untilRank: 10,
      sprite: "elements/teaser_r9",
      anchorOffset: [233, -40],
    },
  ],
  ancres: [
    {
      kind: "smoke",
      at: [460, 830],
      fromRank: 1,
    },
    {
      kind: "magic",
      at: [470, 200],
      fromRank: 10,
    },
  ],
};

const WATCHTOWER = {
  code: "watchtower",
  mesure: {
    sommet: 24,
    contact: [
      [0, 0],
      [0.6, 0],
      [0.85, 0.05],
      [0.9, 0.1],
      [0.95, 0.2],
      [1, 0.55],
      [1, 0.85],
      [0.95, 0.95],
      [0.8, 1],
      [0.35, 1],
      [0.15, 0.9],
      [0, 0.4],
    ],
  },
  placeholder: false,
  addOns: [],
  gag: {
    slot: [250, 948],
    beats: [
      {
        rank: 1,
        beat: "A stork at rest on one leg on top of a plain wooden post. Sober and quiet, nobody, no letters, matte, ink outlines, iso angle..",
        sprite: "elements/gag_1",
      },
      {
        rank: 2,
        beat: "A stork at rest on a plain wooden post, a broom leaning against the post. Sober and quiet, nobody, no letters, matte, ink outlines, iso angle..",
        sprite: "elements/gag_2",
      },
      {
        rank: 3,
        beat: "A plain wooden post topped by a small stork nest of sticks, a stork sitting on it, a broom on the ground. Sober and quiet, nobody, no letters, matte, ink outlines, iso angle..",
        sprite: "elements/gag_3",
      },
      {
        rank: 3,
        fromBase: 7,
        beat: "A plain wooden post topped by a wider stork nest, a stork and two chicks sitting in it, a small bucket on the ground. Sober and quiet, nobody, no letters, matte, ink outlines, iso angle..",
        sprite: "elements/gag_7",
      },
      {
        rank: 3,
        fromBase: 10,
        beat: "A plain wooden post topped by a very wide stork nest, a stork and two grown chicks at rest in it, a stool and an empty bucket at the foot of the post. Sober and quiet, nobody, no letters, matte, ink outlines, iso angle..",
        sprite: "elements/gag_10",
      },
    ],
  },
  lights: [
    // G8L-19: the tower's windows re-placed on its night paintings, by rank (a fire and three windows at base 10 before:
    // the rule-B base gate on a light is held by the test below)
    { kind: "fenetre", at: [480, 794], fromRank: 1 },
    { kind: "fenetre", at: [433, 802], fromRank: 1 },
    { kind: "fenetre", at: [372, 708], fromRank: 3 },
    { kind: "fenetre", at: [517, 713], fromRank: 3 },
  ],
  clanMark: null,
  teasers: [],
  ancres: [
    {
      kind: "smoke",
      at: [450, 75],
      fromRank: 3,
      fromBase: 10,
    },
    {
      kind: "fenetre",
      at: [510, 745],
      fromRank: 3,
      fromBase: 10,
    },
    {
      kind: "magic",
      at: [450, 200],
      fromRank: 3,
      fromBase: 10,
    },
  ],
};

describe("donneesDepuisContenu", () => {
  test("the campfire's content gives the legacy campfire data", () => {
    expect(
      donneesDepuisContenu(campfire, campfireHand, campfireMasks, campfireBuilding.gag.beats),
    ).toEqual(CAMPFIRE);
  });

  test("the watchtower's content gives the legacy data, rule-B fromBase on lights and anchors", () => {
    expect(
      donneesDepuisContenu(
        watchtower,
        watchtowerHand,
        watchtowerMasks,
        watchtowerBuilding.gag.beats,
      ),
    ).toEqual(WATCHTOWER);
  });

  test("the app's call, with no beats, gives the same data with empty beat texts", () => {
    const empty = {
      ...CAMPFIRE,
      gag: { ...CAMPFIRE.gag, beats: CAMPFIRE.gag.beats.map((b) => ({ ...b, beat: "" })) },
    };
    expect(donneesDepuisContenu(campfire, campfireHand, campfireMasks)).toEqual(empty);
  });

  // wave 6: the campfire's first light is no longer on light0 (G8L-19), so the test reads the point its first light names
  test("a hand: ref resolves on masks.json's exported points, hand.json overriding them", () => {
    const first = campfire.lights[0];
    assert(first);
    const points: Record<string, number[]> = campfireHand.points;
    const [x, y] = points[first.at.replace("hand:", "")] ?? [];
    assert(x !== undefined && y !== undefined);
    const light: [number, number] = [x, y];
    const b = { ...campfire, lights: [{ ...first, at: "hand:chimney" }] } as typeof campfire;
    const want = { ...CAMPFIRE, lights: CAMPFIRE.lights.slice(0, 1) };
    const exported = { ...campfireMasks, points: { chimney: light } };
    const beats = campfireBuilding.gag.beats;
    expect(donneesDepuisContenu(b, campfireHand, exported, beats)).toEqual(want);
    const overridden = { ...campfireMasks, points: { chimney: [0, 0] as [number, number] } };
    const hand = { ...campfireHand, points: { ...campfireHand.points, chimney: light } };
    expect(donneesDepuisContenu(b, hand, overridden, beats)).toEqual(want);
  });

  test("a light gated by rule B (a base) carries fromBase", () => {
    const first = campfire.lights[0];
    assert(first);
    const b = {
      ...campfire,
      lights: [{ ...first, from: { rank: 3, base: 10 } }],
    } as typeof campfire;
    expect(donneesDepuisContenu(b, campfireHand, campfireMasks).lights).toEqual([
      { ...CAMPFIRE.lights[0], fromRank: 3, fromBase: 10 },
    ]);
  });

  test("a hand: ref missing from hand.json throws, naming the building and the ref", () => {
    const { light0: _manquant, ...points } = campfireHand.points;
    const hand = { ...campfireHand, points };
    expect(() => donneesDepuisContenu(campfire, hand, campfireMasks)).toThrow(
      /campfire.*hand:light0|hand:light0.*campfire/,
    );
  });

  test("a non-null guardian throws, naming the field", () => {
    const b = { ...campfire, guardian: { at: "hand:gagSlot" } };
    expect(() => donneesDepuisContenu(b, campfireHand, campfireMasks)).toThrow(/guardian/);
  });

  // wave 6: an engine-only light kind is left out of the legacy data, never thrown on (a throw at import took the
  // Village tab down once, G8L-27)
  test("a light of a kind the legacy map does not draw is left out, not thrown on", () => {
    const at = campfire.lights[0]?.at ?? "hand:none";
    const known = donneesDepuisContenu(campfire, campfireHand, campfireMasks).lights.length;
    const b = {
      ...campfire,
      lights: [
        ...campfire.lights,
        { kind: "pool", at, from: { rank: 1 } },
        { kind: "nosuchkind", at, from: { rank: 1 } },
      ],
    } as unknown as typeof campfire;
    expect(() => donneesDepuisContenu(b, campfireHand, campfireMasks)).not.toThrow();
    expect(donneesDepuisContenu(b, campfireHand, campfireMasks).lights).toHaveLength(known);
  });

  test("a non-empty sails list throws, naming the field", () => {
    const b = { ...campfire, sails: [{ sheet: "x" }] };
    expect(() => donneesDepuisContenu(b, campfireHand, campfireMasks)).toThrow(/sails/);
  });

  // Each case is campfire's parsed entry with one change the conversion cannot carry.
  const converting =
    (change: object, hand = campfireHand) =>
    () =>
      donneesDepuisContenu({ ...campfire, ...change } as never, hand, campfireMasks);
  test("a non-null magic throws", () => {
    expect(converting({ magic: { at: "hand:gagSlot" } })).toThrow(/magic/);
  });
  test("G8L-71: an engine clanMark is left out of the legacy data, not refused", () => {
    expect(converting({ clanMark: { at: "hand:gagSlot", forms: {} } })().clanMark).toBeNull();
  });
  test("a non-empty nightSprites throws", () => {
    expect(converting({ nightSprites: [{}] })).toThrow(/nightSprites/);
  });
  test("a non-empty site throws", () => {
    expect(converting({ site: { solid: {} } })).toThrow(/site/);
  });
  test("a ref without the hand: prefix throws", () => {
    const lights = [{ ...campfire.lights[0], at: "light0" }];
    expect(converting({ lights })).toThrow(/light0/);
  });
  test("a stage gate on a light throws", () => {
    const lights = [{ ...campfire.lights[0], from: { stage: "solid" } }];
    expect(converting({ lights })).toThrow(/stage/);
  });
  test("an add-on until.base throws", () => {
    const addOns = [
      {
        animation: null,
        from: { rank: 2 },
        layer: "front",
        offset: "hand:teaserAt",
        until: { rank: 6, base: 2 },
        visual: null,
      },
    ];
    const hand = { ...campfireHand, offsets: { ...campfireHand.offsets, teaserAt: [0, 0] } };
    expect(converting({ addOns }, hand)).toThrow(/until\.base/);
  });
  test("a gag beat with an at throws", () => {
    const beats = [{ ...campfire.gag.beats[0], at: "hand:gagSlot" }];
    expect(converting({ gag: { ...campfire.gag, beats } })).toThrow(/gag\.beats\[0\]\.at/);
  });
});
