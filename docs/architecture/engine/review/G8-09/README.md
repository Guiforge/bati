# G8-09: no wave actor in mid-air

## The floating figure

At level 12, day 3, wave 0, t 7500 the figure on the quarry's hoisted stone is `inhabitant:herbalist@-1,-4` (asleep pose), not a wave trader: it stood on a road cell whose front painting (the hoisted stone) starts exactly at its feet. Fixed at the source, `src/engine/behaviour/placements.ts`: a cell is refused when a painting drawn in front is opaque on or just under the feet. Captures after the fix: `png-level-12-day-t7500.png`, `png-level-12-night-t7500.png` (the stone is empty).

## Round 2 (audit findings)

- **Hen on the well crane's hook.** The same rule did not reach ground animals. `[1,9]` (and `[-3,9]`, `[-3,10]`, which also rest on the farm's painting) are out of the farm place; the farm place is now `[1,10]`, `[-3,11]`. New feet test: no hen or mouse of planWave stands on or at the top edge of a painting drawn in front of it (levels 3-12, days 1-20, waves 0-3).
- **Birds fly.** A perch animal now has landing cells (`LifeInput.lands`): its visit walk goes in the air from its perch to another free perch, whatever the distance the visit time allows (bird speed 1.5 to 3 cells/s so that two perches across the island fit in 12 s), the point of each end carrying its own roof-point offset. A bird leaves one perch free. New test: every bird walk runs perch to perch in the air layer.
- **Perch = roof point only.** A perched bird stands on the roof point of a `perch: true` building (farm, forge) at its drawn stage; a building without `perch` never offers one.
- The wall cat still does not walk (shortcut noted in `plan.ts`).

## Round 3 (supervisor answers)

- **Roof points for the higher stages.** `layout.json` `roofPoints` gains `farm_legendary` [376, 686], `farm_mythic` [350, 610], `forge_legendary` [370, 616], `forge_mythic` [522, 434]: a point on each ridge's top edge, read off the day paintings at 3x with a 20 px grid (the solid and grand points were checked the same way). Birds are back at levels 9 to 12. `contact-level-12-day1-bird-farm-to-forge.png` (level 12, day 1, wave 0, t 1000 / 5500 / 9000 / 11000, 2x): the bird sits on the farm's roof beside the chimney, flies over the river, lands on the forge's ridge, flies back. Level 12 day 3 wave 0 has no bird by presence (0.55 per wave), not by rule: birds are in 14 of the 20 day waves sampled at levels 6, 9 and 12 (days 1-10, waves 0-1).
- **Wall top stays a constant in `plan.ts` (`WALL_TOP`).** No content field holds a wall piece's top: the rampart pieces (`square.json`) carry an anchor only, and the schemas that would take a new field (`tools/engine/schema/square.ts`, `life.ts`) are outside this task's writes. Marked `shortcut:` in the code; see `questions/G8-09.md` point 6.
- **Feet test classes** read only `home` (audit 1): `perches` is a perch animal, a `place:` home is an air animal (the fireflies' forest edge), a `building:` home with no cell of its own is a wall animal (the cat), one that is not a walk target is the lair (the dragon), any other building's cells are ground (hens, mice). The light is no longer read.
- Baselines: level 9 and 12 by day moved (0.0075 % at level 12): the bird on the roofs. Diff images before the update in `diff-round3/`.
- `profile.json` updated (`profile --update`, supervisor answer 3): 12/day ambiance views 4 to 1 and animated hosts 13 to 11 (the profile's wave has fewer birds: two perches at level 12, one kept free), objects decoded MB 90.53 to 90.45 (hens re-placed); the step timings are this machine's noise.

## Where the animals stand (level 12, day 3, wave 0, t 7500, png 858 x 1905)

`crop3x-*.png`, 3x, from png:
- `crop3x-hen-a.png`: `animal:hen@-3,11` on open grass.
- `crop3x-hen-b.png`: `animal:hen@1,10` on the ground beside the well, clear of the crane's hook.
- `crop3x-cat.png`: `animal:cat@4,16` on the rampart's wall top.

From the atelier: it opens on day 1 only (`app/dev-iso.tsx` sets `day: 1`, outside this task's writes), so the instant above cannot be drawn there. At level 12, day 1, wave 0, t 0 (`agree`: 0 px), `crop3x-cat-png-day1.png` / `crop3x-cat-atelier.png` show `animal:cat@10,16` on its wall in both; `crop3x-hen-b-png-day1.png` / `crop3x-hen-b-atelier.png` (retaken at HEAD, 3x of the same region, taken from the png and from the atelier's `render --map` at the same instant) show `animal:hen@1,10` drawn in both renderers, on the grass left of the well's crane, beside the bridge. The inhabitant that once stood in front of it now stands west of the farm. `hen@-3,11` is not planned at level 12 on day 1, so it has no atelier crop.

## Motion

`contact-level-12-day3-farm-well-wall-quarry.png`: t = 0, 2.5, 5, 7.5, 10, 12.5 s, farm, well, wall (top row) and quarry (bottom row) at 2x. Nothing floats at any instant: the hens and cat keep their place on this day and wave (their pose changes only), the quarry's stone is empty. Walking is covered by the feet test (every 250 ms of every segment, levels 1-12, days 1-20, waves 0-3).

## Why the baselines moved (`engine diff`)

Every view moved 0 to 0.35 % of the pixels: hens re-placed on the ground (farm place), the cat raised onto its wall top, and the birds moved from ground-level footprint corners onto roof points (round 3 put them back at levels 9 to 12). The diff images in `diff/` were taken against the previous commit's baselines before `diff --update`.

## Round 4 (audit of 2026-11-21, SHOULD findings)

- The feet test's night ground sweep now covers days 1-20 (it sampled five days), the wall cat is swept at levels 1-12 and days 1-20 (it was 6-12 and 1-8), and the air and lair rule checks every instant of every segment, walks included (it read `act` instants only). All green with no change to the behaviour: the fireflies' and the dragon's walks already stay within reach of home.
- `WALL_TOP` stays a constant in `plan.ts`, marked `shortcut:`: the field that would hold it (`life.ts` or `square.ts` schema) is still outside this task's writes.
- The hen sprite reads as a small grey chevron at play scale (audit's look note). The sprite is not this task's; nothing here made it worse.

## Look, at HEAD (level 12, day 3, wave 0, t 7500)

Looked at `png-level-12-day-t7500.png` and `png-level-12-night-t7500.png` with the style bible's §13 rows:

- Row 13 (characters small and dark on a light path): the quarry's hoisted stone is empty by day and by night; no figure stands on a painting. The cat reads on the rampart top by the arena.
- Rows 1, 4, 5, 12 (frame, near-black, warm accent, night range): unchanged from the G7-23 baseline, which already failed them; this task moves 0.0 to 0.35 % of the pixels and makes none worse.
- Night: the stone is empty too, the fireflies glow over the forest edge (top right), and no ground actor stands off the island or in the river.

## Round 5 (second audit of this session)

- **No bird dropped by rule.** The count of a `perches` animal was capped at the free perches minus one, which left one bird at level 12 where `birds.json` asks for up to three. The cap is gone. Each farm and forge stage has a second roof point instead (`<id>_<stage>_2` in `layout.json`, read off the day paintings on a 50 px grid: farm solid and grand the ridge's other end, farm legendary the left chimney top, farm mythic the right chimney top, forge solid the ridge, forge grand and mythic a chimney top, forge legendary the right gable peak), each keyed on its own footprint cell. A bird with no free perch to fly to keeps its act table in place. Level 12, day 1, wave 0 has three birds again (farm, forge twice), as at the base commit: `contact-level-12-day1-two-perches.png` (t 1 s and 6 s, 2x: the farm bird on its roof, then in flight) and `crop3x-forge-two-perches.png` (the two forge birds, on the ridge by the spiral chimney and on the right chimney top). The `engine diff` baselines do not move (no bird at their instant).
- **Forge cell `[14, 5]`** (`places.json`): without it the `forge_quarrel` story never plays at any level or day (`engine-behaviour-placements`, "the story forge_quarrel plays…"), because the inhabitants moved off the paintings take the forge's other free cells. It also adds the second forge door light at level 6 (`engine-agree-lights`).
- **Profile direction.** `profile.json` 12/night objects `decodedMb` went from 90.84 to 90.45 (the hens and the inhabitant re-placed); the first commit's message has it backwards.
- `engine-scene-budget`'s comment now gives the real figure (6 animals and birds at level 12) instead of "no bird at level 12".

## Rounds 6 and 7: birds at levels 1 and 2

Round 5 dropped the birds from levels 1 and 2 (0 birds in 20 waves, engine-agree level 1 at 43 instead of 46), because no farm or forge stands there and only their roof points were offered. Round 6 brought them back hovering still over footprint corners, which the attempt-1 audit measured as the very defect of this task (a perched act held in mid-air over grass and river). Round 7 replaces the hover: with no roof point standing, a bird never acts. `plan.ts` `circling()` flies it in the air layer for the whole horizon, in its walk pose (`visit`), round a square of `walk.reach` cells about a standing building's back corner, raised 0.4 of that building's pose height. The feet test now holds every bird `act` on a roof point at every level (no exemption at levels 1-2) and asserts that at levels 1 and 2 birds are still planned and every segment is a moving walk in the air layer. `engine-agree` level 1 keeps its 46 entities. `contact-level-1-day1-birds-in-flight.png` (level 1, day 1, wave 0, t 1, 2, 3, 4, 6 s): the birds change place and wing frame at each instant, over the tent, the shed and the scarecrow, none still. Baselines moved (`diff-round7/`, copied before `diff --update`): level 1 and 3 by day 0.03-0.06 % (birds in flight instead of hovering); levels 6, 9 and 12 by day 0.015 % (the committed baselines predated round 5's second roof points: two forge birds are now mid-visit at the baseline instant).

Round 8 (engine-auditor on round 7): the circuit flew 14 one-second legs and ended a wave on the square's far corner, while `ends` named its start: a 3-cell jump into the next wave. The circuit now flies whole laps (4 laps of 875 ms legs over the 14 s horizon, legs never under 1 s of distance) and ends where it began. The level 1-2 test asserts it: every bird raised (`offset[1] < 0`), only moving walks, and its point at the horizon on its `ends` cell (red on round 7's `plan.ts`, green now). `engine diff` does not move; the contact sheet above was retaken.
