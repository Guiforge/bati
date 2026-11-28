# G8L-19, a living village: round 1 (inventory, night lights, trophy signs)

Branch `g8l/19-living-village` from `029e2d245`. Stills: `before/` and `after/`, `png --level N --light L --view app
--ui scrims`. Films: `after/film-level-N-L-<building>.png`, `film --from 0 --to 2400 --step 200 --scale 1.5 --crop
building:<id>` (13 frames each).

## 1. Inventory at the base (029e2d245), app wave 0 at standard quality, `--state max`

What moves, per level (from `appWave` and `sceneOf`, read by `scratchpad inv.ts`):

| level | day | night |
| --- | --- | --- |
| 1 | 1 trader (minstrel) walking, 3 birds | 1 trader, nothing else |
| 3 | 3 traders, 2 hens, 3 birds | 3 traders, 2 hens |
| 6 | 5 traders (3 walk), 2 hens, 1 cat, 3 birds | same, birds swapped for 2 fireflies |
| 9, 12 | 7 traders (3 walk), 2 hens, 1 cat, 1 dragon, 3 birds | same, 2 fireflies instead of birds |

Also alive at every level: the cloud shadows (day), door glows at night (a trader standing at a door), the growth
moment. Static figures: `inhabitant` entities (3 at L1, 7 at L6, 12 at L12) never move.

Wired but never drawn:
- `lights[]`: 64 anchors on 17 buildings. Priced by `LIT_WINDOWS_COST` (0 views), drawn by nobody. Worse, most of
  the points were placed on older art: on the current sprites the armory, barn and watchtower window points float in
  the air above the roof, and every stage shared one point set.
- `effects[]` and their presets (sparks, embers, drops, runes, star, fireflies; smoke, flame, shimmer, banner sway):
  `resolveEffects` made candidates, `planWave` returned `effectsOn: []` always, no app or png code drew any of them.
- `anchors[]` (smoke, window, banner, sail, water, magic): read by nothing.
- the windmill's sails: a separate sprite with a pivot per stage, drawn still.

Signs of life per trophy at the base: none moves. What reads as life in a still is baked into the paintings
(lit windows in `*.nuit.webp`, the forge hearth, the campfire flame). The clock also stops after
`lifeAfterTouchMs` (60 s rich, 30 s standard, 15 s lite) and rests until the next touch.

## 2. What round 1 adds

One mechanism, two kinds of hosts, everything on the shared clock:

- `src/engine/effects/motion.ts` (new): the looks (`LIGHT_LOOKS`, `PARTICLE_LOOKS`, rawColors tokens only) and the
  motion as pure worklets of the clock (`lightAlpha`, `particleAt`, one number per call, no allocation). Every
  period divides `cycleMs` (5 s), so a rest pose is a full frame and png, film and the app agree on it. `discsAt` is
  the one function png draws from.
- `resolveEffects` now also turns a building's reached `lights` into one candidate per light kind holding all its
  points, by night only (or `byDay`). `lights` take an `until` gate (schema), so each stage has its own lights.
- `planWave` seats effects with the existing `seatEffects` (it returned `[]` before); `effectsOn` carries `id` and
  `use`. Fire, smoke, water and lights are `always` families, so at standard quality every sign seats (5 families).
  Lite (3 families) keeps water, fire, smoke and drops window lights.
- App: `components/village/engine/kinds/Effects.tsx`, mounted in each building's host before its door glow. A light
  group is one Animated.View whose opacity breathes (window), flickers (fire), pulses (crystal, glyph) or shimmers
  (beam), holding one plain glow View per point. A particle is one Animated.View (opacity, translate, scale).
  Reduced motion: the clock rests (`useClock`), so lights stay lit and every particle holds its rest pose; no
  `withTiming`/`withRepeat` anywhere new.
- png: `lightsAt` adds the same discs (`kind: "effect"`, token, alpha, capsule length for a beam); `drawLight` takes
  them. Film draws them at each `t`.
- Budget: a light group costs its host plus one view per point (`LIGHT_POINT_COST`); zone keys read `use`.

### The lights, re-placed

The 64 old points did not fit today's sprites (armory, barn and watchtower lights floated above the roofs; every
stage shared the mythic stage's points). `lit-points.py` (here) finds the warm bright blobs of each stage's
`*.nuit.webp` and writes them as `lit_<stage>_<i>` points with `from`/`until` gates on that stage's ranks: windows
where the painting lights a window, fires where it is red (campfire and dragon lair are fires throughout). Crystal,
beam and glyph entries are kept as written. Result: 238 light points on 19 buildings (6 per stage at most). Not
re-placed: stages a tier 3 building reaches by base only (fountain legendary and mythic).

### Signs of life per trophy (`signs.json`, written by `signs.py`, one point per stage)

| trophy | day | night |
| --- | --- | --- |
| forge | chimney smoke (5 puffs), sparks off the hearth (5) | same, plus hearth fire flicker and lit windows |
| campfire | sparks (5) rising from the fire, smoke from the cauldron from grand | same, plus the fire's flicker |
| heroes hall | ridge smoke at rough, solid, grand | lit windows breathe (the mythic hall has no smoke: no chimney) |
| farm | chimney smoke (5) | same, lit windows |
| well | water glints (3) | glints, lit windows, the mythic cage crystal pulses |
| fountain | water glints (3) at the spout | same |
| wizard tower | runes (existing) | runes, windows |
| druid grove | nothing new | fireflies (existing), crystals pulse |
| dragon lair | embers (existing) | embers, lava flicker |
| observatory | nothing new | stars twinkle (night only now), windows |
| champion arena | nothing new | the beam shimmers, windows |
| training dummy | nothing new | glyph pulses, fires |
| tent, barn, armory, watchtower, windmill, quarry, archery range, castle wall, high road | nothing new by day | their painted windows and fires glow |

Decor: nothing added.

## 3. Figures before and after (no ceiling, profile.json or baseline edited)

`profile --level 12`, objects layer (the only layer that moves):

| | views | animatedHosts | decodedMb |
| --- | --- | --- | --- |
| day, before | 127 | 14 | 106.59 |
| day, after | 159 (+32) | 46 (+32) | 106.59 (=) |
| night, before | 130 | 17 | 106.59 |
| night, after | 270 (+140) | 76 (+59) | 106.59 (=) |

Day: 32 particle hosts (forge 10, campfire 8, farm 5, well 3, fountain 3 and the existing runes and embers). Night:
the same plus one host per light kind per building (about 27) holding 110 plain glow views. No image is added, so
decodedMb and distinctDecodePairs do not move.

`budget` (standard, the worst level): activeAnimatedHosts 14 -> 72 (ceiling 14), mountedAnimatedHosts 18 -> 76
(ceiling 18), familiesAtOnce 0 -> 5 (ceiling 5, ok). decodedMb 284.10 and distinctDecodePairs 99 are red before and
after, unchanged. The profile's other fails (ground, paintedForest, objects.decodedMb) were red at the base.

To re-base on purpose: `profile.json` objects.views and objects.animatedHosts, and the quality ceilings
activeAnimatedHosts and mountedAnimatedHosts in `content/village/map/quality.json` (all three qualities, they move by
the same hosts at rich; lite seats 3 families, so fewer).

## 4. What moves in baselines

- Every night png of a level that has a lit building (all of them): the glows are new pixels. Every day png with a
  forge, campfire, farm, hall (rough to grand), well or fountain: smoke, sparks and glints. So all look and png
  hashes of map renders move; single-building pngs move only when they carry a plan (they do not, by default).
- Scene JSON: buildings' `traits.effects` carry new candidates (the lights by night, the signs), with `points` on a
  light group; `wave` JSON: `effectsOn` is no longer empty and carries `id` and `use`.
- `agree`: not run (needs the atelier). The lights probe of `missingLights` reads doors and fireflies only; a window
  glow next to a door point could tint that probe.

## 5. Tests

- New: `__tests__/engine-effects-living.test.ts` (lights at night only, grouped, gated per stage; each light kind
  moves and stays lit; the trophies' signs at levels 1, 6, 12; the wave seats them all at standard; a rest pose is
  never empty), `__tests__/village-engine-effects.test.tsx` (light groups mount one host with one glow per point; the
  forge's smoke and sparks move with the clock; reduced motion keeps every effect still and the lights lit).
- Adapted: `engine-effects-resolve` (the forge's signs replace its one spark; helper gets `lights: []`),
  `engine-behaviour-plan` (effectsOn seats scene candidates within the families cap, replaces "is empty"),
  `village-engine-pulse` (Doors carries `effects`).
- Red and not mine: `engine-behaviour-plan` depth tests (walk counts 13695/651, slotFits), unchanged by this diff
  (effects do not reach the trade plan); `engine-scene-budget` fixture cases (decodedMb, red at the base). Not run:
  render audit, agree, png hash suites, cli suites (wave, profile, budget, film), lint of Kotlin and Android.

## 6. Not verified

- No device: the cost of 76 animated hosts on the Fairphone is unmeasured; boxShadow on 110 small views too.
- Light points come from a colour threshold on the night paintings: most sit on a window or a fire, a few on a
  lantern or a lit doorway; not every stage of every building was looked at one by one.
- Smoke is a column of soft discs: it reads as smoke in motion, as pale puffs in a still. A painted puff sheet would
  read better (no paid call made).
- The windmill's sails do not turn yet: a screen-plane rotation of a foreshortened sail looks wrong; needs a skewed
  rotation in the app and a rotated blit in png.

## 7. Proposed round 2

Villagers at work at their building (a smith at the anvil, a farmer in the field: `act` segments with work gestures
already exist), more animals by level (hens at farm and barn, a dog, sheep, birds over the fields from level 3),
the river and stream shimmer (`shimmer.ford` preset, zone host), wind sway on a few trees and the banners, the
windmill sails, a painted smoke puff if a code one is judged too weak, and longer clock life (`lifeAfterTouchMs`)
so the village does not freeze 30 s after a touch.

# Round 2: work, animals, sails, hall, grouping

Films: `round2/film-level-N-L-<building>.png`, `film --from 0 --to 5000 --step 625 --scale 1.5 --crop building:<id>`,
9 frames over one full 5 s cycle (frame 5000 equals frame 0: the loop closes). Stills: `round2/level-N-L.png` (max
state) and `round2/player-level-N-L.png` (`--state player`).

## Added

- **Grouping.** A particle entry is now a field of layer hosts: two for a rising one (smoke, sparks, embers, runes),
  half a loop apart, each a cluster of still discs the host moves, grows and fades as one; one for an in-place one
  (glints, stars, fireflies). Lights were already one host per kind per building (windows, fires, crystals...). No
  per-light or per-particle host remains. `fieldDiscs` lays out a layer, png draws the same layout through
  `discsAt`.
- **Villagers at work.** A trader who does not walk this wave and stands on one of its own places now works there
  (its gesture plays) instead of idling: at level 12, 7 traders out of 7 work or walk in wave 0, against 3 before.
- **Animals by level.** `hen_barn` (two hens at the barn once it is solid, so from level 4 or so) and `cat_hall` (a
  cat at the hall from level 1). Level 1 now has a cat, level 6 two more hens.
- **Windmill sails turn.** The four painted sail sprites per stage existed and were never wired: `sails` entries
  (rough to legendary, pivots read off the cap) and a quarter turn per 2.5 s, one animated host; png turns them by
  the same angle, and a rest pose stands as painted. The mythic mill has horns, no sails.
- **The mythic hall.** Sparks and thin smoke from the brazier painted on its ship roof, and its great doors breathe
  (a `byDay` fire light), day and night.
- **Clock life.** `lifeAfterTouchMs`: lite 15 s to 45 s, standard 30 s to 90 s, rich 60 s to 180 s.

## Not done, and why

- Banners on the hall and the arena: they are painted into the bodies, no separate sprite to move. Needs paint.
- Chimney smoke on scenery cottages: decor pieces carry no points or effects; it needs `effects` on decor and its
  points. Not started.
- River and stream shimmer: the stream has no entity to own an effect (it is ground paint); needs a water owner.
  Not started.
- Smoke and sparks in one shared field per building: their motions differ (a spark climbs fast and dies, smoke
  climbs slowly and grows), one host cannot carry both; they stay two fields.

## Figures, level 12 (`profile`, objects layer; decodedMb 106.59 in every row)

| | day views | day animated hosts | night views | night animated hosts |
| --- | --- | --- | --- | --- |
| base 029e2d245 | 127 | 14 | 130 | 17 |
| after round 1 | 159 | 46 | 270 | 76 |
| after grouping alone (derived, not measured) | 194 | 30 | 305 | 60 |
| final (grouping, hall fields, work, animals) | 208 | 38 | 321 | 68 |

Grouping takes the particle hosts at level 12 by day from 32 (one per particle) to 16 (two per field), and their
views from 32 to 62 (the discs are now plain children: a View is cheap, an animated host is not). Lights by night:
25 hosts holding 82 glows, one per kind per building, unchanged by grouping (they were already grouped). The
"grouping alone" row is the final row minus round 2's own hosts (hall fields 4, cat 1, barn hens 2, working
traders 1 more active by day; at night the same less the fields the night does not seat).

`budget` (standard, worst level): activeAnimatedHosts 68 (ceiling 14), mountedAnimatedHosts 68 (ceiling 18),
familiesAtOnce 5/5, decodedMb 284.10 -> 285.97 (the windmill sails' images, ceiling 251.36, red at the base),
distinctDecodePairs 99 (62, red at the base, unchanged). Not re-based: `profile.json` objects views and
animatedHosts, the quality ceilings above, the render audit's "at most 68" ratchet (village-engine-render-audit).

## Tests, checked against the base 029e2d245 (a detached worktree, same suites)

- Red at the base and still red, not mine: plan depth (3 tests), scene budget (103: decodedMb and the fixture
  levels), render audit Svg bitmap totals (6).
- Mine: the render audit's ratchet "mounted animated hosts stay at most 68" (69 at level 12 night, wave live). Left
  red on purpose, to be re-based.
- Timeouts (5 s hooks) in the render audit, air and actors suites under machine load: the map mounts more views now;
  the air suite passes alone, the audit's live-wave cases did not finish their hook in this run. Not assertions.
- `agree`: the atelier times out (120 s) here and at the base alike; not run to the end.
- Green: engine-effects-living (work, animals, sails, hall), engine-effects-resolve, village-engine-effects,
  reduced-motion, engine-effects-seats.

# Round 3: the animation judge's A1 to A12 (`rounds/g8l-19-anim/verdict-anim.md`)

Films `round3/film-level-N-L-<building>.png` (9 frames over one 5 s cycle; campfire, hall and well at 1, forge and
windmill at 6, forge, hall and well at 12), stills `round3/level-N-L.png` and `round3/player-level-N-L.png`.

| issue | status | what |
| --- | --- | --- |
| A1 grey mannequin | partly | the walk-back sheets were unpainted blockouts: every role now walks away on its painted face sheet. The champion's, the watcher's and the sage's face sheets themselves are flat unpainted figures marked production: they need paint (not spent) |
| A2 villager over the hall roof | no | the plan's depth tests are red at the base (029e2d245) for this: a walker ranked after a static it is behind. Not mine to fix in this track |
| A3 flat sails | yes (code) | the sails turn inside an iso ellipse (squashed to 0.62 across, `SAIL_SQUASH`), the canvas recoloured from flat red to a worn umber by `sails-brown.py`. No paint spent |
| A4 lights over sails | yes | the sails are drawn last in the app and in png |
| A5 sprite swap in place | yes | same cause as A1: one painted sprite walking both ways |
| A6 disc under the feet | yes | the door glow is a lantern at hand height beside the trader (`DOOR_GLOW.at`), 4 dp |
| A7 painted smoke on the forge | no | an OpenCV inpaint by code smeared the facade (tried, not kept: `unsmoke.py`); needs a paint edit |
| A8 trophies dark at night | yes | ground pools of firelight (new light kind `pool`, flat, flickering with the fire) before the forge hearth at every stage, the campfire and the mythic hall's doors; bigger sparks and embers (3 dp) |
| A9 smoke over the open shelter | yes | the rough hall has no smoke |
| A10 cyan dots, long ray | yes | crystals and the beam are warm, short (12 dp) and glint rarely |
| A11 one sine rhythm | yes | every light has its own periods (0.8 to 1.25 of the base) and phase, two or three incommensurate waves |
| A12 too small at phone size | partly | thicker smoke (10 dp puffs, 4 per layer), bigger sparks, pools, the campfire burns by day too; still modest in a full-map still |

Points 2 to 6:
- Villagers (point 3): painted roles from level 1. The farmer now draws water at the well and the herbalist keeps the
  tent, so level 1 has three painted villagers (minstrel, farmer, herbalist) at the fire and the tent; with the
  round 2 rule, those who do not walk work at their place.
- Water (point 4): not done. The stream is ground paint with no entity to own an effect.
- Point 6 (cottages, wind): not done.
- Spend: 0 $. The paid fixes left are A1 (three villager sprites), A7 (the forge facade), maybe the sails.

Level 12 (`profile`, objects layer): day 216 views, 39 animated hosts; night 334 views, 71 animated hosts
(round 2: 208/38, 321/68). decodedMb 106.59 (layer), budget 285.97 (unchanged since round 2). budget standard:
activeAnimatedHosts 71 and mountedAnimatedHosts 71 (ceilings 14, 18). Pinned fixtures updated on purpose:
`engine-png-lights` and `engine-agree-lights` door positions and lists (the farmer and herbalist moved home, the
lantern offset), `engine-lighting` DOOR_GLOW.
