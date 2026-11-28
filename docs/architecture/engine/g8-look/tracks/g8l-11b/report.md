# G8L-11b, the land finished (2026-11-25)

Branch `g8l/11b-land-finish` from `g8l/09b-framing-core` (1cb2d963e). **Spent 0.20 $** (Klein, 14 images: four
trackless crops x 2 at 0.112 $, three river jobs x 2 at 0.084 $), through the guard, probe `g8l_11_land`. No alert.

Renders (`png --view app --ui scrims`): `before-*` and `after-*`, day 1 to 12, night 1, 4, 6, 9, 12, and
`*-level-06-day-full.png`, `*-level-12-day-full.png` without scrims. The scripts are in `../g8l-11/` (`land.py`,
`paint.py`, `finish.py`, `pan.py`), changed in place.

## The judge's points, what drew each, the fix

1. **Straight diagonal line in the top fields, pale at night (L5 to 12).** It was my own land plan's north track
   (`land.py`, a 9 dp track from the island's north edge to the top), painted by Klein as a thin ruler line; the island
   cut it off at L9 to 12. Track removed from the plan, the top crops of bands 1, 4 and 9 repainted (a6).
2. **River a flat grey band at the top right.** Two causes: the terrain is stored as painted, so the day veil greys its
   water, while the island's stream is pre-compensated; and the plan's river was about three times as wide as the
   engine's stream. Fix: the plan's river narrowed to the stream's width where they meet (8 dp of water, 14 far off), a
   Klein river job per band (`river`, box x 200 to 841, y -480 to 80 dp, ripples, banks, reeds, stones) pasted along the
   river's corridor, and the water pre-compensated for the veil along the whole river, both exits.
3. **Pale vertical stripe in the bottom forest (L1 to 3).** Band 1's south track, same cause as 1; removed, band 1's
   bottom crop repainted.
4. **Repeated tree stamps.** 4 forest-mass images (feuillus, melangee, bouleaux, bord_coniferes), placed one per even
   cell (gx, gy step 2) at one size, species drawn uniformly: rows of the same pair. Now (`src/engine/scene/decor.ts`
   `forestEntities`): each mass off its cell by up to 0.45 cell and sized 0.72 to 1.18; species chosen by 6-cell stands,
   one leading at 70 %; one stand in five left as a clearing. No new image, no mirroring (the renderer has none). Masses
   at level 12: 65 before, 48 after.
5. **Level 12 hamlet a pasted grid.** The core block is one sprite (`piece_bourg_f_v1`), so it stays, but four lone
   cottages (`piece_a1b`, levels 11 and 12) are moved round it in two clusters (decor.json positions only, ids follow
   their cells), a curving earth lane runs from the island's north edge past them to the farms, four small trees are
   painted between them, the dark plate under the core block is gone (it keeps its meadow) and every house has a contact
   shadow. Houses are not turned: `mirror` is not rendered (decor.ts shortcut), so I did not rely on it.

**Cottage recede (integrator's request).** Done at the source: `finish.py recede_cottages` finds the farms stamp's
cottages on the painting (red roofs in x -300 to 340, y 330 to 960 dp, grown down over their walls where the pixels
leave the 20 dp ground mean, feathered 1.5 dp) and grades roofs and walls only, saturation -18 %, contrast -8 %, hue
kept. It runs before the tiles are cut, so `terrain_21.t4-8`, `t9-12` and `t12` (and every other tile the stamp
touches) ship receded and the land around keeps its colour. Upstream's `.recul` entry for `terrain_21.t4-6` no longer
applies: drop it, do not run the stamp-diff recede on these tiles.

## Framing

The G8L-09b opening (L1 at 1.00, L8 to 12 at 0.56 to 0.60) frames inside the land at every level: the terrain already
covers every pan at the pinch floor (0.356), and every opening zoom is closer than that (`../g8l-11/pan-limits.png`).

## Memory and nodes

`profile --level 12`, sum of the layers' `decodedMb`, day and night: **277.79 before, 274.04 after** (forest 10.36 to
6.75, objects 97.30 to 97.15, world and ground unchanged). Forest-mass hosts at level 12: 65 before, 48 after; object
views 127 day, 130 night, unchanged. Tiles: 42 day + 42 night (`terrain_10.t12` is gone: no piece stands on that place
at 12 any more).

## Baselines expected to move

Every `look.json` `map:*` row and `baselines/engine/level-*.png` (land, forest placement), the profile reference
(`paintedForest` decodedMb and host count down), any render-audit or agree count that includes forest masses, and the
L11 and L12 decor of the moved cottages. `content/village/generated/**` is committed regenerated.

## Not verified

No device run, no fresh judge; night only at 1, 4, 6, 9, 12; only the targeted suites; the cottage recede amounts are
the factors applied in the mask, not measured against upstream's `.recul` file (not on this base).
