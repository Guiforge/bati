# G8L-19b, a living village: second maker

Branch `g8l/19b-living-village` from `b061ca46c` (G8L-19 round 3). Films and stills in `after/`, made by `shoot.sh`
(`film --from 0 --to 5000 --step 625 --scale 1.5 --crop <entity>`, 9 frames over one 5 s cycle; stills `png --level N
--light L --view app --ui scrims`, max and `--state player`). River films crop the wizard tower (6, 12) and the well
(1) at scale 2. The step of 625 ms is half the flow loop, so the streaks alternate between two poses in the films.

## By point

1. **A2, a villager over the hall's roof: fixed, by a veil, not by the sort.** The sort was right: the champion walking
   cells (6,2) to (3,2) is ranked before the hall and drawn under it. The hull hides only his feet and his body shows
   above the roofline, so he reads as walking on the roof. `composeScene` now marks, from the building masks, every cell
   whose feet point a building it lies behind paints over one cell row (24 dp) or more above that building's back edge
   (`veilOf` in `placements.ts`; lower, a fence or a well rim, a figure reads as standing behind it). `planWave` turns
   it into per-actor spans (`WaveActor.veils`); the app (`PlanActor` opacity) and png (`actorsAt`, `faded`) hide the
   figure there with a 160 ms fade, one worklet `veilAlpha`. Every building, every level. At level 12 it hides the
   champion behind the hall, the herbalist behind the quarry (covered anyway) and the hall's cat behind the forge
   (levels 6 and 12: that cat is now never seen; its spot should move). Test `engine-veil` (red before: no veil, the
   champion drawn at 4375 ms).
   Depth tests red before me (`engine-behaviour-plan`, "planWave, depth", all three) are still red: not the hall, but a
   walker sampled at the exact instant it crosses from cell (1,2) onto the bridge at (2,2) (seeds 113 and 573), plus the
   pinned walk counts. Those tests compose without masks, so the veil is not in them.
2. **Water: the stream and the high road's falls.** `Flow.tsx`: two hosts for the whole stream, each a layer of 41 still
   foam streaks along its centre line (`buildStream().spine`), slid 16 dp downstream along the mean direction and faded
   as one, half a 1.25 s loop apart (`flowAt`); transform and opacity only. A test holds every streak inside the band at
   both ends of its slide. Day `isoEcumeVive`, night `isoEcumeNuit`, under the bridges, graded by the night veil. png
   draws the same (`drawFlow`). The mythic high road's two painted falls carry a new `falls` field (foam sliding down),
   its pool glints. Not done: the painted river outside the island (world painting, top right) does not flow.
3. **Villagers.** Nine trades wear the painted sprites (porter, apprentice, mason, miller, gleaner, acolyte, guard,
   pilgrim, squire), each homed at a building: traders by level 3, 5, 7, 8, 10, 12, 13, 14, 16, then 16. Walkers per
   wave: standard 3 to 6, rich 4 to 8, lite 2 to 3, `maxMovers` 4 to 8 (level 12 day wave 0: 4 walk, the planner finds
   4 routes). A tapped one speaks its sprite's role lines; `generateCast` keeps them out of the app's villager registry
   (no portraits). **A1**: the champion's, watcher's and sage's face sheets repainted by Klein after the painted smith
   (`villagers.py`), tap masks rewritten from the new alpha; the night grade is the app's brightness filter, as for all.
4. **A7**: the mythic forge's painted smoke wisp removed by Klein inside a feathered mask, day and night (`forge.py`).
5. **Scenery: half.** Thin `smoke.small` on a few district houses (2 discs of 7 dp, the forge has 4 of 13; one house at
   level 1, one more every four levels), seated like a building's. **Sway not done**: trees live in the painted-forest
   layer, which has no clock, and png has no pivoted blit.
6. **A12, partly.** Stills at 1, 6, 12 read at app size: night lights and fires read; smoke, streaks and walkers are
   small in a still. Trophy smoke 10 to 13 dp, sparks and embers 3 to 4 dp.

## Level 12 (`profile`, objects layer; decodedMb 106.59 unchanged)

| | day views | day hosts | night views | night hosts |
| --- | --- | --- | --- | --- |
| before (`b061ca46c`, G8L-19 report) | 216 | 39 | 334 | 71 |
| after | 282 | 61 | 402 | 95 |

Plus the flow, outside the objects layer and not counted by profile: 2 animated hosts, 82 views, every level.
`budget` standard: activeAnimatedHosts 71 to 93, mountedAnimatedHosts 71 to 95 (ceilings 14, 18, red before);
decodedMb 285.97 and distinctDecodePairs 99 unchanged (red before).

Moved, none re-based: `profile.json` objects views and animated hosts; the quality animated-host ceilings; the render
audit's "at most 68" ratchet; every map png and look hash; the mythic forge and three villager images; plan walk counts.
Content moved on purpose: `walkersPerWave` (`quality.json`), `maxMovers` (`trade.json`), presets `smoke.chimney`,
`sparks`, `embers`, new `falls`; test pin `engine-behaviour-trade` rich movers 4 to 8 (measured).

## Spend

0.12 $ Klein, probe `g8l_19b`: villagers 9 images 0.072 $, forge 6 images 0.048 $, billed as expected, no stop.

## Tests

- New: `engine-veil` (2), `engine-living-19b` (7). Green: engine-effects-living, village-engine-effects,
  engine-effects-resolve, reduced-motion, village-engine-actors.
- Red from this diff, not fixed: `engine-behaviour-trade` "a leg ends ... at the cheapest fit" (apprentice and porter
  legs at cost 12 to 14 where 6 to 8 fit, 4 of the seeds: more movers compete for cells), `engine-behaviour-plan` party
  tests (16 traders do not all fit on the square cells).
- Red, not read as mine (not checked at the base): tradesShown pin ("farmer" with the farm), content-fresh order count
  176/175, layout zoom block, scene types pin `budget.ts:Seat`. Red at the base: the three plan depth tests.
- Not run: render audit, png and look hash suites, cli suites, `agree` (atelier timeout on this base, not tried), Kotlin
  and Android lint. No device: about 95 animated hosts at night on the phone is unmeasured.
