# Ground and roads spike (G8 look), 2026-11-24

**Verdict: the technique holds.** Klein repainted the real ground capture and kept the roads on their lines. On the
winning road paint, the drift between the true road centreline and the painted road is 0 px at the median, 2.2 px at
p95, 0.24 road widths at p99, and 12 px (6 dp, 0.45 road width) at worst. All road ends are still reached. Approach B,
where each level's roads are cut out of that paint through the level's own road mask, puts every road exactly where
the engine's road is, so no building ends up on a road or cut off from its door. **Spent: 0.21 $** (5 Klein batches
of 3 images; the guard's cost fields and its balance check agree). The budget guard stopped the work twice. Both
stops were cleared by the team lead's `budget ack` (see the end of this page).

Deliverables: `sheet-01.png`, `sheet-06.png`, `sheet-12.png` (old render on the left, new on the right, both drawn by
the engine's own compositor) and `closeup-edges.png`.

## Approaches tried

All are Klein (`flux-3-image-klein`) edits at 1712 x 1760. That is the level 12 cover's width by the island plus a
margin, dp box `x -392.26, y -299.25, w 856, h 880`, at 2 px per dp. Image 1 is the real ground capture, image 2 is
`inputs/farm-ref.png`, the painted south farm the reviewers named as the reference. Each batch gives 3 candidates, and
each attempt changes one thing.

| job, attempt | input | change | result |
| --- | --- | --- | --- |
| `noroads` a1 | capture without roads | first try | layout kept, scallops turned into hedge and stone rims (best in c0), but the old round light patches kept, now textured: blotchy, and too pale once under the day veil |
| `roads` a1 | capture with the flat roads | same prompt plus the road sentence | roads on their lines (c1: p99 drift 0.17 width, max 9 px), same blotches; ground tone differs from `noroads` (mean 98 against 111 to 115) |
| `noroads2` a2 | capture without roads | prompt asks for saturated green, no blotches | greener, but the blotches stay: Klein keeps what is in the input |
| `noroads3` a3 | **lawn blotches smoothed out of the input first** (`ground-l12-noroads-clean.png`, a 30 px blur of the lawn greens only, rim kept) | input only | clean painted meadow, tufts, stones and hedges at the rim. **c0 kept** |
| `roadson` a1 | `noroads3` c0 with the flat road bands laid on it | roads painted onto the painted ground | light, pebbly dirt roads and worn cobbles, the lightest value in the island, same ground tone as the base. **c1 kept** |

**Winner, approach B:** the ground is `paints/noroads3_a3_c0.png`. Each level adds `paints/roadson_a1_c1.png` through
its own road mask (`layers/box-lNN/roads.png`), and the island is cut to that level's extent (see below). The
one-pass paint-over (approach A: `roads` a1 c1, ground and roads in one image) held the lines equally well. It loses
because one image cannot hide the roads a lower level does not have yet, and its ground tone cannot be matched to a
separate no-road paint.

### Prompts that worked

Both prompts are in `paint.py` (`BASE`, `COLOUR`, `KEEP`, `ROADS`, `ROADS_ON`).

The ground, `noroads3`, on the cleaned capture:

> Image 1 is a top-down isometric map: a dark green island on a sandy plain, crossed by a blue stream, with striped
> fields at its left. Image 2 shows the painting style to copy: hand-painted grass in olive and warm green with small
> tufts, tiny wildflowers, patches of bare earth and small pebbles, drawn with fine dark ink marks. Repaint the island
> of image 1 in the style of image 2: the flat dark green shapes become lively hand-painted meadow grass, lighter and
> more worn toward the centre, with grass tufts about one hundredth of the image wide, small stones and patches of
> trampled earth. The scalloped outline of the island becomes a natural edge of grey stones, grass tufts and short
> low hedges that overlaps the plain. The grass is a fresh, saturated mid green with deep olive shadows, clearly
> greener and darker than the sandy plain around the island, with no pale or yellow blotches. Keep the stream, the
> striped fields, the plain around the island and the camera exactly as in image 1, every shape in the same place,
> with the same framing.

The roads, `roadson`, on that ground with the flat bands laid on it:

> Image 1 is a painted top-down isometric village ground with flat brown bands and a grey checkered square laid on
> it. [the image 2 style sentence above] The flat brown bands are dirt roads: paint each one as a packed light-brown
> earth path like the path in image 2, with two faint cart ruts, scattered pebbles along its sides and grass tufts
> creeping over its edges, following exactly the same lines and the same width as the brown bands of image 1, with
> the same bends and the same ends. The grey checkered square becomes uneven worn cobblestones with earth in the
> joints. Keep everything else in image 1 exactly as it is: the grass, the stream, the island edge, the plain, every
> colour and every shape in the same place, with the same framing.

## Alignment figures

`measure.py align`, at 2 px per dp, against the level 12 road mask. The road is 26.9 px wide (13.5 dp). Stream banks
and the ploughed field are left out because they are earth-coloured in the capture already.

| paint | centreline to paint p50 / p95 / max (px) | p99 / road width | ends reached | IoU (colour classifier) |
| --- | --- | --- | --- | --- |
| identity (the capture itself) | 0 / 0 / 1.4 | 0.00 | 586 / 586 | 0.90 |
| `roads` a1 c0 / c1 / c2 | 0 / 9.0 / 50 ; 0 / 1.4 / 9 ; 0 / 1.0 / 20 | 1.28 ; **0.17** ; 0.35 | 562 ; 586 ; 584 | 0.47 ; 0.58 ; 0.58 |
| `roadson` a1 c0 / c1 / c2 | 0 / 9.6 / 35 ; 0 / 2.2 / 12 ; 0 / 5.0 / 59 | 0.92 ; **0.24** ; 0.54 | 566 ; 586 ; 578 | 0.45 ; 0.60 ; 0.52 |

How to read the table:
- The centreline drift is the figure to trust. IoU and precision are low even on good paints because pebbles and
  ruts inside a painted road get classified as grass, and the grey cobble joints with them. `out/align-*.png` shows
  this: white is both, red is mask only, blue is paint only.
- Seen by eye at 200 %, the c1 paints follow every band, with only edge wobble.
- 1 candidate in 3 drifts badly at one spot (c0, c2: up to 50 to 59 px at a junction). So the measure has to pick the
  candidate, the eye alone is not enough.
- "Ends" counts the end pixels of the distance-map ridge. That is noisy (586 against a few dozen real road ends), so
  only "all reached" is meaningful.
- With approach B none of this reaches the shipped image. The mask decides where road shows, and the drift only
  decides whether the painted road inside the mask is road. At 0.24 width, it is.

Buildings: under B the roads are the engine's own bands, so no building stands on a new road and every door keeps
its road. Under A, the `new_road_under_objects` count (paint road pixels more than 2 dp from the mask under an
opaque object) is 16k to 34k px out of about 3M, all at junction wobbles hidden by buildings anyway.

## Edges: hard mask cut or soft strip

`closeup-edges.png` shows a junction and a bend at level 12: the old render, a hard cut (no grow, 0.5 px blur) and a
soft ragged cut (4 px grow, noise, 3 px blur).

- **A hard cut is enough.** The painted road carries its own pebbles and grass bite inside the band. The ground under
  the cut is the same paint the roads were painted on, so nothing changes colour at the cut line.
- The soft cut adds nothing at a junction. On a bend it lets a halo of the road paint's grass show (Klein shifted it
  a little), which reads slightly blurred.
- The sheets use a 1.5 px grow and 1.5 px blur (`EDGE` in `measure.py`).
- What still shows at the edges is the layout, not the cut: the staircase corners and the dead ends of `roads.json`
  are painted faithfully. Smoothing the layout is the separate fix the techniques note already names.

## Island extent per level

The engine grows the island cell by cell. `src/engine/scene/island.ts` `islandAt()` turns on every layout cell whose
unlock level is at most the village level, plus the plots and access paths of standing buildings with margins.
`ground.ts` then draws the bulged outline around those cells. The compose does the same:
- it cuts the painted ground through each level's own lawn alpha (`layers/box-lNN/lawn.png`, the engine's outline for
  that level), grown by 12 dp and softened;
- it cuts the roads through that level's road mask.

Result:
- **The interior works from one painting.** Level 1's and level 6's grass and roads are pieces of the level 12 paint,
  and no unbuilt road shows.
- **The edge does not.** At level 12 the painted rim of stones and hedges sits on the outline it was painted for. At
  levels 1 and 6 the outline is smaller, so the cut runs through painted meadow and shows as a soft smudge into the
  plain, with no rim (visible on the left and top of the island in `sheet-01.png` and `sheet-06.png`).

So one painted ground can serve all 12 levels **only with a separate rim**. Two options:
- stamp rim pieces (stones, tufts, hedge strips) along each level's outline at bake time, as the techniques note
  proposes. This is cheap, and the painting stays one piece;
- or paint the edge band once per distinct island extent. The extent changes at only a few levels, which is fewer
  than 12 paints, but every repaint risks a tone seam with the shared interior.

## Does it read as one hand with the buildings?

Mostly yes. Next to the old render, the island now has the farm's texture: tufts, pebbles, ink-marked grass, and
light pebbly roads that are the brightest tier, as the reviewers asked. The buildings sit on it better than on the
code fill. What still separates it:
- The day veil and wash (`isoJourLavis`) lie over everything, so the painted meadow is flatter and paler in context
  than in the paint. The island now blends into the plain instead of standing out of it, and the heart of the village
  is not yet lighter or richer than its surroundings.
- The rim at level 12 is partly see-through where the 12 dp fade crosses it (north edge in `sheet-12.png`).
- The plaza cobbles still follow the code's square grid.
- The striped fields at the left were blurred away by the input cleaning, which ate their green stripes. A real bake
  keeps them out of the paint and composites them, or leaves the fields to their own layer.

## What failed

- Klein ignores "no blotches" when the input has them: clean the input first (the lesson `iso-paint-ground-in-context`
  says so, and it held).
- A road paint done on the raw capture has a different ground tone from a separate no-road paint, so painting the
  roads onto the chosen painted ground is what makes approach B composite cleanly.
- Compositing outside the engine is not reliable. Layers drawn on transparency and stacked in Python did not give the
  engine's image back (46 % of pixels off). `compose.ts`, the engine's drawer with one extra image, matched its own
  render to within 0.07 % of pixels.
- Not tried: FLUX 3 Image or OpenAI. Klein was enough.

## Turning the winner into shipped tiles

- **Size:** paint at the bake scale, 4 px per dp over the ground area of 1156 x 748 dp, so 4624 x 2992 per light. That
  is over Klein's 2K tier, so it means 4 to 6 overlapping 2K tiles per pass, blended, or painting at 2 px per dp and
  upscaling (what this spike did at a quarter of the area). Two passes per light (ground, roads), plus the rim pieces.
- **Bake:** `generate-ground-raster.ts` would read the painted ground and road layers. Per level, it draws the painted
  ground through the level's island alpha, the painted roads through the level's road mask, then the rim pieces along
  the outline, and cuts the same 15 tiles. Fields and stream stay vector or get their own paint.
- **Memory:** decoded MB does not change, since decode px are set by the layout (`paint-brief.md`). Shipped: up to 12
  levels x 2 lights x 15 painted tiles of lossy WebP at about 30 KB = 10.8 MB, inside the 12 MB the brief gives the
  raster. Tiles that are identical across levels (outside the island, unchanged areas) dedupe by hash as today.
- **Night:** a separate pair of paints made from the painted day (lesson `iso-paintover-whole-village`), not a filter:
  ground under the buildings' value, roads the lightest tier, warm pools left to the lights. The same masks and
  compose apply.
- **Next:** check this in an actual in-game capture before trusting any measure (lesson `iso-diamond-is-three-layers`).

## Budget

Five batches through `iso_loop.reserve` / `settle`, probe `g8_ground_roads`: 0.042 $ each, 0.21 $ in total. The
ledger's cost fields and its balance reconciliation agree for these batches. Two alert stops happened on the way:
- at 110 $: the team lead acked;
- at 120 $: the first batch's settle found 18.45 $ spent on the same key since 2026-11-05 by other work. The team
  lead acked and set this spike's cap to 3 $.

## Files

- `layers.ts`, `compose.ts`: layer split and engine compose (throwaway).
- `paint.py`, `measure.py`: paint through the guard, alignment, composites, sheets.
- `inputs/`, `layers/`, `paints/` (renders and sidecars), `out/` (align maps, previews, per-level composites,
  `sheet-0N-identity.png` pipeline check).
- The folder is about 200 MB, mostly 7 MB paint PNGs and the layer renders. Delete `layers/` and `out/` when the
  spike is closed.

# Round 2 (2026-11-24, after verdict-fresh.md)

Deliverables:
- `sheet-01-r2.png`, `sheet-06-r2.png`, `sheet-12-r2.png`: round 1 left, round 2 right. All are engine composites
  (`compose.ts`) with the day veil and wash as shipped.
- `wash-r2.png`: levels 6 and 12, three versions side by side (see 1).
- Full-size day pictures: `out/level-01-day-r2.png`, `out/level-06-day-r2.png`, `out/level-12-day-r2.png`.
- **Painted ground layer for the night track:** `out/ground-lNN-day-r2.png`, RGBA at 2 px per dp over the dp box in
  `out/ground-r2-box.json`. It is drawn as the last world entity, with the baked raster tiles removed.
  - That file is **pre-compensated for the day veil**.
  - A night should start from `out/ground-lNN-day-r2-uncompensated.png`, the paint as painted.

**Spent in round 2:** 0.21 $ (5 Klein batches). **Spike total: 0.42 $** of the 3 $ cap (10 batches; the guard's
`g8_ground_roads` probe reads 0.42). The guard raised no stop in this round.

## 1. The village as a place

**What changed.** The island is painted as one stage per level.

| level | paint | input (`inputs_r2.py`) |
| --- | --- | --- |
| 12 (shared interior) | `paints/stage12_a1_c0.png` | flat rich green island (84, 106, 50); dark band of 40 px ± wobble on its outline (about one fortieth of the image); stream and striped fields kept as the engine draws them |
| 6 | `paints/stage06_a1_c0.png` | same, on level 6's own outline |
| 1 | `paints/stage01b_a2_c1.png` | same, on level 1's own outline |

The flat input carries nothing for Klein to copy:
- no lighter round patches, which cures the airbrush blotches;
- no code decals with their plates, which cures the ghost diamonds: they were the lighter diamond under each tuft
  and pebble of `ground.ts`, visible in the round 1 input, and Klein copied them.

The prompt is `STAGE` in `paint.py`. Result: a lush cool-green meadow with tufts and clover, inside a dense ring of
dark shrubs, low hedges, round bushes and grey stones all around, in the style of the reviewer's "level 12 top left".

**Level 1, attempt 2.** One change: the ring's geometry. Half as wide (20 px), and following the outer edge only
(holes closed first). Attempt 1 hedged both banks of the stream and the thin north arm of the camp's island, which
made a black squiggle around a small camp.

**Each level keeps its own ring.** The compose keeps the shared level 12 meadow inside, puts each level's own hedge
ring on its own outline, and cuts the ground to that level's island plus the painted hedge. Outside the island only
the dark hedge pixels are kept, which removes the see-through rim and grey halo of round 1. So the answer to "one
ground for all levels" stays as round 1 found: **one interior, one rim per island extent**. A ring paint costs
0.042 $; stamped rim pieces remain the zero-repaint alternative.

**How much of the flatness is the veil.** `wash-r2.png` shows, for levels 6 and 12:
1. **Left: raw paint under the veil as shipped.** The village melts again, almost as badly as round 1. The hedges turn
   to grey smoke, the meadow to pale olive.
2. **Middle: paint pre-compensated for the veil.** `p' = (p - 0.2948 x cream) / 0.7052`, where 0.2948 is
   `isoJourVoile` 0.18 and `isoJourLavis` 0.14 combined, both `#F2E2B4`. The stage comes back.
3. **Right: veil and wash lifted over the island only** (raw paint). Crisper darks: the hedge reaches near black. In
   the compensated version it cannot go below about (71, 67, 53), because those values clip.

So most of the flatness is the veil: about 30 % of cream laid over the ground. Two ways out:
- **Pre-compensating is paint only**, with no engine change. It is what the sheets use. It costs the deepest darks,
  and the paint then depends on the veil's value: retune the veil and the ground must be re-baked.
- **Lifting the veil over the island is an engine change** (flagged): the ambiance would need a mask, in
  `components/village/engine/layers/Ambiance.tsx` and `tools/engine/png/draw.ts` `drawLook`/`drawAmbiance`, or a lower
  `washOpacity`/`isoJourVoile` in `content/village/map/ambiances.json` and `constants/rawColors.ts`, which changes the
  whole frame. The right-hand column shows what it would buy.

**Contradiction in the brief.** The reviewer asks for village grass *darker* than the outer meadow; the coordinator's
brief and the env verdict ask for an interior *lighter* than its surroundings. I followed the reviewer and the
stage reading: plain lightest, interior a saturated mid green, ring darkest, roads lightest of all inside. There is no
lighter, worn heart around the square yet. That is the next paint step if the owner wants env's version.

## 2. Road hierarchy (composite-only experiment)

**The variant mask** (`roads_r2.py`, `out/mask-r2-lNN.png`) is built from the level's own data, dumped by
`dump-roads.ts` to `out/roads-data.json`:
- **Kept:** only the path cells that some standing building's access path uses (`layout.island.access`), plus the
  main route, which is shown only where the level has the exit: grandRoute row 10 from (1,10) to the east gate
  (19,10), and column 12 to the south exit (12,19).
- **Dropped:** every other `path` cell of `layout.json`, which goes back to grass. That alone removes the level 1 loop
  around the scarecrow and the dead-end spur: neither is on a building's access path.
- **Width by traffic** (how many buildings' paths use the cell): main route 42 px (21 dp), 4 or more buildings 30 px,
  2 or 3 buildings 22 px, 1 building 15 px; today every road is 27. Each path tapers to 35 % over its last cell into
  the door.
- **Shape:** polylines smoothed by 3 Chaikin passes, junctions filleted by a blur-and-threshold, edges slightly ragged.
- **Square:** an irregular trodden blob at the road-rank anchor. It replaces the code's checkered paving, at level 1
  too.

| level | path cells shown today | kept | road area vs today |
| --- | --- | --- | --- |
| 1 | 88 | 30 | 0.26 |
| 6 | 130 | 84 | 0.55 |
| 12 | 139 | 91 | 0.62 |

**Painted** with Klein `roadsr2` (prompt `ROADS_R2` in `paint.py`) on the level 12 stage paint, with the mask laid
on as flat light bands and the square as a rounded patch. c1 is kept: it has worn flat stones on the square and ruts
on the main road. **Alignment** to the new mask: centreline drift 0 px at p95, max 3 px, p99 0.04 road width. This is
much tighter than round 1, because a light band on a flat green is unambiguous. Cut per level through its own mask
with a 1.2 px soft edge.

**Access.** Every standing building's access path ends within 4 px of the new mask at levels 1, 6 and 12 (21 of 21
at level 12). No building loses its road, by construction.

What changes elsewhere, and is not checked here:
- Villagers walk by A* over `layout.ground`, where a path costs 1 and grass 3 (`roads.json` `costs`). Dropping 48 path
  cells at level 12 changes their routes to places no building's access covers, for example `forestEdge` and `gate`:
  some would cross grass.
- `exits`, `ends` and `footpaths` in `src/engine/roads/network.ts` read the same cells.

**Data and code that would have to change to ship it:**
- `content/village/map/layout.json`:
  - `ground`: the road cells. Remove the `path` cells that are on no access path and no main route.
  - `island.access`: the per-building paths, already right.
  - `grandRoute` and `places` `roadEnds` / `southRoad`: the main route and exits.
- `content/village/map/roads.json`: `kinds` (widths: earth 0.5, footpath 0.34, stones 0.72, paving 0.94 cell) and
  `rank` (chebyshev steps from `place:roadRank`). Rank is radial, not traffic, so the hierarchy needs **engine
  changes** (flagged):
  - in `src/engine/roads/network.ts`: a kind per edge from traffic;
  - in the band geometry used by `tools/engine/generate-roads.ts` (`bandPath` and its `wander`): a width that varies
    along a run, a taper at a door, smoothing across cells instead of per edge, and filleted junctions.
  - `square.json` / the paving pieces (`pavingStones`) would give way to a painted square.
- The bake (`tools/engine/generate-ground-raster.ts`) would draw the painted road layer through these masks instead
  of the `ROAD_LOOKS` fills.

## 3. The rest

- **See-through rim at level 12 north: fixed.** Only the painted hedge pixels outside the island are kept, so neither
  the plain nor its compensated grey halo shows.
- **Striped fields: back.** The flat input keeps the engine's field pixels (`layers/box-lNN/fields.png`, from the
  `field:fill` paints), and Klein repainted them in place.
- **Plaza on the square grid: gone.** The square is a trodden earth patch with a few flat stones, from the road
  paint. At level 1 it sits under the campfire and the camp props, so it barely shows.

## How hard I would score it myself

Better than round 1 at every level, mostly through the stage: the village reads as a place and the roads read as a
network with one main street. What I still dislike:
- **The hedge ring is uniform and heavy.** It is the same thickness and darkness all round, so at level 12 it reads
  partly as an outline or a moat around a sticker. Real fix: vary it (gaps, a gate, fences, a few trees), and let the
  forest decor clumps, a second kind of bush on top of it, merge with it.
- **Compensated darks clip.** The hedge goes grey-brown instead of black-green under the veil. The veil itself is the
  bigger lever.
- **Level 1 is still a small camp in a pale field.** The island has pale holes along the stream (they are engine
  island holes, shown as plain), the north arm is a thin hedged strip, and nothing (woodpile, cart) fills it. Ground
  and roads cannot carry level 1 alone.
- **The south main road dead-ends at the hedge** at level 12, short of the farm road outside. It needs its join
  painted on to `places.southRoad`. My hedge gap at the exits did not open it cleanly; a road join belongs in the
  road paint.
- **The road corners are still the grid's right angles, only rounded.** A curve fit across several cells, or
  re-tracing the access paths, would do more than Chaikin on a staircase.
- **No lighter heart** around the square (see the contradiction above).
- **Not fixed:** the top third of the frame (brown noise) and the meadow seam at the bottom corners belong to other
  tracks.

## Files added in round 2

- `dump-roads.ts`: the road network and access paths as JSON.
- `roads_r2.py`: the hierarchical mask.
- `inputs_r2.py`: the stage inputs and the road input.
- `compose_r2.py`: ground layers, the three ambiance variants, sheets, `wash-r2.png`.
- `paint.py`: jobs `stage12`, `stage06`, `stage01`, `stage01b`, `roadsr2`.
- `compose.ts` gained `NOVEIL=1` (no veil, no wash).
- `measure.py align` takes `MASK=<file>`.
