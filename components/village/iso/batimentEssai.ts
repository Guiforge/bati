import type { BuildingData } from "@/components/village/buildingData";

// The engine's test building: the windmill's code and its existing stages, no new art. Every
// sprite is null, so the engine draws placeholders. Ranks follow the ten-rank ladder of
// constants/buildingStages.ts (rough 1-2, solid 3-4, grand 5-6, legendary 7-9, mythic 10).
//
// Coordinates are px on the REAL canvas of the windmill, 896 x 1344, which the map draws at 1/8
// (48 dp a cell over 384 px): the tower's axis is x = 448 px, 56 dp. Offsets are from the sprite's
// anchor, the rest are absolute in the canvas. The placeholders are sized in dp, not in canvas px.
export const batimentEssai: BuildingData = {
  code: "windmill",
  placeholder: true,
  addOns: [
    // Proves the order: a piece behind the tower, and one between the tower and the sails.
    { rank: 1, sprite: null, anchorOffset: [0, -420], layer: "behind", animation: null },
    { rank: 2, sprite: null, anchorOffset: [-320, 48], layer: "front", animation: null },
    { rank: 4, sprite: null, anchorOffset: [304, 32], layer: "behind", animation: null },
    { rank: 5, sprite: null, anchorOffset: [0, -520], layer: "sousAiles", animation: null },
    { rank: 6, sprite: null, anchorOffset: [-416, 0], layer: "front", animation: null },
    { rank: 8, sprite: null, anchorOffset: [432, -32], layer: "front", animation: null },
  ],
  gag: {
    slot: [240, 1120],
    beats: [
      { rank: 1, beat: "A sack leans on the door.", sprite: null },
      { rank: 2, beat: "The sack slides down.", sprite: null },
      { rank: 4, beat: "The keeper tries to catch it.", sprite: null },
      { rank: 6, beat: "The sack rides a wheelbarrow.", sprite: null },
      { rank: 8, beat: "The wheelbarrow rides the keeper.", sprite: null },
      { rank: 10, beat: "Everyone watches the sack fly.", sprite: null },
    ],
  },
  lights: [
    { kind: "fire", at: [512, 944], fromRank: 3, cycles: 3 },
    { kind: "crystal", at: [448, 240], fromRank: 7, cycles: 2 },
    { kind: "beam", at: [448, 96], fromRank: 10, cycles: 1 },
  ],
  clanMark: [592, 320],
  teasers: [
    { fromRank: 2, untilRank: 3, sprite: null, anchorOffset: [480, -80] },
    { fromRank: 4, untilRank: 5, sprite: null, anchorOffset: [480, -240] },
    { fromRank: 6, untilRank: 7, sprite: null, anchorOffset: [480, -400] },
    { fromRank: 8, untilRank: 9, sprite: null, anchorOffset: [480, -560] },
    { fromRank: 9, untilRank: 10, sprite: null, anchorOffset: [480, -720] },
  ],
  nightSprites: [{ fromRank: 7, sprite: null, anchorOffset: [-560, -720] }],
  // The sails' sheet by rank: the grand one from rank 5 (`windmill_sails_grand.webp`).
  ailes: [{ fromRank: 5, sheet: "grand" }],
  // The top rank's magic, drawn in code: rings round the foot, a breath on a zone, and by night the
  // beam, five fireflies and two constellations (the second is a crest).
  magie: {
    fromRank: 10,
    glyphes: [{ at: [448, 1290], rayon: 46, sens: 1 }],
    faisceau: { at: [448, 120], haut: 44 },
    souffle: { zone: [352, 520, 192, 200], at: [448, 620] },
    lucioles: [
      [200, 1000],
      [300, 900],
      [660, 1050],
      [720, 920],
      [560, 1200],
    ],
    constellations: [
      {
        points: [
          [150, 200],
          [230, 140],
          [300, 210],
          [380, 120],
          [330, 60],
        ],
      },
      {
        blason: true,
        points: [
          [640, 80],
          [760, 80],
          [760, 170],
          [700, 240],
          [640, 170],
        ],
      },
    ],
  },
  guardian: { fromRank: 1, at: [160, 1200], sprite: null },
  // The scaffold of the stage being built, and where its gag stands: the taller the stage, the higher.
  chantier: {
    solid: {
      echafaudage: { anchorOffset: [0, -240], sprite: null },
      gag: { at: [320, 1200], sprite: null },
    },
    grand: {
      echafaudage: { anchorOffset: [0, -360], sprite: null },
      gag: { at: [320, 1200], sprite: null },
    },
    legendary: {
      echafaudage: { anchorOffset: [0, -480], sprite: null },
      gag: { at: [320, 1200], sprite: null },
    },
    mythic: {
      echafaudage: { anchorOffset: [0, -600], sprite: null },
      gag: { at: [320, 1200], sprite: null },
    },
  },
};
