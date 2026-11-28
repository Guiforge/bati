# G8L-19c, a living village: third maker

Branch `g8l/19c-living-village` from `f54614e17` (G8L-19b). Mid-task the brief changed to the owner's
`WOW-CHECKLIST.md` (rules 2, 4, 5 and 6 above all): nothing slides, nothing hops, no vector in the scene, a little
motion everywhere rather than a lot. Films and stills in `after/`, made by `shoot.sh` (9 frames over one 5 s cycle;
the big river films crop the world tile `terrain:terrain_12@2,1` at scale 0.4). Sheets in `sheets/`.

## By point

1. **The two red test groups.** Neither was the planner. *Cheapest leg*: the test read a leg's clock from the first
   walk leaving its start cell, so a mover that came back to its start (forge, armory, forge) was judged on its first
   leg's clock and its last leg looked too dear; and it ignored the seats the planner gives roles with no start, which
   with G8L-19b's sixteen trades cover cells it thought free. Both fixed in the test (`targetProblems`). *Party*: the
   square holds 10 walkable cells and a level 9+ village shows 16 trades (measured: 12 of 16 off the square at level
   12); the planner already keeps a trader who finds no free square cell at its post, the tests now say so (`squareFull`).
2. **Painted smoke and fire.** Klein painted one sheet of eight smoke puffs and one of eight flame tongues on black
   (`fx.py`), keyed by luminance, cut by the gaps in the alpha; the smoke graded into wood, forge (charcoal) and night
   (pale, lit warm from below) sheets. A smoke field is still one host a layer, its puffs now painted cells (a clip and
   the sheet behind it); a flame is one host sliding its sheet cell to cell at 11 fps behind a still clip. png draws the
   same cells (`drawCell`). The mythic forge's spiral tower burns a painted flame, smokes and throws a great fire's
   light (`blaze`, no core) over the hall.
3. **Walkers.** The two-pose step was built, then dropped by the checklist. Pilot of a painted 8-frame walk for the
   farmer (`walk.py`, `sheets/walk-pilot-a1.png`): **not convincing**. The best candidate keeps the woman, but the eight
   frames are not a cycle (no passing pose, three frames with the same stride): it would read as jitter at 25 dp. So
   `walkersPerWave` is 0 at every quality: traders stand at their posts, still (the code work tilt is off too). Animals
   keep their spot. Birds are only their shadows (the painting filled with `isoInk` at 0.2) crossing the ground from
   past one side of the island to past the other; with the existing cloud shadows that is the motion of the ground.
   Contact shadows are soft discs capped at 11 dp a figure. The fire's crowd mixes trades (no two of one trade side by
   side). Walkers keep to roads when they return (grass costs 12 instead of 3).
4. **Defects.** Bird in the smoke: gone (no perch, no flier sprite). Sails: sheared into the iso wall plane (skewY
   26.6 degrees after the squash), nights regraded from the mill's own night and darker, the png turn box-filtered
   (the dotted edge was png's nearest-pixel turn). Standing stones: nights regraded to dim cold stone (`menhirs.py`).
   The yellow pool left of the level 1 hall is baked in the ground, so it got a source: a torch on a post. Water: a
   slate veil over the stream's band and over the world river's two reaches, foam streaks faint; the ground raster is
   untouched. Level 6 forge: smoke and sparks seat at night (checked in the wave), a flame in its hearth and a lantern.
   The hall: two torches by its doors and the forge's blaze make it one of the brightest at night.
   Not fixed: the mythic high road's neon falls are painted in its day sprite (a veil over them read as a hard bar,
   removed); warm reflections near fires.
5. **Every trophy lives**, one or two signs each (`trophies.py`): level 1 hall (torch on its post, torch in the yard),
   campfire (painted flame), tent (fire in its ring), well and dummy (torch on a post); forge grand (hearth flame,
   lantern), forge mythic (tower flame, smoke, sparks, blaze), hall mythic (two sconces, door blaze), campfire grand
   and mythic (flames). Not done: the other trophies keep their earlier signs only (windows at night, runes, stars,
   sails); no worker at work, since standing still is the rule until painted work poses exist.
6. **Wind and river.** The world river flows: its two reaches (`water.json` `river`) carry the stream's two flow
   layers. Not done: banners, tree and crop sway (the painted-forest layer has no clock; left for a painted sway).

## Removed (rules 2, 4, 5)
Walkers (all), animal walks, the work tilt of standing traders, fireflies (code dots), water glints (`drops`) on the
well, fountain and high road pool, the campfire's and the hall's sparks, the grove's firefly dots, the bird sprite,
the hard contact ellipses, a code idle sway tried on the crowd.

## Level 12 (`profile`, objects layer; decodedMb 106.59 unchanged, the sheets are not counted there)

| | day views | day hosts | night views | night hosts |
| --- | --- | --- | --- | --- |
| G8L-19b | 282 | 61 | 402 | 95 |
| G8L-19c | 270 | 63 | 394 | 97 |

Standing traders and animals still mount one animated host each (16 + 7 at level 12): the plan has no still actor
yet. Drawing a standing actor as a plain View is the next saving (about 23 hosts). Outside the objects layer: 2 stream
flow hosts, 4 river flow hosts. New images: five 512 x 256 sheets (0.5 MB each decoded).

## Spend
0.072 $ Klein, probe `g8l_19c`: effect sheets 6 images 0.048 $, walk pilot 3 images 0.024 $. No stop.

## Moved, none re-based
`walkersPerWave` 3/6/8 to 0, `roads.json` grass 3 to 12, presets (smoke sizes 12/12/20/22, new `smoke.forge`,
`torch`, `torch.post`, `brazier`, `brazier.small`, `light.blaze`, the `fx.*` sheets), `isoShadowVeil` 0.28 to 0.22,
new water tokens, every map png and look hash, plan walk counts, profile views and hosts above, the quality host
ceilings (unchanged, red before). Test pins moved on purpose: gestures (a walk leans), contact shadow cap, trade cap
on a walking copy, party when full, png bird shadow, veil on any walker, resolve forge sparks and smoke, 19/19b signs.

## Tests
New: `engine-living-19c` (6). Green: trade, gestures, placements, kinds, air, png-wave, veil, effects-living,
effects-resolve, living-19b, village-engine-effects. Red at the base, not mine: plan depth (1 of the 3), the
`tradesShown` farmer pin. Red, not read against the base: `village-engine-actors` (walkBack equals walk since A1, an
opacity key since the veil, two timeouts under load). Not run: render audit, png and look hash suites, cli suites,
`agree`, budget suite, Kotlin and Android lint. No device.
