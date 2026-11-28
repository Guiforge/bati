# G8L-10c: wave 4 green without weakening a test (2026-11-25)

Branch `g8l/10c-wave4-fix`, from `g8l/wave4` 20d1df331. No image spend. No baseline, `profile.json` or `look.json`
touched.

## Discovery

No jest json was on disk for wave 4, so one full run here: 785 suites, 20 failed, 44 tests. The integrator's 25 / 63
includes the png suites, which ran skipped here at first because `tools/render/node_modules` was not linked yet; they
were run afterwards with the renderer, in the targeted run below.

## Classification

(a) the test pinned the old plan, re-pinned at the same strength; (b) a real defect, fixed in code or content; (c) a
timeout. Round 2 (the coordinator's decisions) settled the rows the first round left open.

| suite | test | class | old -> new, or what was done |
| --- | --- | --- | --- |
| engine-grid | levels digest | a | 900189500 -> 1534181937 (paliers.py rewrote `levels`) |
| engine-scene-island | island cells per level | a | 183, 222, 288, 402, 482, 526, 581 -> 187, 224, 285, 408, 476, 518, 580 at levels 1-7; 8-12 unchanged |
| engine-scene-ground | tile rects, levels 2, 3, 5, 6, 7 | a | `ground:5`, `ground:6` h 336 -> 300 at 2 and 3; `ground:9`, `ground:10` gone at 5 and 6 (the high road's cells held to tier 7); `ground:10` w 116 -> 92 at 7. PINNED_RECTS regenerated whole, every other level identical |
| engine-scene-shadows | shadow off the island, levels 8-12 | a, stronger | "only the bridge's shadow leaves, by 2 vertices" -> "every vertex on an island cell", now at all 12 levels: the high road at (18,17) keeps its shadow on the island |
| engine-shadow-rule | the exception list only shrinks | b | the 5 `high_road` / `decor:bosquet_b@19,10` lines of `SHADOW_EXCEPTIONS` no longer fail (the bridge moved): removed from `tools/engine/placement-check.ts`, 25 -> 20 lines |
| engine-scene-square | boss statue cells (2 tests) | a | `boss_statues@8,6 9,6 10,6` -> `@8,8 9,8 10,8`, the earned slot G8L-14 moved off the hall's plot |
| engine-scene-square | memo: a modified copy | a | deleting the first trade key (`archery_range`) changes nothing now: the range moved into the vocation's radius, where pieces take the skin. The test deletes `armory`, which owns pieces (swept: 15 of 19 keys change the result; archery_range, forge, heroes_hall, training_dummy do not) |
| engine-scene-order | objects shown at 12 | a | 168 -> 171 (3 skirt pieces, see step 4) |
| engine-scene-order | the well's back piece after a wall | a | `district.wall@6,14` is gone: (6,14) is a well place cell, which districts leave free since G8L-10 (`reservedCells`). Retargeted to the nearest wall behind the piece, `district.wall@5,15`. The general "only siblings between a piece and its building" test still covers the G8-04 bug at every level |
| engine-scene-properties | REAL_COUNTS | a | 29 entity counts; the old row is kept in a comment above the new one |
| engine-legacy-ids | keys, names, edge ids (3 tests) | a | `legacy-ids.json` was stale since edba30ef7 regenerated the `decor.json` edge: 14 keys out (11 `lisiere`, `piece:0,3`, `piece:18,17`, `piece:18,19`), 14 in (13 `lisiere` mapped to their `decor.json` edge ids, `piece:16,19` -> `decor:arbre_a@16,19`, the tree G8L-10 moved off the bridge) |
| engine-cli-place | three cells (3 tests) | a | hall cell 8,7 -> 8,5; archery place cell 16,13 -> 5,3; "door reaches no road" 12,5 -> 11,4 (12,5 now has a road through the G8L-10 access paths; 11,4 found by sweeping every forge cell for a door-only error) |
| engine-agree | drawn entity counts (3 tests) | a | 153, 184, 211, 231, 239 -> 152, 186, 211, 234, 242; flagged 154, 193, 242, 274, 284 -> 155, 195, 245, 278, 288; flagged level 12 decor 67 -> 70 |
| engine-agree | runAgree (2 tests) | a | entities 269, 331, 391, 423, 429 -> 268, 334, 390, 427, 433; lights 0, 3, 5, 7, 7 -> 0, 2, 5, 7, 6 |
| engine-agree-lights | level 12 lights (2 tests) | a | 7 -> 6: both `heroes_hall/door` gone, `watchtower/door` in. Not a lost light: the champion now acts at (6,6), beside the moved hall, which the order draws in front of him, so the rule lights nothing; the sage acts on the square; the watcher at its tower, not the gate. At level 3 the smith's armory stop left the night wave. `missing` stays [] |
| engine-agree-parts | /body keys | a | 111, 128, 141, 149, 157 -> 111, 129, 140, 149, 157 |
| engine-agree-wave | actor ids at 12 | a | + `animal:hen@-3,11` (step 4) |
| village-engine-sound | windmill volume | a | 0.12275 -> 0.09992: the windmill moved (0,5) -> (-1,4), centre (-120, 84) -> (-120, 60), 351.46 dp off, near 0.2141; the arithmetic in the test comment gives the measured value |
| engine-roads-walkers | new test | b | step 3 |
| engine-road-costs | costs by ground, off-island path (2 tests) | follows b | these stated the old rule, every path cell at 1; they now ask the new one of the same cells (a drawn path 1, an undrawn path 3) and require both kinds to occur. Red only after my fix, not in the wave 4 run |
| engine-behaviour-plan | rank lead count | follows b | 465 of 13366 walks -> 651 of 13695, re-measured after the fix; its "no walk drawn over a static" assertion is unchanged and green |
| village-engine-actors, village-engine-render-audit, engine-cli-film, engine-loop-budget (film) | 5 s hooks and tests, film under 10 s | c | red in my targeted runs with the load average at 77; green rerun alone, in band (`-i`): 4 suites, 267 tests, only the profile test below red. `walkerCosts` measured at 0.23 ms warm, 37 ms the first time for a new content object |
| engine-scene-budget | pathViews, 6 and 12 day and night (4 tests) | b | 43, 41, 58, 56 had become 44, 42, 59, 57; back to the pins by clipping the hall's shadow (round 2), no pin moved |
| engine-scene-budget | pathViews ceiling rule | b | the rule had given 63; back to 62, unchanged |
| engine-cli-budget | rich path views 58 | b | 59, back to 58 |
| village-engine-a11y | svg hosts at 12 | b | 84, back to 83 |
| engine-cli-profile | 12/night ground counters | b, then re-base | ground paths back to 56; ground decodedMb (skirt patches) and the step 4 objects counters move on purpose, re-based by the integrator |
| engine-loop-budget | profile within 10 s | not c | not a timeout: `profile --level 12 --light night` answers in 8.5 s and exits 1 while the reference disagrees, and `execFileSync` throws on the exit code. Green once `profile.json` holds the step 4 figures |

Totals over the 44 red tests: (a) 34 re-pinned in 14 suites; (b) 2 defects fixed (walkers on undrawn roads; 5 moot shadow
exceptions, which also turns the shadow-rule test green); 9 tests had one cause, the hall's shadow, fixed in round 2 (b); (c) 4 suites timed out under load in my own targeted runs (none in the wave 4 run) and pass alone; `iso-effets` passed,
`loop-budget`'s profile test is the profile reference, not time.

### The hall's shadow reached ground tile 8 (settled in round 2)

Every row once marked open had one cause. The hall moved from (8,7) to (7,4); its solid, grand and mythic shadows
spanned x 11.84 to 143.84 dp, and `ground.raster@7,0` ends at x 127, so the shadow also landed in `ground.raster@8,0`:
one more shadow path in that tile's Svg (+1 pathViews, +1 svg host, +1 ground path in `profile`). Decision: no ceiling
widens, fix the cause, cheapest first.

- (a) Move the hall by one cell, tried and measured. At (6,4) (gx - gy = 2, its shadow spans -12 to 120 dp) the tiers
  come out unchanged from `paliers.py`, the shadow touches tile 7 only, the hall's own hidden share falls to 13.4 % and
  the gate stays at 0 %, but the hall then hides 24.9 % of the quarry and 24.6 % of the archery range, over the 18.7 %
  `engine-cover` ceiling. At (7,5) it sits on (7,7), the archery range's access path. No one-cell position does both;
  the trial was reverted.
- (b) Done: `tools/engine/generate-shadows.ts` clips the hall's shadow polygons to the one tile that holds most of
  their area (`ONE_TILE`, with a `shortcut:` comment naming its limit). The east tip, 17 dp wide and 21 dp tall, lies
  under the hall and the forge in the render; no seam shows at 3x. Only `generated/shadows/heroes_hall.ts` changes; no
  other building's shadow moves, and the generated content is otherwise byte-identical.

Hidden shares after (`coverAt`, worst over levels 1 to 12): heroes_hall 18.7 %, quarry 18.7 %, forge 18.6 %, archery
range 14.7 %, armory 13.4 %, castle_wall (gate) 0.0 %; worst per level 0 / 0.1 / 14.1 / 18.6 / 15.3 / 15.7 / 14.3 /
16.0 / 15.6 / 18.7 / 18.7 / 18.7 %, as G8L-10 left them (a shadow is not a sprite). pathViews, the a11y svg count and
the ground counters of `profile` return to their committed values.

## Walkers on undrawn roads (step 3)

Cause: `walkerCosts` priced every `path` cell of `layout.ground` at the road price (1), while G8L-10 draws only main
streets and the access paths of standing buildings. Walkers followed the undrawn corridors (10,11), (10,12), (9,13),
(14,8).

Fix: `walkerCosts` prices a path cell not drawn at the level as grass (3). The drawn set comes from the function the
roads use: `usedStreets` in `src/engine/roads/network.ts` is exported and takes the ids of the buildings with a door;
`costs.ts` works it out for the level's default village, as `generate-roads` does, once per content and level.
Bridges keep their price (their own sprite). Walk targets on such cells stay reachable.

Test (`__tests__/engine-roads-walkers.test.ts`, "walkers pay the road price only on a drawn road"): at levels 1, 6 and
12, over 20 days with and without the party, every cell a trader's walk crosses at the road price lies inside a drawn
road band. Before the fix it failed with 3, 12 and 10 cells; after, 0.

The literal ask, "every walk point lies on a drawn band", cannot hold: walkers walk grass by design, to place cells on
grass (forge (14,5), druid grove (-4,-4), barn (-4,-2)). Share of walk points off any band, same plans:

| level | before: off band (undrawn path / grass) | after |
| --- | --- | --- |
| 1 | 32 of 212, 15.1 % (32 / 0) | 5 of 213, 2.3 % (5 / 0) |
| 6 | 847 of 2885, 29.4 % (163 / 684) | 802 of 2892, 27.7 % (116 / 686) |
| 12 | 548 of 2012, 27.2 % (169 / 379) | 488 of 2041, 23.9 % (78 / 410) |

What stays on undrawn path cells is walked at grass price, mostly walk targets standing on them (the square's (10,11)
and (10,12), the armory's (14,8)).

Accepted as designed (round 2). The three places that account for most off-band points, for a later task to judge:

| level | place | walk points | who goes there |
| --- | --- | --- | --- |
| 6 | (14..17,7), the grass row east of the forge | 360 | the smith to the forge's back place (14,5), the watcher to its tower (18,6) |
| 6 | the pruned north spur, (-4,-4..-2) and (-3..-2,-3) | 205 | the herbalist to the forest edge (-4,-2) and the druid grove's (-4,-4) |
| 6 | (1,3..6), the grass column north of the windmill | 91 | the farmer between the windmill (0,7), (1,7) and the quarry road |
| 12 | (7..9,11..12), the lawn between the tent and the square | 103 | traders cutting from the hall's front places to the square |
| 12 | the pruned north spur, (-4,-4..-2) | 102 | as at level 6 |
| 12 | (6,3..6), the hall's west places | 66 | the champion and the sage to the hall's west side |

(1,3..6) also carries 63 points at level 12.

## Level 12 host nodes and decoded MB (step 4)

Measured by dropping entities from the profile's own scene and plan (`budget` on the objects layer, day):

- **The 4 nodes (+3 views, +1 animated host) are one more animal, `animal:hen@-3,11`.** The farm's place cell (-3,11)
  held a farmer inhabitant; the inhabitants are drawn again from the moved place tables (hall, range, high road), the
  farmer leaves it and a hen takes the free cell. The plan without that hen gives 124 views and 13 animated hosts, the
  old values.
- **The 1.49 MB is the inhabitant reshuffle.** Same 12 inhabitants, other poses: five `minstrel.idle` (0.68 MB each)
  against two plus a `champion.idle` before. Inhabitants 3.99 MB against 2.75 (+1.24); skirt pieces +0.09 (36 pieces
  against 33: the four moved buildings are reseeded by cell, hall 2 -> 1, range 0 -> 2, high road 0 -> 2, windmill 1;
  baked into the skirt images, no host); the rest +0.15.
- Accepted as part of the new plan (round 2); the integrator re-bases `profile.json` for it on purpose. Nothing was
  added to the content; it is the seeded draw over moved places. Removing it would mean pinning
  seeds per building. The figures that move in `profile.json`, level 12, and only these: objects views 124 -> 127 by day and
  127 -> 130 by night (the hen's 3 hosts), objects animatedHosts 13 -> 14 by day and 16 -> 17 by night (the hen),
  objects decodedMb 95.808 -> 97.301 (the inhabitants' poses and +0.09 of skirt pieces), and ground decodedMb
  46.4948 -> 46.4989 at 12 night (the four moved buildings' skirt patches are reseeded at their new cells: +1352 px of
  patch, hall 350x170 -> 352x173, range 311x153 -> 317x152, high road 227x119 -> 236x114, windmill 274x132 -> 262x136).
  Ground paths stay at their reference (56) since the hall's shadow is clipped.

## Level 1 loop (step 5)

`png --level 1 --light day --view app --ui scrims`, read whole and at 2x on the centre: no road loop. The level 1 road
graph has 45 edges over 46 cells, one component, 0 independent cycles (level 6: 96 over 97, level 12: 110 over 111,
also trees). The maker is right: one street from the west bridge by the campfire to the north bridge, a branch to the
training dummy, a lane to the well, stubs east and south. What reads as a ring is the stream: the two bridges and the
street between them close a shape with the water, not with road. Nothing to open.

## Checks

- `engine agree --json`: ok, maxDeltaPx 0.03, entities 268, 334, 390, 427, 433, lights 0, 2, 5, 7, 6, no
  disagreement, no missing light. `npm run content`: exit 0, no diff in `content/village/generated`.
- tsc clean; biome clean on every changed file; `engine validate` ok; `roads --level 1, 6, 12`: 45, 96, 110 edges, 0
  unreachable.
- jest, targeted, 128 suites: the 20 red ones, the 118 related to `costs.ts`, `network.ts`, `placement-check.ts`
  (`--findRelatedTests`), the png suites with the renderer, `iso-effets`. Still red: `engine-scene-budget` (5),
  `engine-cli-budget` (1), `village-engine-a11y` (1), `engine-cli-profile` (1), `engine-loop-budget` (1, profile), all
  the hall's shadow in tile 8 and `profile.json`.
- Not run: the full suite after the fix (only once, before it); suites outside the related set that read plans through
  `fs` would not be caught by `--findRelatedTests`. No device, no look baselines (`look.json`, `baselines/engine/*.png`):
  walkers moving changes no static render, but `png --wave` captures with actors could move; not checked.

## Round 2 full suite

`timeout 3000 scripts/iso/team/heavy.sh npx jest --json`, at 154ce0c46 (load average 20 to 25): 785 suites, 783 passed,
2 failed; 13595 tests passed, 3 failed, 1 pending. Red: `engine-cli-profile` (12/night: ground decodedMb 46.4989
against 46.4948, plus the step 4 objects figures) and `engine-loop-budget`, whose film test took 12.6 s under load and
whose profile test exits 1 on the same reference. `engine-loop-budget` alone (`-i --testTimeout=30000`): film, png and
check green, profile red. Both go green when the integrator re-bases `profile.json` with the figures of step 4; no
other test is red.
