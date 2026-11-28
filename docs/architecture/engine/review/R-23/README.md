# R-23 review: the camera frames the built village

Round 2 for the look verdicts of G6-17, G5-22 (4.05/10) and G4-19 (6.4/10), whose first fix was "the village fills
the frame". The opening frame was the whole island at every level (`frameScene(scene.bounds, …)`, and `Scene.bounds`
is the ground area since G4-10), so the level-1 camp was a dot. It is now `frameScene(openingBox(scene), area, zoom)`:
`openingBox` is the union of the poses of the shown buildings (the scene bounds when none shows), and the zoom is
`zoom.frameMargin` (0.92, from `layout.json`, the legacy `MARGE_CADRAGE`) times the zoom that fits that box, capped at
the last step. The zoom floor and the half-the-island clamp still read the island, so the player can still pinch out
to the whole of it, and the double tap goes back to this frame. The app (`VillageMap`), the atelier (which mounts it)
and `engine png` (`runPng` draws a map on the framed cover of the calibration phone, 1080 × 2400 at 2.625) use the one
function, so the two renderers now show the same frame. The G4-19 images predate G5-34 and G5-36; these replace them.

The tighter cover is shorter than the day rays needed at low levels on short and landscape mounts, so `Ambiance`
now sizes each ray band to `(cover.h - w·|sin a|) / cos a`, centred (questions/R-23.md, answer 2): the tilted band
stays inside the cover at every mount. The round-1 judge saw png without rays; png draws them now, on the same frame,
and both renderers size the bands through one function (`slantedBandLength` in `camera.ts`).

## Files

| File | What it is |
| --- | --- |
| `level-{1,6,12}-{day,night}.png` | the atelier (`render --map`), the re-based `baselines/engine/` copied here, 1079 × 2399 |
| `png-level-{1,6,12}-{day,night}.png` | `engine png --level N --light L`, no browser, 1 px per map dp, the same frame |
| `diff/level-{1,3,6,9,12}-{day,night}.diff.png` | `engine diff` before `--update`: red where a pixel moved against the baselines as of R-24 (the `day-2300` diffs were byte-identical to `day` and are not kept) |

## Why every baseline moved

`engine diff` before the update: day 28.6 to 33.0 % of the pixels changed (level 1 33.0 %, 3 28.6 %, 6 28.8 %, 9 30.2 %,
12 30.5 %), night 17.2 to 21.9 %, `day-2300` the same as day. Nothing on the map changed: the camera did. Every level now
opens closer, on its buildings, so every pixel of the village moved and grew. After `--update`, `diff` returns ok with
every share at 0. The rays moved too: each band is now shorter and centred in the cover instead of cover-tall from its top.

## What I see

- **Level 1, day.** The camp (tent, woodshed, well, campfire, training dummy, four villagers) spans the width of the
  phone, centred; the stream with its two footbridges crosses above it. Before, it was a small patch in the middle of a
  sage page. The upper and lower thirds of the frame are the world floor under the veil and the diagonal rays.
- **Level 1, night.** The same frame under the blue veil; the campfire is the one warm point.
- **Level 6, day and night.** The walled village fills the width: hall, smithy, windmill, barn, oak, quarry, the wall's
  two runs and the lone wizard tower at the east edge. At night two lamps by the oak and one villager's lantern are the
  warm lights, everything else is blue.
- **Level 12, day and night.** The full village edge to edge: the amphitheatre on the west, the waterfall gatehouse,
  the flame-spiral tower, the horned windmill, the dragon mine, the wizard tower at the east edge.
- **png against the app.** Same box, same centre, same aspect at every level: the png and the atelier images overlay
  once scaled by 2.083 (1079 / 518 at level 1). `agree` reports every entity within 0.034 px at levels 1, 3, 6, 9 and 12. By night png lays the veil
  on the whole canvas, as the app sizes it to the mount; png has no vignette (no SVG filters, SPEC Scene to PNG), so its
  night is flatter at the edges than the atelier's.

## Style bible §13 rows checked

The same rows G6-17 read, plus row 2, which this task is about. Measured on the atelier captures with a script over the
PNG pixels: luminance Rec. 709, "near black" below 0.06, "saturated" above 0.5 HSV saturation and 0.25 value, "flat" the
largest share of one colour quantised to 5 bits per channel (coarse: it counts a smooth veil as one colour).

| Row | Verdict | What I saw or measured |
| --- | --- | --- |
| 1, full bleed (no flat colour above 10 %) | **not met** | the largest flat colour is 56 to 60 % by day and 40 to 42 % by night: the portrait frame is width-bound, so the thirds above and below the village are world floor and veil. Painted ground and world are G8 |
| 2, the village fills the frame (built box ≥ 60 % of the width) | **met** | 92 % of the width at every level 1 to 12, the binding axis, asserted per level in `__tests__/engine-camera.test.ts` at the calibration area; was 41 % (level 1) to 68 % (level 12) of an island frame before |
| 3, three value floors, p90 − p10 ≥ 0.25 | **not met, better** | day 0.06 to 0.07 (G6-17's level 1 day: 0.035), night 0.02 to 0.03. More of the frame is village, but the ground is still flat vector. G8 |
| 4, black is a colour (12 to 20 % near black) | not met | 0.0 % by day, 0.1 % by night |
| 5, one warm accent family (5 to 15 % saturated, 80 % warm) | not met | 0.1 to 0.5 % saturated by day, all warm (roofs, fires, flames) |
| 6, the ground is drawn | partly, unchanged | square joints only; earth and stones carry no marks |
| 7, no material edge is a line | not met, unchanged | the street edges against the grass are clean vector edges |
| 12, night changes palette | **not met** | p90 − p10 of 0.02 to 0.03; the saturated pixels (86 to 94 %) are the blue veil, not warm. The night palette is G7 |

Rubric (`docs/designs/village-loop/rubric.md`): the frame now reads as "my village" at every level instead of a map
with a dot; it fixes the first item of the round-1 verdicts and nothing about the art.

## What still shows (not this task: questions/DECISIONS.md, 2026-11-12, G7 and G8)

- The night is a veil, not a palette (row 12).
- The ground is flat vector, the street edges are lines (rows 6, 7), and the world above and below the village is one
  flat floor (row 1).
- No corner decor closes the frame; the day rays are the most visible thing in the empty thirds (row 10).
- At level 1 the stream and the north road run off the frame's edges above the camp; at level 12 the wizard tower sits
  on the east edge, inside the 4 % margin.
