# Baselines: today's iso map

Ten captures of the map as the old iso code draws it, to compare by eye (SPEC.md, Notes for G1). Each was rendered by `node scripts/atelier/atelier.js render --tier N --light L --dpr 1.5 --out docs/architecture/engine/baselines` with today's local-build flags, at `--dpr 1.5` (Guillaume's answer in `progress/C1.md`: at the default 2.625 they weigh 2 269 to 4 591 KiB, over the hook's limit; a `diff` against them must render at `--dpr 1.5` too), and renamed from `jour` and `nuit`. All are 617 × 1371, under the 2 048 KB limit of the large-file hook. They are a reference to look at, never a target to match: from G5 on, the new engine's captures replace them.

| Image | Size (bytes) | What it shows |
| --- | --- | --- |
| `level-1-day.png` | 1 547 800 | A bare camp in a forest clearing: a tent, a hut, a well, a fountain, a campfire with a few villagers, dirt paths, two footbridges over the stream and a training dummy on the right. |
| `level-1-night.png` | 1 167 333 | The same camp under a blue night veil; the campfire and a few lanterns are the only warm points. |
| `level-3-day.png` | 1 588 443 | The camp grown into a hamlet: wooden palisades on two sides, a paved square around the fountain, a tall wooden hoist frame, a larger tent, workshops across the stream and a cottage on the far left bank. |
| `level-3-night.png` | 1 235 121 | The hamlet at night; the square's paving glows yellow under the veil, the rest is dark blue. |
| `level-6-day.png` | 1 602 490 | A village: a windmill, a forge with a lit hearth, a quarry, a standing stone, a stone tower on the right edge, and below the palisade a farm road to two red-roofed farmhouses, a wheat field, a vegetable plot and a sheep pen. |
| `level-6-night.png` | 1 253 891 | The village at night; the forge hearth and the square are lit, the farms below are dim. |
| `level-9-day.png` | 1 639 551 | The palisade turned into stone walls with crenels; a lit mine entrance, a watchtower, a stone circle and clusters of wooden houses spread across both banks. |
| `level-9-night.png` | 1 291 225 | The walled village at night; the mine and forge glow orange, the square yellow. |
| `level-12-day.png` | 1 649 015 | The full town: a tall red-bannered pole in the square, an amphitheatre outside the west wall, a large mine, dense housing blocks to the north and east, a walled garden top left. |
| `level-12-night.png` | 1 306 075 | The full town at night; the red banners, forge, mine and square carry the light, every house is dark. |

## The atelier check at level 12

`node scripts/atelier/atelier.js check --tier 12 --out .cache/engine-atelier`, at c015a9043 on a clean tree, built in this worktree: **exit 1**. Its GATE lines as printed, with the eight lines under `GATE hooks` that name the covered boxes, never fixed here (the same seven lines as at the start of G0-01):

```
GATE occlusion: 0 of 21 buildings under 85.0 % visible; worst first (px = device px covered):
GATE anchors: 0 of 129 sprites more than 2 device px off (0 float above their foot); dump read, layers {"forest":164,"prop":105,"villager":19,"building":22,"decor":2,"animal":3,"wall":18}, 1 dump entries without a DOM image, 2 not drawn (opacity under 0.5 or hidden: animal/poule_b (opacity 0.00); animal/poule_repos (opacity 0.00)), 0 without an anchor in the index (); worst 20 (device px, + = painting ends below the foot):
GATE props: 0 of 105 props under 50.0 % visible
GATE depth: 0 violated pairs among 129 standing things (a is behind b by footprint, but drawn after it)
GATE hooks: 8 of 21 drawn hook boxes covered (over 1.0 % of their opaque pixels):
  heroes_hall grand: 9.0 % covered, "halle à toit de bardeaux, bannière", by iso-maquette-campfire 1729px, iso-maquette-forge 299px, iso-accessoire-piece_mat 81px
  forge grand: 13.2 % covered, "cheminée de pierre, foyer, enclume", by iso-accessoire-piece_mat 1818px, iso-maquette-armory 462px, iso-marcheur-smith 121px
  archery_range grand: 1.5 % covered, "rangée de cibles et carquois", by iso-pan 566px, iso-accessoire-ratelier_1 482px
  campfire grand: 16.9 % covered, "marmite sur le feu", by iso-maquette-archery_range 738px
  castle_wall solid: 6.6 % covered, "porte de rondins sur socle de pierre", by iso-pan 359px, iso-maquette-high_road 5px
  quarry grand: 2.5 % covered, "gradins de blocs et palan", by iso-maquette-training_dummy 717px
  champion_arena grand: 2.3 % covered, "arène de bois à gradins", by iso-habitant-h2 146px, iso-marcheur-champion 143px
  druid_grove grand: 1.3 % covered, "chêne sacré, menhirs, dolmen", by iso-habitant-h1 204px
GATE tap: 0 buildings no tap reaches (under 400 opaque device px free of a later tappable building)
GATE FAILED: occlusion 0, anchors 0, props 0, depth 0, hooks 8, tap 0, motion 0
```

`hooks 8` is the failure that makes the exit 1; it belongs to the old code and is recorded, not fixed.

A trap met while taking these: a first run built in 1 s and drew Expo's "Welcome to Expo" page, then printed `GATES OK` with 0 of 0 buildings and exited 0. The web bundle had come out of a stale Metro cache shared under the system temp folder. Running with `TMPDIR=$PWD/.cache/tmp` gives the worktree its own Metro cache and a real build. A check that reports 0 buildings checked nothing, whatever its exit code.
