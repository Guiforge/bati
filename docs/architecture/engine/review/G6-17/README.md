# G6-17 review: roads drawn

The ground tiles now draw the road entities G6-15 put in the scene, in vector, one look per
street rank (`ROAD_LOOKS` in `src/engine/scene/art.ts`): beaten earth, stones, paving, and the
paved square's stones and joints clipped to the paving. `engine png` draws the same paints.
Design defaults and follow-ups: `docs/architecture/engine/questions/G6-17.md`.

## Files

| File | What it is |
| --- | --- |
| `level-{1,3,6,9,12}-{day,night,day-2300}.diff.png` | `engine diff` before `--update`: red where a pixel moved against the G5-22 baselines |
| `level-1-day.png`, `level-6-{day,night}.png`, `level-12-{day,night}.png` | the re-captured atelier baselines (`baselines/engine/`), copied here |
| `png-level-6-{day,night}.png` | the same levels drawn by `engine png`, no browser |

## Only roads moved

`engine diff` before the update: every image changed on 1.0 % to 1.4 % of its pixels
(level 1 day 1.01 %, level 3 day 1.38 %, level 6 day 1.15 %, level 9 day 1.09 %, level 12 day
0.99 %; night a little less, the 23:00 day-only frames the same as day). In every diff image the
red is the street network and the square, nothing else: no building, tile edge, shadow, stream
or sky moved. After `--update`, `diff` is clean.

## What I see

- **Level 1, day.** The camp: narrow earth streets between the tent, the woodshed, the well and
  the fire, crossing the stream on both bridges. The west and north exits go on past the island
  over the world floor, as the spec's exit roads ask.
- **Level 6, day.** Earth streets at the rim, stone streets further in, and the paved square
  inside the walls with its stones and joints. The paving stops at the square's blob, it does
  not spill as a diamond over the grass.
- **Level 6 and 12, night.** The streets keep their three ranks in the night tokens and read as
  paths; the square's joints stay faint.
- **png against the app.** `png-level-6-night.png` shows the same network, ranks and square as
  `level-6-night.png` from the atelier.

## Style bible §13 rows checked

| Row | Verdict | What I saw or measured |
| --- | --- | --- |
| 3, three value floors, paths lightest | **not met** | road luminance: earth 0.29, stones 0.35, paving 0.37 by day, grass `isoPre` about 0.29; earth reads barely above the grass, and buildings stay lighter. The night tokens are 0.25 to 0.29. A G8 look task (painted ground) |
| 6, the ground is drawn (ink marks inside, no outer outline) | partly | the square has its joints; no ink outline on any band (DECISIONS 30/10); earth and stones carry no marks inside |
| 7, no material edge is a line | not met | every street edge against the grass is a clean vector edge; the pebble band is G8's |
| 12, night changes palette | holds for roads | the streets switch to their night tokens, no veil over them |

Rubric (`docs/designs/village-loop/rubric.md`): the streets now say where the village goes,
which the G5 captures lacked; their surface is flat, and the textured earth and stones of the
legacy map come back with G7's raster tiles (questions/G6-17.md, question 1).

## What looks wrong

- Flat road colours: a step back from the legacy textured earth and stones until G7 bakes the
  ground. Not to be read as the final look.
- No end stone where a street leaves the island (`bornesDeRue`): nothing draws them yet.
