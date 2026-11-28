# G8L-30, ground and yards for the frozen layout: report (2026-11-26)

Branch `g8l/30-frozen-yards` from `g8l/wave6` (aaeb1ed4c). Paint files, `ground-paint.json`, yards and their inputs
only: no building, road, decor, effect, rig, test pin, look or png baseline, `profile.json`, `BOARD.md` or
`VALIDATIONS.md` touched. `content/village/generated/**` is committed regenerated (`npm run content`).

**Spent: 0.36 $** of the 1.20 $ cap, Klein only (`flux-3-image-klein`), probe `g8l_30`, every call through
`iso_loop.reserve` / `settle`, inputs under the 768 x 768 tier (0.008 $ an image, 3 candidates a job, billed as
guessed). No guard stop, no FLUX 3, no OpenAI.

## Per item (paint list `tracks/g8l-26/paint-list.md`)

| # | item | done | model, cost |
| --- | --- | --- | --- |
| L1 | level 1, the fire as the camp's heart | `camp.webp`, level 1 only: a wide warm trodden clearing round the fire (about 4.5 cells across, pulled toward the camp), two logs, two stumps and a plank bench on its north rim facing the fire, the three tracks worn wide where they enter it (`camp.py`, `paint_ground.py camp`, attempt 3 c0). Levels 2 and 3 keep the square's cobbles, which it covered when tried at 1 to 3 | Klein, 3 attempts, 0.072 $ |
| L1 | the pale strings of the forge's and fountain's plots | `stakes_forge.webp` (a1 c1), `stakes_fountain.webp` (a1 c2), level 1: turned dark earth, crooked stakes, a slack brown rope broken on one side, over G8L-03's string | Klein, 0.048 $ |
| L1 | night pool | made (`camp_night.py`: the day ground warmed under a three-cell falloff) and dropped: `engine-ground-raster` pins `night` empty (G8L-06) and the brief keeps night to the existing grade. The fire's skirt light on the brighter clearing carries the night | 0 |
| 1 | well [7,14] to [8,9] | its plot patch moved in `plots-l01` (`land.py`, G8L-14's move_plots procedure); yard repainted at level 1 (a1 c0: dark wet cobbles). The old site at level 1 then showed a **ghost well and its dead track**: they are painted in the terrain sprite `terrain_21` beyond the island, and the old patch had hidden them. Covered by `oldwell.webp`, level 1, painted in context from the scene render and mapped back to the ground's colours by a per-channel fit (`oldwell.py`, a2 c2) | Klein, 0.024 + 0.048 $ |
| 2 | training dummy [7,0] to [4,1] | patch moved in `plots-l01`; the quarry's old rock-dust patch under it erased from `plots-l03`; yard repainted at 1 (a1 c1: trodden earth, practice swords) | Klein, 0.024 $ |
| 3 | tent [5,8] to [3,8] | patch moved two cells west, a sliver of the old one cut; yard repainted at 1 (a1 c1: trampled earth, pegs, a chest and a bedroll) | Klein, 0.024 $ |
| 4 | farm [-1,4] to [-2,2] | yard repainted at 3 (a1 c0: loamy earth, a basket, a bucket); its decor south of it untouched (not mine) | Klein, 0.024 $ |
| 5 | quarry [3,0] to [6,-1] | old patch erased from `plots-l03` (with its stray stream fragment); yard repainted at 3 (a1 c1: pale grit, cut blocks, a pickaxe) | Klein, 0.024 $ |
| 6 | sacred grove [-3,-5] to [0,-6] | old patch erased from `plots-l05` (bare 5 to 9 before); yard repainted at 5 (a1 c1: earth, pale stones, mushrooms) | Klein, 0.024 $ |
| 7 | wizard tower [4,-6] | yard repainted at 4 (a1 c1: dark slate, small blue crystals). Mostly under the sprite | Klein, 0.024 $ |
| 8 | monument square (-3,-5), 10 to 12 | `square.webp`, 10 to 12: worn pale flagstones over [-4..-1,-5..-2] grown 0.35 cell, meeting the street on its south-east side (a1 c1). The painting's own paving and the scaffold cover most of it; it shows at the edges | Klein, 0.024 $ |
| 9 | the well's dead track and ring | no earth for them in `dressing-l01*`: the track was the terrain sprite's, covered with item 1 | see 1 |
| 10, 11 | new path cells | not painted: the engine's road bands draw them over the meadow and they read as paths | 0 |
| 12 to 15 | rims 1 to 8 | `rims.py`: each rim's alpha cut where it lies over the level's land more than 10 dp in, in pieces of 300 dp2 or more, feathered 8 dp; the interior meadow shows there. Removes the old edge bands now inside the island, the plain one being the dry-stone wall round the tower's plateau at 4 and 5. Where land was lost, the old band lies past the edge on the wild ground and is kept | 0 |

## Scripts (here)

`land.py` (patch moves and erasures, run once), `rims.py` (rim cuts, run once; needs the `land.ts.txt` masks), `camp.py`,
`ground_jobs.py`, `oldwell.py` (hints and masks), `paint_ground.py`, `cut_ground.py` (Klein and cut for ground jobs),
`inputs.ts.txt`, `hint.py`, `paint.py`, `cut.py` (G8L-18c's yard scripts, cache `~/.cache/bati-art-loop/iso/g8l-30`),
`ground.ts.txt` (live ground of a box, no bake), `land.ts.txt` (unpainted land mask), `box.ts.txt`, `render.sh`,
`plots.py` (close-ups), `camp_night.py` (not applied, above).

## Renders

`before-NN-day.webp` / `after-NN-day.webp` 1 to 12, and `-night` 1, 6, 12: the app view (`png --view app --ui
scrims`). Close-ups per item at 2 px per dp were read in the art-loop cache (`plots.py before after <item>`).

## Memory and nodes

`profile --level 12`, before (aaeb1ed4c, scratch worktree) and after, identical: ground `decodedMb` 46.505 day and
night, objects 105.68; host views 321 + 1 ambiance by day, 449 by night. The ground paint is baked, and the yards
keep their skirt boxes.

## Checks

`engine validate` ok; `roads` 1 to 12 ok, 0 unreachable; `agree` ok (maxDeltaPx 0.033). Jest through heavy.sh, after the last bake: `engine-ground-raster`, `engine-skirt-raster` (red before: stale yards), `engine-content-fresh`, `engine-provenance` green, 4 suites, 120 tests; `engine-png-skirt` and `engine-scene-skirt` green on the previous bake. tsc and biome clean at commit.

## Baselines expected to move

`look.json` `map:*` rows of every level (ground raster: plots-l01 from 1, rims 1 to 8, plots-l03 from 3, plots-l05
from 5, square 10 to 12; the seven skirts), `baselines/engine/level-*.png` day and night 1 to 12, png fixtures that
hash those skirts or ground tiles.

## Not verified

No device, no fresh judge. Night was read at 1, 6, 12 only. The farm's hay, sacks and henhouse still stand south of
it (decor, not mine). A small grey remnant of the terrain's well peeks at the island's edge at level 2. The new path
cells (10, 11) carry no wear of their own. The rim cut leaves the lost-land sides without a band of their own (a soft
edge into the wild ground). The full jest suite was not run.
