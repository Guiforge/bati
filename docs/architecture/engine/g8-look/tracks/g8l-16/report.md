# G8L-16, night from the buildings: report (2026-11-25)

Branch `g8l/16-night-from-buildings`, rebased onto wave4 (`e2c32a58e`, `g8l/wave4`): the four commits made on
`c0407398d` were cherry-picked without conflict, then points 8 and 9 below were done on wave4. The old branch is kept
as `g8l/16-on-c0407398d`. Before renders are wave4's (`e2c32a58e`), after renders this branch's.

**Spent: 0.75 $** in all (0.56 $ before the rebase, 0.19 $ of wave4 repaints:
8 yards x 3 candidates) of Klein (`flux-3-image-klein`), probe `g8l_16`, through `iso_loop.reserve` / `settle`: the yards
(21 x 3 candidates, 0.50 $: a pilot of forge and heroes_hall, then the other 19; one windmill candidate failed) and the
bonfire (2 attempts x 3, 0.054 $). Every input under or mid a Klein tier, no guard stop. No FLUX 3, no OpenAI.

## 1. Yards that show, in their trade's character

- `inputs.ts.txt` (rename to run): the footprint grown toward the viewer, 0.42 to 0.72 cell past each front face,
  seeded unevenly between the two faces, so no two yards share a shape; the back faces 0.25 cell under the building;
  0.08 cell of noisy edge (up to 0.22 cell of value noise) feathered over 0.14 cell. The front part is where the
  sprite does not cover the yard.
- `paint.py`: the same in-context Klein paint-over, now asking for the trade's small objects in the front part of the
  patch (`PROPS`: forge an anvil on a stump, a water barrel and black cinders; archery range two straw targets; armory
  a spear rack and shields; barn hay bales and a pitchfork; heroes hall carved posts with banners and a bench; dummy a
  rack of practice swords; farm a basket, a bucket and a hoe; and so on) and for a patch that stands clearly apart
  from the grass in colour and value ("muted, close to the grass" is gone).
- Picks (attempt 1): archery_range c2, armory c2, barn c0, campfire c2, castle_wall c1, champion_arena c0,
  dragon_lair c2, druid_grove c1, farm c0, fountain c1, forge c2, heroes_hall c0, high_road c1, observatory c0,
  quarry c0, tent c0, training_dummy c1, watchtower c0, well c1, windmill c1, wizard_tower c0.
- The bake lays the yard at full opacity (0.82 before), still fading toward the back corner, and now fading to nothing
  over 6 px before the skirt image's box, so no yard edge is ever cut straight.
- Honest result: on the six "cottages" at player ranks (heroes_hall r4, barn r3, armory r3, forge, training_dummy,
  farm) the props read at full zoom (the forge's anvil and barrel, the dummy's rack) but the forge's yard front is
  under the armory in front of it, and at the default zoom the difference stays small. The cottages' sprites remain
  the bigger part of the problem (finding 6); a trade prop on their `grand` sprites is the next step if this is not
  enough.

## 2. Night light from the buildings, on the yard

`castLight` (`tools/engine/generate-skirts.ts`):
- each spill now starts 0.32 cell under the building (at its doors), rises softly to a peak just past the front face
  and falls off over 0.38 cell across the yard; narrower (0.22 cell along the face); no step at the footprint edge;
- the light only **adds** to the graded yard's own pixels (strength 1.4 x gain x the spills), so the painted texture
  stays and nothing is drawn past the yard: no flat colour lobe on transparent ground, no sticker;
- it fades to zero over 6 px before the image's box (and the yard does too), so no lobe is cut.

## 3. Windows that carry the night

`scripts/bld/relight.py` gains `fenetres()`: inside each lit opening's disc (the G8L-05b `pane_`/`doorway_`/
`opening_` points of `hand.json`), the warm bright paint is lifted toward LUEUR with a hot core (`COEUR`, never white,
lighten only), then a bloom of 3.2 x the pane disc radius spreads on the wall around (screen, up to 200/255), RGB only:
the alpha stays the day sprite's (asserted). `relight.ecrire` runs it after its own steps, so a full relight
reproduces it. To change the shipped nights without re-running the whole relight (a rerun of today's relight no longer
reproduces the shipped nights byte for byte), `tracks/g8l-16/windows.py` applies the same two steps to the shipped
`.nuit.webp` once (a night whose provenance names G8L-16 is skipped, so it never stacks): 46 nights across 13
buildings. Paid calls: none.

## 4. No white halos

- `POOL_LIGHT`: arena, well, fountain, quarry, castle wall, high road, watchtower take `isoFlamme` (no more pale-gold
  `isoFlammeCoeur`); a test holds every light to red > green > blue.
- `relight.creme()` on the `CREME` stages (arena mythic, well legendary and mythic, fountain grand): pale, unsaturated
  night paint (value over 0.55, saturation under 0.3) is multiplied by (0.80, 0.70, 0.56), darker and warmer. Done
  through `windows.py` with the windows, alpha asserted.

## 5. The bonfire

`campfire.py`: image 1 = the old mythic day on flat studio green, Klein asked for a great bonfire of thick logs, bright
orange flames, a ring of grey stones, keeping the plate. Attempt 1 painted it 1.7 times too wide; attempt 2 added the
plate's size as a fraction of the image and stayed too wide, so the keyed candidate is scaled to 1.25 x the old
plate's width, its bottom on the old bottom, centred on it, on the same 896 x 1152 canvas: the stage's anchor and
footprint do not move. Picked attempt 2 c0: fire on a log pyramid in a stone ring, benches and a woodpile. The night is
rebuilt from it by `relight.ecrire` (alpha identical). Two tries, as asked; this one reads as fire.

## 6. The campfire stays where it is.

## 7. `lights[]`

64 anchors on 17 buildings (47 `window`, 12 `fire`, 3 `crystal`, 1 `beam`, 1 `glyph`), each a `hand.json` point with
the rank it lights from; nothing renders them. Drawn as one glow host each they would add up to one host per lit
anchor in view (about 40 to 60 at level 12 max), past the 457 night cap; baked into the night sprites, as here, they
cost no host.

## 8. Yards on wave4

- `compare.py`: for each trophy, the ground its yard was painted into (`inputs/`) against the ground under it on wave4
  (`inputs-w4/`: wave4 position, **the level it first stands at**), mean RGB difference under the yard mask, limit 8.
  Moved: archery_range, heroes_hall, high_road, windmill. Ground changed (G8L-11 repaint, wave4 plots): campfire
  (19.7), well (12.7), armory (9.5). Added by hand: tent (7.4, a level 1 building, the first view). Kept: the other 13
  (differences 0.0 to 5.1).
- Those 8 repainted by Klein in context from the wave4 crop (`ENGINE_YARD_INPUTS=inputs-w4`, attempt 2): archery_range
  c2, armory c1, campfire c0, heroes_hall c0, high_road c1, well c1, windmill c1, tent c0. heroes_hall is no longer
  flagstones (the hard grey square at level 1) but trodden earth with a few sunken flat stones, two carved posts and
  a bench, quieter than the shed it carries at rank 1.
- **Level bands**: a yard is now painted into the ground of the level its building **first** stands at (the view
  where the building is smallest and its yard most seen). The island paint is one interior for levels 1 to 12, and a
  building's plot patch appears at its own level and stays, so the ground under a yard changes little after; the yard
  is feathered over 0.14 cell at its edge and fades before its box, so the remaining difference (rims, level 1
  dressing) melts at the edge instead of showing a seam. No per-level yard is baked (one skirt per building).
- The yard now **belongs to its building** (point 9 below): `yards.json` records the footprint corner it was painted
  for, and the bake shifts the yard by the building's move. A moved building keeps its own yard; a repaint is still
  needed for the ground under it, which is what `compare.py` checks.

## 9. `engine-png-skirt` red on wave4: the cause

`yardRaster` placed a yard by the absolute map box it was painted over. On wave4 the first skirt's building
(campfire... the first entity of the level 12 scene) had moved, so its yard lay outside its new skirt box and the
skirt image was empty: "the patch changes no pixel". Fixed at the cause: the yard is placed relative to its building
(above), and `engine-skirt-raster` now holds every trophy's footprint front corner inside its painted yard.

## Memory and nodes

Measured on this branch with `profile --level 12`, day and night: ground `decodedMb` 46.499, objects 96.85, the
integrator's wave4 figures exactly (`engine-cli-profile` reference unchanged). Skirts stay at 2 px per dp in the same
boxes. No entity or view added, so host nodes stay at wave4's (478 day, 460 night).

## Tests

Green here: engine-skirt-raster (now also: every trophy's yard lies under its building, the light only lightens
yard pixels and never reaches the image border, every light warm), engine-png-skirt (point 9), engine-content-fresh,
engine-cli-profile, engine-scene-ambiance, engine-lighting, iso-cache-images, engine-decor-recede (its list drops the
`terrain_21.t4-6` cottage tile, which G8L-11's land repaint replaced; the orphan
`assets/images/village/iso/sol/terrain_21.t4-6.recul.webp` is left for the integrator), engine-scene-skirt. tsc and
biome clean.
Red on wave4's base as well, not touched (another maker's): engine-cli-budget and engine-scene-budget (`budget`
standard `decodedMb` 272.06 over 251.36, same on `e2c32a58e`), village-engine-skirt (skirt piece decode sizes).

## Files

`tools/engine/generate-skirts.ts`, `scripts/bld/relight.py`, `content/village/paint/yards/` (21 webp, provenance),
46 night sprites and their provenance, `campfire/mythic.{jour,nuit}.webp`, regenerated content, `scripts/provenance.json`;
here `inputs.ts.txt`, `hint.py`, `paint.py`, `cut.py`, `windows.py`, `campfire.py`, `render.sh`.

## Baselines expected to move

Every skirt image (day and night), so every `level-*` baseline and `look.json` `map:*` rows; every night baseline
through the 46 relit night sprites; levels 10 to 12 max through the campfire mythic (masks and tap mask included); the
png fixtures that hash skirts or night sprites.

## Not verified

No device. The full suite. A fresh judge. The cast light is not cut by the building's own shadow.
