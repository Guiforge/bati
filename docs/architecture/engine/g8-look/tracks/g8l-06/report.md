# G8L-06, night as a baked palette: report

Branch `g8l/06-night-baked`, rebased on `72da357b4` (wave 2 ground paint, rims, road material). 0 $ spent, no model
call.

## What changed

- **No veil, no code pools.** `ambianceEntities` emits the day veil only; by night the ambiance layer is empty.
  `withLights`, `NIGHT_LIT_BUILDINGS`, `litLights`, `hasLiveFire` and `POOL_CELLS` are gone: since G8L-05a the night
  sprites carry their own windows, and nothing drew code window lights anyway (they fed the pools and a budget row).
  Frees the veil and the 7 pool hosts at level 12 night: **447 host nodes measured** by the render audit after the
  rebase (465 by day), against the 605 ratchet.
- **Night ground graded from the day** (`tools/engine/ground-night.ts`, one branch in `groundRaster`). A night tile is
  the day tile (code fills + day paint) as the player sees it by day (the paint's veil pre-compensation undone by
  applying the day veil and wash), then graded with night.py's ground grade: moonlight on the day value
  (`isoNuitLune`) plus the day hue through `isoNuitGarde`, a mild value curve. The island keeps more hue and all its
  value; the wild (2.5 cells past the island edge, a per-level distance field) takes more moon and 0.75 of its value.
  Authored night layers in `ground-paint.json`, if G8L-03 adds any, are painted over the grade.
- **Terrain tiles and forest masses regraded by script**: `regradeNightArt` (ground-night.ts), run by `npm run content`,
  re-bakes the 21 terrain and 9 forest `.nuit.webp` named by `art.json` from their day files, as wild ground (q80, as
  before), and rewrites their provenance `how`. Run inside the bake so a grade change always reaches them.
- **Pools baked into each building's skirt.** `poolOf(footprint)` (`src/engine/lighting/lights.ts`): an ellipse 1.5
  cells across, 0.2 cell past the footprint's front corner. `skirt.ts` grows the skirt pose to hold it; the night skirt
  bakes the patch plus the light over the last level's night ground (ground filtered toward isoLueur, then isoLueur
  added, scaled by the ground's luminance), stored as lit colour at the pool's alpha. The level 12 night ground is
  drawn once per process and sampled by each skirt (drawing it per skirt cost seconds each and was what made the first
  jest run look hung). Every building (trophy) has one,
  decor none, because skirts only exist for the player's buildings.
- **Day apron**: cheap in the same function, so done: 14 % of isoJourLavis over the pool by day, a calm lighter apron.
- **Night edge**: the night vignette is `isoNuitVignette`, a near-black at 40 % instead of the 42 % blue veil colour;
  png now draws the night vignette as the app does.
- **The orange orbs** were the two fireflies of `air:fireflies@-1,-7` and `@-1,-8` over the druid grove, drawn as 8 dp
  isoLueur discs with a 10 dp glow. `FIREFLY_DOT` is now 3 dp with a 4 dp glow (both renderers read it): specks.

Outside the BUILD-PLAN write list, touched because the task needs them (none is a G8L-03 or 04 file):
`src/engine/scene/compose.ts` (drop the `withLights` call), `src/engine/scene/skirt.ts` (pose holds the pool),
`tools/engine/bake-ground-main.ts` (one call), `scripts/provenance.json` (terrain and forest `how`),
`content/village/map/ground-paint.md` (what the night raster is now), and the tests below.
The legacy iso map (`components/village/iso`) reads the same `ambiances.json` world veil token, so its night edge is
now the near-black vignette too (`iso-spec` pin updated).
`components/village/engine/layers/Ambiance.tsx` is left alone: its pool branch now finds no entity (dead, with
`POOL_HEART_OPACITY` and `quietUntil`); removing it reaches `useGrowth`, so it is left to the integrator.

## Renders (`after/` against `before/`, `png --view app --ui scrims`)

- After the rebase the night is graded from the landed paint: the roads are now painted earth paths, textured and
  ragged, not flat grey bands, though still the lightest ground by night.
- Night: the blue veil is gone. The village is a dark moonlit island, wilderness darker, every trophy has a warm pool at
  its front, the relit windows of 05a read against it. Level 1 reads as a camp with five lit trophies.
- Honest faults: the wild is still blue-grey (moonlight, not a veil, but the top third stays an empty dark field, a
  G8L-11 subject); pools are front-corner ellipses, so on big buildings they read as one lamp, not a lit apron; the
  roads are the lightest ground and stay pale grey by night; the unpainted west strip (cheat 1) grades from code fills.
- Day: unchanged except the apron, `check map` day ok at 1, 6, 12.

## check map, night (before -> after, after the rebase)

| level | valueRange | warmAccent | largestFlat | nearBlack | ok |
|---|---|---|---|---|---|
| 1 | 0.077 -> 0.108 | 0 -> 0.003 | 0.272 -> 0.202 | 0.001 -> 0.001 | true |
| 6 | 0.097 -> 0.118 | 0.001 -> 0.004 | 0.400 -> 0.283 | 0.008 -> 0.006 | true |
| 12 | 0.102 -> 0.117 | 0.002 -> 0.006 | 0.398 -> 0.288 | 0.012 -> 0.009 | true |

Day at 1, 6, 12: ok, every row within 0.001 of its reference.

G8-10's `meets` rows (valueRange >= 0.25, warmAccent >= 0.03) are **not met** at any level. Not loosened: 21 pools of
1.5 cells cannot reach 3 % saturated warm of the whole phone frame, and the range needs real blacks, which the dark
wild made a flat field (largestFlat rose to 0.46 at a darker setting, so I chose 0.75). Question for the owner, as
G8-10's brief asks: wider pools, a lit apron along the whole contact edge, or a lower target.

## Suite triage (run one at a time, `timeout` + heavy.sh, after the rebase)

Green: engine-lighting, engine-scene-ambiance, engine-scene-diff, engine-skirt-raster, iso-spec, engine-cli-scene,
engine-scene-properties, engine-png-lights, engine-agree-look, village-engine-layers, village-engine-render-audit,
engine-content-fresh, engine-ground-raster, engine-scene-skirt, village-engine-skirt, engine-agree,
engine-schema-ambiances, engine-png-skirt. tsc green, biome clean, `npm run deadcode` clean, `validate` ok.

Updated to assert the new behaviour (none deleted):
- `engine-scene-ambiance`, `engine-lighting`: night ambiance empty, no code window lights, the pool geometry, fireflies.
- `village-engine-layers`: by night the layer is the clip and the vignette, no Svg.
- `engine-agree-look`: png draws the night vignette (no wash) as the app does.
- `engine-cli-scene`: `inspect ambiance:veil` probes the day, the only light with a veil.
- `engine-scene-properties`: entity counts, each night one veil and its pools lighter. `engine-scene-diff`: day to
  night removes the veil and clouds.
- `engine-png-lights`: firefly geometry 3/4/1; the halo is checked at pixel centres d = 2 and 4 (99 and 35 of 255 by an
  independent numeric integral), since R = 2.5 is no longer a whole pixel.
- `iso-spec`: the world veil token is `isoNuitVignette`.
- `village-engine-render-audit`: measured Svg bitmap totals fall with the pools: 6 night 1.05 -> 1.02, 9 night
  1.5 -> 1.45, 12 night 1.51 -> 1.45 (lowered, never widened).
- `engine-png-layers`: the pool gradient tests went with the pools; png draws only the veil from the ambiance layer.
- `engine-ground-raster`: night tiles are now graded from the painted day, so lossy: checked like the painted day
  tiles (alpha exact, mean error under 4); a changed day source now moves that level's night digest too, and only it.

Red on purpose, frozen fixture hashes left for the integrator (`__tests__/fixtures/engine/png/**`): engine-png
`level-6-night-cut.json`, engine-png-layers `level-6-night-shadow.json` and `level-6-night-cut.json#full`,
engine-png-roads `level-6-night-roads.json`. All four are night scenes: png now draws the night vignette and no longer
paints the pool entities those old fixtures still carry.

## Baselines and references that move (integrator re-captures)

- Every `*-night` ground-raster tile hash, every skirt image (bigger poses, pools, aprons), the terrain and forest
  night files: so every night baseline, and day baselines through the apron.
- `look.json` `map:*:night` rows (table above) and `map:*:day`.
- `profile.json` level 12 night: `ambiance.views 8 -> 0`, `svgs 7 -> 0`, `paths 7 -> 0`, `drawnScreens -> 0`,
  `ground.decodedMb 45.75 -> 47.92` (the skirt images grew to hold the pools).

## Perf debt / not measured

- +2.2 decoded MB at level 12 (skirt textures). No runtime effect, no particles, no additive blend: the pools are
  plain normal-alpha pixels in images already mounted.
- Additive glow on a real phone: not attempted, not measured.
- Bake time: each night tile now draws the day tile and grades it, the skirts share one level 12 night ground, and
  the terrain and forest regrade runs in the bake: `npm run content` takes about 12 min here.

## G8L-06b: the ten suites red after landing (branch `g8l/06b-night-tests`, from `8264cd0ac`)

(a) = the test pinned removed behaviour, rewritten to assert the new one; (b) = a ceiling or count above the new
measure, lowered; (c) = a real break, fixed in code.

- **village-engine-map-frame, village-engine-map-cover (a):** they asserted a night veil host and night pools. Now:
  by night the ambiance clip holds the vignette alone and the scene's ambiance layer is empty; by day the veil is still
  cover-sized.
- **village-engine-pulse (a):** the quiet hid the code pools and the claim glows. The pools are baked into the skirts
  now, so the quiet holds back the claim glow alone; the tests assert that glow (gone from the tap to the pulse's end,
  kept under reduced motion), and that the night scene has no code pool.
- **engine-building-defaults (a):** the default window lights still land in the building content (the legacy map reads
  them), but the composed entity carries none: the night sprites paint their own windows since G8L-05a.
- **village-engine-a11y (b):** 118 -> 83 svg hosts at level 12 night, 27 -> 22 on the level 8 tab at 23:30. That is
  exactly 7 pools and 1 pool of 5 svg hosts each (Svg, Defs, RadialGradient, two Stops). They were
  `pointerEvents="none"` decoration under the hidden root, never a focus stop: nothing a screen reader reads went.
  Image and layer counts are unchanged.
- **engine-scene-budget, engine-cli-budget (a, b):** the night ambiance costs no svg (asserted); the lit-window budget
  rule is kept and tested on a scene that gives every building a light, since none carries one now. pathViews pins
  fell (night 19 -> 18, 44 -> 41, 63 -> 56; the worst rich light is the day, 58). Ceilings in `quality.json` lowered to
  the margin rule over the new measures: pathViews 70 -> 62 for all three (one shared ceiling, so standard's cap
  binds), rich svgCount 18 -> 13, standard and lite svgCount 18 -> 11, svgDrawnScreens and totalSvgBitmapScreens
  1.55 -> 1.49. The cli test's `TODAY` pathViews moves to 62 with them.
- **iso-monde (a), after a hard look:** the legacy iso map is not shipped: no route or tab imports
  `IsoVillage`, `IsoCarteDemo` or `DevIsoLegacy` (the tab and `dev-iso` both mount the engine's `VillageMap`). It reads
  the same `ambiances.json` world veil token, so yes, its night edge colour changed from the blue veil to the near-black
  vignette, and it only draws it when the ground is unpainted. The T23 test now asserts a near-black cool veil fading
  to nothing.
- **engine-cli-png-view (a), after a hard look:** png now draws the night vignette as the app's Ambiance does (it did
  by day only). The vignette is a radial gradient over each canvas, so the app box and the phone box darken their edges
  differently: the same reason the day already had a tolerance of 5. Measured 6, 7, 7 at levels 1, 6, 12 (0.4 alpha
  against the day's 0.18). Both views draw the same baked tiles: no path draws the old night.
- **village-engine-stream (a), after a hard look:** its night reference was drawn with the old night code fills
  (`groundPngInput(1, "night")`), while the bake and the app both use the graded tiles. The reference now draws the day
  vector ground and grades it with `gradeNightGround`, exactly the bake's path; the tolerance is the painted day's 8,
  since night tiles are now lossy, and a pixel transparent in both is not compared (the lossy encoder zeroes the
  colour alpha 0 hides; one such pixel at level 1). engine-stream was green.
- **engine-scene-budget, night ambiance (a):** with no ambiance entity the budget has no ambiance row at all
  (`perKind.ambiance` undefined), now asserted.
- **Ambiance.tsx (integrator review):** the dead pool branch, its `quietUntil` prop and the Svg imports are removed;
  `POOL_HEART_OPACITY` and `AmbianceView.pool` had no reader left and go too.

No fix here changes a rendered pixel: the app's ambiance layer mounted no pool by night already, and the png and
ceiling changes are tests and limits only.
- **Bake order (c), found by the full suite:** `npm run content` wrote the app and dev index image fingerprints before
  `regradeNightArt` rewrote the night terrain and forest files, so the committed fingerprint could describe the previous
  bytes (iso-cache-images and engine-content-fresh red). The regrade now runs first in `bake-ground-main.ts`; the
  fingerprints are back to the base's `c9ee1b7126eb8ae2` / `cf8a3cbc3a0cf984`. No image byte changed.

Full suite (once, `--json`): 782 suites, 778 passed, 3 failed, 1 skipped; 13569 tests, 13563 passed, 4 failed,
before the bake order fix. Rerun alone after it: iso-cache-images and engine-content-fresh green; db-client-smoke is
skipped alone (its full-run red has no assertion message); iso-sol-rendu stays red on its 5 s wall-clock render of the
legacy `IsoCarte` (two tests, timeouts only, no assertion), a file this diff does not reach.
