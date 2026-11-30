# Parking

Good ideas and owner questions out of this loop's scope.

- Owner's queued ideas (2026-11-30, AUDIT-PHONE): painted birds taking off, mist, windows lighting slowly at random, fire light breathing, fountain shimmer, small per-building animations (dragon asleep, flames), most effects already parked in src/engine/scene/parked.ts.

- R3-CA-02 (owner): the red flags at T5-T6 are painted into the barn sprite (grand.jour.webp, pole left of the pad) and the farm sprite (pole inside its cornfield); no code or content key draws them. The barn at [-3,-2] and the farm at [-2,2] are close enough that the barn's pole foot lands in the corn on every tier from 5. May I (a) move the barn one cell away (changes T5-T12), (b) erase the barn's pole and flag from its 10 painted webps (new retouch), or (c) leave it? See loop/research/R3-CA-02.md.
- R3-CA-08 (owner): at T6 the rampart cells (11,16),(10,16),(9,16) in layout.json `rampart` paint their tall crenellated wall over the lower-left of the fountain basin at [10,13] (and a cat sits on the wall top). Draw order is correct; the cells are just too near. Dropping those two or three cells, or moving the fountain, changes the rampart on every tier from 6. Which do you prefer? See loop/research/R3-CA-08.md.

- R3-GPC-05 (owner): the two identical hands-raised figures at the T12 fountain are one inhabitant wearing the minstrel (nearest trade building = campfire) and the campfire's own minstrel trade actor, same sheet, and the actor moves each wave. Nothing in rolesOf can see it, and the figure renderer has no mirror. Pick: (a) paint a second minstrel (or add an actor `flip` flag in the renderer), (b) inhabitants never wear a trade whose actor is on the island (changes the crowd on every tier), or (c) the trade actor steps away from a same-sheet inhabitant (per-wave planning code, needs jest). See loop/research/R3-GPC-05.md.

## Owner question, round 6

- R3-CA-01: at tiers 7-8 the farm's legendary painting holds a giant corn stalk with a ladder that towers over the cottage and reads as a scaffold or a tree. It is painted into the trophy you approved (a "Jack and the beanstalk" style gag). Keep it, or repaint the farm's legendary without it (FLUX, about 0.30 USD)?
