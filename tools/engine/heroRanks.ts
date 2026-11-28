// G8L-77: the `hero` fixture state, the ranks a real player holds when their hero level reaches each village level's
// floor (TIER_LEVEL_FLOORS 1, 3, 5, 8, 10, 13, 15, 18, 20, 25, 32, 40), by the app's own rules (db/village.ts):
// - starters (tier 1) from the hero level through STARTER_RANK_LEVELS;
// - tier 2 from lifetime rep-equivalents per muscle (or style, for the tower and the grove) through VOLUME_FLOORS
//   1 / 100 / 300 / 600 / 1000 / 2400 / 4800 / 10000 / 20000 / 40000. The volumes are the golden hero's
//   (__tests__/golden-hero.test.ts, db/historyStatements.ts 3 years), summed over the prefix of its history that
//   reaches the floor's XP: docs/architecture/engine/g8-look/rounds/g8l-77/derive-hero-ranks.ts.txt. Its full history
//   gives back the frozen hero's ranks exactly. Village 12 (59 000 XP) is past the end of that history (48 945 XP):
//   its volumes are the whole history scaled by 59 000 / 48 945, an extrapolation;
// - tier 3 as deriveLevel's second pass: min(prerequisite - 2, 3) once the prerequisite is at 3, else 0.
// Deeds (tier 4) are not here: the seed runs no campaign, so ranksIn keeps the `player` rule for them.
// Columns are village levels 1 to 12; 0 is not built.
export const HERO_RANKS: Readonly<Record<string, readonly number[]>> = {
  campfire: [1, 2, 3, 4, 5, 5, 5, 6, 6, 6, 7, 8],
  tent: [1, 2, 3, 4, 5, 5, 5, 6, 6, 6, 7, 8],
  training_dummy: [1, 2, 3, 4, 5, 5, 5, 6, 6, 6, 7, 8],
  archery_range: [0, 0, 2, 4, 5, 5, 6, 6, 6, 7, 8, 8], // arms
  quarry: [0, 2, 3, 5, 5, 6, 6, 7, 7, 8, 8, 9], // back
  forge: [0, 1, 2, 3, 4, 5, 5, 6, 6, 7, 7, 8], // chest, the hero's weakest muscle
  well: [0, 2, 3, 5, 5, 6, 7, 7, 7, 8, 9, 9], // abs
  windmill: [0, 2, 3, 5, 5, 6, 6, 7, 7, 8, 8, 9], // shoulder
  farm: [0, 2, 4, 5, 6, 6, 7, 7, 7, 8, 9, 9], // legs, the strongest
  wizard_tower: [0, 2, 3, 4, 5, 5, 6, 6, 6, 7, 8, 8], // calisthenics
  druid_grove: [0, 2, 2, 2, 4, 5, 5, 5, 6, 6, 7, 7], // yoga
  watchtower: [0, 0, 0, 2, 3, 3, 3, 3, 3, 3, 3, 3],
  castle_wall: [0, 0, 1, 3, 3, 3, 3, 3, 3, 3, 3, 3],
  armory: [0, 0, 0, 1, 2, 3, 3, 3, 3, 3, 3, 3],
  fountain: [0, 0, 1, 3, 3, 3, 3, 3, 3, 3, 3, 3],
  observatory: [0, 0, 1, 3, 3, 3, 3, 3, 3, 3, 3, 3],
  barn: [0, 0, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3],
};
