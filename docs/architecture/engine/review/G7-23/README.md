# G7-23: png draws the WavePlan

`png` now draws the wave the app plans: traders at their plan position with their idle or walk sheet and a contact shadow, animals on their loop (first frame of their sheet, as the app's clip shows), birds by day in the air layer, fireflies by night as the warm dot they already were. Ground actors are interleaved among the objects layer's static entities by the segment rank `planWave` took from `mergeRanks`, so a walker behind a building is drawn under it.

`png --day <d> --wave <n> --t <ms>` picks the plan: day `d` (default 1), the `n`-th wave since mount chained from wave 0 as the app's `useWave` chains them (default 0, the one the app plans first through `waveInputFor`), and `--t` in ms into that wave. Without a level (a `--building` render) there is no plan and png draws what it drew before (the G4-17 and G4-20 hashes are unchanged).

`agree` compares the actors' boxes too: the bridge's `boxes()` reports each wave actor's host box by its id, png's side is `actorBoxes(appWave(level, "day"), "day", 0)`. Run on 2026-11-19: `ok: true`, max delta 0.033 px, actors counted among the entities at the five levels.

## Captures

All at level 12, day 3, wave 0, `--t 7500` unless said.

| File | What it shows |
| --- | --- |
| `png-level-12-day-t7500.png` | The opening frame by day. Drawn: the herbalist and the champion on their walk sheet, the sage, farmer, minstrel, smith and watcher idle, two hens and the cat on their loops. The dragon has no art and is left out, as in the app. Day 3's wave plans no bird (day 1's plans three, checked in the atelier probe and in the tests). |
| `png-level-12-night-t7500.png` | The same instant by night: the same ten figures, dimmed by `nightFigure`, door glows where a trader stands at a door, and the two fireflies of the plan as warm dots over the air layer. No bird at night. |
| `contact-level-12-day.png` | Six instants by day (0, 2.5, 5, 7.5, 10, 12.5 s), the island cropped at scale 2. The three walkers (champion, herbalist, minstrel) change place between cells: the champion crosses in front of the south wall at 10 s and stands by the arena at 12.5 s; idle traders and animals keep their place. One still frame would not prove motion; this sheet does. |

## Style bible §13 rows checked

Measured on the village band of each capture (rows 33 % to 72 % of the height), luminance p10-p90, near-black under 0.08, saturated above 0.5 with value above 0.3.

| Row | Day | Night | Note |
| --- | --- | --- | --- |
| 3 value range (>= 0.25) | 0.19 | 0.11 | Above the G5 baseline (0.15 / 0.08), still under the target. Unchanged by this task: the figures are a few hundred pixels. |
| 4 near-black (12 to 20 %) | 0 % | 0.7 % | As the baseline: the painting, not this task. |
| 5 saturated, warm (5 to 15 %, 80 % warm) | 1.3 %, 100 % warm | 3.0 %, 13 % warm | Night's saturated pixels are the blue veil and the river more than the lights. |
| 1 largest flat colour (<= 10 %) | 5.6 % | 36.5 % | Night's flat is the empty sea around the island in the framed cover. |
| 13 characters small and dark | yes | yes | Each figure is about a door high, darker than the path; by night they read as silhouettes. |

The rows are the painting's and stay where G5 left them; nothing this task draws makes one worse. Rubric (`docs/designs/village-loop/rubric.md`), life: png now shows who walks where, so a door glow lights somebody (DECISIONS 2026-11-14).

## Known limits

- A trader's gesture bob (`gestureY`) moves its figure and shadow as in the app; the gesture's rotate and scale and the tap facing mirror are not drawn, so inside a work segment png is off by them. `agree` runs at t 0, where none plays, and compares actors by day only (a firefly is a dot, with no box on png's side).
- `--day` and `--wave` change nothing on a `--building` render (no plan). png plans at standard quality, as the app does; `wave` plans at rich, so the two commands can list different actors for the same flags.
- The sheet and rank are read at `t` itself; the app commits them at its step times (up to the 120 ms rank lead earlier).
- `segmentAt`, `sheetOf` and `placementAt`'s order live in `components/`, which `tools/` may not import: `tools/engine/png/actors.ts` mirrors them, each with a comment naming the app function, and the tests compare png's choice against the app's own functions.
