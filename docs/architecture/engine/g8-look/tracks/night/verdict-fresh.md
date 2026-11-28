# Verdict, night with baked light pools and relit sprites (Mara, fresh eyes, 2026-11-24)

Judged only from sheet-01, sheet-06, sheet-12 and windows-klein-vs-panes.png, each looked at full size and in crops. Earlier verdicts and report.md not read.

## Scores (rubric: style 0.3, magic and life 0.3, personal 0.2, finish 0.2)

| Level | Picture | Style | Magic | Personal | Finish | Total |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | left, current | 3 | 2.5 | 3 | 4 | 3.1 |
| 1 | right, proposal | 4 | 4 | 3 | 3.5 | 3.7 |
| 6 | left, current | 3.5 | 3 | 4.5 | 4 | 3.7 |
| 6 | right, proposal | 5 | 5 | 5 | 4 | 4.8 |
| 12 | left, current | 4 | 3.5 | 5.5 | 4 | 4.2 |
| 12 | right, proposal | 5.5 | 5.5 | 5.5 | 4 | 5.2 |

## Better, same or worse

- Level 1: better on light, worse on values. The campfire finally lights something, and the scarecrow shed has a lit window. But the village now sits in a black hole (see below). A player notices the fire, and also notices the black blob.
- Level 6: clearly better. Lit windows in the barn, the longhouse, the watchtower, the blue tower; the plaza is lit; the blue veil is gone. A player would notice without being told.
- Level 12: clearly better. The forge, the dragon cave and the tower light the centre, and the night finally has warm accents (rule 12 now plausible). A player would notice.

## What the proposal breaks or makes worse

1. **The village is the darkest thing on the map.** The old dark green island turns near black at night, with hard scalloped cloud edges, while the wild ground outside is a lighter grey lilac. Values are inverted: the place where people live is darker than the forest. Worst at level 1 (the whole island around the tent, forge shed and scarecrow, with lit grey ground just outside its scallops), still obvious at level 6 and 12 along the right edge near the blue tower and the north edge behind the great tree.
2. **Spotlight halos.** Several pools are smooth ellipses with a soft airbrush falloff, not light painted on the ground. Level 1: the campfire pool is a round orange disc about three tiles wide, too big for one small fire. Level 12: the blue tower on the right throws a cream ellipse on the grass to its left with a visible outer edge, it reads as a stage spotlight; the forge column in the centre is washed in white cream and loses its detail. Level 6: the plaza is a lit square floor, like a lit panel under the cauldron.
3. **Monochrome grey.** The blue veil became a grey veil. Grass, trees, walls, river all sit in one slate grey; the cold side of the cold and warm contrast is gone, so the warm light has less to sing against. The river at level 12 is dull grey blue and nearly lost.
4. **Relit sprites look bleached, not lit.** Tree crowns below the level 1 campfire and around the level 12 tower turn pale cream grey, like frost, not warm. The two farmhouses south of the wall at level 6 and 12 go nearly black with no light at all: the first buildings on the road in are dead.
5. **Pane rows look pasted.** Evenly spaced yellow dots: a row of five on the level 6 longhouse, rings of dots on the level 12 colosseum and along the level 12 bridge. They read as fairy lights, not windows.

## Must fix before shipping, most damaging first

1. **Fix the value order.** Where: the whole island at level 1, its edges at 6 and 12. Fix: night must keep the three value floors of rule 3: lit roads and pools lightest, buildings middle, outer forest darkest. Darken the wilderness and the forest more than the village, never less, and drop the scalloped island shape. Re-render this on the new painted ground of the ground-roads track, not on the old blob, before judging again.
2. **Paint the pools, do not airbrush them.** Where: level 1 campfire, level 12 blue tower and forge, level 6 plaza. Fix: pools at most one to one and a half tiles, shaped by what is on the ground (broken by stones, tufts, the edge of the road), warmer and more saturated at the core, no visible ellipse edge, never white. Light the faces of nearby walls and the undersides of nearby leaves, not whole tree crowns.
3. **Bring back a night colour.** Where: everywhere outside the pools. Fix: a deep blue green or blue violet base with real near blacks (rule 4 and 12), so the warm light has a cold foil. Not the old flat veil: a palette change with darker darks, not a tint over everything.
4. **Windows.** Replace evenly spaced dots and flat yellow slabs with painted openings (see below). Light at least one window on each south farmhouse.
5. **Stray light dots.** The two orange dots in the grass north of the stone circle (level 6 and 12) read as eyes. If they are fireflies, give them motion and more of them; if they are lanterns, give them a post.

## Window treatments (windows-klein-vs-panes.png)

- **Shipped night:** dead. No light at all.
- **Snapped panes:** stickers. Flat yellow rectangles with no frame and no glow. On the training dummy shed the right pane covers the whole door as a slab; on the barn a lone yellow rectangle floats in the dark of the open door with nothing holding it.
- **Klein under mask:** the only one that reads as painted. Mullions survive, light spills on sills and on the ground at the door, the watchtower door throws real light on the rope and grass. Faults: (a) the windows show flame shapes inside, the watchtower right window and the barn right window most of all, and the dummy shed door shows a fire in the doorway: it reads as "the house is on fire", not "a lamp is lit". Ask for a steady lamp glow, no flames. (b) The watchtower door is a uniformly lit orange plank panel, as if lit from outside; light should come from the gaps and the open edge. (c) Stray orange specks on the barn: one on the gable left of the upper window and flecks along the beam, mask leftovers. (d) The dummy shed has a light blob at its right foot outside any opening. Clean the masks and repaint those three. Cost is small, a few Klein calls per sprite.

## Decision

Ship after the listed fixes, with fix 1 done on the new ground and judged again before any other fix. Do not ship as is: the black island at level 1 would make the first night worse to look at than the blue veil in one important way. Expected after fixes: level 1 about 4.8, level 6 about 6, level 12 about 6.5.
