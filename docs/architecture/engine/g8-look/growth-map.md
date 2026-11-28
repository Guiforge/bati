# Growth map: what each village level draws, and why

2026-11-24, `3f35f7347`. Sources: code and data cited, `engine -- scene --level N --json` diffed level by level, `rounds/baseline/` renders. "Inferred" marks what was not read directly.

## 1. What decides the picture at level N

- **CLI fixture.** `png --level N` (`tools/engine/run.ts:423-450`) builds `villageInput` (`tools/engine/scene-cmd.ts:86-120`): buildings with `layout.steps` at most N stand (`src/engine/scene/ground.ts:520-525`), **each at rank N** (`scene-cmd.ts:97`); crest and vocation null, earned empty (`:104-107`), no bases (all 0).
- **Rank to stage.** Ladders come from `stageFor` (`tools/engine/stages.ts:39-47`); rank is clamped by `buildingCeiling` (`constants/buildingLevels.ts:27-32`): 10 for categories 1-2 and the high road, 5 for deeds, 3 for category 3. Ladders: categories 1-2 and the high road rough 1, solid 3, grand 5, legendary 7, mythic 10. Deeds (hall, lair, arena) rough 1, solid 3, grand 4, mythic 5. Category 3 rough 1, solid 2, grand 3, then legendary and mythic **only from base 7 and 10**.
- **Painted stage.** `drawnStage` (`src/engine/scene/buildings.ts:30-50`) takes the highest met stage with an image (the CLI passes no `index`; the app index would also require `production: true`, false on every stage today).
- **Ground and framing.** `layout.levels` (`content/village/map/layout.json:1194`) gives each cell the level it joins the island: 171, 41, 69, 117, 80, 39, 60, 35, 27, 39 cells at levels 1 to 10, **none at 11 or 12**. The opening frame follows the island (`run.ts:437`). Terrain swaps to `.t4-6` at level 4 (`layout.json:1797`); no later variant exists.
- **Decor props**: `map/decor.json` `props`, `from`/`until`. **Edge decor** (`decor.json:2`, 108 pieces) is dropped by `inProduction` (`src/engine/scene/compose.ts:79-83`): its seven blockouts are `production: false` (`map/art.json:30-169`).
- **District pieces** (`layout.districts.total`/`rampart`, `layout.json:3-5`; `src/engine/scene/square.ts:351-400`): 6 to 50 houses, shops, workshops and wall pieces. They have **no painting** (`src/engine/scene/decode.ts:90`), so they reach the scene but draw nothing (inferred from the 54 px diff between L10 and L11, where 5 of them are added).
- **Walkers**: 3 at level 1 up to 12 at level 12 (`placements.ts:372`, SPEC.md:705). **Life** (`content/village/life/*.json`) gates on building stages (dragon: lair mythic). **Lights and effect anchors** are rank-gated per `building.json`, up to rank 10.

## 2. Level by level (scene diff, day)

| L | New buildings | Stage changes (fixture) | Other | Frame px |
|---|---|---|---|---|
| 1 | campfire, tent, training_dummy, heroes_hall, well (rough) | | 11 decor props, 3 walkers, statue, bridge | 518x1150 |
| 2 | forge, archery_range (rough), fountain (solid) | rank-2 teasers only, no stage change | +3 district pieces (not drawn), 2 props, +15 road pieces | 518x1151 |
| 3 | farm, quarry (solid), armory (grand) | 7 rough to solid, fountain to grand | 6 props (cat, fisher), frame zooms out | 622x1382 |
| 4 | windmill, wizard_tower (solid) | heroes_hall to grand | terrain `.t4-6`, 3 fields, hedges, south farmstead and road, 117 new cells | 832x1846 |
| 5 | druid_grove, barn (grand) | 10 to grand, heroes_hall to mythic | 5 props (scarecrow, fox, menhir) | 832x1846 |
| 6 | watchtower, castle_wall (grand) | none (rank-6 teasers swap) | 18 rampart pieces, stall `etal_1` | 832x1847 |
| 7 | observatory (grand) | 11 grand to legendary | 2 props | 832x1846 |
| 8 | dragon_lair (mythic), high_road (legendary) | none (rank-8 teasers) | signpost, `etal_1` removed | 832x1847 |
| 9 | champion_arena (mythic) | none (rank-9 teasers) | 2 props, 27 cells | 858x1905 |
| 10 | none | 12 legendary to mythic | 3 props, 39 cells (last ground), 1.85 % pixels differ | 858x1905 |
| 11 | none | none | 5 district pieces (not drawn), +1 walker | 858x1905 |
| 12 | none | none | 4 district pieces (not drawn), +1 walker | 858x1905 |

Pixels changed (`compare -fuzz 3%`): 4 to 5 3.9 %, 9 to 10 1.9 %, 10 to 11 and 11 to 12 about 55 px. `sheet-day.png` agrees.

## 3. Why the weak steps are weak

- **10 to 12.** Nothing drawable is defined past 10: no building step above 9, every rank clamped at 10 or lower, no cell after 10, last props `from: 10`. Only artless district pieces and one walker per level are added. The fixture is not capped (`maxLevel` is 12).
- **2 to 3.** 3 buildings and 8 upgrades, but the frame zooms out (518 to 622 px), so everything shrinks (inferred from the pictures).
- **5 to 6.** Two buildings and the rampart, no stage change (grand from 5 to 6). 0.4 % of pixels.
- **7 to 8.** Two buildings at the frame edge, no stage change (legendary 7 to 9).

**What the fixture assumes.** Rank = village level for every standing building, base 0. The app takes per-building levels from the database (`src/village/state.ts:22-30`): starters follow hero level (`STARTER_RANK_LEVELS`, `db/village.ts:273`), category 2 trained volume, deeds bosses and routes, and a building appears when trained, not at its `steps` level. A hero at tier 10 (hero level 25, `db/village.ts:70`) has starters at rank 6 (grand), at tier 12 (level 40) rank 8 (legendary); mythic needs level 50. So `png` overstates high tiers, never shows category-3 legendary or mythic (needs base 7), and never shows earned objects, vocation or crest.

## 4. Present on disk, not shown

- Seven decor blockouts `arbre_a/b/c`, `bosquet_a/b`, `rochers_a/b` (`map/art.json:30-169`, `production: false`), 108 placements in `decor.json` `edge`.
- Legendary and mythic art for the six category-3 buildings (`content/village/buildings/{armory,barn,castle_wall,fountain,observatory,watchtower}/legendary|mythic.*.webp`), unreachable with base 0.
- The GROWTH track's 76 placed painted pieces (`components/village/iso/piecesPosees.ts:91-180`, images `assets/images/village/iso/accessoires/piece_*.webp`): quarter houses, stumps, farms, `piece_bourg_f_v1`, the festival mast `piece_mat` at tier 10. 40 of them are tier 10 to 12. None is in `map/art.json`.
- Accessories missing from `art.json`: `charrette_2`, `outils_1/3`, `sieste_1`, `tonneaux_2`.
- `assets/images/village/iso/pieces/`: `echafaudage_*`, `eau_canal_angle/berge/droit`, `decor_lanterne`, unreferenced by `content/village` and `src/engine`.
- Earned slots (`map/places.json` `earnedSlots`: boss statues, trophies, banners, ages, rampart stones) never filled by the fixture.

## 5. What the product documents promise

- `docs/product/vision.md:53`: twelve tiers, "hameau to capitale éternelle"; tier names `locales/en.json:1818-1831` (10 Citadel, 11 Metropolis, 12 Eternal Capital). Nothing at 11 or 12 reads as a metropolis.
- `docs/designs/village/layout/paliers.md` table: levels 10 to 12 "no new building, the countryside around, the edge", 672 cells at 12. The engine opens no cell after 10.
- `docs/designs/village/growth/summary-5.md`: the GROWTH plan put quarters, farms and the mast at 10 to 12 (the section 4 pieces, not ported) and already noted level 12 "has no peak at the centre".

## Cheap wins (placing or switching on what exists)

1. Port the 40 tier 10-12 GROWTH pieces (quarters, farms, bourg, mast at 10) into `art.json` and `decor.json` props with `from` 10, 11, 12.
2. Give the unpainted district pieces the existing `piece_a*`/`piece_b*` images so the 6 to 50 pieces draw.
3. The seven edge blockouts, if they pass review.
4. Make the fixture pass bases (for example base = level) so category-3 legendary and mythic art shows at 7 and 10.
5. Fill earned slots in the fixture from a level (boss statues, banners) to show what a real player at that tier has.
