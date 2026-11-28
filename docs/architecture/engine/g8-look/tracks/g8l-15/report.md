# G8L-15, trophies outrank decor: report (2026-11-25)

Branch `g8l/15-trophy-hierarchy`, from `ef987917c`. 0 $ spent, no model call (no FLUX, no Klein, no OpenAI). No layout
or road change, no new view: the light and the plinth are baked into the skirts every building already has, decor is
receded in its own image files.

## How the engine tells a trophy from decor

Only `building` entities get a skirt (`skirtEntities`, `src/engine/scene/skirt.ts`); decor (`decor` kind, art in
`content/village/map/art.json` `decor`) and the painted wild (`world` terrain tiles) never do. So the skirt is the
place for anything a trophy owns, and decor is pushed back in its art.

## Night: the pools belong to the trophies

- `poolOf(footprint, key)` (`src/engine/lighting/lights.ts`) is no longer a 1.5-cell oval at the front corner. It is a
  rounded square in grid space around the whole footprint (superellipse, power 3), `margin` 0.7 cell past it and pushed
  0.25 cell toward the viewer, flat out to 0.1 cell past the footprint then a smoothstep to 0 at the edge. The edge is
  broken by two slow waves (3 and 5 lobes, up to 14 %) phased by the skirt id: no two pools share an outline.
- Size follows the footprint (a 3x3 arena gets a much larger pool than a 1x1 campfire), and so does warmth:
  `strength` 0.85 for one cell, 0.9 for two, 1 from four up. The skirt bake does not know a building's rank (one skirt
  per building across levels, `skirtsToBake` asserts it), so rank does not scale the pool. Bigger buildings reach the
  higher ranks anyway.
- `SKIRT_LIGHT.heart` 0.95 -> 0.75: the pool covers much more ground, so the heart is calmer.
- Dark trophies: the arena, the fountain (water arch) and the well had no window and no fire and read dark blue.
  `scripts/bld/relight.py` gains `SOMBRES` (rim x 2.2 for those three) and a folder filter
  (`python3 -I scripts/bld/relight.py champion_arena fountain well`); only those 14 night stages were rebuilt, alpha
  asserted identical, the Klein panes kept under their discs. With the larger pool around them they now read warm.
- Decor: no ground pool, and none possible (no skirt). Their night sprites are untouched: dark, no glow.

## Day: a plinth for the trophy, decor second

- The day skirt's 14 % cream apron is replaced by a plinth on the same pool shape: `isoVocationTerre` (sunlit beaten
  earth) at 50 % x weight, then a soft contact lip (`isoOmbreContactSol`, up to 30 %, peaking where the plate is half
  faded).
- Decor recede, `tools/engine/decor-recede.ts`, run by `npm run content` before the night regrade: every art.json
  image named `<name>.recul.webp` is rebuilt from `<name>.webp` with 30 % of its saturation and 15 % of its contrast
  taken out (contrast toward the image's own opaque mean), alpha kept, lossy q90, provenance copied from the source.
  art.json `day` now points at the receded file for `piece_bourg_f_v1` (the 12-house hamlet), `piece_ferme3_f_v1`,
  `piece_ferme3_f_v2` (the farms), `piece_a1b` (the lone huts) and `terrain_21.t4-6` (the world tile whose stamp holds
  the two red-roof cottages, the wheat and the sheep pen). The night of that tile is regraded from the receded day.
  Sources are untouched, so a rerun at another strength starts from the paintings.

## Strengths tried (renders in this folder are the kept ones; the tries are described)

- Night A (kept): heart 0.75, plateau 0.1 cell. Light falls around each trophy and fades; reads at a glance.
- Night B: heart 0.9, plateau 0.3 cell. Stronger, but every trophy wears a flat yellow ring, like a selection outline.
- First shape (heart 0.8, fraction plateau 0.55): the plateau lay under the sprites, so big buildings (the arena) got
  less visible light than with the old oval. Fixed by measuring the plateau in cells past the footprint.
- Day plinth: worn stone `isoPierreChaudeClair` at 42 % (invisible), at 75 % + lip 50 % (visible but a grey muddy
  smear that dulled the trophies), cream `isoJourLavis` 40 % (a haze), then `isoVocationTerre` 50 % + lip 30 % (kept:
  warm trodden ground, lighter than the grass).
- Decor recede: 20 % / 10 % (barely visible against the wild veil) and 35 % / 20 % (the cottage tile reads grey);
  kept 30 % / 15 %.

Renders: `before-*.webp` and `after-*.webp` (rendered as png, saved as webp q92 for the 2 MB hook), levels 1, 6, 12, day and night, `--state max` and `--state player`,
`--view app --ui scrims`. `render.sh before|after` remakes them.

## Files

`src/engine/lighting/lights.ts`, `src/engine/scene/skirt.ts`, `tools/engine/generate-skirts.ts`,
`tools/engine/decor-recede.ts` (new), `tools/engine/bake-ground-main.ts`, `scripts/bld/relight.py`,
`content/village/map/art.json`, five new `*.recul.webp`, 14 night stages under `content/village/buildings/{champion_arena,fountain,well}/`,
`terrain_21.t4-6.nuit.webp`, the generated skirts, kinds and app/dev indexes, `scripts/provenance.json`.
Tests: `engine-lighting`, `engine-scene-ambiance` (pool shape, scale, broken edge, and the new "decor gets no night
ground pool"), `engine-skirt-raster` (pool membership by weight), `engine-decor-recede` (new).

## Budget ratchet

The first landing lowered the `distinctDecodePairs` ceilings (skirts of one footprint shared a decode size). With the
traced boxes of the memory fix every skirt has its own size again and the measure is back to the base's (rich 67,
standard 60, lite 61), so `quality.json` and `engine-cli-budget`'s `TODAY` are back to the base's 70, 62, 62. The smaller skirts drop
rich's modelled decode at the two top zooms to 379.99 and 414.38 MB, so
the margin rule lowers those two ceilings to 417.99 and 455.82. `profile.json` asserts its counters exactly: its
level 12 `ground.decodedMb` reference (47.92) is now above the measure (46.49), and is left for the integrator to
re-base downward (`profile --update`), like every baseline.

## Baselines expected to move (integrator re-captures)

- Every skirt image (all 21 buildings, day and night): every `level-*-day` and `level-*-night` baseline, and
  `look.json` `map:*:day` / `map:*:night` rows.
- Levels 4 to 12 day and night through `terrain_21.t4-6` (the cottage corner), and any level showing the hamlet,
  farms or huts.
- Night: any baseline showing the arena, fountain or well.
- Skirt images grow with the pool boxes: `profile.json` `ground.decodedMb` rises at every level; host node count is
  unchanged (no entity added).
- Frozen png fixtures under `__tests__/fixtures/engine/png/**` that hash skirts.

## Not verified

- No device run; additive light was not used (plain normal-alpha pixels in existing images).
- The full jest suite (integrator), `check map` warmAccent / valueRange figures, the render-audit decoded-MB ceilings.
- The pool lights the last level's night ground under it, as before (G8L-06): at early levels with different paint
  under a pool the lit colour may differ slightly from the real ground.

## Memory fix (after the integrator's measure)

The first landing raised level 12 `ground.decodedMb` from 47.92 to 64.26 MB: the 42 skirt images went from 12.69 to
44.88 MB (largest 354x318 -> 964x482 px). Fixed without touching the `engine-cli-profile` reference:

- **Option 1 (bake into the ground raster) is out**: the ground raster is baked per level, and a building can be
  absent at a level where its ground is drawn (a hero who has not built it, `--state player`), so its plinth and pool
  would show under nothing.
- **Option 2, taken**: skirts are baked at `SKIRT_PX_PER_DP` = half the ground's density (2 px per dp) and laid out
  at their pose as before, so the app scales them up in the same host. The night pool samples the 2 x 2 block of the
  4 px-per-dp night ground each skirt pixel covers.
- **Boxes trimmed**: `poolOf().box` traces the broken edge every half degree instead of boxing the grid square at its
  widest wobble (the superellipse never reaches the square's corners). The trace is cached per footprint and key, so
  composing a scene does not redo it.

Result, level 12, day and night alike: skirts 5.79 MB decoded (42 images, largest 350x177 px), `ground.decodedMb`
46.49 against the 47.92 reference (under it, so profile prints a re-base hint; not re-based here). No entity or view
added: host nodes are unchanged by construction (21 skirts, one image each). Renders at 1, 6 and 12 re-read side by
side with the full-density ones at 3x zoom: no banding, no blocky edge, same look.
