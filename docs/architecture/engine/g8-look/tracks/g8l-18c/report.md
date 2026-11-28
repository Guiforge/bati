# G8L-18c, ground and yards for the moved buildings: report (2026-11-25)

Branch `g8l/18c-plots-paint` from `g8l/18b-portrait-layout` (029e2d245). No building, road, test pin, baseline,
`profile.json`, `BOARD.md` or `VALIDATIONS.md` touched.

**Spent: 0.12 $**, Klein only (`flux-3-image-klein`), probe `g8l_18c`, through `iso_loop.reserve` / `settle`: 5 yards x 3
candidates at 0.008 $ (inputs under the 768 x 768 tier, so the guess matched the bill). No guard stop, no FLUX 3, no
OpenAI. The land fixes are code on the existing paint (no call).

## What was wrong, and the fix

The leftovers were not yards (G8L-16's yards already follow their building): they were G8L-03's **plot patches**, the
calm, lighter, close-cropped diamonds of `plots-lNN` dressings, painted at each old plot from its building's level to
12, plus G8L-03's **rim** wall in front of the windmill's new plot. The new plots had their G8L-16 yard shifted onto
ground it was not painted for.

| plot | wrong | done | cost |
| --- | --- | --- | --- |
| farm, new `[-1, 4]`, 3 to 12 | yard painted at `[-1, 9]`; from 4, the windmill's old patch (a pale diamond with a stray blue stream fragment) beside it | yard repainted in context at level 3 (`paint.py` a1 c0: loamy earth, basket, bucket, hoe); windmill patch gone (below) | 0.024 $ |
| windmill, new `[-8, -1]`, 4 to 12 | yard painted at the bridge plot; rims 4 to 7 put a hedge, then a dry-stone wall, between the mill's bump and the village | yard repainted at level 4 (a1 c2: trodden earth, spilled grain, two sacks, a small hand cart); a gap cut in `rim-l04` to `rim-l07` within 2.2 cells of its footprint (feathered 0.5): the wall now ends either side and the bump joins the island | 0.024 $ |
| wizard tower, new `[1, -8]`, 4 to 12 | yard painted at the east tip | yard repainted at level 4 (a1 c0: slate flagstones, a book; c1 and c2 put crystals on the stream) | 0.024 $ |
| observatory, new `[12, 4]`, 7 to 12 | yard painted on the west bank | yard repainted at level 7 (a1 c2: pale broken flagstones, a small sundial) | 0.024 $ |
| champion arena, new `[-8, -6]`, 9 to 12 | yard painted south of the rampart | yard repainted at level 9 (a1 c2: raked sand forecourt, practice swords, a shield rack) | 0.024 $ |
| windmill, old `[-1, 4]` | its patch (`plots-l04`) under the farm | `plots-l04` dropped: it held only the windmill's and the wizard tower's patches | 0 |
| farm, old `[-1, 9]` | a pale patch with logs, framing nothing | erased from `plots-l03` (alpha only, footprint + 0.9 cell, feathered 0.3); the other two level-3 patches stay | 0 |
| wizard tower, old `[16, 1]` | a pale square on the east tip | gone with `plots-l04` | 0 |
| observatory, old `[-6, 3]` | a pale rectangle on the west bank | `plots-l07` dropped (its only patch) | 0 |
| champion arena, old `[5, 17]` | an arena-sized pale clearing south of the rampart | `plots-l09` dropped (its only patch) | 0 |

Under an erased patch the interior meadow (and the level's rim where it reaches) shows, so the land closes over with the
same grass as around it; nothing is repainted there. Night is graded from day by the existing pipeline (yards through
`generate-skirts`, ground through `ground-night`); nothing painted for night.

## Scripts (here)

- `land.py`: the patch erase, the plots dressings dropped, the windmill rim gap, provenance notes. Run once on the
  committed paint (it multiplies alpha, so a rerun deepens the feather).
- `inputs.ts.txt`, `hint.py`, `paint.py`, `cut.py`: G8L-16's yard scripts copied, cache `~/.cache/bati-art-loop/iso/g8l-18c`,
  probe `g8l_18c`, `YARDS="..."` to limit the inputs to the moved trophies. Same prompts, mask and cut.
- `box.ts.txt` (any map box as a png, no camera), `render.sh before|after`, `plots.py` (close-ups per plot).

## Renders

`before-NN-*.webp` / `after-NN-*.webp`: the app view (`png --view app --ui scrims`), day 1 to 12, night 3 to 12.
`close-<plot>.webp`: each plot close up at 2 px per dp, before (top) over after (bottom), by day at its key levels;
`close-night-after.webp`: windmill (5, 12), farm (3, 12), arena (9, 12) by night.

## Memory and nodes

`profile --level 12`, before and after, identical: ground `decodedMb` 46.515 day and night, objects 106.59; host views
127 + 1 ambiance by day, 130 by night. The ground paint is baked, so dropping three dressings changes no decode; the
five yards keep their skirt boxes.

## Baselines expected to move

`look.json` `map:*` rows of levels 3 to 12 (ground raster and the five skirts), `baselines/engine/level-*.png` from 3,
day and night, png fixtures that hash those five skirts or the ground tiles of levels 3 to 12.
`content/village/generated/**` is committed regenerated.

## Tests

`engine validate` ok; tsc clean (heavy.sh); biome clean on the changed JSON. Jest, these 7 suites: engine-ground-raster,
engine-skirt-raster, engine-png-skirt, engine-provenance, engine-licences green; engine-scene-skirt (champion arena
verdicts `BBBB` against the pinned `BBBF`) and engine-content-fresh (order 175 against 176, the layout zoom block) red
on pins of the layout, not of the paint: the arena's skirt pieces and the order follow its new cell. I believe them red on
029e2d245 too (the brief says some suites are) but did not run them there.

## Not verified

No device. No fresh judge. The wizard tower's and observatory's yards are mostly under their sprites at the opening
zoom, so they change little there; checked close up only. The windmill's bump past the wall still has no rim of its
own (a soft edge into the woods at 4 to 7), read as a clearing. The full suite.
