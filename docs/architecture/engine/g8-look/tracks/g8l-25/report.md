# G8L-25, people at work

Branch `g8l/25-people-at-work` from `7e01064f1` (G8L-19c). Sheets and stills in `after/`, made by `shoot.sh`
(films: 26 frames at 200 ms over one 5 s cycle, `film --scale 1.5 --crop building:<id>`, kept as webp; the river
crops the world tile `terrain:terrain_12@2,1` at 0.4; stills `png --view app --ui scrims`, max and `--state player`).
The pilot is in `pilot/`. Spend: **0 $**. No paid call was needed: every part is cut from the shipped paintings.

## Technique: painted cut-outs

The image model was not asked for frames. One shipped villager painting (768 px) is cut by drawn masks
(`rigs.py`) into a still body and one moving part, as in paper theatre or Spine:

- the moving part is saved as a square centred on its joint. A turn about the image centre is then a turn about the
  joint, in the app (`rotate` on an `Animated.View`, default origin) and in png (`drawTurned` about the box centre);
- the joint is chosen so no hole opens. The smith's hammer turns about his grip and is drawn *under* the body, which
  keeps the painted fist. The handle always runs through the fingers. The handle under the fingers is painted back
  by tiling the bare handle above them;
- night parts are the day parts times 0.5, the figures' `NIGHT_FIGURE_BRIGHTNESS`, baked. png and the app draw the
  same pixels with no filter.

A new effect kind `rig` (`presets.json`: `parts[{art, at, px, motion}]`, `burst`, `flip`, `night`) is seated like any
building effect and drawn in its building's host (`place.py` writes the presets and the points). The motion is pure
worklets of the shared clock (`motion.ts`: `rigTurn`, `rigAlpha`, `rigBurst`). Rotation and opacity only, no React
render per frame, no per-frame JS. Every frame is the same paint, so nothing hops. Each rig's phase falls inside its
motion's still hold, so at a rest pose (reduced motion, the clock's rest) every rig stands as painted. png and film
draw the same parts and burst (`rigDiscs`, `drawPart`, mirrored when the rig faces left).

- **strike** (1250 ms): a 250 ms hold, a small wind-up, a fall of 148 degrees in 160 ms, a small rebound, then a slow
  lift. At the impact a burst host (a warm flash and 5 sparks) grows and fades over 225 ms.
- **cut** (2500 ms): the blade raised slowly out and up, cut down fast into the post, held, lowered.
- **shift** (5000 ms): a staff leant 9 degrees, held, and back.
- **visit** (20 s): a figure at a window fades in over 2 s, stays, fades out. Night only, rare.
- **Breath**: standing traders breathe, a 1.2 % scale about the feet once a cycle, on the host they already had.
  This costs no host. png scales their box the same way.

Pilot verdict (`pilot/`, forge level 6, 100 ms over two cycles, x4 and at phone size): it reads as a man forging. The
hammer head is the darkest mass of the figure, and its arc and the spark at the anvil read even at phone size.
Zoomed in, the fist is empty-looking for a few px where the handle was. Under 1 dp, not visible at phone size.

## Who works where

| trophy | worker | motion | levels (stage) |
| --- | --- | --- | --- |
| forge | the smith, beside each stage's anvil, mirrored to face it | strike + spark burst | every stage, from level 3 |
| training dummy | a soldier (the champion painting) | cut at the post | every stage, from level 1 |
| heroes hall | an elder (the sage painting), by the door | shift of his staff | every stage, from level 1 |
| hall grand and mythic, forge legendary and mythic | a figure passing a lit window | visit | night, from level 6 |
| every standing trader | | breath | all levels |

Level 1 has 2 workers (the dummy and the hall) plus the breathing crowd. The first cut starts within 0.5 s to 1 s of
the clock. Each level adds what its buildings bring: the forge from level 3, the windows from level 6.

The sword and the staff are thin. The soldier's cut and the elder's lean read far less than the smith's hammer: at
phone size, they are a line that moves. The smith is the one that sells the idea.

Not done, and why: no ladle, crank, bow, sack or drum. No shipped painting holds those tools, and painting them is a
paid call I did not need to prove the technique. The next workers would be a cook at the campfire, a crank at the
well, an archer, the miller and a drummer, each from a one-image Klein edit of an existing villager with the tool. The
minstrel's raised hand was cut, but he duplicated the trader minstrel at the fire, so I dropped it. The watcher's
spyglass and the farmer's fork cross the body: they need a painted fill.

## The judge's list (verdict-anim-3)

| item | status | what |
| --- | --- | --- |
| smoke that pops, 8 unlinked shapes (A3) | **fixed, and mostly a tool bug** | png's `faded`/`dimmed`/`silhouette` copied pixels with `Buffer.slice()`, a view: each fade wrote into the shared painting, so after a film's first frame the smoke vanished. The app was never affected. Copies now. The second frame of a film is byte-identical to the same `t` rendered alone. Smoke is now one continuous column in every frame (`after/film-level-6-day-forge.webp`) |
| level 1 campfire, no flame at night (A1) | yes | firelight (fire, pool, blaze) is now drawn under the painted flames it comes from; it covered the flame. The rough campfire burns the full-size brazier flame |
| cream blob before the hall's stairs (A4) | not found | not identified in my films at levels 6 and 12; not changed |
| bird shadows lighter than the ground, at night (A5) | half | a flier stays home outside its light: no birds by night. The day shadow is unchanged (isoInk at 0.2, darker than the ground in the day films) |
| windmill (A6) | half | the mythic mill's blue horn flames are taken back into its night painting (`nights.py`). Every stage's night sails are darkened and cooled once more (0.72, 0.72, 0.82): darker than the tower now. The mythic mill still has horns and no sails: a design choice of its painting |
| the cat changes pose every frame | yes | both cats sit (every pose's frames are the sitting frame); an 8 fps 3-frame swap was a hop |
| arena, fountain, great tree dark at night | yes | a torch on a post with a ground pool at each, every stage |
| the hall's single torch | partly | a torch by the stairs at solid and grand; mythic already had two sconces and the door blaze |
| neon spiral on the level 12 forge chimney | no | painted in the day sprite, which this brief keeps untouched |
| white plot outlines at level 1 | no | painted in the ground paint (`plots-l01.webp`), which this brief keeps untouched |
| no smoke on the level 12 forge's side chimneys | no | the existing mythic chimney smoke now shows (the png bug above); no new chimney point |
| river dashes, hard rectangle, bank step (point 6) | no | not reached |
| banners at the hall | no | not reached (painted into the bodies, no part to move) |

## Hosts and views (`profile`, objects layer, decodedMb 106.59 unchanged)

| | day views | day hosts | night views | night hosts |
| --- | --- | --- | --- | --- |
| level 12, G8L-19c | 270 | 63 | 394 | 97 |
| level 12, G8L-25 | 289 | 70 | 421 | 109 |
| level 1, G8L-25 | 62 | 20 | 83 | 25 |

Level 12 by day: +7 hosts. Smith 2 (hammer, burst), soldier 1, elder 1, and 3 torch flames. Night: +12 hosts, the
same 7 plus 2 window figures and 3 ground pools. The views add each part (one image), the burst's 6 discs, the
poles and the pool glows. A rig's cost is read from its candidate (`hosts`, `count`, `images` via `rigCost`), so
`budget` counts it exactly. Breathing traders cost nothing new. New images: 14 small webp (6 parts and a window
figure, day and night, at most 318 px square).

## Moved, none re-based

`profile.json` objects views and animatedHosts (above), the quality host ceilings (red before), every map png and
look hash (rigs, torches, the campfire flame, the windmill nights, and the png smoke fix on any frame after the
first), the cat poses, `EFFECT_COSTS` (+`rig`, the registry test updated on purpose), the life plan (no birds by
night), the order of a building's effect candidates (warm lights first).

## Tests

- New: `engine-rigs-25` (6: who works where at levels 1, 6, 12; window figures by night only; rest pose as painted;
  the hammer's fall is faster than its lift and its burst starts at the impact; png draws the parts in order, mirrored;
  breath bounds). `village-engine-rigs` (2: the level 6 smith's hammer host moves with the clock; under reduced
  motion the level 1 soldier's sword stays at 0 degrees). Both green.
- Green: engine-effects-registry (updated), engine-living-19c, engine-effects-living, village-engine-effects,
  engine-effects-resolve, reduced-motion.
- Moved on purpose: `engine-png-wave-app` reads the actor host's scale now (a standing trader's breath), both box
  tests green; `engine-effects-registry` (+`rig`).
- The wider run (behaviour, living, veil, lighting, png, scene budget, render audit, actors, air, pulse, cli film,
  wave, profile, budget) ran under machine load beside the films and hit the 900 s cap. It was **not checked against
  the base**. Red there, read as not mine: the budget suites (decodedMb, fixture levels, path views), the render audit
  (its View totals are off by about 200 views at level 1 day, far more than any rig), the png and road sha256 pins,
  plan depth, band, feet and replan, the `tradesShown` farmer pin, and `engine-png-lights` (it still expects firefly
  dots, which G8L-19c removed). Hook timeouts (5 s) in `village-engine-air` and the render audit under load.
  Checked against the base (`7e01064f1`, a detached worktree, since removed): the render audit and the scene budget
  fail the same 206 tests at the base and here, by name. `engine-behaviour-feet` (two bird tests) and `planLife
  horizon` (cat_hall's rare act) are red at the base too. Not compared: the profile command's reference (the
  counters above moved on purpose).

## Not verified

- No device: 70 and 109 animated hosts at level 12 are unmeasured on a phone. The rig hosts only rotate one image
  each.
- `agree` (app against png) was not run. The app's `Rig` and png's `rigDiscs` were checked by reading and by the two
  tests, not by pixels.
- Placements were read on films at levels 1, 6 and 12 only. The forge's rough and solid smiths, the dummy's solid and
  legendary soldiers and the hall's solid and grand elders sit on points read off the paintings, never seen in a
  render.
- Window figures: seen in the code path and the tests, not looked at in a zoomed night film.
- The champion's body has a smeared patch on his forearm where the hilt was cut (under 1 dp).
