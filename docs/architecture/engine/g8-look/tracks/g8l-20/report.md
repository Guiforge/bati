# G8L-20, a trophy looks like a trophy at every rank: report (2026-11-25)

Branch `g8l/20-trophy-ranks` from `e09eaa1c2`. No layout, road, ground paint, yard, effect code, test pin, look or png
baseline, `profile.json`, `BOARD.md` or `VALIDATIONS.md` touched.

**Spent: 0.264 $**, Klein only (`flux-3-image-klein`), probe `g8l_20`, 11 batches of 3 candidates at 0.008 $ (inputs
672 x 864, or 656 x 864 for the farm, just under the 768 x 768 tier; every bill matched the guess). No guard stop, no
FLUX 3, no OpenAI.

## Method (`trophy.py`)

- Image 1 is the shipped day sprite on flat studio green (copied once to the cache, so every try starts from the
  original, never a chain). The prompt keeps the building and asks only for additions, named by their parts, sizes as a
  fraction of the image.
- Klein reframes (zooms, shifts). The keyed candidate is first **aligned** to the original: scale and offset from the
  ground plate's extents (silhouette opened so poles drop out, lowest third), refined by the smallest colour difference
  over the old silhouette (1/4 scale grid, +-3 % and +-12 px).
- **Change mask**: the largest RGB channel difference against the original on green (> 45), opened by 3 px (repaint
  drift out, poles kept), closed and grown, feathered 3 px. Only there does the candidate replace the shipped paint.
  Alpha only grows, and never in the bottom fifth of the silhouette: footprint, plate and anchor stay. Canvas sizes are
  unchanged.
- **Night**: `relight.ecrire` from the new day (grade, emissive key, rim), then the shipped night pasted back under the
  stage's lit-opening discs and `relight.fenetres` bloom, as G8L-05b and G8L-16 do. Night alpha asserted equal to day.
- `pairs.py` writes `pair-<building>-<stage>.webp`: before | after, day over night, on magenta (the cut-out check).

## Shared mark

A tall straight wooden pole at the plate's front corner flying a long swallow-tailed **crimson pennant with a narrow
gold border**, the colours of the hall's existing banner. It is diegetic (a flag in the wind, no badge), and at map
scale it is the red flick that marks every earned mid-rank building; scenery houses have none. The mythic monuments
and the other stages keep their own look (see the verdicts).

## Per building and stage

| sprite | ranks (player) | added | pick |
| --- | --- | --- | --- |
| heroes_hall grand | 4 (L6 to L12) | crimson gable banner, broad iron-banded double door, carved dragon posts, two crimson-and-gold shields, pennant | a1 c0 |
| forge grand | 5 to 6 (L6) | big orange hearth fire filling its arch with light spilling on the floor, anvil sign board on a bracket, pennant | a2 c1 (a1 painted smoke, dropped) |
| forge legendary | 7 to 9 (L9, L12) | anvil-and-hammer sign on a post and bracket, pennant | a1 c2 |
| barn grand | 3 (L6 to L12) | open hay-loft door with hay spilling, beam, bales and sacks at the side, pennant | a1 c0 |
| armory grand | 3 (L6 to L12) | four crimson-and-gold round shields on the front wall, crossed swords, a small weapon rack, pennant on the far (right) corner | a1 c1 (c0, pennant on the left, hid the forge 21 to 27 % in `engine-cover` at max rank, over the 18.7 % ceiling) |
| training_dummy grand | 5 to 6 (L6) | three helmed straw dummies with shields, chalk rings on the sand, pennant | a1 c1 |
| training_dummy legendary | 7 to 9 (L9, L12) | a helmed dummy with shield, practice sword rack, chalk ring, pennant | a1 c2 |
| farm grand | 5 to 6 (L6) | pumpkin-and-wheat cart, grain sacks, tools at the wall, pennant | a1 c2 |
| farm legendary | 7 to 9 (L9, L12) | pumpkin cart, sacks, tools, pennant (the giant corn already says farm) | a1 c0 |
| champion_arena solid | 3 (L9, L12) | raked sand with a chalk circle, practice weapon rack, two crimson shields, pennant | a1 c0 |

## Earned buildings checked (`--state player`, levels 3, 6, 9, 12)

Level 3 player shows only `rough` stages (rank 1 to 2): sheds, a tent, the well and fire. No scenery house stands at
level 3, so none is confused with one; left as is (a rank 1 shed is meant to be modest).

| building | stages seen | verdict |
| --- | --- | --- |
| heroes_hall | grand | was a cottage; now a modest hall (banner, door, shields, pennant). Still a timber house in shape: not yet the longhouse, by design |
| forge | grand, legendary | was a house with a chimney; the fire and sign now read at map scale |
| armory | grand | was a stone house; the shields read as arms |
| barn | grand | was a gabled house like the hamlet's; hay loft and pennant separate it |
| training_dummy | grand, legendary | was a shed / a two-storey house; dummies and pennant read |
| farm | grand, legendary | grand was a thatched farmhouse; now cart, sacks and pennant. Weakest of the set: the shape is still a cottage, the corn and cart carry it |
| champion_arena | solid | was a low ring read as decor; now a marked yard with a rack and a pennant |
| archery_range | rough, grand, legendary | targets read; ok |
| tent | rough, grand, legendary | a war tent, nothing like a house; ok |
| windmill | grand, legendary | sails; ok |
| wizard_tower | grand, legendary | spired tower; ok |
| watchtower | grand | stone tower; ok |
| quarry | rough, grand, legendary | cut rock face; ok (pale, noted by the judge, not a cottage) |
| druid_grove | solid, legendary | great tree and stones; ok |
| observatory | grand | round tower under a tree; ok, reads more as a ruin than a trophy, not repainted |
| dragon_lair | solid | rock mound with torches and a banner; ok, not a cottage, not repainted |
| campfire, well, fountain, castle_wall, high_road | all | not houses; ok |

## Renders

`before-NN-<light>-<state>.webp` and `after-NN-<light>-<state>.webp`: `png --view app --ui scrims`, levels 3, 6, 9, 12,
day and night, `--state player` and `max` (`render.sh before|after`, `LEVELS=` to limit). `pair-*.webp` per sprite.

## Memory

`profile --level 12` after: objects `decodedMb` 106.591, ground 46.515, world 122.217, 127 object views. G8L-18c
reported objects 106.59 and ground 46.515 on its base; this base was not profiled separately before the change. Sprite
canvases are unchanged, so no decode moves. The profile's own check fails on `layers.ground.svgs` 8 against a
reference of 9: ground, not a sprite, and `profile.json` is not mine to re-base.

## Baselines expected to move

`look.json` `building:*` rows (day and night) of the ten stages above, and the `map:*` rows of levels 5 to 12;
`baselines/engine/level-*.png` from level 5, day and night; png fixtures hashing these sprites.
`content/village/generated/index.{app,dev}.ts` is committed regenerated (image fingerprints).

## Tests

- `engine validate` ok; `npm run -s content` regenerated; tsc clean (heavy.sh and the commit hook); biome clean on the
  changed JSON and TS.
- Jest (heavy.sh): engine-cover 12/12 green with armory c1 (red with c0, see above); engine-content-hand,
  engine-provenance, engine-building-rules, engine-licences green; engine-content-fresh red on 3 layout pins (order
  175/176, zoom block, `paliers.py --check`), the same pins G8L-18c reported red on its base, not touched by sprites.
- `profile --level 12` exits on `layers.ground.svgs` 8 against 9, a ground reference, not a sprite.

## Not verified

No device, no fresh judge. Tap masks and cover were not inspected by eye beyond the cover suite (alpha grew above the
plate by the pole and pennant, so a tap on the pennant now hits the building). Ranks 1 to 2 (`rough`) and the `solid`
stages of forge, armory, barn, dummy, farm and hall were not repainted: no player state at levels 3, 6, 9, 12 shows
them past level 3. The pennant is not on the mythic monuments nor on the other buildings: it marks the mid ranks that
needed it, not every earned building.
