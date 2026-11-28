# Verdict, ground and roads by day (Mara, fresh eyes, 2026-11-24)

Judged only from sheet-01, sheet-06, sheet-12 and closeup-edges.png, each looked at full size and in crops. Earlier verdicts and report.md not read.

## Scores (rubric: style 0.3, magic and life 0.3, personal 0.2, finish 0.2)

| Level | Picture | Style | Magic | Personal | Finish | Total |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | left, current | 4 | 3 | 3 | 4 | 3.5 |
| 1 | right, proposal | 5 | 3 | 3 | 4.5 | 3.9 |
| 6 | left, current | 5 | 4 | 5 | 4.5 | 4.6 |
| 6 | right, proposal | 5.5 | 4 | 5 | 5 | 4.9 |
| 12 | left, current | 5.5 | 5 | 6 | 5 | 5.4 |
| 12 | right, proposal | 6 | 5 | 6 | 5.5 | 5.6 |

## Better, same or worse

- Level 1: better. The brown tar strokes on a dark green blob are gone, the roads are now sandy, with pebbles at their edges, and lighter than the grass, as rule 3 of section 13 wants. A player notices the roads at once. The scene as a whole still reads as a small camp lost in a pale field, so no wow.
- Level 6: better, a little. Roads read as paths now, and the grass carries painted tufts. But the village loses its stage (see below), so the gain is smaller than the roads alone suggest.
- Level 12: better, a little. The bush hedge around the top left of the village (behind the tree tower and the barn) is the best thing on the three sheets: it frames the village with real painted mass. Elsewhere the same losses as level 6.
- Would a player notice without being told? The roads, yes, at every level. The ground, no: it reads as "a bit paler".

## What the proposal breaks or makes worse

1. **Lost contrast between the village and its surroundings.** The old dark green island was ugly, but it put the village on a stage. On the right the village grass is the same yellow olive as the wild ground outside, so at level 6 and 12 the village melts into the field. The whole picture is paler and closer to one olive monochrome. Clearest at level 6, right half, between the windmill and the wall: buildings stand on the same tone as the meadow outside the wall.
2. **Airbrushed blotches.** Soft pale yellow clouds float on the grass: level 1 left of the upper bridge and between the two tree clumps above the river; level 6 right of the river beside the quarry and below the blue tower. They look like a soft brush on a layer, not paint, and they read as noise or fog patches.
3. **Roads are still grid lines.** Uniform width everywhere, 90 degree jogs on the tile grid, a lattice not a network. Level 12 between the tent, the dragon cave and the watchtower is a criss cross of identical thin ribbons. Level 1 right: a loop around the scarecrow that goes nowhere, and a spur that dead ends in grass north of the forge shed. The material got painted; the drawing of the roads is still MS Paint logic.
4. **Ghost diamonds.** closeup-edges.png, both hard and soft cut: faint lighter rhombus tiles in the grass, left of the knight at the junction and right of the bend. The tile grid shows through. Rule 7, no edge that is a line.
5. **Level 1 plaza.** The flagstones around the campfire and the well are scattered checker squares with transparent gaps, like a tile set half loaded. Reads pasted.
6. **Level 1 field.** The ploughed rectangle at the far left, under the well, has hard straight edges and flat brown. Unchanged, but now it stands out more beside the painted roads.

Not caused by this track but still in the frame: the top 35 percent of the level 6 and 12 sheets is brown noise, and the meadow at the bottom has a visible rectangular seam (left and right vertical edges near the bottom corners). The owner's "empty top" is untouched.

## Must fix before shipping, most damaging first

1. **Give the village back its stage.** Where: the whole village patch at level 6 and 12. Fix: a darker, richer, slightly cooler grass value inside the village and a ring of painted shrubs, hedges and stones along the edge, as already done at level 12 top left. Extend it all round, including the south side by the wall and the east side by the blue tower. Target: village grass clearly darker than the outer meadow, roads clearly lighter than both.
2. **Redraw the road network, not just its paint.** Where: level 12 centre lattice, level 1 right side loop and dead end spur. Fix: one wide main road from the south gate to the plaza and on to the bridge, branches tapering to footpaths, curves instead of tile jogs, no road that ends in grass unless at a door. Wider where many walk, narrower at the edge.
3. **Remove the airbrush blotches.** Where: listed in point 2 above. Fix: replace with painted texture (tufts, clover, worn patches) or simply remove; any value change must have an edge you could draw.
4. **Kill the ghost diamonds.** Where: closeup junction and bend. Fix: break tile alignment in the grass texture, or blend the tile overlay with noise at its edges.
5. **Level 1 plaza and field.** Fix: plaza as a worn trodden earth area with a few stones, not a checkerboard; field with irregular border and a grass fringe. Level 1 is the worst level and needs the most love: at least a hedge, a woodpile, a cart along the roads so the first screen is not a pale empty field.

## Decision

Ship after the listed fixes. Do not ship as is: the paler, merged village costs nearly what the roads gain. Expected after fixes: level 1 about 4.5, level 6 about 5.5, level 12 about 6.2. Reaching 8.5 needs other tracks (top of frame, level 1 density, life), not this one.
