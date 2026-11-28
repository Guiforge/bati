# G6-20 review: inhabitants placed in composeScene

Captures from `npm run -s engine -- diff` (the atelier render, before `--update`) and `engine png --crop building:campfire --scale 3` (the square), by day and by night:

| File | What it is |
| --- | --- |
| `level-{1,6,12}-day.png`, `level-{6,12}-night.png` | the new map, as now in the baselines |
| `level-*.diff.png` | the difference to the old baseline: only the figures light up |
| `crop6-square-{day,night}.png`, `crop12-square-{day,night}.png` | the square and the campfire at 3x, where most figures stand |

Changed share of the frame per baseline: 0.04 % (level 1) to 0.18 % (level 12), the figures alone.

## What I saw

- Level 6, day: two armoured champions stand on the paving in front of the hero's hall, two minstrels on the square by the fountain and the campfire. Each stands with its feet on its cell centre; the tripod and the campfire draw in front of the figures behind them and behind those in front. No figure draws over a building in front of it.
- Level 12, day: two dark-robed minstrels stand on the paving by the fountain, on the left of `crop12-square-day.png`; the square's centre is behind the archery range's mythic tornado and targets, so little of the square's life shows there. Others stand by the arena, the gate and the farm. The talking pair, at (12,13) and (12,14), draws the front-facing idle sheet, so it does not yet read as a pair.
- Night: content still sets every actor's night sheet to the day image, so one night pass on figure bodies (`nightFigure` and `NIGHT_FIGURE_BRIGHTNESS` in `src/engine/scene/art.ts`, read by the PNG compositor and by `EntityView`) darkens them until night sheets exist. The night baselines and crops show them dark under the blue night, no longer stickers.
- Full map at level 12: the figures are a few pixels tall at the map's opening zoom and read as dots; they show in the crops.

## Style bible §13, rows checked

- Row 13 (small and dark on a light path): size is met, about a door high (the champion beside the hall's door in `crop6-square-day.png`). "On a path" is met by the figures on the square's paving; those by a building stand on grass. Darker than the path: by day the robed minstrels are, the armoured champions are lighter grey than the paving's dark joints and about the paving's tone. This is a visual reading, not a measured luminance.
- Row 12 (night is a palette): met for the figures by the shared night pass; real night sheets stay content work (questions file, attempt 2 item 4).
- Row 14 (depth by overlap): the figures add overlaps (the tripod in front of the champions at level 6); nothing is drawn out of order.
- Rows 1 to 11 are untouched: the figures are 0.2 % of the frame at most.

## Rubric (`docs/designs/village-loop/rubric.md`)

- Style 6: the same ink and scale as the buildings.
- Magic and life 4.5: people now stand on the square and by the buildings, but they are still (walkers are G6's other tasks), and at level 12 the dense art leaves few uncovered cells, so the placement changes little from day to day.
- Personal 4: the trade comes from the nearest building; the vocation is not read yet.
- Finish 5: grounded and correctly ordered; there is no contact shadow under a figure (G6-25), and the rest poses draw the idle sheet until G6-34 registers them as actor sheets.

The reduced-motion party (`partyGathering`) has no CLI flag; its placement is held by `__tests__/engine-behaviour-placements.test.ts` at levels 6 and 12, not by a capture.
