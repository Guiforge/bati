
- [x] G1-02: Baselines confirmed: Guillaume looks at the ten images of docs/architecture/engine/baselines and writes `G1-02: ok` in VALIDATIONS.md. Write `G1-02: ok` in VALIDATIONS.md when it holds (or `G1-02: not ok, <reason>`).

- [x] G1-03: Fairphone 6 baseline of today's map (.perf build), the figures every later target is set from. On the phone: `npm run android:release` at commit 6924e6d6a or later, then `scripts/iso/perf.sh <serial>`; put the report under docs/architecture/engine/perf/G1-03/ and write `G1-03: ok` in VALIDATIONS.md (or `G1-03: not ok, <reason>`).

- [x] G3-08 asks a question: read docs/architecture/engine/questions/G3-08.md, answer in it, then write `G3-08: ok` in VALIDATIONS.md.

- [x] G3-08 asks a question: read docs/architecture/engine/questions/G3-08.md, answer in it, then write `G3-08: ok` in VALIDATIONS.md.

- [x] R-02 asks a question: read docs/architecture/engine/questions/R-02.md, answer in it, then write `R-02: ok` in VALIDATIONS.md.

- [x] G3-14 asks a question: read docs/architecture/engine/questions/G3-14.md, answer in it, then write `G3-14: ok` in VALIDATIONS.md.

- [x] G3-20 asks a question: read docs/architecture/engine/questions/G3-20.md, answer in it, then write `G3-20: ok` in VALIDATIONS.md.

- [x] R-06 (made kind code by Claude, 2026-11-08: node checks, no phone needed): Districts computed once per (content, seed, vocation): districtCandidates memoized, so composeScene stops rebuilding 12 islands, the reserved cells and the nearest-trade search on every call. On the phone: `npm run android:release` at commit 3423718d1 or later, then `scripts/iso/perf.sh <serial>`; put the report under docs/architecture/engine/perf/R-06/ and write `R-06: ok` in VALIDATIONS.md (or `R-06: not ok, <reason>`).

- [x] G4-13 asks a question: read docs/architecture/engine/questions/G4-13.md, answer in it, then write `G4-13: ok` in VALIDATIONS.md.

- [x] (judged 2026-11-12, round 1 not ok, see VALIDATIONS.md and questions/DECISIONS.md) look at G4-19 (Look at the composed scene: `engine png` of village levels 1, 3, 6, 9, 12 by day and night and of three buildings at every stage, under docs/architecture/engine/review/G4-19/, each looked at and described in its README, for Guillaume's queue): images in docs/architecture/engine/review/G4-19/

- [x] R-12 asks a question: read docs/architecture/engine/questions/R-12.md, answer in it, then write `R-12: ok` in VALIDATIONS.md.

## Plan wave 2, adopted by hand (2026-11-09)

Adopted by Claude on Guillaume's instruction after 12 plan-audit rounds. Every finding of the rounds is in `.harness/plan/findings.md`; the last one (G5-11's 100 % coverage check) was fixed in the adoption.

- [x] G6-02 asks a question: read docs/architecture/engine/questions/G6-02.md, answer in it, then write `G6-02: ok` in VALIDATIONS.md.

- [x] G5-04 asks a question: read docs/architecture/engine/questions/G5-04.md, answer in it, then write `G5-04: ok` in VALIDATIONS.md.

- [x] R-18 asks a question: read docs/architecture/engine/questions/R-18.md, answer in it, then write `R-18: ok` in VALIDATIONS.md.

- [x] G5-14 asks a question: read docs/architecture/engine/questions/G5-14.md, answer in it, then write `G5-14: ok` in VALIDATIONS.md.

- [x] G5-28 asks a question: read docs/architecture/engine/questions/G5-28.md, answer in it, then write `G5-28: ok` in VALIDATIONS.md.

- [x] G5-14 asks a question: read docs/architecture/engine/questions/G5-14.md, answer in it, then write `G5-14: ok` in VALIDATIONS.md.

- [x] follow-up of G5-14 (Claude, 2026-11-10), now task R-21: `engine agree` compares per entity host only; compare per drawn part (slot parts at hand points, contain fit, effect rest sheets) and fix the renderer that is wrong. See questions/G5-14.md item 2.

- [x] G5-29 asks a question: read docs/architecture/engine/questions/G5-29.md, answer in it, then write `G5-29: ok` in VALIDATIONS.md.

- [x] G5-31 asks a question: read docs/architecture/engine/questions/G5-31.md, answer in it, then write `G5-31: ok` in VALIDATIONS.md.

- [x] G6-16 asks a question: read docs/architecture/engine/questions/G6-16.md, answer in it, then write `G6-16: ok` in VALIDATIONS.md.

- [x] G5-35 asks a question: read docs/architecture/engine/questions/G5-35.md, answer in it, then write `G5-35: ok` in VALIDATIONS.md.

- [x] G5-35 asks a question: read docs/architecture/engine/questions/G5-35.md, answer in it, then write `G5-35: ok` in VALIDATIONS.md.

- [x] G5-36 asks a question: read docs/architecture/engine/questions/G5-36.md, answer in it, then write `G5-36: ok` in VALIDATIONS.md.

- [x] G5-35 asks a question: read docs/architecture/engine/questions/G5-35.md, answer in it, then write `G5-35: ok` in VALIDATIONS.md.

- [x] (judged 2026-11-12, round 1 not ok, see VALIDATIONS.md and questions/DECISIONS.md) look at G5-22 (The engine baselines: `engine render --map` of village levels 1, 3, 6, 9, 12 by day and by night, and by day at 23:00 with --day-only, written under docs/architecture/engine/baselines/engine/, each looked at and described in its README; copies under docs/architecture/engine/review/G5-22/ for Guillaume's queue; `diff` clean): images in docs/architecture/engine/review/G5-22/

- [x] G5-23: Visual verdict of G5: Guillaume looks at docs/architecture/engine/baselines/engine/ beside the G1 baselines and writes `G5-23: ok` in VALIDATIONS.md. Write `G5-23: ok` in VALIDATIONS.md when it holds (or `G5-23: not ok, <reason>`).

- [x] G5-24: Rich measured on the Fairphone 6 (.perf build) with the new map on the dev route: the M5 perf report. On the phone: `npm run android:release` at commit 5486484ca or later, then `scripts/iso/perf.sh <serial>`; put the report under docs/architecture/engine/perf/G5-24/ and write `G5-24: ok` in VALIDATIONS.md (or `G5-24: not ok, <reason>`).

- [x] G5-26: Size budget set: Guillaume reads the APK delta and the shipped bytes (images by family and light, generated TS) of the M5 report and sets the size budget (SPEC Static budgets, 'Guillaume sets the size budget at G5'), written as a figure in MiB with its reason in docs/architecture/engine/perf/M5-<yyyymmdd>/report.md; then `G5-26: ok` in VALIDATIONS.md. Write `G5-26: ok` in VALIDATIONS.md when it holds (or `G5-26: not ok, <reason>`).

- [x] G6-15 asks a question: read docs/architecture/engine/questions/G6-15.md, answer in it, then write `G6-15: ok` in VALIDATIONS.md.

- [x] (judged 2026-11-12, round 1 not ok, see VALIDATIONS.md and questions/DECISIONS.md) look at G6-17 (Roads drawn: the Ground layer draws the road entities in vector with their texture looks (a look registry in components/village/engine, today's MotifsSol patterns by name), png draws them too; the engine baselines re-captured with `diff --update`, under review/G6-17/): images in docs/architecture/engine/review/G6-17/

- [x] G6-20 asks a question: read docs/architecture/engine/questions/G6-20.md, answer in it, then write `G6-20: ok` in VALIDATIONS.md.

- [x] G6-20 asks a question: read docs/architecture/engine/questions/G6-20.md, answer in it, then write `G6-20: ok` in VALIDATIONS.md.

- [x] G6-20 asks a question: read docs/architecture/engine/questions/G6-20.md, answer in it, then write `G6-20: ok` in VALIDATIONS.md.

- [x] look at G6-20 (Inhabitants placed in composeScene: src/engine/behaviour/placements.ts reads placements/inhabitants.json (3 at village level 1 to 12 at level 12, the trade of the nearest building, ground places, rest poses, talking pairs as one box, the small stories, no cell more than 30 % hidden) and the reduced-motion party (partyGathering: everyone on the square); png draws them; the engine baselines re-captured): images in docs/architecture/engine/review/G6-20/

- [x] look at G6-34 (The nine rest poses as actor sheets: each rest pose of placements/inhabitants.json (repos_balaie, repos_dort, ...) is registered as an actor sheet with its anchor and size in the generated content, an inhabitant body visual becomes <role>.<pose> in composeScene, png and the app, and traits.tap is a plain mask key again; the engine baselines re-captured): images in docs/architecture/engine/review/G6-34/

- [x] look at G6-25 (Walkers and animals drawn: kinds/Actor.tsx moves walkers by transform only from the clock in a worklet and re-renders an actor only on a segment change, walk and walkBack sheets, walker shadows for their wave, animals in their slots; VillageMap passes the WavePlan to the Objects layer, which merges actor ranks at segment changes; the render audit compares the tree with budget(scene, plan, ...); baselines re-captured): images in docs/architecture/engine/review/G6-25/

- [x] G6-32 asks a question: read docs/architecture/engine/questions/G6-32.md, answer in it, then write `G6-32: ok` in VALIDATIONS.md.

- [x] look at R-22 (Slot parts reach the app: the element images (gags, teasers) a reachable ladder rank shows join the app and dev indexes, hand.json points join the generated building content, composeScene puts each non-body part's box (map dp) on its SlotPart, and png and EntityView both draw a part at that box): images in docs/architecture/engine/review/R-22/

- [x] R-22 asks a question: read docs/architecture/engine/questions/R-22.md, answer in it, then write `R-22: ok` in VALIDATIONS.md.

- [x] look at G6-32 (Air and life details drawn: birds by day and fireflies by night in the Air layer from the WavePlan, G6-33's gestures applied in Actor.tsx's worklet with no added node, the door glow while a villager stands at a door; the render audit counts the air rows; baselines re-captured): images in docs/architecture/engine/review/G6-32/

- [x] G6-32 asks a question: read docs/architecture/engine/questions/G6-32.md, answer in it, then write `G6-32: ok` in VALIDATIONS.md.

- [x] look at R-22 (Slot parts reach the app: the element images (gags, teasers) a reachable ladder rank shows join the app and dev indexes, hand.json points join the generated building content, composeScene puts each non-body part's box (map dp) on its SlotPart, and png and EntityView both draw a part at that box): images in docs/architecture/engine/review/R-22/

- [x] look at G6-32 (Air and life details drawn: birds by day and fireflies by night in the Air layer from the WavePlan, G6-33's gestures applied in Actor.tsx's worklet with no added node, the door glow while a villager stands at a door; the render audit counts the air rows; baselines re-captured): images in docs/architecture/engine/review/G6-32/

- [x] G6-27 asks a question: read docs/architecture/engine/questions/G6-27.md, answer in it, then write `G6-27: ok` in VALIDATIONS.md.

- [x] G6-28 asks a question: read docs/architecture/engine/questions/G6-28.md, answer in it, then write `G6-28: ok` in VALIDATIONS.md.

- [x] R-23 asks a question: read docs/architecture/engine/questions/R-23.md, answer in it, then write `R-23: ok` in VALIDATIONS.md.

- [x] G6-27 asks a question: read docs/architecture/engine/questions/G6-27.md, answer in it, then write `G6-27: ok` in VALIDATIONS.md.

- [x] G6-28 asks a question: read docs/architecture/engine/questions/G6-28.md, answer in it, then write `G6-28: ok` in VALIDATIONS.md.

- [x] flaky full suite at e3a209f38: red, then green at the same commit; the red log is the gate log before the last one in .harness/logs/

- [x] R-23 asks a question: read docs/architecture/engine/questions/R-23.md, answer in it, then write `R-23: ok` in VALIDATIONS.md.

- [x] look at R-24 (Rest figures and animals stand on the ground: a contact shadow under every inhabitant at rest and every animal, drawn by png and the app alike, and the figure seated on the stone block under the water wheel moved to a ground place; figure-sized crops by day and night for the next look): images in docs/architecture/engine/review/R-24/

- [x] look at R-23 (The camera frames the built village again: frameScene fits the box of the shown buildings' poses with a margin from layout.json (the legacy cadrage rule), not Scene.bounds, which is the whole island at every level; VillageMap, the atelier render and engine png use that one frame; the look captures re-taken for round 2 of G6-17, G5-22 and G4-19): images in docs/architecture/engine/review/R-23/

- [x] R-27 asks a question: read docs/architecture/engine/questions/R-27.md, answer in it, then write `R-27: ok` in VALIDATIONS.md.

- [x] look at R-28 (The old man asleep at the fire sits against a wall: the old_man_asleep story's seats move from [11,9],[12,10] (air behind) to walled cells, the generated mirror is regenerated, and the shortcut and the test exemption go): images in docs/architecture/engine/review/R-28/

- [x] R-26 asks a question: read docs/architecture/engine/questions/R-26.md, answer in it, then write `R-26: ok` in VALIDATIONS.md.

- [x] look at R-29 (png draws a light pool and a hearth as the app does: a radial gradient from 0.3 at the heart to 0 at the edge, not a flat ellipse at 0.3): images in docs/architecture/engine/review/R-29/

- [x] look at R-30 (png draws every night light the app draws: the small lantern points (two by the oak at levels 6 and 12), a lit villager's glow and the door glows, at the app's place, size and opacity): images in docs/architecture/engine/review/R-30/

- [x] R-31 asks a question: read docs/architecture/engine/questions/R-31.md, answer in it, then write `R-31: ok` in VALIDATIONS.md.

## Findings left open on the plan, wave 3 (2026-11-14)

The plan was adopted after 3 rounds without a clean audit. Judge each: a real one is fixed in tasks.json.

- G7-19 cannot meet its own brief (SPEC Building, 'A building with no hand.json is valid'). `validate` refuses a building folder with no hand.json at tools/engine/run.ts:158-160 (`expected: "a hand.json beside building.json"`), and run.ts is not in G7-19's writes. The same function passes only `{ building, hand }` to checkBuilding (run.ts:166), so once G7-19 moves points and the contact into masks.json, the folder rule cannot see them either. Fix: add tools/engine/run.ts to G7-19's writes (checkBuildingFolder treats a missing hand.json as `{ points: {} }` and reads masks.json beside it), and add a check that runs `npm run -s engine -- validate <fixture folder with no hand.json> --json` and expects exit 0.
- G7-21 cannot make 'validate accepts a day-only building' true (SPEC Seams, 'Axes compose': `validate`: a building with day paintings only is valid). The painting rule that rejects it is checkPaintings in tools/engine/art-check.ts:160-169, which raises an error for every stage with no `night` image. run.ts:150-155 calls it on every building folder. art-check.ts is not in G7-21's writes. Fix: add tools/engine/art-check.ts to G7-21's writes, so a missing night is accepted when the derivation can supply it, and add a check that validates the day-only fixture folder with exit 0.
- G7-17 breaks `validate`, which its own check `validate --json ok===true` runs. run.ts:73-75 passes the raw, unparsed building.json to checkBuildingFolder, which calls checkBuildingEffects(building) (run.ts:173). That function does `building.effects.flatMap` and `building.lights.flatMap` (tools/engine/effects-check.ts:67,72). Ten building.json files hold `"effects": []` or `"lights": []`, and the brief says the files keep 'no empty list', so dropping them throws a TypeError. Neither run.ts nor effects-check.ts is in G7-17's writes. Fix: add tools/engine/run.ts and tools/engine/effects-check.ts to G7-17's writes, and have run.ts parse the building with the schema's defaults once, before any cross-file rule. The alternative is to say in the brief and in the `! rg` check that `effects` and `lights` keep their empty lists.
- G7-06's test cannot pass with its writes. It requires 0 scheduleOnRN calls between the first touch and the end of the fling. But useVillageSound's reaction (components/village/engine/runtime/useVillageSound.ts:124-131) calls `scheduleOnRN(relire)` whenever cleSon's key changes, and cleSon (components/village/iso/sonVillage.ts:77-82) changes every 40 dp of pan, by design: SPEC wants the forge and mill volume to follow closeness. The touch also restarts the clock through useClock's `touch` (VillageMap.tsx:409-414, useClock.ts:109-113), and its own comment says a restart needs a render. Neither useVillageSound.ts nor useClock.ts is in G7-06's writes. Fix: add both to G7-06's writes, so the sound is re-read at rest or throttled while the sound rule keeps holding. Or narrow the brief's assertion to '0 React commits, and no scheduleOnRN except the sound re-read, which commits nothing', with the clock's restart commit counted once.
- G7-15 is likely to park most of the wave on a licence question that only Guillaume can answer. Its rule (a) writes scripts/provenance.json entries for the engine-made patch images under content/village/generated/ with `provider: "engine"` and `derived_from` set to map/dressing.json or the building folder. __tests__/engine-licences.test.ts:82 takes every ledger key under `content/village/`, and :103-105 requires each one to resolve to a provider of licences.json. These entries resolve to none, so the fast gate's `npx jest engine-` goes red. The brief's way out is a question about licences.json, and the runbook keeps licences for Guillaume. G7-18, G7-27, G7-20, G7-21, G7-10, G7-23, G7-24, G7-25 and G7-26 all wait behind it. Fix: settle the rule in the plan. Either `derived_from` names the painted image keys the patch is drawn from (the kit pieces of map/art.json, which resolve to bfl or openai), or engine-drawn rasters under content/village/generated/ are excluded from engine-licences' iso keys by the same written rule in provenance.ts. Add engine-licences and engine-provenance to G7-15's checks, and drop the 'ask a question' branch.

- [x] R-31 asks a question: read docs/architecture/engine/questions/R-31.md, answer in it, then write `R-31: ok` in VALIDATIONS.md.

- [x] G7-05 asks a question: read docs/architecture/engine/questions/G7-05.md, answer in it, then write `G7-05: ok` in VALIDATIONS.md.

- [x] G7-05 asks a question: read docs/architecture/engine/questions/G7-05.md, answer in it, then write `G7-05: ok` in VALIDATIONS.md.

- [x] G7-05 asks a question: read docs/architecture/engine/questions/G7-05.md, answer in it, then write `G7-05: ok` in VALIDATIONS.md.

- [x] look at G7-05 (The open's fix, second half: Ground.tsx and World.tsx mount one image per baked tile (contentFit contain, the decode size of decode.ts) in place of the static vector paths, png composites the same tiles, cast shadows stay vector; path views at level 12 fall, their ceiling and profile.json follow; the engine baselines re-captured under review/G7-05/): images in docs/architecture/engine/review/G7-05/

- [x] G7-14 asks a question: read docs/architecture/engine/questions/G7-14.md, answer in it, then write `G7-14: ok` in VALIDATIONS.md.

- [x] G7-15 asks a question: read docs/architecture/engine/questions/G7-15.md, answer in it, then write `G7-15: ok` in VALIDATIONS.md.

- [x] look at G7-15 (Skirts drawn: each building's earth patch rasterised at content build time into its own small day and night image (tools/engine/generate-skirts.ts, seeded by the building's id and placement), shipped in `art` and mounted with the building entity by a Skirt kind in the ground layer, never baked into the per-level ground tiles; the pieces drawn by the Skirt kind in the app and by png at their boxes, front pieces after the body; true cost rows and an exact render audit; the engine baselines re-captured, with day and night crops of three buildings' feet, under review/G7-15/): images in docs/architecture/engine/review/G7-15/

- [x] look at G7-15 (Skirts drawn: each building's earth patch rasterised at content build time into its own small day and night image (tools/engine/generate-skirts.ts, seeded by the building's id and placement), shipped in `art` and mounted with the building entity by a Skirt kind in the ground layer, never baked into the per-level ground tiles; the pieces drawn by the Skirt kind in the app and by png at their boxes, front pieces after the body; true cost rows and an exact render audit; the engine baselines re-captured, with day and night crops of three buildings' feet, under review/G7-15/): images in docs/architecture/engine/review/G7-15/

- [x] G7-16 asks a question: read docs/architecture/engine/questions/G7-16.md, answer in it, then write `G7-16: ok` in VALIDATIONS.md.

- [x] R-34 asks a question: read docs/architecture/engine/questions/R-34.md, answer in it, then write `R-34: ok` in VALIDATIONS.md.

- [x] R-34 asks a question: read docs/architecture/engine/questions/R-34.md, answer in it, then write `R-34: ok` in VALIDATIONS.md.

- [x] R-34 asks a question: read docs/architecture/engine/questions/R-34.md, answer in it, then write `R-34: ok` in VALIDATIONS.md.

- [x] G7-16 asks a question: read docs/architecture/engine/questions/G7-16.md, answer in it, then write `G7-16: ok` in VALIDATIONS.md.

- [x] G7-18 asks a question: read docs/architecture/engine/questions/G7-18.md, answer in it, then write `G7-18: ok` in VALIDATIONS.md.

- [ ] look at G7-23 (png draws the WavePlan: at time t every trader at its plan position with its walk or idle sheet frame and its shadow, every animal in its loop, birds by day and fireflies by night, in depth order from mergeRanks, as the app draws them; `png --day <d> --wave <n> --t <ms>` picks the plan, and agree compares the actors' boxes too): images in docs/architecture/engine/review/G7-23/

- [x] G7-27 asks a question: read docs/architecture/engine/questions/G7-27.md, answer in it, then write `G7-27: ok` in VALIDATIONS.md.

- [x] look at G7-27 (A building is good by default: one with a resolved `chimney` point (masks.json, or hand.json overriding) and no `effects` stated gets the smoke.chimney candidate at it, one with `window*` points and no `lights` stated gets a window light at night on each; one function where the generator parses the building, proven on the three-field fixture with masks.json points): images in docs/architecture/engine/review/G7-27/

- [ ] flaky full suite at 324737dcd: red, then green at the same commit; the red log is the gate log before the last one in .harness/logs/

## Findings left open on the plan, wave 4 (2026-11-20)

The plan was adopted after 3 rounds without a clean audit. Judge each: a real one is fixed in tasks.json.

- G8-07 (and probably G8-06 and G8-10) cannot pass Scope: `scripts/provenance.json` is missing from their `writes`. `npm run content` (package.json:206) runs `tools/engine/bake-ground-main.ts` (content-main.ts:76-78), and that script always rewrites the ledger `scripts/provenance.json` with one entry per baked skirt webp, keyed by its hash (bake-ground-main.ts:71-76, generate-skirts.ts:127, 155-175). A skirt's raster is seeded by its building's id and cell (`rngFromKey(`skirt:${configId}@${cx},${cy}`)`, src/engine/scene/skirt.ts:56-65), and its colours come from `rawColors` isoTerre/isoTerreNuit (generate-skirts.ts:19-20). `__tests__/engine-skirt-raster.test.ts:224-266` checks both the committed digest and the ledger. G8-07 moves buildings by design (level 12 spaced out, the pale tower moved), so every moved skirt gets a new key and the ledger changes outside its writes. G8-10 changes the night ground palette in `constants/rawColors.ts`, which can change isoTerreNuit and so the night skirts. G8-06 re-cuts the level 1 cells, which can change the ground kind a skirt kit is chosen by. Fix: add `scripts/provenance.json` to the writes of G8-07, G8-06 and G8-10 (G8-04, G8-14 and G8-17 already have it), and add `engine-skirt-raster` to G8-07's jest check.
- G8-15 will write the painting brief before Guillaume's step 0 and step 1 verdicts exist, which goes against 'The order of wave G8' in DECISIONS.md (step 1: 'layout frozen before any ground is painted'; step 3: 'painted ground where step 0's art is rejected'). Its deps G8-05 and G8-08 are `human` tasks, and a human task in `waiting-human` already lets dependents start (tools/harness/lib.mjs:15 `SOFT_DONE` holds `waiting-human`; lib.mjs:418-430). So G8-15 starts as soon as G8-05 and G8-08 are queued. Its brief then falls back to 'brief every piece still production: false'. After G8-04 that is only the 7 blockout decor pieces, so the step 0 rejects and the frozen layout are missing from the brief G8-16 paints from. Fix: in G8-15's brief, replace the fallback with 'if VALIDATIONS.md has no `G8-05: ok` or no `G8-08: ok` line, stop with a question naming the missing verdict', as G8-17 already does for content/village/incoming/.

- [ ] look at G8-01 (The day rays out and the style bible's §13 settled: the `rays` entity leaves both renderers (lighting, Ambiance.tsx, png, its cost row, agree), the style bible and the rubric take the three rulings of DECISIONS 2026-11-17, and the day baselines move once): images in docs/architecture/engine/review/G8-01/

- [x] G8-29 asks a question: read docs/architecture/engine/questions/G8-29.md, answer in it, then write `G8-29: ok` in VALIDATIONS.md.

- [x] G8-04 asks a question: read docs/architecture/engine/questions/G8-04.md, answer in it, then write `G8-04: ok` in VALIDATIONS.md.

- [ ] look at G8-06 (Step 1, the level 1 skeleton: the roads stop reading as a maze of rectangular loops (fewer than 5 independent loops in the level 1 network, 11 today) and the stream stops being one straight line, every door still reaching a road; every later level moves with it and is re-captured): images in docs/architecture/engine/review/G8-06/

- [x] G8-04 asks a question: read docs/architecture/engine/questions/G8-04.md, answer in it, then write `G8-04: ok` in VALIDATIONS.md.

- [x] G8-09 asks a question: read docs/architecture/engine/questions/G8-09.md, answer in it, then write `G8-09: ok` in VALIDATIONS.md.

- [x] G8-04 asks a question: read docs/architecture/engine/questions/G8-04.md, answer in it, then write `G8-04: ok` in VALIDATIONS.md.

- [x] G8-09 asks a question: read docs/architecture/engine/questions/G8-09.md, answer in it, then write `G8-09: ok` in VALIDATIONS.md.

- [x] G8-04 asks a question: read docs/architecture/engine/questions/G8-04.md, answer in it, then write `G8-04: ok` in VALIDATIONS.md.

- [x] G8-04 asks a question: read docs/architecture/engine/questions/G8-04.md, answer in it, then write `G8-04: ok` in VALIDATIONS.md.

- [x] G8-04 asks a question: read docs/architecture/engine/questions/G8-04.md, answer in it, then write `G8-04: ok` in VALIDATIONS.md.

- [x] look at G8-09 (No wave actor in mid-air: the trader standing on the watchtower crane's hoisted stone at level 12 (day 3, wave 0, t 7500) is fixed at its source, a property test holds every trader and ground animal (hens, mice) on a ground cell of the island at every level and every other animal on its own home (the cat on its wall, birds on their perches, fireflies and the dragon in the air or the lair), and the two hens and the cat of G7-23's README are shown drawn): images in docs/architecture/engine/review/G8-09/

- [x] look at G8-04 (Step 0, the art that exists switched on: every painted piece of art.json's camp, decor, forest and world groups (60 today, every path not under blockout/) becomes production: true, the new map's painted layers on by default on the Village tab and the dev route, budgets re-based with reasons; levels 1, 6 and 12 by day and night captured with `check map`, for Guillaume's step-0 verdict): images in docs/architecture/engine/review/G8-04/

- [x] G8-05: Step 0 verdict: Guillaume looks at review/G8-04 (levels 1, 6 and 12 by day and by night with the existing art on) and writes `G8-05: ok` in VALIDATIONS.md with the pieces he rejects, which G8-15 briefs for painting. Write `G8-05: ok` in VALIDATIONS.md when it holds (or `G8-05: not ok, <reason>`).

- [ ] R-36 asks a question: read docs/architecture/engine/questions/R-36.md, answer in it, then write `R-36: ok` in VALIDATIONS.md.

- [x] G8-20 asks a question: read docs/architecture/engine/questions/G8-20.md, answer in it, then write `G8-20: ok` in VALIDATIONS.md.
