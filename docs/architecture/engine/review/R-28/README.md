# R-28 review: the old man asleep sits against a wall

## What changed

The `old_man_asleep` story's seats moved in `content/village/placements/inhabitants.json` from `[11,9]`, `[12,10]` (by the fire, air behind) to `[7,9]`, `[6,10]`, two of the walled cells R-24's attempt 1 found (its third, `[7,8]`, is a road's corner cell, never free, so it was never played or checked and is left out); `npm run content` regenerated `content/village/generated/kinds/inhabitants.ts`. The `shortcut:` comment in `placements.ts` is gone, and so is the story's exemption in `engine-behaviour-placements.test.ts`: the test "every asleep figure, the story's included, leans on masonry" now checks the story's figure too, levels 1 to 12, days 1 to 10 (green). The story test reads its seats from content instead of a copy.

In the default CLI village (day 1) the story plays at `[7,9]` at levels 5, 6, 9 and 12, against the tent and its weapon rack, beside the hall's statue. The fire (`place:fire`, `[12,10]`, `[11,11]`, `[13,11]`, `[12,12]`) is about five cells east: no cell of the fire place has masonry behind it at any level (R-24 question, option 2), so the old man sleeps against the nearest wall rather than by the fire. The story keeps `"at": "place:fire"` in content, but a story with seats plays on its seats only (`homeOf`, placements.ts), so `at` no longer says where he sits; the `crop-fire-*` names keep the task's naming.

## Files

| File | What it is |
| --- | --- |
| `crop-fire-png-<light>.png` | `engine png --level 6 --light <light> --scale 4 --crop inhabitant:champion@7,9`: the old man's own box |
| `crop-fire-wide-png-<light>.png` | `engine png --level 6 --light <light> --scale 3`, cut to scene dp x -128..32, y 110..240 around his feet (-48, 204) |
| `crop-fire-atelier-<light>.png` | `engine render --map --level 6 --light <light>` (the app in the atelier), the same window (1.30 px per dp, the png frame's own size ratio), scaled up 3x with nearest pixels |
| `level12-{west,square}-png-day.png` | level 12, day, R-24's `west` and `square` windows, for the two watch items of DECISIONS.md |
| `level-{6,9,12}-*.diff.png` | `engine diff` against the R-24 baselines, copied before `--update` |

## Figures seen

- **Level 6, day and night, png and atelier**: the hooded old man sits on the grass at the foot of the tent's weapon rack, the red-striped bench at his shoulder and the hall's statue to his right. His back is against painted things on both renders; he no longer floats. Feet and contact shadow on the ground, nothing hides him. Png and atelier agree on his place and size (`agree` ok, max 0.033 px).
- **Level 12, day** (square window, top left): same seat, against the larger tent's base, next to an armoured champion; reads as seated against it.
- **Watch items** (DECISIONS.md, G6-34 round 2): the reader behind the west wall and the box carrier under the statue stairs are gone from day 1 at level 12. The new seat list changes the day's shuffle, so the random figures moved (see the diffs); the west window now shows a figure with a basket in front of the wall, feet visible, and nothing stands under the statue stairs.

## Style bible §13, rows checked

- **Row 8** (nothing stands on a visible base), read for figures: the old man's asleep pose now has masonry behind it at two heights above the feet (`leans`), tested for every asleep figure at levels 1 to 12, days 1 to 10. No figure's feet stand on a building's painting (R-24's rule, still green).
- **Row 13** (figures small and dark): unchanged size; by night his robe reads slightly warmer than the blue ground, the same for every figure (night palette, G8).
- **Row 14** (depth from overlap): he is drawn after the tent and before the statue's plinth, as the cells say.
- **Row 12** (night is a palette): unchanged.
- Rows 1 to 7, 9 to 11: untouched; the change is figures only, 0.20 to 0.37 % of the frame at levels 6, 9 and 12.

## Rubric (`docs/designs/village-loop/rubric.md`)

- Finish: one floating figure fewer; the old man reads as resting against the tent.
- Style, magic and life, personal: unchanged (still frames, same art).
