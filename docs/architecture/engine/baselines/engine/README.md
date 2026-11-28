# Baselines: the engine's map at G5

Fifteen captures of the map as the new engine draws it in the atelier, the reference `npm run -s engine -- diff` compares against from G5 on (SPEC.md, Milestones). They record the engine as it stands at G5 for Guillaume's verdict (G5-23); they are not the finished map. G1's captures of the old map stay one folder up, untouched.

## How they were taken

Each file was written by `npm run -s engine -- diff --update --json` (run with `TMPDIR=$PWD/.cache/tmp`, so Metro builds into the worktree, see `../README.md`), which renders every baseline through `render` with the arguments `baselineArgs` (`tools/engine/diff.ts`) derives from its name:

| File | `render` arguments |
| --- | --- |
| `level-N-day.png` | `--map --level N --light day` |
| `level-N-night.png` | `--map --level N --light night` |
| `level-N-day-2300.png` | `--map --level N --day-only --at 23:00` (the Play channel's day-only light with the clock at 23:00, SPEC.md, Also carried) |

A second `npm run -s engine -- diff --json` right after returned `ok: true` with every `changedShare` at 0. All fifteen are 1079 × 2399 (the calibration phone's frame) and under the 2 048 KB limit. None carries a debug overlay, a LogBox toast or any other dev chrome: each was looked at whole.

The five `day-2300` files are byte for byte the same as their `day` files (same md5), which is what day-only must give: the 23:00 clock changes nothing. On their own they therefore only guard against the clock leaking into the day-only light; a change that moves `day` moves them the same way.

`diff` fails over 0.1 % of the frame's pixels. The island covers only part of the frame (gap 1 below), so that threshold is a larger share of the map itself; a small prop can change without failing `diff` until the map fills the frame.

## The images

| Image | Bytes | What it shows |
| --- | --- | --- |
| `level-1-day.png` | 892 667 | A small camp on a patch of flat scalloped grass in the middle of a sage-green page: an A-frame tent, an open timber shed, a well with its sweep, a campfire and a training dummy on the right; a pale worn clearing between them, a few pebbles. The stream crosses diagonally from bottom left to top right with two plank footbridges. |
| `level-1-night.png` | 680 965 | The same camp under a dark blue veil, darker toward the frame's edges in a tall oval; the campfire is the only warm light, with a small glow on the grass beside it. |
| `level-1-day-2300.png` | 892 667 | Identical to `level-1-day.png`. |
| `level-3-day.png` | 1 175 163 | A hamlet: a canvas tent, a three-basin stone fountain with a tower, the well, the campfire with racks, a quarry face and a dummy yard across the stream, a cottage with a climbing plant on the far west bank, a longhouse with a red banner, a smithy and a timber house on the east. More ground, same stream and footbridges. |
| `level-3-night.png` | 759 891 | The hamlet at night; the campfire and the smithy's hearth glow red, the rest is blue. |
| `level-3-day-2300.png` | 1 175 163 | Identical to `level-3-day.png`. |
| `level-6-day.png` | 1 244 111 | A village: a crenellated sandstone wall along the south-west and south-east sides with a gap at the corner, a black horned hall with lit windows at the centre, a windmill body without sails, a barn, a sacred oak in a stone circle, a stepped quarry, a dummy yard, a cooking tripod, a smithy, a watchtower, and a slate-roofed wizard tower standing alone on the east. Striped field strips on the far west, outside the wall, and a ploughed brown strip inside it between the wall and the stream. The `building:castle_wall` gatehouse (`grand`) stands alone at the north end of the south-east wall run, at the wall's east end; levels 9 and 12 cover it (gap 16). |
| `level-6-night.png` | 906 714 | The village at night: the black hall's windows, the smithy hearth and the cooking tripod's fire glow orange; no other window or lantern is lit. |
| `level-6-day-2300.png` | 1 244 111 | Identical to `level-6-day.png`. |
| `level-9-day.png` | 1 359 004 | The village grown: an amphitheatre at the west end of the wall, its art drawn over the wall's end (gap 15), the well's bucket hanging over the west footbridge (gap 14), a dragon-coiled mine mouth on the east, a tower with a tree on its roof (observatory) on the north-west, a tall crop plant beside the farmhouse, a red-and-gold tent, a lava-veined black hall, a timbered three-storey workshop, the high road's stone arch at the wall's east end (`high_road`, `legendary`), drawn across the front of the `castle_wall` gatehouse of level 6 (gap 16), the wizard tower still alone on the east. |
| `level-9-night.png` | 985 738 | The same at night: lava on the hall, the forge, the mine mouth and a torch in the amphitheatre glow; the rest is blue. |
| `level-9-day-2300.png` | 1 359 004 | Identical to `level-9-day.png`. |
| `level-12-day.png` | 1 409 390 | The full village: the windmill topped with two horns tipped with blue flame, a tower wrapped in an orange flame spiral with blue wind ribbons, a tall bannered tent, a well whose hanging cage hides most of the west footbridge (gap 14), the amphitheatre still drawn over the wall's west end, the high road as a waterfall gatehouse (`high_road`, `mythic`) hiding the `castle_wall` gatehouse of level 6 (gap 16), a tall bright tower forge, most buildings at `mythic` (six stay `grand`, see below); more ground to the west. |
| `level-12-night.png` | 1 019 653 | The full village at night: the flame spiral, the hall's lava, the forge and the mine glow orange; the waterfall reads faintly blue, the windmill's horns pale. |
| `level-12-day-2300.png` | 1 409 390 | Identical to `level-12-day.png`. |

Building stages, from `npm run -s engine -- scene --level N --light day --json`: every building is `rough` at level 1, `solid` at 3 (armory and fountain `grand`), `grand` at 6 except the heroes' hall, already `mythic` (the black horned hall), mostly `legendary` at 9 with the dragon lair, champion arena and hall `mythic`, and mostly `mythic` at 12 (barn, observatory, watchtower, armory, fountain and castle wall stay `grand`).

## What looks wrong, for G5-23

Each item says what the engine's own tools say it is. Compared with G1 through `../README.md`'s descriptions and the G1 image of the same level, all five (1, 3, 6, 9 and 12).

1. **The map fills a band of the frame.** The island sits in the middle third (about y 880 to 1 530 of 2 399 at level 12, less at level 1), the rest is bare page. `scene` gives the same `bounds` at every level, 1 156 × 748 dp, and the capture fits that box to the frame's width; G1 filled its whole frame with forest.
2. **Nothing beyond the island.** `scene` has 0 entities in the `world` and `paintedForest` layers at every level, so the page colour shows where G1 had a forest all round.
3. **Low-contrast ground edge, ghost tiles.** The scalloped edge tiles are painted close to the page colour, so the island's outline is vague and a few cells read as faint ghosts (the L-shaped patch at top left at levels 1 and 3). They are ground cells of `groundAt(N)` (`content/village/generated/ground`), not stray drawing.
4. **The wizard tower looks like it floats.** It is on its tile: `inspect building:wizard_tower` gives footprint `[16,1]`, and `groundAt(6)` has ground cells under its foot. They are edge cells in the dark paint of item 3, so the tower reads as standing on the page.
5. **The stream runs past the ground at levels 1 and 3.** `groundAt` gives the same stream band at every level, x −427.5 to 257.4 dp, while the ground reaches only x −264 at level 1 and −384 at level 3, so the stream's west end crosses bare page. Its north-east end does too: past the second footbridge at level 1 (the band reaches x 257.4, the ground x 240) and past the quarry at level 3 (frame y about 1 000 to 1 110). From level 6 the ground covers both ends.
6. **No roads, villagers or animals.** `roads --level 6` returns a network of earth edges and a paved square, but no road is drawn; `scene` has no actor entities. G1 had dirt paths, villagers at the campfire and animals.
7. **No farmland south of the wall.** G1's level 6 had a farm road, two farmhouses, a wheat field, a vegetable plot and a sheep pen below the palisade; the engine draws only three field strips (`field` entities `layout.fields@3,14`, `@0,16`, `@3,17`) on the west.
8. **The wall is stone from level 6.** `castle_wall` is `grand` at 6, 9 and 12, but every `wall:castle_wall@…` segment in `scene` draws a `solid_*` piece (`solid_end`, `solid_run_gx`, `solid_run_gy`, `solid_corner`, `solid_end_mgx`) whatever the building's stage (a candidate cause of the wall not following `castle_wall`'s stage). The pieces are crenellated sandstone, where G1 had a wooden palisade at 3 and 6 and stone only from 9. The engine draws no palisade at level 3.
9. **Stages differ from G1's at the same level.** The heroes' hall is already `mythic` at level 6 (G1: a timber hall), and from level 9 the engine draws `legendary` and `mythic` art (the dragon-coiled mine, the flame spiral, the waterfall gatehouse, the horned windmill) where G1 showed `grand` stages. Whether the engine's stage rule or G1's tiers are the intended one is for G5-23.
10. **The windmill has no sails** at 6 and 9; at 12 it carries horns with blue flames instead.
11. **The night is a flat blue veil.** Only fires, forges, lava and one torch glow; no house window and no lantern is lit (G1 lit lanterns at level 1 and the square's paving).
12. **Light shafts spill over the page.** The day `ambiance:rays` entity is drawn over the whole frame, including the bare page outside the island. Gone at G8-01: the rays left both renderers (DECISIONS 2026-11-17, the style bible's §13 ruling 3), and the day baselines moved once for it.
13. **No fountain on the level-1 square.** G1's level-1 camp had a fountain; the engine draws the fountain from level 3.
14. **The well covers the west footbridge at levels 9 and 12.** `scene` puts the well at `[7,14]` (`legendary` at 9, `mythic` at 12) and `bridge:water.bridge@2,10` at `[2,10]`; the tiles are apart, but the well's sweep draws its bucket on the bridge at 9 and its hanging cage over nearly all of it at 12.
15. **The amphitheatre is drawn over the wall's west end at levels 9 and 12.** `building:champion_arena` is at `[5,17]`, 3 × 3, and the wall's row is gy 16 from gx 3 to 11, so the tiles do not overlap; the arena's art still paints over the wall's end, and the wall seems to run into it.
16. **The high road's art is drawn over the castle wall's gatehouse at levels 9 and 12.** `scene` puts `building:castle_wall` (footprint `[17,9]`, 1 × 3, `grand` at every level, pose x 88 y 228, 112 × 144, rank 66 at level 9) and `building:high_road` (footprint `[19,11]`, 1 × 2, pose x 98 y 219.4, 140 × 180, `legendary` at 9, `mythic` at 12, rank 71 at level 9) at almost the same screen box, and the high road ranks after the wall. The gatehouse that stands alone in `level-6-day.png` is half covered by the arched bridge at level 9 and hidden by the waterfall gatehouse at level 12. The footprints do not overlap; the art does.
17. **No housing districts at levels 9 and 12.** G1's level 9 shows clusters of wooden houses across both banks and its level 12 dense housing blocks to the north and east; the engine draws none. `scene --level 9` and `--level 12` have no district or house entity: the `objects` layer holds only buildings, decor, bridges, hedges, walls and one statue. The layout's `districts` (`layout.json`) are the `quartiers.ts` code, which SPEC.md lists as "dev only today", and the engine's scene does not read them.
18. **No square statue or banner pole at level 12.** G1's level 12 has a tall red-bannered pole in the square. `scene --level 12` has one `statue:totem@13,12` (footprint `[13,12]`, 1 × 1, pose 24 × 18 dp, `blocks: cross`) whose only slot is `visual: "empty"`, so it draws nothing; no banner entity exists.
19. **No walled garden at the top left at level 12.** G1 has a walled garden there. `scene --level 12` has no entity in that corner: the three `hedge:layout.fields@…` entities are all in the south-west (`[3,14]`, `[0,16]`, `[3,17]`), and the walls are the 18 `wall:castle_wall@…` segments of the south wall run.

## Re-captured at G6-20 (inhabitants)

All fifteen were re-taken with `diff --update` once `composeScene` placed the inhabitants (G6-20). The only change in each is the small still figures: 3 at level 1, 5 at 3, 7 at 6, 10 at 9 and 12 at 12, by day and by night (at night each figure draws its role's night idle sheet, which content still sets to the day image, so the figures keep their day colours). The diff images, before the update, measured the changed share of the frame at 0.041 to 0.042 % (level 1), 0.068 to 0.071 % (3), 0.093 to 0.097 % (6), 0.136 to 0.142 % (9) and 0.171 to 0.177 % (12); the `day-2300` files moved exactly as their `day` files. Five of the diff images and the new captures are kept in `../../review/G6-20/`. Item 6 above ("no villagers") now holds for walkers and animals only.

## Re-captured at R-23 (the opening frame)

All fifteen were re-taken with `diff --update` once the camera opened on the built village (R-23): `frameScene` now fits the union of the shown buildings' poses at `zoom.frameMargin` (0.92, `layout.json`) instead of the whole island, so every level opens closer and the village spans 92 % of the frame's width. Nothing on the map changed; the camera did, so before the update the diff measured 28.6 to 33.0 % of the pixels by day (level 1 33.0 %, 3 28.6 %, 6 28.8 %, 9 30.2 %, 12 30.5 %), 17.2 to 21.9 % by night; the day rays also moved, each band now shorter and centred in the cover, the `day-2300` files as their `day` files. The byte counts in the table above are G5's; the files are now 0.89 to 1.62 MB, all 1079 × 2399 and under the 2 048 KB limit. Item 1 above ("the map fills a band of the frame") now reads: the village fills the width, and the bands above and below it are world floor under the veil, which G8's painted world is for. The diff images and six of the new captures are in `../../review/R-23/`.

## Re-captured at R-28 (the old man's seats)

The nine level-6, level-9 and level-12 captures were re-taken with `diff --update` once the `old_man_asleep` story moved from its fire seats (`[11,9]`, `[12,10]`, air behind) to walled cells (`[7,9]`, `[6,10]`). The old man now sits at `[7,9]` against the tent, and the new seat list changes the day's shuffle, so other still figures moved too. Only figures and their contact shadows changed: 0.238 % by day and 0.231 % by night at level 6, 0.203 % and 0.249 % at 9, 0.328 % and 0.369 % at 12; the `day-2300` files moved as their `day` files; levels 1 and 3 did not move (the story needs the campfire and the asleep pose, from level 5). The diff images are in `../../review/R-28/`.

## Re-captured at G7-05 (the ground as baked tiles)

All fifteen were re-taken with `diff --update` once Ground.tsx and World.tsx mounted one image per baked ground tile (G7-04's bake) in place of the vector tile Svgs. The ground is the same paint; what moved is how its edges are rasterised and the tiles' borders: road, stream, field and rim outlines, a faint 1 px seam on some tile borders, and the paved square's joints at level 12. Before the update the diff measured 0.45 % (level 1), 0.37 % (3), 0.34 % (6), 0.31 % (9) and 0.26 % (12) by day, 0.16 to 0.22 % by night; the `day-2300` files moved exactly as their `day` files. The diff images, six of the new captures and deep-zoom `png` crops are in `../../review/G7-05/`.

The fifteen were re-taken once more at G7-05 when the tile borders gained an overlap (`bled`, half a dp on the short side, in Ground.tsx and png): the 1 px seams along tile borders went, 0.9 % of the frame at most (level 1 day) moved, the `day-2300` files as their `day` files.
