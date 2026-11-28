# G8L-34, the opening frame on the heart: report

Branch `g8l/34-heart-opening` from `g8l/wave7` (ddcb68709). 0 $, no content regenerated, no emulator, no Gradle.

## The rule as built

`src/engine/core/camera.ts`, `frameScene` and its new `heartFrame`; the data it reads comes from
`openingCore` in `src/engine/scene/compose.ts` (`Scene.opening`, type `Opening` in `scene/types.ts`).

1. **Floor.** `OPENING_FLOOR = 0.85` (camera.ts). The opening zoom is computed as before (the built extent fitted
   to the band at the margin, capped at the third step). If that zoom is at or above the floor, nothing changes.
   If it is under the floor, the village opens at the floor.
2. **Across.** Centred on the campfire's painted box. When that cuts one of the level's newest earnings, the frame
   moves across by the least that brings them whole (levels 6, 7 and 8; the heart stays on screen, 30 to 35 dp off
   centre). If the newest could not all fit across, the heart stays centred (no level hits this).
3. **Down.** The band the scrims leave clear (72 to 591 dp on the 412 x 775 reference map box) is filled with the
   built extent: the band never reaches above its top or below its foot. Within that range: first the newest whole,
   then the most trophies whole in the band, then the placement nearest to the heart's middle. When the built extent
   is shorter than the band at the floor (levels 4 to 7), it is centred in the band.
4. **Newest.** The buildings the level unlocks, else the landmarks standing (the monument's stage at 10, 11, 12).
   Whole at every level: no conflict with the heart rule needed a choice beyond point 2.
5. **Pan and reframe.** The pan limits are unchanged: measured, they already let every trophy (and the monument) be
   brought whole into the band at the opening zoom at every level. The double tap returns to `frame`, which is this
   opening, so it needed no change. Both are pinned by tests.

The heart is the building standing on `places.cells.fire` (the campfire; no id is written under `src/engine`). A scene
with none keeps the old frame.

## Why 0.85

Floor swept at levels 4 to 12 with `measure.ts.txt` (whole trophies of earned, smallest painted side in dp):

| floor | L6 | L7 | L8 | L9 | L12 | smallest side, L7 to 12 | newest cut |
|---|---|---|---|---|---|---|---|
| 0.80 | 16/17 | 16/18 | 17/20 | 17/21 | 17/21 | 50 dp | none |
| **0.85** | 15/17 | 15/18 | 15/20 | 15/21 | 14/21 | **53 dp** | none |
| 0.90 | 14/17 | 13/18 | 13/20 | 14/21 | 12/21 | 56 dp | level 4 |
| 0.95 | 14/17 | 11/18 | 12/20 | 11/21 | 11/21 | 59 dp | levels 4, 9 |
| 1.00 | 13/17 | 10/18 | 11/20 | 9/21 | 8/21 | 63 dp | level 4 |

0.85 is the lowest of these that gives the smallest trophy of levels 7 to 12 a real margin over the 48 dp tap target
(53 dp; 0.80 is 2 dp over it). Above 0.85 every step loses two or three trophies and starts cutting the newest
building. Level 6's smallest (the wizard tower, 35 dp) and level 4's (26 dp) stay under 48 dp at any floor up to 1.

Side effect: levels 4 and 5 fit at 0.829 and 0.821, just under the floor, so they now open at 0.85 on the heart too.
All their trophies stay whole. Levels 1 to 3 do not move.

## Per level (state max, by day, reference phone)

"Whole" is a trophy's painted box inside the screen across and inside the band down. "Empty band" is the share of
the band's rows that no trophy's painted box crosses on screen (a strip with no village in it).

| level | zoom before | zoom after | whole before | whole after | smallest side before | smallest side after | newest | newest whole after | empty band before | empty band after | off screen after |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 1.345 | 1.345 | 5/5 | 5/5 | 50 | 50 (training_dummy) | training_dummy, tent, heroes_hall, well, campfire | yes | 45.3 % | 45.3 % | - |
| 2 | 1.144 | 1.144 | 8/8 | 8/8 | 43 | 43 (training_dummy) | archery_range, forge, fountain | yes | 33.9 % | 33.9 % | - |
| 3 | 0.974 | 0.974 | 11/11 | 11/11 | 51 | 51 (campfire) | farm, quarry, armory | yes | 34.5 % | 34.5 % | - |
| 4 | 0.829 | 0.85 | 13/13 | 13/13 | 25 | 26 (wizard_tower) | windmill, wizard_tower | yes | 24.7 % | 22.7 % | - |
| 5 | 0.821 | 0.85 | 15/15 | 15/15 | 34 | 35 (wizard_tower) | druid_grove, barn | yes | 20.8 % | 17.7 % | - |
| 6 | 0.756 | 0.85 | 17/17 | 15/17 | 31 | 35 (wizard_tower) | watchtower, castle_wall | yes | 21.8 % | 11.9 % | windmill, farm |
| 7 | 0.696 | 0.85 | 18/18 | 15/18 | 44 | 53 (wizard_tower) | observatory | yes | 24.1 % | 7.3 % | wizard_tower, quarry, watchtower |
| 8 | 0.696 | 0.85 | 20/20 | 15/20 | 44 | 53 (wizard_tower) | dragon_lair, high_road | yes | 11.8 % | 0.4 % | windmill, druid_grove, observatory, tent, watchtower |
| 9 | 0.677 | 0.85 | 21/21 | 15/21 | 42 | 53 (wizard_tower) | champion_arena | yes | 8.7 % | 0.6 % | windmill, wizard_tower, observatory, dragon_lair, watchtower, high_road |
| 10 | 0.677 | 0.85 | 21/21 | 14/21 | 42 | 53 (wizard_tower) | piece_monument_fondation | yes | 8.5 % | 3.1 % | windmill, wizard_tower, observatory, dragon_lair, watchtower, castle_wall, high_road |
| 11 | 0.677 | 0.85 | 21/21 | 14/21 | 42 | 53 (wizard_tower) | piece_monument_chantier | yes | 8.5 % | 3.1 % | same as 10 |
| 12 | 0.677 | 0.85 | 21/21 | 14/21 | 42 | 53 (wizard_tower) | piece_monument | yes | 8.5 % | 3.1 % | same as 10 |

Levels 4 to 7: the built extent is shorter than the band at 0.85, so it is centred and some land shows above and
below it (the empty share there is that land, and less than before). From level 8 the band is full.

Compared with the spike's mocks (P8, 8 of 20 whole at 12, the bottom third empty): 14 of 21 at 12, 3 % empty rows.

## Tests

`__tests__/engine-camera.test.ts`: G8L-18b's "every other building is whole on screen, inside the band" and the
full-screen pan test are replaced, by the owner's decision of 2026-11-26, with one test per point:
- synthetic (`the heart rule`): fits at the floor = unchanged; at the floor, centred across on the heart; band
  filled at the top and the foot; a short box centred; most trophies; newest wins over count and over the centre;
- per level: levels 1 to 3 above the floor and 4 to 12 at it; the newest whole in the band (1 to 12); every building
  whole at 1 to 3; heart centred or shifted to an edge-touching newest (6, 7, 8 pinned); band filled or centred
  (4 to 7 pinned as short); no filling at half-dp steps keeps more trophies whole; every trophy and the monument can
  be panned whole into the band; the reframe gesture returns to the opening;
- the reward-curve test now expects `max(OPENING_FLOOR, fit)`;
- `engine-pick-padding`: G8L-29's witness (the wizard tower's edge in the grove's reach at 12) no longer meets at
  0.85, where 48 dp is less map; the pinned contest at 12 is now the watchtower's.

Mutation runs (each reverted after): no shift across (7 tests fail), no newest constraint down (6), no trophy count
(1, the synthetic one: on the shipped levels the heart's middle is already a best placement), no band fill (11),
the box's centre instead of the heart's (7), floor at 0.8 (6).

## Follow-ups (out of scope)

- Nothing tells the player more village lies off screen (7 trophies at 10 to 12). A hint or an edge cue may be
  needed; owner's call.
- The wizard tower is the smallest trophy at every level from 4 (26 to 35 dp at 4 to 6), under the tap target at
  any reasonable floor; that is a painting or tap-mask question, not a camera one.

## Files

`render.sh` (the renders here, `png --view app --ui scrims`, state max), `measure.ts.txt` (the table),
`before-level-*` / `after-level-*`.
