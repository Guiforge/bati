# G8L-05a, night relight by script: report (2026-11-24)

0 $, no model call.

## What changed
- `scripts/bld/relight.py` rebuilds each night sprite from its shipped day sprite (`<stage>.jour.webp`, or the lantern's `.webp`).
  - It applies `famille_jour.nuit` first.
  - It then applies the night spike's `emissive.py` key, ported to plain Pillow so it runs under `python3 -I` like the rest of `scripts/bld`. The key picks warm (12 to 52 degrees), saturated, bright pixels that stand above their 25 px surroundings.
  - Those pixels take the day colour x1.15, plus a halo of `famille_jour` `LUEUR` (Gaussian 7 px, capped at `HALO` 0.30, the family's own constants).
  - It uses no points and no script panes.
- It asserts on every file that the alpha of the written WebP equals the day sprite's alpha and the shipped night's alpha, byte for byte. All 104 passed.
- A sprite whose key is empty gets the plain grade, byte for byte.
- Two runs give the same bytes, checked on `forge/mythic` and `archery_range/rough`.
- The lanterns use a lower saturation floor (`SAT_VERRE` 0.20 to 0.35), because their glass is painted pale amber.
- `scripts/bld/integrate.py` now writes each stage's night through `relight.ecrire`, from the day WebP it has just written. A re-integration keeps the relight. Element and sail nights stay the plain grade.
- Provenance:
  - The night sentence of the 102 stage entries in `content/village/buildings/<id>/provenance.json` is swapped, and the edge notes are kept.
  - Those entries are mirrored in `scripts/provenance.json`, the way `npm run content` merges them.
  - The two lantern entries live in `scripts/provenance.json` too. `art.json` has no provenance field.

## Counts
A sprite counts as lit when the key keeps 30 px or more at half strength (`relight.py --count`).

**24 of 102 sprites**, and both lanterns (44 and 47 px):

| stage | lit | buildings |
|---|---|---|
| rough | 2 | campfire, dragon_lair |
| solid | 5 | campfire, dragon_lair, forge, heroes_hall, tent |
| grand | 3 | campfire, forge, heroes_hall |
| legendary | 6 | campfire, castle_wall, forge, tent, watchtower, well |
| mythic | 8 | campfire, champion_arena, dragon_lair, forge, heroes_hall, tent, training_dummy, watchtower |

- About 9 of these 24 were already visibly orange at night and only get brighter: the campfire's 5 stage fires, the forge's furnaces and the watchtower's brazier.
- The new lights a player would notice:
  - the hall's panes (solid, grand, mythic);
  - the tent's lamps (solid, legendary, mythic);
  - the dragon lair's lava veins;
  - the castle wall's torches;
  - the well's lantern;
  - the mythic dummy, arena and watchtower windows;
  - the lanterns' upper panes.
- The other 78 sprites are only re-graded, from the WebP day sprite instead of the PNG painting, and the difference does not show. Every rough-stage hut except the campfire and the lair stays dark.

**Bytes:** the 102 stage nights plus 2 lanterns went from 10,162,738 to 10,164,718 bytes (+1,980). Decoded size is unchanged.

## Look
- `sheet-day-shipped-relit.png` shows 12 sprites as day, shipped night and relit night.
- `level-{1,6,12}-night-before-after.png` are `npm run engine -- png --light night` renders, cropped to the village, before on the left and after on the right.

**Halos.**
- None reads as a spotlight: the halo reaches about 1 dp around a pane and is capped at 0.30.
- The fire tornado gets warm flecks on its timbers, which read as firelight.

**Fairy-light risk.**
- The mythic tent's string of lamps shows as a row of dots.
- That is how the day painting has it, not a script pane.

**Lanterns.**
- Only the upper row of panes clears the key. The lower panes are a darker orange and stay dim.
- A faint warm streak (key below 0.5) shows on the post.
- A lower threshold lit the post more than the glass. It needs a mask (G8L-05b).

**Engine, in pixels that differ by more than 8:**
- Level 1: no visible change (62 px). Only the campfire has a painted light, and it already showed.
- Level 6: the hall's panes and the forge are a little warmer (183 px).
- Level 12: lava on the dragon lair, panes in the forge and the hall, the tent's lamps, the watchtower windows (2,238 px).
- The gain stays small against the blue veil.

**`engine check building <id>`, night warmAccent against `look.json`:**

| building | look.json | now |
|---|---|---|
| heroes_hall | 0.071 | 0.072 |
| forge | 0.023 | 0.025 |
| tent | 0.003 | 0.005 |
| dragon_lair | 0.004 | 0.006 |
| campfire | 0.072 | 0.073 |
| watchtower | 0.001 | 0.001 |

The hall's and the lair's day rows already differed from `look.json` at HEAD, before this change.

## Left for later
**G8L-05b: lit windows where the day painting has none.**
- Every rough-to-grand house: archery range, armory, barn, druid grove, farm, observatory, quarry, windmill, wizard tower, and the dummy below mythic.
- The lanterns' lower panes.
- A clean lantern mask that keeps the post dark.

**G8L-06.**
- The blue veil and the code pools.
- `NIGHT_LIT_BUILDINGS`, which still draws its own window lights over the relit hall and arena.
- The value order on the ground.
- Without 06, the relit sprites stay in the same blue fog, so this task alone is a small step on screen.

**Integrator.**
- The `look.json` `building:*` night values and the night baselines move slightly.
- `npm run content` must be run once. `scripts/provenance.json` is already in step.
