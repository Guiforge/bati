# R-24 review: contact shadows under rest figures and animals, the figure off the stone block

## Files

| File | What it is |
| --- | --- |
| `crop-<where>-png-<light>.png` | `engine png --level 12 --light <light> --scale 3`, cut to a window about four figures wide |
| `crop-<where>-atelier-<light>.png` | `engine render --map --level 12 --light <light>` (the app in the atelier), the same window, scaled up 3.16x with nearest pixels: the atelier frame holds the whole island at about 0.95 px per dp, so a figure is about 35 px there |
| `level-*.diff.png` | `engine diff` against the R-23 baselines, copied before the first `--update` |
| `level-{9,12}-*.round2.diff.png` | `engine diff` after the pair fix (one shadow under a talking pair), against the first update |
| `level-{6,9,12}-*.round4.diff.png` | `engine diff` after the asleep-pose fix (audit 2), against the third update: level 6 moves 0.10 %, levels 9 and 12 about 0.017 % |
| `level-6-*.round5.diff.png` | `engine diff` after attempt 2 put the story's seats back (see Row 8 below), against the fourth update: level 6 moves 0.10 %, the old man asleep at the fire is back |
| `level-{3,6,9,12}-*.round3.diff.png` | `engine diff` after the audit fix, against the second update: the lower half of each animal's shadow, clipped before with its sheet (0.0002 to 0.0004 % of the frame) |

Windows, in scene dp at level 12, default CLI village, day 1: `square` x -110..90, y 160..340 (the fountain and the archery range); `west` x -290..-80, y 100..340 (the well and the wall); `grove` x -60..160, y -110..110 (the quarry under the water wheel, where round 1 saw the seated figure). The atelier windows come from a measured fit (wizard tower, arena and druid grove as anchors) and sit within a few px of the png ones. The atelier also draws the wave (walkers and animals), so it shows a figure or two more than png.

## What changed

- Every rest figure carries `traits.contact`, the walker's ellipse (`footShadow`: 0.35 of the frame width, 0.4 as tall, centred on the feet), set by `composeScene` and drawn by EntityView in the app and by `drawScene` in png from the same box. A talking pair is one painting, so its drawer carries one shadow twice as wide and the quiet member none. Animals draw the same shadow in their plan host (png draws no wave); the host no longer clips, a wrapper clips the sheet to its first frame, so a cat's or a mouse's shadow (feet on the frame's bottom edge) shows whole. The budget counts one View per `traits.contact` and three per animal (host, shadow, clip).
- The seated figure of round 1 was the asleep pose (it needs a wall beside it) put next to the druid grove / quarry: the cell was free on the grid, but its feet stood on the painting of a building drawn behind it. A cell whose feet point lies on an opaque mask pixel of a building drawn behind it is no longer free (`placements.ts`). At level 12 that figure is gone from there, and the day's draws move the other figures too.

## Figures seen (level 12, day 1)

| Where | Figure | Shadow | Ground |
| --- | --- | --- | --- |
| square | the talking pair (minstrel), on the paving south of the fountain | yes, one dark ellipse under both, by day and by night | reads: both feet on the shadow, on the paving |
| square | armoured champion (idle), on the archery range's dirt, top left | yes, an ellipse at the feet | reads |
| square | the seated champion of round 1 (asleep, floating in front of the stairs) | n/a | **gone**: the asleep pose is only played where a building drawn behind has opaque masonry just above the feet and at mid-body; a figure with a book now stands there, shadow and ground read |
| square | minstrel (idle), in front of the standing figure | yes, mostly covered by the seated figure | reads |
| west | champion reading, between the well's stairs and the wall | covered: the wall hides the feet (cover rule, under 30 %) | reads as behind the wall |
| west | champion with a basket, on the grass south of the wall | yes, faint on the grass by day, nearly lost by night | reads |
| west | armoured champion (idle), right, on the dirt by the tent | yes, clear | reads |
| grove | farmer (idle) by the bridge over the stream | yes, clear by day, faint by night | reads |
| grove | armoured champion, bottom right corner, half in frame | yes | reads |
| grove | the quarry's hanging stone block under the water wheel | n/a | **empty**: nobody sits on it any more |

By night the shadow keeps its shape but the ground is as dark as it, so it reads less; that is the night palette (row 12, G8), not the shadow.

## Style bible §13, rows checked

- **Row 13** (figures small and dark on a light path, about a door high): unchanged size; the shadow adds a darker footing that makes the figures on paving read as standing there. Met by day; at night the figures and their shadows sink into the ground (row 12 weak, as in G6-34).
- **Row 8** ("nothing stands on a visible base"), read for figures: the stone-block figure is gone, and no rest figure's feet stand on the painting of a building behind it (tested at levels 1 to 12, days 1 to 10). The random asleep pose needs masonry of a building behind the figure at two heights above its feet (`leans`, placements.ts, tested levels 1 to 12, days 1 to 10). The `old_man_asleep` story keeps its seats [11,9],[12,10], where only air stands behind: moving them in `inhabitants.json` needs its generated mirror `content/village/generated/kinds/inhabitants.ts`, outside this task's writes, so the old man still floats at the fire at level 6 (not in the level-12 crops). The fix is one line of content once the mirror is in scope, see `questions/R-24.md`.
- **Row 14** (depth from overlap): the reader behind the wall and the minstrel behind the seated figure are drawn in the right order; shadows sit under their figure and over the ground.
- **Row 12** (night is a palette): unchanged; the shadow is drawn in the figure's host, so it takes the same night darkening in png and in the app.
- Rows 1 to 11: untouched; the change is 0.35 % of the level-12 frame at most.

## Rubric (`docs/designs/village-loop/rubric.md`)

- Style 6: the shadow is the walker's, the same flat veil token as the other painted shadows.
- Magic and life 5: still frames; nothing moves that did not.
- Personal 4: unchanged.
- Finish 6 (from 5): the figures no longer look pasted on by day, the stone-block figure is gone; the night readability remains.
