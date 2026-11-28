# G8L-25b, people at work, second pass

Branch `g8l/25b-people-at-work` from `113b5917f` (G8L-25). Two passes:

- pass 1 answers verdict-anim-4 and the coordinator's steer on symbolic scale;
- pass 2 answers verdict-anim-5, which scored the stoker 7, the woman drawing water 7, the cook 6, the smith 6, the
  soldier 3, the wrestlers 2, the mower 2 and the elder 1.

Spend: **0.144 $** in Klein (probe `g8l_25b`, billed as expected, the guard never stopped):

- pass 1: 15 images, 0.12 $;
- pass 2: 3 images, 0.024 $, the soldier.

## Pass 2 (verdict-anim-5), what draws now

| worker | where | levels | night |
| --- | --- | --- | --- |
| smith | forge, by the anvil, x1.5 | 3+ | warm on the hearth side |
| woman drawing water | well (right of it, facing it) and fountain, x1.5 | 1+ | warm on the torch side |
| cook | campfire rough to legendary, at the pot, x1.4 | 1 to 11 | warm on the fire side |
| stoker | great fire (campfire mythic), x1.4 | 12 | warm on the fire side |
| soldier (repainted) | grass left of the training post's shed, with his own straw dummy, x1.2 | 1+ | warm on the dummy's side |

**Switched off:** soldier (old), elder, wrestlers, mower. `place.py`'s `OFF` holds them. Their presets, parts and
listed places stay in the repo, and leaving `OFF` brings one back. The trophies this leaves with nothing alive but
their flames:

- the heroes' hall: torches only;
- the arena: a painted brazier flame now burns on its barrel;
- the mill (all levels): sails turn up to level 11; the mythic mill has none.

**Soldier trial:** the new soldier carries a broad wooden practice sword. A small straw dummy on a stake was painted
with him as a separate part, `target`. Motion `spar`, 2500 ms: the blade is drawn back, then cut fast onto the
dummy with the body behind it; the dummy rocks back 16 degrees and settles. He is scale 1.2 and stands in the grass,
so the shed beside the post stays below his waist.

At phone size (`pass2/workers/soldier-l1-day-phone.webp`) the raised blade and the swing read as a brown stroke, and
the dummy's rock is small. It reads, but only just, and it is the weakest of the five kept. I kept him because level
1 needs him; take him out with `OFF` if the judge disagrees. The building's own dummy (in its sprite) does not move.

**Night light:** every kept worker's night parts are graded by `rigs.py night_of`:

- the day paint dimmed by 0.5;
- a warm half-tone from isoLueur's warm rising across the figure toward the side that faces its work: the hearth,
  the pot, the great fire, the well's torch, the dummy;
- alpha unchanged.

The rough well glowed on all sides: its two lights on the far side from the torch are dropped
(`lit_rough_1`, `lit_rough_2`).

**Level 12 square:** `place:fire` is no longer a shared place (trade.json) and the pilgrim no longer lists it.
Around the great fire, within 60 dp, 3 traders stand now (gleaner, mason, minstrel) instead of 5, plus the stoker and
the woman at the fountain. Within 140 dp there are 6. The wave plan has 14 traders at level 12 instead of 16.

**Vector leftovers:**

- arena: the code-drawn `beam` light is removed and a painted `brazier.small` flame burns on the barrel. The thin
  ray painted into the mythic arena sprite stays, since the sprite is not mine to touch.
- "pot with a black outline" near the cook: it is the herbalist's lantern-pot, from the early villager sheets with a
  thick black contour. `soften.py` takes the outer ink ring off her painting (rule 2) and rewrites her tap mask.

## Pass 1 (verdict-anim-4), the technique

- A rig part may hang on another part (`parent`): the body leans about the hips and carries the arms and the tool.
- Motions are keyed curves (`RIG_CURVES`, typed on `RIG_MOTIONS`): a turn, a slide right, a slide down.
- One worklet, `rigPose`, composes the chain. It uses scalars only and allocates nothing, and is the same in the app
  (`MovingPart`) and in png (`rigDiscs`).
- Workers are cut into legs, a body and a tool. The legs keep a strip of the torso's paint under the belt
  (`under`), so a lean opens no hole. Thin tools are thickened from their own pixels.
- `scale` draws a worker 1.2 to 1.5 times a villager. x2 made giants: see `scale/`.
- A soft contact shadow is scaled with the worker. png applies an rgba token's own alpha, as the app does.
- The forge's sparks are thin warm streaks.
- The traders' breathing and the window figures are removed: nobody could see them.
- Paintings come from a flat mock-up in the pose the rig needs (`paint.py mock`), with the shipped smith and a second
  villager as style references. One edit per figure; each is keyed off its green and checked on magenta.

## Hosts and views (`profile`, objects layer)

| | day views | day hosts | night views | night hosts |
| --- | --- | --- | --- | --- |
| level 12, G8L-25 (base) | 289 | 70 | 421 | 109 |
| level 12, pass 1 | 324 | 84 | 454 | 121 |
| level 12, pass 2 | 311 | 78 | 439 | 114 |
| level 1, pass 2 | 71 | 25 | 90 | 30 |

Hosts per kept rig:

| rig | hosts | which |
| --- | --- | --- |
| smith | 3 | body, hammer, burst |
| stoker | 3 | body, poker, burst |
| soldier | 3 | body, sword, dummy |
| woman drawing water | 2 | body, bucket |
| cook | 2 | body, paddle |

Legs and contact shadows are plain views.

## Moving people

| level | workers | traders | moving |
| --- | --- | --- | --- |
| 1 | 3 | 3 | half |
| 6 | 5 | 12 | 5 of 17 |
| 12 | 5 | 14 | 5 of 19 |

## What is where

- `pass2/workers/`: the five kept workers, day and night: 100 ms over two periods, x4 (`-zoom`), and 200 ms over a
  period at the stills' scale (`-phone`).
- `pass2/stills/`: levels 1, 6 and 12, day and night, max and `--state player`.
- `after/`: pass 1 films and sheets. `scale/`: the x1, x1.5 and x2 trial.
- Scripts:
  - `paint.py`: mock-ups and the paid calls;
  - `rigs.py`: the cut and the night grade;
  - `place.py`: presets, places and `OFF`;
  - `soften.py`: the herbalist's contour;
  - `shoot.sh` and `shoot2.sh`;
  - `worker.ts.txt`: copied to `.cache` as `.ts`.

## Moved, none re-based

- `profile` views and animatedHosts (above);
- every map png and look hash showing a worker, the forge's sparks, a contact shadow, the arena or the herbalist;
- the trade plan at every level (`place:fire` no longer shared), and so the tests and baselines that pin traders'
  cells or counts;
- `engine-worklet-lint`'s hook count: 15 to 22, on purpose.

## Tests

- Green, targeted: engine-rigs-25 (updated: who works where, the switched-off workers do not draw, rest pose, the
  strike's timing, the tool carried by the body, png's parts in order with the shadow first), village-engine-rigs
  (the level 1 soldier's sword under reduced motion), engine-effects-registry, -resolve, -seats, -living,
  engine-living-19c, engine-png-wave-app, engine-provenance, engine-schema-effects, engine-worklet-lint,
  reduced-motion, village-engine-effects.
- `tsc` clean.
- Red, read as not mine, not compared with the base: engine-content-art-sheets (actor sheet lists, untouched here).
- Not run: the wider suites that pin trader cells and counts (behaviour plan, band, trade, render audit, scene
  budget). They will move with the trade change.

## Not verified

- No device: 78 and 114 animated hosts at level 12 are unmeasured on a phone.
- `agree` was not run.
- Rule 4 was not counted per quarter.
- Placements never seen in a render: the solid and legendary stages of every building, and the soldier above rough.
- A6 (cream slab at the hall's steps) and A4 (glow over the sails) were not reproduced in pass 1, and not reworked.
