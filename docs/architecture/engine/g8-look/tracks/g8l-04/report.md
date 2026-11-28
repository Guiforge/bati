# G8L-04, road material and road classes, 2026-11-24

**Status: geometry and material done on branch `g8l/04-road-material`; the material is not wired into the bake yet,
because the files that wire it belong to other tasks (see "Left for the integrator").** The renders were made with a
scratch bake that reads the new material; a plain `npm run content` on this branch still bakes the old `roads.webp`.
Spent **0.042 $** (one Klein batch of 3, probe `g8l_04_roads`). A second batch was refused by the guard's alert stop
(V1 spend passed 130 $ with other tasks' batches; no `budget ack` run), so the earth variant is made at 0 $.

## What changed

**Traffic, a class per edge** (`src/engine/roads/network.ts`, `trafficOf`). Over the whole layout's streets, island
or not: a breadth-first tree from the street cell nearest `place:roadRank`, one trip to the street cell nearest each
plot, `traffic.through` (4) trips to each road end. 4 trips or more is `main`, 2 or more `lane`, else `track`.
Computed on the layout, so an edge has the same class at every level and no road narrows as the village grows (test).
Level 12: 36 main, 29 lane, 79 track; the main streets are row 10 (west road to the east road end) and column 12 to
the south exit, one clear crossing. `RoadEdge.traffic` carries it; `kind` (the material by rank) is unchanged, and so
are the edges, footpaths, ends, exits and every walker cost: `roads --level 1/6/12` still gives 91/135/144 edges,
3/13/17 footpaths, 0 unreachable.

**Widths** (`content/village/map/roads.json` `traffic`, schema in `tools/engine/schema/roads.ts`): main 0.92 cell,
lane 0.6, track 0.42 (every earth road was 0.5). The roads.json schema fixtures gained the block.

**Bands across cells** (`src/engine/scene/roads.ts`, `networkBands`, `footpathPath`):
- Nodes on a plain run are pulled three times toward their neighbours' mean, at most 0.4 cell from their cell
  centre: a staircase of cells becomes a slanting curve, and walkers (who walk cell centres) stay on the road.
- Each edge is a Hermite curve with Catmull-Rom tangents at run nodes, so consecutive edges meet without a corner.
- A node is as wide as its widest edge and an edge eases between its ends, so lanes flare into the main street.
- Both edges ripple by up to 13 % of the half width, from noise whose value at a node is the node's own.
- Curves, widths and discs follow the whole layout's street graph, not the level's: an edge's outline is identical
  at every level it shows at, so one painting fits all levels.
- `bandPath(edge, width, w)` is kept, as a network of one edge.
- Footpaths are drawn by the engine for the first time (`generate-roads.ts` passes the standing buildings' doors): a
  curve from the street node that comes in toward the building's front, 0.34 cell wide at the street and 55 % of
  that at the door, with a worn apron there. A footpath rides in the piece of an edge at its street cell, so no
  entity id is added.

**Material** (`content/village/paint/roads/`): Klein painted the level 12 bands laid flat on the spike's meadow
(`inputs.py`; prompt in `paint_roads.py`, the spike's `ROADS_R2` plus its cobbles sentence). Candidate **c1** kept:
packed earth with two ruts on the wide roads, pebbles, grass biting the edges, the paved square as warm worn cobbles
with earth joints. c0 and c2 are as good on the roads, with greyer cobbles. `prep_paint.py` writes, pre-compensated
for the day veil:
- `cobbles.webp`, the paint as made, for the `road_paving` and `road_stones` looks;
- `earth.webp`, the same with the cobbled square refilled by packed earth quilted from the paint's own roads, for
  `road_earth`, so the camp's streets by the fire are earth at level 1 and the cobbles arrive with the paved square.
  It is the 0 $ stand-in for the Klein batch the guard stopped: at 200 % its streaks show a patchwork.

Edges stay a hard cut of the band mask, which the spike found sufficient: the paint's own road edge (tufts, dark lip)
sits just inside the band, and where the band is wider than the painted road the meadow of the same paint shows,
which reads as grass creeping over the edge.

**Files beyond the plan's write list, and why:** `src/engine/scene/roads.ts` (where `bandPath` lives, which the task
names), `tools/engine/schema/roads.ts` and the ten `__tests__/fixtures/engine/content/roads*.json` (roads.json is a
strict schema, so its new `traffic` block needs both). The material sits in `content/village/paint/roads/` as listed;
writing into `content/village/paint/ground/` was refused, hence item 1 below.

## Renders

`before-*.png` (head 205af6af2) and `after-*.png`, `png --view app --ui scrims`, levels 1, 6, 12 by day, 6 by night.

What they show, honestly:
- Day: the staircases are gone; roads are curves with ruts, pebbles and bitten edges; the main streets read wider
  than lanes and tracks; lanes flare at junctions; most buildings now have a short tapered path to their front. At
  200 % nothing reads as drawn with a line tool.
- Level 1: the main street through the camp is wide and curved; the loop and the dead-end spur are still there
  (G8L-10).
- Level 12: west of x -392 dp (fields, arena) the roads are outside the paint box and still the flat code fill
  (cheat 1 of the build plan, G8L-03's box).
- Night: the paint has no night layer (`night: []`), so night roads are the code fill on the new geometry: curved and
  wider, still flat bands. Night material belongs with G8L-06.

## Checks

- `npm run -s engine -- roads --level 1|6|12`: 91/135/144 edges, 3/13/17 footpaths, 0 unreachable (as before).
- `npm run -s engine -- validate`: ok.
- `npm run -s engine -- agree --json`: ok, max delta 0.03 px, no disagreement, levels 1, 3, 6, 9, 12.
- `npm run -s content`: green on the first version of the change (7 min); the final renders use the scratch bake.
- `tsc --noEmit`: clean. biome on the changed files: clean.
- jest (`engine-roads`, `engine-roads-traffic` new, `engine-scene-roads`, `engine-cli-roads`, `engine-schema-roads`,
  `engine-behaviour-life`, `engine-behaviour-placements`, `engine-cli-life`, `engine-road-costs`,
  `village-engine-roads`, `engine-schema-placements`, `engine-png-roads`): 11 suites green, `engine-png-roads` red
  on 6 tests, explained below.

## Left for the integrator

1. **Wire the material** (files of G8L-02/03, not mine): in `content/village/map/ground-paint.json` replace the road
   entry by two, `earth.webp` with `looks: ["road_earth"]` and `cobbles.webp` with `looks: ["road_paving",
   "road_stones"]`, same box and levels. The sources are in `content/village/paint/roads/`, which the `groundPaint`
   schema (`source` takes no slash) and `GROUND_PAINT_DIR` do not reach: either let a source name the sibling folder
   or copy both files into `content/village/paint/ground/`. The old `roads.webp` then has no reader. The scratch bake
   used `source: "../roads/earth.webp"` and `"../roads/cobbles.webp"`.
2. **`engine-png-roads`, fixed in the follow-up**: `roadPiecesOf(scene, level)` now reads the level's own pieces
   (`roadsAt(n)`), so a footpath that changes a piece's `d` under the same pose no longer draws a later level's road.
   Its only caller, `tools/engine/png/index.ts`, passes `input.level ?? levelOfGround(input.ground)`; the road test
   gives its fixture `level: 6` and `plan: null` (as captured). With no level at all (the frozen G4 fixtures, whose
   ground is a copy) the old match by id, look and pose stays, marked `shortcut:`. jest `engine-png`, `engine-roads`,
   `engine-scene-roads`, `engine-cli-roads`: 13 of 14 suites, 299 of 300 tests green. **Still red, by design: "the road
   fixture's PNG sha256 is frozen"**, because the frozen `level-6-night-roads.json` scene and its hash in
   `hashes.json` predate the new road geometry; the night task moves it too, the integrator re-captures it.
3. **Moves** (not re-captured here): every ground-raster tile hash, `look.json` `map:*`, the level baselines, and
   `content/village/generated/**` (roads, map data, raster), left uncommitted in this worktree.

## Perf

No runtime cost: the roads stay baked in the ground raster, zero new host nodes. Road path strings grew (16 samples
a side); `content/village/generated/roads` is 260 KB for 12 levels, read by the bake and the tools, not by the app.

## Integration (2026-11-24, integrator)

- Item 1 done in 4f4562aef: `earth.webp` and `cobbles.webp` moved into `content/village/paint/ground/` (the
  schema keeps a source without a slash), two road entries in `ground-paint.json`, `roads.webp` and
  `paint/roads/` removed. Item 2: the road fixture's hash re-captured in 35c66d59b.
- `engine-content-fresh` was red on this branch: `roads.ts` declares three new scene types (`BandEdge`, `Bands`,
  `Links`) the pinned list did not have. Pinned, they are geometry, not content shapes.
- `dump-roads.ts` renamed `dump-roads.ts.txt`: `npm run deadcode` reported it as an unused file (G8L-03's convention).
- **Review finding, not patched: walkers can walk beside a track.** `DRIFT` lets a smoothed node sit up to 0.4 cell
  per axis from its cell centre, while a track's half width is 0.21 cell. At level 12, 39 of 139 street nodes end
  farther from their cell centre than the node's half width (worst overhang 0.36 cell). Walkers walk cell centres,
  so on those tracks they read as walking on the grass beside the road; the report's "walkers stay on the road"
  holds for main streets only. Cap the drift by the node's half width, or walk the smoothed nodes.
- Review, smaller: `roadPiecesOf` with a level matches by id alone, so a scene whose road look or pose disagrees
  with that level's piece no longer throws; `traffic.lane < traffic.through` is not checked by the schema.
  Walking cells and costs are untouched (`buildRoads` edges, footpaths, ends and exits as before; only
  `generate-roads.ts` now passes doors). The road schema stays strict (`z.strictObject` at every level).

## G8L-04b, walkers on the road (2026-11-24)

The review finding above was real. Measured with the new `__tests__/engine-roads-walkers.test.ts`, which tests whether each
shown street cell's centre, where walkers walk, lies inside some road piece's outline: before, 17 of 88 cells off the road
at level 1, 19 of 130 at level 6, 20 of 139 at level 12. After: 0, 0, 0.

Fix in `src/engine/scene/roads.ts` only, with walk cells and walker logic untouched. After smoothing, every node is held
within `WALKER_MARGIN` (0.7) of its half width from its cell centre (still at most `DRIFT`). The ripple narrows the ribbon
to 87 % at most, so a walker stays inside it. A layout run node where the drawn streets stop (the island's edge) gets
its disc back, because 4 level 1 ends otherwise left the walker past the ribbon's end. That makes a piece's `d` depend on
the level again, which is safe now that `roadPiecesOf` resolves by level.

Visible effect (`04b-l01-day.png`, `04b-l06-day.png`): main streets and lanes barely move, since their half width allows
the old drift. Tracks are pulled back toward their cells by up to about 0.2 cell. They still read as thin paths, but a
little more angular, and in a few places thinner where the painted track (painted on the old line) and the new band
only partly overlap. A repaint of the road material on the new geometry would close that gap; nothing more was spent.

Moves: the road pieces (`content/village/generated/roads/**`, committed), the ground-raster tiles of every level and
both lights (committed, regenerated by `npm run content`), and so `look.json` `map:*` and the level baselines, which
were not re-captured.
