# G7-05 review: the ground drawn as baked tiles

Ground.tsx and World.tsx mount one `expo-image` per baked ground tile (`ground:ground.raster@i,0`, `contentFit="contain"`, decoded at `decodeSize`) in place of the vector tile Svgs. Cast shadows stay vector, one small Svg per shadowed tile, and `png` composites the same tiles. What the ground *is* did not change (painted ground is G8's), so these captures are judged on one question: does the baked ground read as the vector did?

## Files

| File | What it is |
| --- | --- |
| `level-{1,6,12}-{day,night}.png` | The opening zoom: the atelier's `render --map`, which are also the new `diff` baselines (1079 × 2399). |
| `deep-level-{1,6,12}-{day,night}.png` | The deepest zoom (step 2.667 × density 2.625, about 7 px per dp): `png --scale 7 --crop bridge:water.bridge@2,10`, the west footbridge with the stream bank, a road and grass. |
| `diff/level-N-{day,night}.diff.png` | The new capture against the vector baseline from before this task, red where a pixel moved by more than 8 levels. The `day-2300` diffs are byte for byte the `day` ones and are not kept twice. |

## How a tile meets its neighbour

Each tile is baked over its rect grown by `GROUND_BLEED` (0.5 dp) on every side, and drawn at that same grown box (`bled` in `ground.ts`) by both renderers. The image is never rescaled to make the overlap. Neighbours overlap by 1 dp of identical pixels, so no antialiased tile border is ever shown. The tile plan is 255 dp so a baked tile stays at 1024 px (15 tiles). `village-engine-stream` checks the translation exactly, with no tolerance: the bled draw holds the plain draw's pixels at the stream's cells, moved by 2 px.

## What moved, measured

`diff` against the vector baselines, before `--update`: 2.15 % of the frame at level 1 by day, 2.08 % at 3, 1.37 % at 6, 1.34 % at 9 and 1.20 % at 12; by night, 1.70 / 1.50 / 1.08 / 1.06 / 0.94 %. Every red pixel inside the frame is on a material edge: the outline of every road, the stream's bank and band, the field furrows, the scalloped island rim and the paved square's joints. The vector was antialiased by the browser at the frame's scale, the bake by the rasteriser at 4 px per dp and then resampled to about 2.6, so the edge pixel's tone moves by a few levels, not its place. Inside the frame the red lines trace curves, and none of them is the straight horizontal or vertical line a tile seam would leave. The one straight red line is the frame's own edge: column x = 0 and x = 1078, over the ground's height. The atelier darkens its outermost pixel column, and it already did on the old baseline (level 6 by day: x = 0 reads 66,79,62 at y = 1200 on both). At x = 1078 that darkening now reaches higher up the ground's span (58,73,57 at y = 1200, was 74,84,66; it was already 58,72,57 at y = 1500). It is one pixel at the screen edge, and the same darkening is on the old vector capture.

## Where a softness or a seam shows

- **Seam, opening zoom.** None, at levels 1, 6 and 12, by day and by night.
- **Seam, deepest zoom.** None in the six `deep-*` crops.
- **Softness, deepest zoom.** The tiles are baked at 4 px per dp and the deepest step shows 7. The stream's bank and the road edges are about 2 px soft in the `deep-*` crops, and the bank steps faintly where it runs diagonal (`deep-level-1-night.png`, under the footbridge). Fill colours, the band inside the stream and the grass tones are the vector's.
- **Opening zoom.** No softness seen.

## Style bible §13 rows checked

- **Row 3, three value tiers** (paths lightest, then buildings, vegetation darkest; range ≥ 0.25): the paints are unchanged, so the range is what it was before this task (0.169 at level 12 day, under 0.25). That is G8's painted ground, not a regression.
- **Row 7, no straight material edge longer than a cell**: met. The unscaled bleed leaves no tile border on screen.
- **Row 6, the ground is drawn** and **row 12, the night keeps its tiers**: unchanged (same paints, same night set).

The rubric's look rows (`village-loop/rubric.md`) are about content and composition, and this task changes neither.

## Cost

`profile`, level 12, ground layer: paths 306 → 56, drawn Svg screens 3.52 → 1.35, decoded MB 3.4 → 43.6 (15 tile images at the rest decode). `budget`: level 12 rich `pathViews` 58 by day and 63 by night, ceiling 70 (63 plus 10 %), `svgDrawnScreens` 1.92 at most (ceiling 2.12). `profile`'s `budget` step rose from 1.86 to 3.00 (calibration ratio): the 15 tile entities walked by the budget cost about 1.2 ms of a 6.4 ms call, measured with and without them. Whether 40 MB more of decoded pixels beats 250 fewer native views on the open is for the phone to say, at G7's next perf report.

## Shadows

- **Which tile shows a shadow** is shipped by `generate-shadows.ts`: each stage's `tiles` lists the baked tile ids its polygon actually enters (exact clipping, not its box). Ground looks them up, and computes no geometry at render.
- **A shadow fills its tile under the shadow clip, not the island**, as png's shadow layer always did. Measured on every level: levels 1 to 7, every shadow vertex lies on the island. At levels 8 to 12 one shadow leaves it, the bridge's (`building:high_road`): 2 of its 4 vertices, 1.72 dp past the island edge, over the bridge's own river art, where a bridge's shadow belongs (looked at in a `png` crop). `engine-scene-shadows` pins exactly that, so any other shadow leaving the island fails.

## Open points

- **`distinctDecodePairs` ceiling 26 → 30**, with no margin: the baked tiles add four (asset, decode size) pairs, one per tile size (full, last column, last row, corner). A ratchet sits at the measured value; SPEC.md still reads "≤ 26, ratchet" (not this task's to edit), asked in `questions/G7-05.md`.
- **Decoded memory has no ceiling yet**: the ground layer decodes 43.6 MB at level 12. To measure against the PSS target on the phone.
- **CI has no renderer.** The tests that decode the shipped webps (png's pixels at the stream's cells, the baked bytes) run only where `npm run render:setup` was run. CI still proves the bake's input: the bled draw equals the plain draw moved by the bleed, and the input digest of every tile matches the shipped one.
