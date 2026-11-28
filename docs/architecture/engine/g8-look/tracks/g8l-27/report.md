# G8L-27: `validate` green on the living village

Base c20ea23b9 (`g8l/wave6`). Branch `g8l/27-validate-living`. `npm run -s engine -- validate`: `{"ok":true,"errors":[]}` (81 errors before).

## Commits

| Commit | What |
| --- | --- |
| 2730f379f (078de84c9 on `g8l/27-sails`, alone on the base) | Windmill sails out of building.json, the Village tab imports again |
| bd9bb2d2e | Group 1: costs, families, familiesAtOnce |
| 36859e34a | Groups 2 and 3: silent extras, dead places (they share the actor files) |
| 271b3ff2a | Group 4: the mask rule's by-design points |
| e7b1e9dfe | Group 5: sail sweep per stage, one edge rock moved |

## Sails (priority fix, and group 5)

A non-empty building.json `sails` made the legacy converter (donneesContenu.ts) throw at import. The sails are now four
`rotate` effect entries of the windmill (presets `sails.rough|solid|grand|legendary`, `art` = the stage's sails image,
pivot = hand points `sails_<stage>`). `turningOf` (slots.ts) turns them as the same slot part as before; resolveEffects
never seats a rotate effect; the legacy guard and its test are untouched. A building.json `sails` entry is now a
validate error (rule `sails`). `village-scene-import.test.ts` imports VillageScene and PEINTURES with shipped content.

Group 5's "no sheet for elements/sails_*": the rule looked for `images` in building.json, which never has any. It now
reads the sheets from the generated index. Once the sweep really ran, two more things showed: it swept every sail at
every stage (now only the stages a sail's ranks reach), and the legendary sweep covers the edge rock
`decor:rochers_a@-10,2`, moved to **-10,3** (decor.json, legacy-ids.json, isoOrdre.json; no lisiere id is persisted).

Film level 6 day and night: sails turn, night graded, over the window glow. agree runs to the end
(ENGINE_CACHE=.cache/engine); it exits 1 on disagreements that have nothing to do with the mill (district houses null in
png, two missing door lights at level 12).

## Group 1: costs and seats

The 31 `fx.*` presets cost 1. They are painted cells read by particles and rig parts, never candidates: seats are per
family and seatEffects never reads a cost, so the integrator's premise (cost 0 skips a seat) does not hold, and no seat
moved with the costs.

Families present (all buildings at max for the level, `effectSeats` input):

| Levels | Day | Night |
| --- | --- | --- |
| 1 to 3 | fire, smoke, villagers, scenery (4) | + lights (5) |
| 4 to 9 | + lights (5) | 5 |
| 10 to 12 | + water (6) | 6 |

The cottages' smoke now has its own family, `scenery` (preset `smoke.cottage`, same look as `smoke.small`), so lite can
drop it without dropping the earned buildings' smoke. The always order is the priority: water, fire, smoke, lights,
scenery, villagers, animals, birds, wind.

| familiesAtOnce | old | new |
| --- | --- | --- |
| rich | 9 | 6 |
| standard | 5 | 6 |
| lite | 3 | 4 |

Lite at level 10 to 12: water, fire, smoke, lights (rigs and cottage smoke dropped). At 4 to 9: fire, smoke, lights,
scenery (rigs dropped). Day 1 to 3, with no lights: fire, smoke, scenery and the rigs, which fit. Before, lite showed
rigs and no lights at most levels. Budget at standard unchanged (activeAnimatedHosts 113, red at the base too).

## Groups 2 and 3: extras and posts

`lines: null` makes an actor a silent extra: drawn and placed, out of the cast, no lineMoment, never picked (the plan
marks it `extra`, pick passes the tap behind it). The nine are extras. validate checks an extra: painted day and night
sprite on every sheet, walkable places, no moment (a moment for one is an error). An extra may have one post; a villager
still needs two. No locale copy touched.

The 12 refused places were buildings that are no walk target: `placeCells` returns no cell for them, so nobody ever stood
there. Content was wrong; removed, nothing drawn moves. Acolyte (druid grove), mason and pilgrim (gate) keep one post.
Standing at their own buildings would need stand posts in places.json: not done.

## Group 4: mask rule

Outside the silhouette by design, with what must hold: smoke has opaque pixels straight below within 56 art px; a rig's
feet on the ground plane lie past the footprint's front edges by at most one cell and within a cell sideways; a rotate
hub within 12 px of the sprite. Every other point stays strict. Three torch and light points were off the sprite and
were moved onto it (art px): campfire `lit_mythic_3` 531,810 to 526,787; druid_grove `g8l25_torch` 250,1010 to
260,1010; heroes_hall `g8l19c_torch_yard_rough` 211,1005 to 235,980.

## What moves in the look

Three torch or light points (at most 5 dp), one edge rock one cell, lite's seated families. No baseline re-captured.

## Tests

New or extended: village-scene-import, engine-scene-slots (sails from effects), engine-shadow-rule (sweep from effects,
sheet from the index, per stage, `sails` refused), engine-effects-seats (lite priority), engine-pick (extra), engine-schema-actor
and engine-schema-placements (extras), engine-building-rules (by-design points). Targeted suites against the base: no new
failure, 5 fixed. Still red, as at the base: lineage drift in engine-scene-budget, engine-building-rules (forge
lights), engine-schema-actor (seven ids), villagers cast tables, engine-content-fresh (`budget.ts:Seat`),
engine-behaviour-plan depth, and 11 iso-* suites that load now but fail on lineage content.

## Not checked

No device run, no reduced-motion film of the sails (the slot part path is unchanged), the full jest suite not run.
