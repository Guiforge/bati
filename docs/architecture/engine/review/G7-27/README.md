# G7-27: a building is good by default

`withBuildingDefaults` (`tools/engine/building-defaults.ts`), called once in `generate.ts`
`readBuildings` after the schema defaults and `pointsOf`, gives a building that states no
`effects` and has a resolved `chimney` point (masks.json, hand.json overriding) the effect
`{ use: "smoke.chimney", at: "hand:chimney" }`, and a building that states no `lights` one
`{ kind: "window", at: "hand:window<n>", from: <first ladder entry> }` per `window*` point.
`litLights` reads them; the cap of 2 lit buildings in `withLights` is unchanged.

## Which buildings gained what

None. No shipped `masks.json` or `hand.json` of the 21 buildings has a `chimney` or `window*`
point (every point today is `anchor*`, `light*`, `gagSlot`, …), and all 21 state `lights`.
`npm run content` leaves `content/village/generated` unchanged, and `engine diff` is `ok: true`
against the committed baselines, so no baseline moved and none was updated.

The rule is proven on the planted fixture `__tests__/fixtures/engine/defaults/` (a `well` with
id, footprint and stages, its masks.json holding `chimney`, `window0`, `window1`):
`__tests__/engine-building-defaults.test.ts`.

## Captures

`level-12-day.png` and `level-12-night.png`: `npm run engine -- png --level 12 --light day|night`,
858 × 1905, run 2026-11-19. Still frames suffice: nothing moved, so there is no motion to film.

Rows checked (`docs/designs/village-style-bible.md` §13, `docs/designs/village-loop/rubric.md`
finition), by eye, against the G7-23 captures of the same level:

- §13 row 11 (light sources overflow): the night capture shows the same lights as G7-23, the
  two lit doorways west and the hearth glows; no new window pool, as expected with no window point.
- §13 row 12 (night changes palette): unchanged from G7-23, a blue night palette with warm
  accents; the range still looks narrow (the §13 "where we are" figure of 0.08), not this task's.
- §13 rows 1, 2 and 10 (full frame, the village fills it, framing by content) still fail as before:
  a flat backdrop covers most of the image above and below the island. Not moved by this task.
- Rubric finition: no new draw-order error, no shifted anchor, no dry pop-in; the scene is the
  one G7-23 drew.

## Limits

- The smoke is not drawn yet: nothing seats a building's `effects` into `traits.effects`; wave G8
  does that (questions/G7-27.md, Answer), and the test file holds a `test.todo` for it.
  `content/village/effects/presets.json` now has `smoke.chimney` exactly as SPEC §Effects writes it
  (particles, smoke, count 2, size 18, family smoke, cost 1), so the generator's
  `checkBuildingEffects` on the defaulted building holds when a shipped building gains a chimney point.
- No window pool shows in the shipped village at night: no shipped building has a `window*` point,
  so "warm windows at night" waits for blockout exports that name them.
