# G8-01: the day rays out

DECISIONS 2026-11-17, "The style bible's §13, settled", ruling 3: content closes the frame, and the edge mist and the light rays go. This task removes the `rays` ambiance entity from both renderers (`src/engine/lighting`, `components/village/engine/layers/Ambiance.tsx`, `tools/engine/png/draw.ts`), its cost rows (`AMBIANCE_COSTS.rays`, `DIMMED_COSTS.rays`), and re-bases the day baselines once.

## The files

| File | What it is |
| --- | --- |
| `diff-level-{1,3,6,9,12}-day.png` | `engine diff`'s diff images, copied from `.cache/engine-diff/` before `diff --update`: the changed pixels in red over the dimmed old baseline. |
| `level-{1,6,12}-day.png` | The new day baselines (atelier, `render --map --level N --light day`, 1079 × 2399), as `diff --update` wrote them. |
| `level-{1,6,12}-night.png` | The night baselines, unchanged by this task, for comparison. |

## What `diff` said before the update

| Baseline | Changed share |
| --- | --- |
| `level-1-day` (and `-2300`) | 12.8 % |
| `level-3-day` (and `-2300`) | 11.9 % |
| `level-6-day` (and `-2300`) | 9.7 % |
| `level-9-day` (and `-2300`) | 8.7 % |
| `level-12-day` (and `-2300`) | 8.3 % |
| every `night` | 0 |

Only the day baselines moved, and the `day-2300` files stay byte for byte their `day` file. In every diff image the red is the three slanted bands and nothing else: no building, ground tile, shadow or vignette pixel changed outside them. A second `diff --json` after the update returned `ok: true`, every `changedShare` 0.

## What the frame shows where the rays were

Looked at whole: `level-1-day.png`, `level-6-day.png`, `level-12-day.png`, `level-6-night.png`, `diff-level-6-day.png`.

- Where the three pale diagonal bands crossed the frame (one through the left third, one through the centre of the village, one through the right third, each running diagonally across most of the frame's height), there is now the flat olive forest floor under the warm day wash, and the village's own paint: roofs, wall, roads and stream read in their own value, no longer lifted by a band across the black hall and the square at level 6.
- The vignette is still there and still faint: the frame darkens slightly toward its corners. The cloud shadows are not in these stills (the atelier render is `still`); they are not touched by this task.
- The night is identical, as it should be: the rays were a day-only entity.

## Rows checked (style bible §13, rubric)

| Row | Verdict | What the captures show |
| --- | --- | --- |
| 1, full frame | not met | The top and bottom thirds are one flat olive colour, far above 10 % of the image. Without the bands this reads plainer than before, which is the honest state: the rays were covering an empty frame, not filling it. |
| 10, framed by content | not met | Nothing cuts the frame's edges; the corners are darkened by the vignette alone. Ruling 3 now says this is content's job (fields, hedges, copses, smoke cut by the edges), which G8 step 1 owes. |
| 12, night palette | unchanged | Night captures are the G7 ones, byte for byte. |
| Rubric, finish | met for this change | No band edge, no seam, no draw-order error appears where the rays were removed. |

The empty thirds are not this task's to fill; it only takes away the light that was standing in for content, so step 1 is judged on rows 1 and 10 against a frame with nothing faked.
