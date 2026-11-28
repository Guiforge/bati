# G4-19: the composed scene, seen through `engine png`

For Guillaume's look queue. Every image here is the raw output of `npm run -s engine -- png`, made at
`419c482a1` (after G4-18), with nothing retouched. I opened each one with Read and wrote down what I saw
below. A `<id>: not ok, <reason>` line in `VALIDATIONS.md` turns any of these into a fix task.

The map is drawn at the default scale (1 map dp = 1 px, 1156 x 748) and the default `--t`. Buildings
are drawn at `--scale 2.625`, the calibration phone, because a building at scale 1 is only 140 px wide.
The same input gives the same bytes: `level-6-night.png` re-rendered and matched `cmp`.

```sh
export ENGINE_CACHE=$PWD/.cache
npm run -s engine -- png --level <1|3|6|9|12> --light <day|night> --out level-<n>-<light>.png
npm run -s engine -- png --building <forge|farm|wizard_tower> --stage <stage> --light <light> --scale 2.625 --out <id>-<stage>-<light>.png
```

## What to look at first

1. **The ground does not fill the frame.** At every level, part of the frame has no ground under it.
   Those pixels are only the ambiance veil over nothing: cream `rgb(242,226,180)` at alpha 0.18 by day,
   blue `rgb(15,42,107)` at alpha 0.42 at night (sampled with `magick`), so their colour depends on the
   viewer's backdrop. Trees beyond the ground float on it. The covered area
   moves with the level: level 1 covers only a central column (x 340 to 1020), level 3 covers all but the
   right and bottom edges, and levels 6 to 12 leave two blocks in the bottom corners. Either the ground
   layer ends short of the composed bounds, or `png` sizes the frame by the trees and not by the ground.
2. **Blockout decor is in the scene.** The black cones and black rock piles from level 6 up are
   `arbre_a`, `rochers_a`, `rochers_b` and `bosquet_*`, all on `blockout/pieces/` art with
   `production: false` in `content/village/map/art.json`. They are the most visible defect of levels 9
   and 12. Blockouts use the same image by day and night, so at night they are the only things that keep
   their day colour: grey-green on a blue village.
3. **Light pools are flat discs.** On the map at night they are pale yellow ellipses under the campfire,
   the forge and the arena. On a building crop (forge and wizard tower from `grand` on) the pool is an
   translucent (alpha 0.59) **grey** ellipse cut off by the bottom of the crop. The spec allows flat layers for `png`; the
   grey colour and the crop clipping it look wrong in both cases.
4. **The night veil is heavy.** Night is a strong blue wash over everything, trees included. The painted
   night art underneath reads well on the building crops, which have no veil. On the map, the windows and
   forge glows are the only warm points left.

## Village levels

| Image | What I see |
| --- | --- |
| `level-1-day.png` | A small clearing: tent, a timber shed, the well, campfire, training dummy, two footbridges, a ring of trees. The ground layer covers only the central column; the left trees sit on the bare veil. |
| `level-1-night.png` | Same scene under the blue veil. A yellow pool under the campfire and a second one at the lower left. The area outside the ground is the translucent night veil alone. |
| `level-3-day.png` | About ten buildings: farm with its maize, tent, forge, armory, barn, quarry, fountain, a workshop near the campfire, the well. Ground covers the frame except the right and bottom edges. Clear, readable layout. |
| `level-3-night.png` | Veiled; pools, the clearest by the campfire, fainter ones near the well and fountain. The fountain and quarry go nearly monochrome. |
| `level-6-day.png` | Walls appear (two crenellated runs with a gap below the fountain, which reads as a gate or a hole), the heroes hall with its boat roof, windmill, druid circle, wizard tower on the far right, watchtower. First black blockout cones and rocks scattered on the grass. |
| `level-6-night.png` | Pools under several buildings. The blockout cones turn teal-grey, brighter than the painted buildings around them. |
| `level-9-day.png` | Dense village: arena on the left, dragon lair on the right, the farm's maize grown tall, a tall orange flame beside the heroes hall, the druid grove's large tree. More blockout rocks, including a cluster at the far left and one at the bottom. |
| `level-9-night.png` | The flame by the heroes hall and the lair glow stay warm; arena and forge pools visible. Otherwise as level 6 night. |
| `level-12-day.png` | Full village: the forge at `mythic` with its fire spiral in the centre, the wizard tower at the far right, upgraded windmill, bridge with a waterfall at bottom right, maize at its tallest. Ground reaches the left edge; the two veil-only bottom-corner blocks remain. Composition and depth order look right: nothing drawn in front of what should cover it. |
| `level-12-night.png` | Same at night; fire spiral and lair glow read, pools under arena and centre. Still the veil-only corners. |

## Buildings at every stage

Each file shows one building in a fixed frame per building, the same at every stage (368 x 473 for
the forge and wizard tower, 368 x 487 for the farm), so early stages leave empty space above them: that is
the crop, not the art. Behind the building is only the translucent veil (cream by day, blue by night, as
on the map). Stages: `rough`, `solid`, `grand`, `legendary`, `mythic`.

| Building | What I see |
| --- | --- |
| `forge-*` | Clear growth: an open timber shed with an anvil (`rough`), a bigger shed with a stub chimney (`solid`), a stone smithy with a tall chimney and a broken roof (`grand`), a tall stone forge with three glowing arches and sparks (`legendary`), and a twin-chimney hall with a fire spiral around the main stack (`mythic`). Night versions keep the hearth glow and the spiral warm. From `grand` on the night crop has the grey pool ellipse cut off by the bottom edge. |
| `farm-*` | A thatched cottage with a small plot (`rough`), maize rows and a sleeping animal at the left (`solid`, `grand`), then a slate-roofed farmhouse in a walled yard with a giant maize stalk and a ladder (`legendary`), and the stalk taller with golden motes (`mythic`). The animal sits outside the yard on its own patch from `solid` on; it reads as a separate prop. No light pool at any stage. |
| `wizard_tower-*` | A narrow round stone tower with a conical thatch roof and timber scaffolding (`rough`), a slim tower with a flag (`solid`), a tower with a twin turret (`grand`), a tall banded tower with a turret on a bridge (`legendary`), and a taller one with more bands and a lit doorway (`mythic`). The growth reads; the early stages fill only the bottom of the fixed frame. At night, from `legendary` on, the grey pool ellipse sits under it, cut by the crop. On the map it is the slim pale tower at the far right from level 6 on (checked with `--crop building:wizard_tower`); the spiral tower in the centre of level 12 is the forge. |

## Not checked here

- Exact app pixels, motion and SVG: `png` draws the resting frame only; the atelier `render` is the
  reference (G5).
- Effects in motion, actors and the wave: none of these images is taken at a time that shows them moving.
