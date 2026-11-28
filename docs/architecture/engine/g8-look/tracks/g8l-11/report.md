# G8L-11, the land around the village (2026-11-25)

Base `g8l/09-opening-framing` (0423c9281). **Spent 0.80 $**, all FLUX Klein (`flux-3-image-klein`) through
`iso_loop.py` reserve and settle, probe `g8l_11_land`, 58 images at the 2K tier (0.014 $, the fields at 0.009 $). No
alert, no `budget ack`.

Renders, `png --view app --ui scrims`: `before-level-NN-day.png` and `after-level-NN-day.png` for 1 to 12, night at 1,
4, 6, 9 and 12, and `*-level-06-day-full.png`, `*-level-12-day-full.png` without scrims. `pan-limits.png`: the terrain
of levels 1, 6 and 12 with every pan extreme at the opening zoom (yellow) and at the pinch floor (magenta).

## Each defect, what drew it, what fixed it

| Defect | Cause | Fix |
| --- | --- | --- |
| Top third a blurry brown fog, a diamond plate edge | The 12 terrain tiles (world layer). Only a hexagonal band of them was ever painted (stage 2 loop 5 mosaic); past it the tiles were dark code noise. Under the day veil and wash (29 % cream, `ambiances.json`) that noise reads as brown fog, and the band's straight edge is the plate. Not the veil: it lies over the island too. | Every tile repainted edge to edge, one set per band. |
| Hamlet and farms float, no ground, no shadow | The G8L-07 pieces (`piece_bourg_f_v1`, `piece_ferme3_f_v1/v2`, seven `piece_a1b`, off-island decor from 10, 11, 12) stand on that noise, and their sprites are transparent between houses. | Band 9-12 paints fields and meadow there. Per-level tiles `.t10`, `.t11`, `.t12` (places [0,1], [1,1], [1,2]) add, under each piece standing from that level, a trodden-earth tint on its closed footprint and a contact shadow (its own alpha blurred 3 dp, cast 4 dp down and 6 dp left). |
| Seams and a lighter rectangle down the left edge | The t4-6 "beauty corner" stamp (farms, x -336 to 384 dp) was baked over the noise; its vertical edges were the seams. | The stamp is toned to the meadow, feathered 70 dp into the land plan and repainted in context: no edge. |
| Flat black strips where the river leaves the frame | `content/village/paint/ground/fields.webp` (G8L-03, levels 4 to 12): Klein had painted the three island fields near black, then pre-compensation made them darker. | Repainted in context (Klein, ploughed earth and young crops), resampled into the same box with the same alpha, pre-compensated. |
| River cut at the top right, a flat vector line | The terrain's river was a flat blue line inside the hex band, ending at its edge. | Painted on the stream's own line (y = 60 - x / 2 dp) across the whole terrain, straight where it meets the engine's ribbon, meandering away from it, with banks, reeds and stones; it leaves the frame on both sides. |
| Forest: one clump stamped over and over | The forest masses (paintedForest layer): four images, two of them (`dense`, `feuillus`) the same round broadleaf clump. | `decor.json` `forestMasses`: `dense` replaced by `bord_coniferes`, a spruce stand already in the repo (same host count, same number of distinct images). Behind the sprites the terrain now paints woods of varied crowns, conifers and undergrowth. |

### Pan and the pinch floor: painted land covers it

At the opening zoom of levels 4 to 12 the view (775 / 0.52 = 1480 dp tall) is more than twice the camera's span, so
`clampAxis` already let the player pan 315 dp past the old terrain's top and about 120 dp past its bottom (flat floor
colour there before this task too). At the pinch floor (zoom 0.356) the view is 2177 dp tall. I chose to cover it with
paint rather than change the camera: each terrain place is now 591 x 999 dp (x -930 to 841, y -1850 to 2143), which
holds every pan extreme at both zooms (`pan-limits.png`), and the outer 80 dp fades into the floor colour. The tiles
are 1257 x 2124 px (2.1 px per dp, the aspect of the place), fewer pixels than the 1656 x 1614 they replace, so decode
does not rise. This writes the 12 `rect` values of `layout.json` `terrain` (terrain only, no building moved).

## What was painted, and how

Scripts here: `land.py` (plan, capture, inputs), `paint.py` (Klein calls), `finish.py` (compose, tiles, yards, fields,
JSON), `pan.py` (the pan check).

1. **Land plan** (`land.py blockout`), per band, over the whole terrain at 2 px per dp: a seeded split of the iso grid
   into parcels shared by the three bands, so the land keeps its structure from band to band. Near the island: meadow,
   heath, wood. Band 1-3: wild (meadow, heath, wood, no fields). Band 4-8: fields (wheat, ploughed, crop), pasture,
   hedgerows, the toned farms stamp. Band 9-12: more fields. Woods as stamped crowns, tufts and flowers as specks,
   tracks leaving the frame, the river, edges fading into the floor colour.
2. **In context** (`land.py capture`): the plan swapped into the terrain files, the forest masses blanked, the real
   scene of the band's first level (1, 4, 9) rendered tile by tile with `engine png --crop` and stitched; outside the
   ground area the same veil as at its edge. Files put back from a snapshot.
3. **Klein**, image 1 the capture, image 2 the farms of the old stamp (style): a whole painting (1360 x 3072) and a top
   and bottom crop at 1.74 px per dp (2048 x 1888, 2048 x 2032) over the frame. Kept (by eye):
   band 1 whole a5c1, top a5c0, bottom a5c1 (a5c0 copied the sheep pen of image 2);
   band 4 whole a5c0, top a5c1, bottom a5c1; band 9 whole a5c1, top a5c0, bottom a5c0; fields a1c1.
4. **Compose** (`finish.py`): each crop toned to the whole painting at 80 dp (no structure ghosts) and feathered 60 dp;
   graded quieter (value x 0.78, down to x 0.58 and 30 % less saturated at the far edge); stored as painted, so the
   veil lays the same haze on it as on the old tiles, and the land sits under the pre-compensated island.
5. Night: graded from the day files by `tools/engine/ground-night.ts` in `npm run content` (wild grade), not painted.

Spent but not used (0.43 $): two probes, attempts 3 and 4 (the old 1657 x 2153 dp extent, then a stamp not yet toned),
and four yards candidates: Klein painted the houses into the ground too, which showed as a pale outline round each
sprite, so the yards are made in code (above).

## Files

- `assets/images/village/iso/sol/terrain_RC.webp` (band 1-3), `terrain_RC.t4-8.webp`, `terrain_RC.t9-12.webp` for the
  12 places, `terrain_10.t10/.t11/.t12`, `terrain_11.t10/.t11/.t12`, `terrain_21.t12`, and their `.nuit.webp`.
  The 18 `.t4-6` files are gone.
- `content/village/map/layout.json` (`terrain`: rects and variants), `art.json` (`world`), `decor.json`
  (`forestMasses`), `content/village/paint/ground/fields.webp`, `scripts/provenance.json`.
- Tests pinning the old tiles: `engine-content-art-ground`, `engine-scene-world`, `village-engine-world`.
- `docs/architecture/engine/paint-brief.md` (the terrain paragraph).

## Memory, nodes, bytes

Level 12 by day, mean value (0-255) of the rendered frame: land above the village 94 (90 before, which was fog), the
island grass around the buildings 96. The land now sits at the island's value with less contrast and saturation; by
night it is clearly darker (wild grade).

The terrain files weigh 14 MB for 43 day and 43 night tiles (4.1 MB for 21 + 21 before): no APK gate since 2026-10-18,
but the integrator may want q80 instead of q86 (`land.py cut`).


`profile --level 12`, sum of the layers' `decodedMb`, day and night: **277.93 before, 277.79 after** (world 122.35 to
122.22; ground, forest, objects unchanged). Host views 127 day, 130 night, unchanged; the forest is still 65 masses.
The profile takes each layer's worst zoom tier, where a tile decodes at its source size. At the low tiers a tile now
decodes from a larger dp rect, still capped at its (smaller) source.

## Baselines expected to move (not re-captured here)

- `look.json` `map:N:day` and `map:N:night` for every level 1 to 12 (terrain), and any `building:*` crop that shows
  terrain at its edge.
- `baselines/engine/level-*.png`, day and night.
- `docs/architecture/engine/profile.json`: `layers.world.decodedMb` at 12 (down 0.13).
- `content/village/generated/**`: the world art index (new names and sizes) and the ground raster of levels 4 to 12
  (`fields.webp`); committed regenerated, the integrator may drop and rebake.

## Not verified

- No device or emulator run: the app view was judged on `png` renders only, and the pinch floor on `pan.py`'s
  composite, not on a render.
- No fresh judge; only my own reading of the renders.
- Night looked at on levels 1, 4, 6, 9 and 12 only.
- Jest: only these 9 suites, all green (190 tests): `engine-content-art-ground`, `engine-scene-world`,
  `village-engine-world`, `engine-scene-decor`, `engine-schema-decor`, `engine-provenance`, `engine-licences`,
  `engine-content-fresh`, `engine-ground-raster`. Not the full suite. tsc green (hook and heavy.sh).
- Tests changed for the new tiles: the three that pin terrain names, rects and sizes; `engine-scene-decor`'s mass-name
  pattern now allows `_` (`bord_coniferes`); `engine-scene-world`'s raster-over-terrain case maps its samples through the
  raster's contained box, since the place is no longer the raster tile's shape.
