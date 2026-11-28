# G8L-26 paint list: ground and yards the final layout left wrong

The layout is frozen after G8L-26. Everything below is ground paint: `content/village/map/ground-paint.json` with its
`plots-lNN`, `rim-lNN` and `dressing-*` sources in `content/village/paint/ground/`, and the G8L-15c yards in
`content/village/paint/yards/` (`yards.json`). None of these plots move again. Cells are `[gx, gy]`, and a plot is its
footprint's corner. "Levels" says where the error shows.

## Buildings: old patch to erase, new yard to paint

| # | building | old plot | new plot (footprint) | levels | what is wrong |
|---|---|---|---|---|---|
| 1 | well | [7,14] | [8,9] (1x1) | 1-12 | Its yard and trodden earth (yard, plots-l01, dressing-l01 and l01-03) are still at the far south-west, which is now empty grass. The new plot, beside the main street at the hall's south-west corner, has no yard. |
| 2 | training dummy | [7,0] | [4,1] (1x1) | 1-12 | The old yard is at the camp's north-east corner. The new plot stands on the quarry's old rock-dust yard. |
| 3 | tent | [5,8] | [3,8] (2x2) | 1-12 | It moved two cells west. Its yard is off by as much: the old east half is bare, the new west half is grass. The old man sleeps against its east and south faces ([5,9], [4,10]). |
| 4 | farm | [-1,4] | [-2,2] (2x3) | 3-12 | The old yard and vegetable plot are two cells south. The new plot, on meadow beside the north street, has none. Its hay, sacks, henhouse and scarecrow stayed south of it ([-3..-2, 5..6]), where the hens now walk ([-1,5], [-1,6]). |
| 5 | quarry | [3,0] | [6,-1] (2x2) | 3-12 | The old rock-dust yard now lies under the dummy (see 2) and the tower's lane. The new plot, east of the dummy by the old dummy corner, has none. |
| 6 | sacred grove | [-3,-5] | [0,-6] (2x2) | 5-12 | Its stone-ring yard lies under the monument's square now, and shows bare from 5 to 9, before the monument. The new plot, the tower's old plot east of the north street's head, carries the tower's stale yard. |
| 7 | wizard tower | [0,-5] | [4,-6] (1x1) | 4-12 | Its yard was stale before this task: it was painted for [1,-8] (G8L-18c), so there is paint at [1,-8] and none that fits [0,-5]. The new plot is across the stream's head on the plateau's meadow and field edge. It has no yard, and neither does its lane. |
| 8 | monument square | decor at [0,-7] | decor at [-3,-5] (paving from the canvas, about [-4..-1, -5..-2]) | 10-12 | The painting brings its own flagstones; under it lies the grove's old yard (see 6), which may show at the edges. Nothing should be painted at [0,-7] any more. The arena's approach (gy -6) runs under the square's back corner. |

The champion arena did not move; its yard is right.

## Paths turned to grass, paths added

| # | cells | levels | what is wrong |
|---|---|---|---|
| 9 | [8,14] [9,14] [9,15] [10,15] [11,15], and the ring west of it [6..9,13] [6..8,15] | 1-12 | The well's old track and ring are grass in the map now. Any earth painted along them (dressing-l01, dressing-l01-03) is a dead track. [12,14] and [12,15] stay a path: they are the south road to the rampart's gap. |
| 10 | [5,1] to [5,-6] (the tower's lane), [7,1] (the quarry's door) | 3-12 / 4-12 | New path cells. The road bands draw them, but the paint under them is meadow. |
| 11 | [0,-4] | 5-12 | It was the tower's spur and is now the grove's door. |

## Island outlines (rims)

| # | source | levels | what is wrong |
|---|---|---|---|
| 12 | rim-l01 | 1 | The island lost 46 cells and gained 17, shrinking to the camp: the well's south-west lobe and its path are gone. The painted rim follows the old outline. |
| 13 | rim-l02, rim-l03 | 2-3 | Lost 23 and 21 cells, gained 14 and 13, around the old and new farm, tent, dummy and quarry plots. |
| 14 | rim-l04, rim-l05 | 4-5 | Lost 33 and 11 cells, gained 27 and 26: the tower's plateau joins, the grove's and the farm's ground moves. |
| 15 | rim-l06 to rim-l08 | 6-8 | Lost 9 cells each, and 4 gained at level 6, at the north street's head and on the plateau. |

Levels 9 to 12 keep their outline (rim-l09, rim-l10); only the yards inside them change.

## Level 1: making the fire the heart without moving it

The fire stays at [12,11], at the bottom of the level 1 camp: 68 % across and 93 % down the buildings' extent (report,
section 3). The hall, tent, well and dummy stand north and west of it, because the fountain, forge, armory, wall and
square fill every other side at later levels. What paint can do, at levels 1 to 3 (the `dressing-l01*` layers):

- **A lit yard.** A wide warm-earth clearing round the fire, about three cells across, trodden and sooty, brighter
  than the meadow and reaching up towards the well and the hall. It makes the fire the largest warm shape on the screen.
- **Logs and seats.** Logs, stumps and a bench in a ring on the yard's rim, facing the fire. The three walkers already
  stand there (the square's walk targets). Use the north side, the one turned to the camp, so the ring reads from the hall.
- **Paths that converge.** The camp's tracks (the main street on gy 10, the well's and tent's fronts, the north street)
  painted as worn earth that widens as it reaches the yard, so every line leads the eye to it. The road bands are the
  engine's; this paint goes beside them, as wear.
- **A light pool at night.** A painted warm pool on the ground at night (`night` layers), larger than the code's glow
  and reaching the tent's and hall's fronts.
- **Quieter edges.** The meadow at the frame's edges (the far side of the stream at the top, the strip under the camp)
  kept desaturated, so the warm centre wins.

## The white outlines of empty plots (level 1)

What runs off the level 1 frame, and what judges read as vector lines, are the pale diamond outlines at the forge's
plot ([12,7], north-east of the fire) and the fountain's ([10,13], south-west of it). These are the two buildings level 2
brings. No code draws them:

- They are painted into `content/village/paint/ground/dressing-l01.webp`, shown at level 1 only
  (`ground-paint.json`, `from 1, until 1`).
- They come from G8L-03's Klein input: `tracks/g8l-03/inputs.py` lines 124-131 and 164-169 draw a pale string (RGB
  214,204,170, 2 px) with dark corner posts round each footprint. The prompt then asks for "plots marked out with short
  wooden stakes and a taut string" (`paint.py` 36-39).
- Their purpose is in `inputs.py` 126: "Stakes mark the plots of buildings still to come". This is the "hinted at
  early" rule: the player sees where the next buildings will rise.

Neither the forge nor the fountain moved, so they stand on the right plots. They are not in the frame rule, which counts
buildings only. The next task can repaint them as real stakes, rope and turned earth, darker and broken, keeping the
signal and losing the clean vector line.
