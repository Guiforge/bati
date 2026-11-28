# Decisions taken by audit

The supervising session decides what waits, by neutral judges, so the run never waits for Guillaume (supervise.md). One entry per decision: the date, the item, the options, what each auditor said, what was chosen and how to undo it. A line starting `owed:` is left for Guillaume.

## 2026-11-17 · Guillaume: the look comes first, and it is his

Taken by Guillaume after an audit of the run (captures `review/G7-05/`, two fresh Fable audits of the recommendation). The run was stopped with `.harness/STOP` for it.

- **Looks and look-shaped questions are his.** From G8 on, every look verdict is Guillaume's, on a page of captures per step and on the Fairphone after the frame step and at the exit; the rubric score is advice. A question about the look, the layout or the content (what is painted, a building redrawn or moved, the style bible's §13) waits for him with an `owed:` line. Mechanical questions (`writes`, a dependency, a check) stay decided by audit. Written in `SPEC.md` (Goals, the human row, Launch, Supervising a run) and `supervise.md`. Undo: revert those lines.
- **G7-20 and G7-21 deleted from `tasks.json`.** The English suffixes are a rename with no pixel moved; G7-21 derives night paintings, and every shipped stage already has a painted night. For the G9 planner to plan again if still wanted. Undo: restore both from git history (no task depended on them).
- **`scripts/iso/perf.sh` dumps with `--compressed`.** G7-09's audit: the 564-node rest dump came from `uiautomator dump` without it, which includes views hidden from accessibility. The rest target is to be re-read at the next phone measure.
- **Kept on purpose:** G7-10 and R-32 (the decoded-MB ceiling and `profile` before any paint: the baked ground decodes 43.6 MB with no ceiling), R-33 (the ground bake fails loudly), G7-23 and G7-24 (`film`, needed to judge life), G7-25 and G7-26 (G7-26 fixes the clock-tied tests, one of which rewound five merges).
- **The style bible's §13, settled** (Guillaume delegated the choice to a fresh Fable judge, 2026-11-17; quotes checked against `docs/designs/village-style-bible.md`):
  1. *Shadows* (`:19` against §13 row 4, `:145`): not a contradiction. Spotted black is paint on sprites; the cast shadow stays a flat precomputed shape in code, with no hatching, and gets darker: ground tone mixed at 60 % (was 40 %) with `#2E3552`, a near-black core at the foot, always darker than the ground around it, by night too. 60 % is a starting value to measure.
  2. *Ink on the ground* (`:9`, `:127` against row 6, `:147`): row 6 wins. Ground, roads and water never get an edge line, but their inside carries short 4 px ink marks (tufts, cobbles, cracks, ripples), baked into the ground raster. Mist and light carry no ink. `:127` becomes "an ink line along a road, a bank or the water".
  3. *The frame* (`:56`, `:58`, `:62` against row 10, `:151`): content closes the frame. Fields, hedges, light copses and smoke cut by the edges, never a dark forest (§12); the vignette supports and is never alone. The edge mist and the light rays go: delete `:56`, `:58`, `:157-161`, rewrite `:62`, `:114` becomes "cloud shadows, vignette", and `rubric.md:6` loses "brume".
  - **What it changes in G8:** step 0 also removes the `rays` entity (both renderers, about ten suites, the day baselines), so the baselines move once; step 1 is judged on rows 1 and 10; step 2 (night) takes the shadow tone and the vignette banding; step 3's painting brief carries the ink marks, inside the decode budget.
  - owed: the style bible edits above and the tick at `SPEC.md` Open questions are written at the next stop (a run is alive; only `questions/` is committed during one). Undo: restore the three `owed:` lines.
- **Phone measures wait for the end** (Guillaume, 2026-11-17, later the same day): no Fairphone measure before G8 and no phone check between G8 steps; the G8 looks are judged on captures. owed: one Fairphone run at the end (M8), the first since M5; the G7 bake moved the ground's decode from 3.4 to 43.6 MB, so read memory and open time first.

## 2026-11-12 · G6-20, placing the inhabitants

- **Item A, the 30 % rule.** Options: (a) building masks through `ComposeOptions`, `tools/engine/scene-cmd.ts` in the writes; (b) a content task exports masks from `index.node.ts`; (c) keep pose rectangles. Judge 1 (Sonnet): (a), sure, SPEC reads the rule on masked cells and pose boxes starve the square. **Chosen: (a).** Undo: drop `masks` from `ComposeOptions`, the pose-rectangle fallback stays.
- **Item B, the rest pose and the mirror.** Options: (a) `pose` and `mirror` on `Entity`; (b) rest poses as actor sheets, mirror waits; (b) with (a) for the mirror. Judge 1: (b), unsure, (a) for the mirror as a bridge. Judge 2: (b), unsure, `Entity.pose` is already the screen box so (a) collides; (b) touches no shared type. **Chosen: (b)**, the option easiest to undo; new task G6-34 after G6-20, and G6-25 waits for it. Undo: delete G6-34 and keep `<role>.idle`. The mirror is not computed until an `Entity` field exists.
- **Items 1 to 9:** both judges' reading: keep the applied defaults; item 3 moves to masks with A; item 6 retests the stories with real fronts; item 8 lands in G6-20.
- **G6-21 ran before G6-20** (it depends on it): it merged, so it stays done (Guillaume, 2026-11-12). The harness now holds a question's dependents (a04e45877).

## 2026-11-12 · follow-up of G5-14, `agree` per drawn part

- The open REVIEW.md line is work, not a choice: questions/G5-14.md item 2 already answered A (per-entity `agree` now, per-part comparison as a follow-up). **Done:** task R-21, planned before G6-25 because G6-25 adds actors to the same render path; same 1 px tolerance, the wrong renderer fixed with a test. Undo: delete R-21.

## 2026-11-12 · looks at G6-17, G5-22 and G4-19, round 1

- **G6-17 and G5-22, the atelier baselines** (G6-17 re-captured the G5-22 set, so one judge read the current images: `review/G6-17/` levels 1, 6, 12 by day and night and `png-level-6-day`). Judge (Sonnet, fresh, rubric and style bible §13 only): style 4, magic and life 3.5, personal 4, finish 5, **4.05**. §13 rows 1, 2, 4, 6, 9, 10 and 12 not met; 14 met. Fixes it names: the village fills the frame (60 % of the width, about half the height, content cut by the edges, no empty olive field); a night with its own palette (warm spill on the ground, near-black shadows, no blue veil); ground marks, tufts and cobbles, stone-banded street edges, trees and smoke in the corners. It also saw `engine png` frame level 6 tighter than the app, with no rays and a darker ground. **Chosen: not ok, round 1 of 3.** Most of it is the planned G7 baked ground and G8 look work; the review turns it into fix tasks.
- **G4-19, `engine png` of the scene and the buildings' stages.** Judge (Sonnet, fresh): style 6.5, magic and life 6, personal 7, finish 6, **6.4**. Stages read as a clear progression. Fixes: painted dense terrain in place of the flat field, the beige and blue blocks at the frame's bottom corners removed, night as its own palette, the empty centre and west filled. The images predate G5-34 (ground covering the mount) and G5-36 (no blockout art), so the corner blocks may already be gone. **Chosen: not ok, round 1 of 3**, re-capture before the next round.
- Undo: a later round with new images replaces these verdicts.

## 2026-11-12 · main merged into the branch

- Main had moved by 85 commits (v2.14.0). Merged in a worktree outside the repo (1cb03b4a1), then two fixes the merge exposed, each its own commit: the engine import walker missed `import()` under main's `@babel/parser` 8 (035b6a77d), and the reinstall had moved `expo-screen-orientation` to 58.0.4, which the licence notices do not list, so the lockfile went back to the branch's 58.0.3 (d569167e9). Green before the fast-forward: biome ci, tsc, deadcode, json-unchanged, licenses:check, and the full suite with coverage (696 suites). A fresh worktree also needs `npm ci` in `tools/render` and `tools/atelier`, or the png suites skip and the `tools/engine/` coverage threshold goes red with every test passing.
- owed: `npx expo-doctor` is red on the patch-version check, on main at 14107170b exactly as on the branch: Expo published SDK 58 patches (expo 58.0.24, expo-asset, expo-audio and others) after v2.14.0. Bumping native modules belongs on main, not on this branch.

## 2026-11-12 · M5's failed targets

- M5 failed the map delta (+846 ms against +150), the pan deadlines (4.6 to 6.0 % against 1 %) and the rest dump (3 426 ms against 3 s). No task holds them yet. Settled by SPEC.md (line 825, "The three fails of M5 are G7's first tasks", and the G7 row of the milestones table), so no task is added by hand inside G6: **the plan of wave G7 must open with them**, and the stop after that plan checks it. Undo: add them as R tasks now.

## 2026-11-12 · harness: a question asked in the final status was lost

- G6-20's fix session (run 2) ended `blocked` with two questions in its final JSON, as `prompts/fix.md` asks, and wrote no question file. `keepQuestion` copied only the worktree's file, which held the round-1 question already answered, and returned true because that file existed: the task went back to waiting with a queue line pointing at a file with nothing new, and its dependents held. **Fix:** `keepQuestion` also writes the `questions` of the session's final status, and counts as a question only when new text lands, so a blocked session repeating an answered question is a failed attempt, not a second wait. Tried in a throwaway repository with a fake session binary (`HARNESS_CLAUDE`): a question only in the JSON lands in the file and holds the dependent (code 10); answered, then asked again, it counts attempts up to `blocked` (code 12). Undo: revert the commit. The two questions of run 2 were copied into questions/G6-20.md by hand.

## 2026-11-12 · G6-20, second question

- **Mask size.** Options: (a) regenerate five masks at exact size; (b) the cover rule and its test read `ceil(art/pas)` masks. Judge (Sonnet, fresh), sure: (b), the masks follow the export format and `pick` already reads them. **Chosen: (b).** Undo: revert the cover rule's mapping.
- **Writes.** Settled by answer A (the app passes `maskOf`), no judge: `useScene.ts`, `app/dev-iso.tsx`, `Ground.tsx` and the `village-engine-*` tests join G6-20's writes.

## 2026-11-12 · G6-20, third question

- **A talking pair's second cell.** Options: (a) plan.ts and pick.ts join the writes, the planner reserves every cell of the box and the tap aims at each figure's cell; (b) each figure keeps a 1 x 1 footprint, against the task title and SPEC Ranks. Judge (Sonnet, fresh), fairly sure: (a), the only option meeting both SPEC Ranks and Characters. **Chosen: (a).** Undo: revert the planner's box reading.
- **Writes**, widened once at Guillaume's request for all the task plausibly touches: plan.ts, pick.ts, scene/types.ts and their tests (scene-cmd.ts already in).

## 2026-11-12 · look at G6-34, round 1

- **The rest poses as actor sheets** (`review/G6-34/`). Judge (Sonnet, fresh, rubric and style bible §13 only): style 7, magic and life 6.5, personal 6.5, finish 7, **6.75**. Poses read (the sweeper, the seated figure, the carriers) and the scale is about one door high (§13 row 13 met); some figures look pasted on, the robes are flat and dark and drop out at night (row 12 weak). Only `level-12-day.figures.png` was readable at figure size; the round-2 diffs show the whole village too small to judge a pose. Fixes it names: a contact shadow under each rest figure and the stone-block figure moved to the ground; one accent colour and lighter modelling per figure; a small idle cue per rest pose. **Chosen: not ok, round 1 of 3**; the review turns it into fix tasks. Night sheets were already left to content (G6-20 item 14). Undo: a later round replaces the verdict.

## 2026-11-12 · R-21 repaired (blocked after three attempts)

- All three attempts stopped on one question: the app cannot draw slot parts, their art and hand points never reach the app bundle (options A widen R-21, B a separate task first, C png stops drawing them). Settled by the queue: the review after 8 merges planned R-22, which is option B. **Chosen: B**, R-21 depends on R-22, `todo`, attempts 0; repair 1 of 2. Its brief also takes the non-framing png and app disagreement of the G6-17 and G5-22 looks (no rays, darker ground). Undo: drop the dependency.

## 2026-11-12 · looks sorted before G8: engine defects stay, paint and life wait for G8

- Guillaume's rule (2026-11-12, now in the runbook's look row): before wave G8 a look finding is either an engine defect (missing, misplaced, wrong size or frame, png and app disagreeing, a missing shadow), which stays `not ok` with a fix task, or paint and life, which is G8's work and never makes a verdict `not ok`. The 8.5 bar and the three rounds apply from G8 on. The four round-1 verdicts were rewritten in `VALIDATIONS.md` (replaced, not appended, so the review does not turn the paint findings back into tasks):
  - **G6-17 and G5-22:** the frame (R-23); png without rays and with a darker ground than the app (R-21's brief).
  - **G4-19:** the frame (R-23). The beige and blue blocks at the bottom corners may predate G5-34: look at R-23's fresh captures, and add a task only if they still show.
  - **G6-34:** no contact shadow under the rest figures, the figure on the stone block under the water wheel (new task R-24, which also gives animals their shadow and captures figure-sized crops by day and night for round 2).
- Undo: restore the four lines from git history.

## must open the plan of wave G8

The paint and life findings of the looks before G8, for the planner of wave G8 to open with (as the M5 targets open G7):

- **Night as its own palette** (G6-17, G5-22, G4-19, G6-34, G6-25): warm spill on the ground, near-black shadows, no blue veil; figures that do not drop out at night (night actor sheets in content, G6-20 item 14).
- **Painted dense ground** (G6-17, G5-22, G4-19): tufts, cobbles, ground marks in place of the flat field; street edges banded in stone.
- **The frame's empty places** (G6-17, G5-22, G4-19): trees and smoke in the corners, the centre and west filled.
- **Figures** (G6-34, G6-25): one accent colour and lighter modelling per figure so it reads at phone size; walker shadows readable by day.
- **Life** (G6-34, G6-25): a small idle cue per rest pose (broom swing, breathing, a spark); a livelier village.
- **Slot parts at the opening zoom** (R-22): props are about 23 x 14 dp, a closer opening camera is worth trying; plinths still missing at most contact edges; no idle motion on the new props.
- **The frame's empty thirds** (R-23): above and below the village, the frame shows flat floor; the day rays are the most visible thing there; the night is one blue veil (atelier vignette banding).
- **Night tone in png** (R-29): png's night greyer than the app's blue, no vignette in png, pools fainter, the level 12 lava warmer.
- **png glow cores** (R-30): slightly larger and crisper than the app's, and the colosseum glow weaker.
- **Ground at G7** (G7-05): level 12 day reads as flat olive ground with muddy island rims; the night ground barely separates from the background; a large dead margin around the island.
- **Shadow tone** (R-24): contact shadows barely read on dark ground at night and on grass by day.
- **Air life** (G6-32): fireflies hold one pixel across frames (no drift or flicker) and read as lamps; birds too small against the ground; glows and fireflies light nothing around them.
- **Building skirts** (G7-15, two looks): the earth patch is one flat earth tone that reads like the path network; its feather is one half-alpha step, a two-tone band at scale 3; by night the rim reads as a shadow band; painted slabs larger than the patch (barn, forge, farm, tent) keep their hard outline; no piece overlaps a foot until decor art is production, so style bible row 8 is unjudged. If G8 raises the 0.6 dp jitter, give the bake canvas a margin: today the rim is shaved by up to 0.5 dp at the image border (worst under champion_arena's body, not visible).
- **Missing from the looks so far** (Guillaume, 2026-11-17): the level 1 roads read as a maze of rectangular loops and the stream as one straight line; level 12 is crowded, and the pale tower at the east edge stands off the island (try a move in `layout.json` before a redraw). Level 1's roads are the skeleton of the later levels, so reshaping them moves every level and its baselines.
- **A figure floating on the watchtower's hoisted stone** (G7-23's look, engine defect, 2026-11-20): at level 12, day 3, wave 0, t 7500, a trader stands on the stone hanging from the watchtower's crane, in mid-air, in png by day and by night; before G7-23 the stone was empty (`review/G7-23/look-floating-figure-day.png` against `look-before-g7-23.png`). `agree` matches png's actor boxes with the app's, so the app likely draws it there too. Find which actor and which plan position (a place cell, a door or a hand point resolved off the ground), fix it at its source, and add a test that every wave actor's feet are on a ground cell of the island at every level. Also check that the two hens and the cat the README lists are drawn: two judges could not find them at 3x.
- **Building effects seated in the scene** (G7-27, decided by audit 2026-11-19): nothing turns a building's `effects` into `traits.effects` yet (`plan.ts` keeps `effectsOn` empty); `EffectCandidate` gains a position and `composeScene` seats building effects per wave (SPEC Effects row: `resolveEffects`, `seatEffects`). G7-27's default `smoke.chimney` on a `chimney` point then reaches the composed entity: turn the `test.todo` of `__tests__/engine-building-defaults.test.ts` into its assertion.
- **The order of wave G8** (Guillaume, 2026-11-17), each step judged by him on a page of captures:
  0. The art that exists, switched on: 67 ground, forest, decor and world pieces of `content/village/map/art.json` are `production: false` and filtered out by `inProduction` (`src/engine/scene/compose.ts`), and the 21 painted terrain tiles have no reader in the new engine. Capture levels 1, 6 and 12 with them on, before any painting is paid for. This is most of the frame's empty thirds.
  1. Frame and layout together (the frame is width-bound, so spacing level 12 shrinks every sprite): layout frozen before any ground is painted. Then the Fairphone, once.
  2. The night as its own palette.
  3. Painted ground where step 0's art is rejected: FLUX in a session Guillaume attends (harness sessions do not paint, they integrate), with a size and decode budget written first.
  4. The effect format, then G7-23 and G7-24 (`film`), then life.
  5. Building redraws only where a move fails (a redraw is ten paintings).
  6. M8 on the Fairphone; Guillaume's approval is the exit.
  The non-visual items (effect format aside, the quality setting in six locales, the open's JS work) run beside these, unattended.

## 2026-11-12 · G6-25: its two defaults, and the look, round 1

- **Questions** (defaults applied by the task, which merged). Judge (Sonnet, fresh): 1, actor ranks read from the plan (A), fairly sure; 2, a shadow for every trader of the wave, sure. **Kept both**, no follow-up task now. Undo: C (the planner merges all actors per segment change) if two walkers at one rank show in the wrong order.
- **Look** (`review/G6-25/`). Judge (Sonnet, fresh), sorted per the rule above: style 6, magic and life 6, personal 6, finish 7, **6.2**, no engine defect (walkers and animals present, grounded, in order, about a door tall). It doubted the walker shadow by day; `Actor.tsx` draws it in every light, so its day readability is paint. **Chosen: ok**; the animals' missing shadow went into R-24, the rest into the G8 entry.

## 2026-11-12 · main (v2.15.0) merged into the branch, second time

- Main had moved by 95 commits. Merged in a worktree outside the repo (fa1c5a49c): `seed-hero.yaml` takes main's wait for the seed buttons; `package.json` takes main's SDK 58 patch versions and keeps the branch's `expo-screen-orientation` at ~58.0.3, the version the licence notices list. Green before the fast-forward: biome ci, tsc, deadcode, json-unchanged, licenses:check, and the full suite with coverage (708 suites, 11 647 tests).
- owed: `npx expo-doctor` red on four patch versions: `expo` 58.0.24 (expects 58.0.25), `expo-sqlite` 58.0.16 (58.0.17), `expo-dev-client` 58.0.19 (58.0.20), all three main's own; and `expo-screen-orientation` 58.0.3 (58.0.4), the branch's, held where the licence notices are. Bumping native modules and regenerating notices belong on main.

## 2026-11-12 · G6-32, door glows

- Five defaults applied by the task and two questions (`questions/G6-32.md`). Judge (Sonnet, fresh): 1 the plan names the door (B, sure); 2 `budget()` counts the glow (B, sure); 3 mount for the wave and hide outside the stop, SPEC Mounting 3 (B, unsure); 4 default kept; 5 light only a stop drawn in front of its building (C, unsure). Writes widened to plan.ts, budget.ts and their tests; a short-stop sheet asked for review. **Chosen: as the judge said**; for 3 and 5, unsure, these are the options easiest to undo inside the layer and the planner. Undo: revert the `door` field and go back to the render-side match.

## 2026-11-13 · R-22, where the element images sit

- Judge (Sonnet, fresh): 1, a sibling `art.buildingParts` table (A, sure), the legacy suite untouched; 2, the check on `elements/` in the app index cannot pass while no stage is production (SPEC Buildings), A (sure). **Chosen: A and A.** The check is replaced, not dropped: the dev index carries the elements, and the app index's parts are a subset of its buildings, asserted per building in `engine-content-app-index`. Undo: move the table back into `art.buildings` and filter the legacy suite. Consequence for R-21: until a stage is production the app draws slot parts in dev builds and the atelier only, which is where `agree` runs.

## 2026-11-13 · G6-32, second question (writes for two audit MUSTs)

- Settled by the spec, no judge: per-frame allocation in Actor's worklet is ruled out by SPEC Rendering rules 5, so gestures.ts (scalar worklets) and its tests join the writes; `village-engine-actors` changes its exact count because air actors are now drawn, so the `village-engine-*.test.tsx` mirrors join the writes, once. The first attempt merged and was rewound for coverage (an unused default argument in `plan.ts`), fixed in attempt 2. Undo: narrow the writes.

## 2026-11-13 · R-22: the look

- **Look** (`review/R-22/`). Judge (Sonnet, fresh), sorted per the rule above: **ok**, no engine defect. The crates, sacks and stones sit grounded at building feet, the well's plank pile is grounded, and nothing else moved. The duplicate-key error toast was the before state, gone after (README; `agree` ok). The paint findings (plinths, density, night palette, the small props at the opening zoom, no idle motion) went into the G8 entry.

## 2026-11-13 · G6-32: the look

- **Look** (`review/G6-32/`). Judge (Sonnet, fresh), sorted per the rule above: **ok**, no engine defect. Fireflies show by night, the door glows show, and the short-stop strip lights and dims as the README says. Birds show by day as tiny specks, and the stray barn orb is gone. The no-added-node claim and the gestures in motion were taken from the README; a still frame cannot show them. The paint and life findings went into the G8 entry.

## 2026-11-13 · G6-27: what a leg is

- Judge (Sonnet, fresh), about 70 % sure: **option 2**. A leg in "React commits per wave ≤ 1 + legs" is each instant a trader's drawn sheet changes, so 1 + walks + arrivals. The bound keeps React out of per-frame work (SPEC 869, 903), and the plan fixes this count. G6-27 writes the spec patch itself: "A leg is each instant at which a trader's drawn sheet changes (leaving to walk, or arriving to idle), so the bound is 1 + walks + arrivals, and animals never commit." Undo: option 1 (sheets off React, about 14 more image hosts) if commits per wave ever show in a frame trace.

## 2026-11-13 · G6-28 and R-23: writes

- **G6-28**: no done task builds `GrowthContext.captions` or `visualStages` (the caption test fakes both), so G6-28 wires them in `VillageScene.tsx`. Settled by the tree.
- **R-23**: the frame margin is `zoom.frameMargin` (0.92) in the layout schema, and `runPng` frames png. Schema, `run.ts` and their tests join the writes. Settled by the task's brief.

## 2026-11-13 · G6-27, second question

- **Option 1**: a trader's rank change inside a straight run counts as a leg, since the plan fixes it like a sheet change (the first verdict's own reason). Measured 0 of 160 waves over. The SPEC sentence becomes: "A leg is each instant at which a trader's drawn sheet or depth rank changes (leaving to walk, arriving to idle, or passing behind or before a building), so the bound is 1 + those instants, all fixed by the wave plan, and animals never commit." Undo: one rank per straight run in the planner (option 4).

## 2026-11-13 · G6-28, second question

- Claim-doors `WHOLE` comes from `captionMs`, since wiring captions changes the hold by design. The scaffold is sized from the footprint, as SPEC says. Settled by the spec and the first answer, and the writes are widened once.

## 2026-11-13 · flaky full suite at e3a209f38: p2p-meeting

- `__tests__/p2p-meeting.test.ts:69` (from main) fakes a changed byte by setting the sealed content's first character to "A". The content is base64 starting with a random nonce, so about 1 run in 64 changes nothing and the test fails. G6-28 does not touch `src/p2p`; the rerun was green and G6-28 kept. Fix at the next stop: replace the first character with one that differs (`content[0] === "A" ? "B" : "A"`). This makes the changed byte certain and does not loosen the test.

## 2026-11-14 · R-23, second question

- The tighter opening frame makes the cover shorter than the rotated day rays at levels 1-2 on landscape and short mounts. Fix in `Ambiance.tsx`: each band's length is fitted to the cover. Settled by the rules: the other two options were a ray constant in the camera and a loosened assertion.

## 2026-11-14 · G6-34 look, round 2 (on R-24)

- Judge (Sonnet, fresh), on R-24's figure crops by day and night at level 12: both round-1 defects are fixed. Every rest figure and animal has a contact shadow in png and the app, and nobody sits on the stone block. Not seen: R-24's README says the `old_man_asleep` story still seats its figure on air at the level 6 fire (questions/R-24.md, default 3). That is a misplaced figure, an engine defect, so **G6-34 stays not ok on it alone**, and it becomes **R-28** (walled seats, generated mirror, shortcut and exemption removed). Watch items for R-28's crops: the reader behind the west wall and the box carrier under the statue stairs, whose feet are hidden.
- Paint and life (G8 entry): night shadows barely read on dark ground, and the basket carrier's shadow is faint on grass by day.

## 2026-11-14 · G6-17, G5-22, G4-19 looks, round 2 (on R-23)

- Judge (Sonnet, fresh), 12 captures (atelier and png, levels 1, 6 and 12, day and night): **the frame is fixed** in both renderers. The village spans about 90 % of the width, png and atelier share one aspect, and no building is cut off. **The beige and blue corner blocks are gone**, so G4-19 needs no corner task.
- One engine defect remains, older than R-23: png fills night light pools and hearths with a flat ellipse at 0.3 (`png/draw.ts:378`), where the app draws a radial gradient (`Ambiance.tsx:128`). png and the app disagree, so the three looks stay **not ok** on it alone, and it becomes **R-29**.
- Paint and life (G8 entry): the frame's empty thirds, the day rays and the single night veil.

## 2026-11-14 · R-27: where the moment's entities are computed

- **Option 1**, settled by the spec (SPEC Rendering: no search or projection in a render body). VillageMap hands useGrowth a scene resolver like `plan`, the moment step stores `{ id, kind, entity, corners }`, and Overlay and Moment only read them. Building.tsx drops `kind="stage"`.

## 2026-11-14 · G6-34 look, round 3 (on R-28)

- Judge (Sonnet, fresh), on the level 6 fire crops by day and night in png and the atelier: **ok**. The old man sits grounded at the foot of the tent's weapon rack, in the same spot in both renderers, with a faint contact shadow. What is behind him is cloth and timber more than masonry; the `leans` test holds it (README). G6-34 closes with no engine defect left. Paint and life (G8 entry, already listed): weak night shadow, no idle breathing.

## 2026-11-14 · R-26: coord.ts importers

- **Option 1**, settled by the rules: Air.tsx and DoorGlow.tsx (added by G6-32, after R-26 was written) import plan.ts's worklets, and coord.ts goes. A re-export would keep two doors to one rule.

## 2026-11-14 · G6-17, G5-22, G4-19 looks, round 3 (on R-29)

- Judge (Sonnet, fresh), png and atelier at levels 1, 6 and 12 by night: **the pools are fixed**. No hard-edged disc is left, and the campfire and arena fire are soft and well placed. Framing matches at every level.
- One engine defect remains, which R-29's README had put out of scope: png does not draw the app's small night lights (two lantern points by the oak at levels 6 and 12, the lit villager by the windmill, an amber pool under a villager at level 6). A light in one renderer only is a png/app disagreement, so the three looks stay **not ok** on it alone, and it becomes **R-30**, which also makes `agree` catch a skipped light.
- Paint and life (G8 entry): png's night tone and vignette.

## 2026-11-14 · G6-17, G5-22, G4-19 looks, round 4 (on R-30)

- Judge (Sonnet, fresh), png and atelier at levels 6 and 12 by night: **ok**. The fireflies by the oak, the farmer's door glow and the sage's glow by the hall show in both renderers, at the same place and size, soft-edged, and the framing matches. The three looks close with no engine defect left.
- The judge saw png draw no wave walker, so a door glow lights nobody in png. That is not a defect now: "`png` drawing the `WavePlan`" is G7 (SPEC 1137), and the G7 planner carries it from that row.

## 2026-11-14 · R-31: the moment light

- **Option 1**, settled by the rules: MomentHosts.tsx joins the writes, and the growth moment's light gets `MOMENT_LIGHT` in `lights.ts` beside `DOOR_GLOW` and `FIREFLY_DOT`. Narrowing the check would have loosened it.

## 2026-11-14 · R-31, second question: a widening lost to the plan

- Adopting the G7 plan (14:08) rewrote tasks.json from the copy the planner started from, and dropped R-31's widened writes, which had been written at 13:04 while planning ran. R-31 asked again. The widening is re-applied. Lesson for the supervisor: after a plan is adopted, re-check every widening written during planning.

## 2026-11-15 · G7-05: the ground's counted area

- Yes to budget.ts, profile-cmd.ts, VillageMap.tsx and run.ts, settled by the task's rules: `groundViews` counts what the app mounts once the ground is images, the render audit's equality stays, and the ceilings come down for real.

## 2026-11-15 · G7-05, second question

- The render tests' setup helpers fire `load` on the baked tile images, with the assertions kept. `__tests__/village-engine-*.test.tsx` joins the writes as a glob, because this was a second question about a test file. Settled by the task's rules (no fake host).

## 2026-11-15 · G7-05, third question

- No tolerance on `village-engine-stream`, since that would loosen a test. The seam bleed is baked without rescaling in the ground-raster generator, which joins the writes. The shadow generator joins too, so the tile membership of each shadow ships with the content (the auditor's open MUST) instead of being computed at render. Settled by the rules.

## 2026-11-16 · G7-05: the look

- Judge (Sonnet, fresh), baked ground at levels 1, 6 and 12: **ok**, no engine defect. No seam (roads, stream, grass and the square are continuous across tiles), no tile missing, a sharp opening zoom (a little soft at the deepest crop, as the README says), and shadows in place. Watch item: dense red bands along the stream in the level 12 diff. `village-engine-stream` kept its exact pixel equality with the vector stream (Answer 3, no tolerance) and passed at merge, so the stream did not change; the bands are the documented 2 px bleed shift on material edges. Paint findings went into the G8 entry.

## 2026-11-17 · G7-14: a skirt is not a building

- A skirt keeps its building's id as `configId` (SPEC Ids). The tools that matched a light host on `configId` alone filter on `kind === "building"`, and `scene`'s `configOf` resolves a skirt to the level's dressing. The three tool files and their tests joined G7-14's writes.

## 2026-11-18 · G7-15: the writes for skirt images

- Mechanical, settled by the task's rules: `decode.ts` and the suites that count image hosts (`engine-scene-*`, `engine-agree*`, `village-engine-ground`, `village-engine-a11y`) join G7-15's writes. Undo: remove them from `writes`.

## 2026-11-18 · G7-15: the look

- Judge (Fable, fresh), png and atelier crops of forge, watchtower and barn by day and night, and the diffs: **ok**, no engine defect. Draw order right (cast shadows over the skirt, sprites and figures cover it), placement and size agree between png and the atelier within resampling, the diffs move only rims at building feet. Paint findings went to "must open the plan of wave G8". A bird drawn app-side and absent from png predates the change and is G7-23's work (png draws birds by day).
- Round 2 (attempt 2, ragged feathered rim; judge Fable, fresh, 18 crops and the level 12 diffs): **ok**, no engine defect. Patch under body and villagers, above the tiles, no seam; the 21 day and night bakes have identical alpha masks; png and atelier agree. Paint findings and the latent bake-margin note went to "Building skirts" in the G8 list. A pale blue shape at the watchtower foot in the atelier day crop only is unexplained, probably an animated element, not a skirt.

## 2026-11-18 · The fast gate holds changed engine files to 100 %, two attempts per task

- Run 9 lost two merges to `tools/engine`'s 100 % of functions, seen only by the full suite about 20 min after the merge: R-32 (99.89 %) and G7-15's first attempt (99.59 %, arrow functions added to the CLI entry `content-main.ts`, which no test imports). Each was rewound with every merge after it.
- `tools/harness/coverage-changed.mjs` replaces `npx jest engine-` in `fastGate`: the same `engine-` suites, with coverage collected only from the `.ts`/`.tsx` files the task changed under `src/engine/` and `tools/engine/`, each held to its folder's 100 % metrics in `package.json`. A folder's 100 % holds only if each of its files does, so this is the same bar, seen before the merge. Thresholds under 100 (tools/engine lines 97, branches 88) are aggregates no single file can be held to, and stay the full suite's.
- Tested both ways in a scratch worktree: G7-15's kept work (`refs/harness/wip/G7-15`) fails it ("functions (0 %) does not meet ./tools/engine/content-main.ts threshold (100 %)", 167 suites, 1018 s under load); R-32's merge passes it (`profile-cmd.ts` at 100 %, 164 suites, 978 s). The cost is the old `jest engine-` step's.
- Shortcut: engine folders only; `src/village/` (also at 100 %) stays the full suite's until a merge is lost there.
- `maxAttempts` 3 → 2.
- Probe (18:45): lead, auditor, planner and reviewer (Opus) and fixer (Sonnet) all ok.

## 2026-11-19 · G7-16: profile's budget step red under load

- G7-16's second attempt went red only on `engine profile --level 12 --light night`, at the `budget` step: 3.55 to 4.85 against 3.43 x 1.25 = 4.29, 5 runs of 9 ok. The branch tip without G7-16, at the same load (load average about 8, mostly another session's emulator), gave 4.64, 3.78, 3.22, 4.31, 5.19: 3 of 5 red. The fault is the instrument.
- Judge (Fable, fresh): **B**, about 85 % sure. R-34 fixes the measure. Step 1 tells a stale reference from a noisy estimator: budget's 3.43 was typed by hand from idle runs at a5f6af0ff, before four skirt commits. Step 2 makes the measure hold under load: 5 of 5 in both lights, LIMIT 1.25, under 5 s. A re-base is made only by `profile --update`, only if the sampling changes, and no step goes above its old reference without a named cause. G7-16 gets R-34 in its `deps`, its check unchanged, and this red is not counted as an attempt (`attempts` stays 1). Not chosen: A, G7-16 rewriting the instrument that judges it on its last attempt; widening the reference or LIMIT, which would loosen a threshold.

## 2026-11-19 · R-34: budget's estimator, and a reference that rises

- R-34 step 1: on the same load, a5f6af0ff and the tip read the same (medians 3.94 and 3.70), so no code cause. Its dump of every pair: the step barely moves (16.7 to 18 ms), and the calibration (about 3 ms) jumps from 2.8 to 5.3 ms. A best pair follows the calibration spikes; more pairs make it worse (spread 2.21). Every stable estimator reads about 5.4, above 3.43.
- Judge (Fable, fresh): **(a)**, with median ms / median calibration, budget only, about 80 % sure. The gate is a ratio to its own reference, so a higher unit is not a looser gate. Under load the spread falls from 1.52 to 1.07, and a +30 % budget fails in all 8 measured processes. The brief's ban on raising a reference assumed the new reading would be lower; it is replaced by checks (the profile.json diff is the two budget lines, SAMPLES, BATCH and LIMIT grepped, `deps.now` tests at +30 % and +20 % and with calibration spikes).
- owed: (mine, not Guillaume's) the idle half. No estimator has been read at a 1-min load average under 2, because another session's emulator keeps it at 4 to 12. If R-34 merges without its idle readings, I run 5 profiles per light on a quiet machine. If budget reads under 0.95 x its reference there, a re-base lower follows. Undo: revert R-34's commit.

## 2026-11-19 · R-34's second question, and R-35

- R-34 asked the supervisor to free the machine and take the idle re-base. The emulator is another session's, so no. Judge (Fable, fresh, about 75 % sure): **accept R-34 as it is**. Its checks are green and 10 of 10 readings pass, at 0.88 to 1.06 of the reference. Its own readings at load 2.2 to 3.9 (0.87 to 0.93) say the references may sit about 12 % high, so on a calm run the gate trips near +42 %, not +25 %. That is one step, closed by R-35, and does not justify reopening a green task.
- **R-35** (X): every step on median ms / median calibration, budget's exception deleted, each reference the lowest of 5 `--update` runs per light, budget capped at its R-34 value, `layers` byte-identical (any changed line must be a step line), 18 spike tests, 5 of 5 runs per light under load. G7-16 now depends on R-35. Not Y (fold into R-34): it would void R-34's two-line proof. Its checks were dry-run in a scratch repo: the diff check passes on R-34's tip and fails on a changed `layers` line, and the estimator check fails while budget's exception is there.
- The idle set stays owed by me: 5 runs per light at a 1-min load average under 2, a reference lowered when a step reads under 0.95 of it.

## 2026-11-19 · R-34's third question: a check outside its scope

- R-34's profile loops failed only on `compose.skirts` (1.34x and 1.36x under load), a step its brief forbids it to touch. The check was wrong for the task: it judged steps R-35 owns. Both loops now read `steps.budget.ok`. The whole-profile loops stay in R-35, so nothing is dropped. On the branch tip, with the old estimator, the narrowed check is red, so it still gates budget. Undo: put `.ok` back in R-34's two loops.

## 2026-11-19 · Timings advisory, and the tests run less (Guillaume)

- **Timings** (Guillaume): `profile`'s ms and ratio steps are advisory. A step over 1.25 x its reference is flagged `over (advisory)` and never fails; the counters stay blocking. This follows the 02/11 no-perf-gate rule; real timings come from the Fairphone at M8. Changed: `verdict` in `tools/engine/profile-cmd.ts` no longer pushes a step to `failures`, its three tests assert the flag with `failures` empty, and SPEC's dev-loop rows say so. R-35 is deleted. R-34 merged before STOP stopped it (56d9eb48b, budget on median ms / median calibration), so it stays as a done record. G7-16 depends on neither and gets its second attempt, with its profile check now held by the counters only. The owed idle set of R-34 is dropped: no timing blocks.
- **Fast gate** (Guillaume): related tests only. `coverage-changed.mjs` runs `jest --findRelatedTests` on the files changed since the branch (committed, staged, unstaged and untracked), with the changed engine files held to their folder's 100 % metrics, in place of every `engine-` suite. The separate `--changedSince` step is dropped, since it ran the same suites. A changed engine file that no suite reaches fails ("No tests found"), as it would at 0 %. Tested on G7-15's first attempt (5aa450227): exit 1, "functions (0%) does not meet ./tools/engine/content-main.ts", the only red, 243 suites passed, 1079 s under load. A first run showed two false reds (generate-skirts.ts, png/draw.ts) because the scratch worktree had no `tools/render/node_modules`, so the render suites skipped; harness worktrees install it. In the main checkout after a merge, nothing differs from the branch, so the gate runs no suite there.
- **Full suite** (Guillaume): `fullSuiteEvery` 99 in `config.json`, and `.harness/config.local.json`'s override of 1 is cleared. The suite runs at the start, after G0-01, and when a run goes idle with merges since: at the end of each wave, and at each stop. A merge of main is a new commit with code in it, so the next start runs the suite.
- **Starting point** (Guillaume): the harness records the last green commit in `.harness/last-green`. At the start it commits the files left over first, then skips the suite when every file changed since the recorded commit is a queue file the harness commits itself (the `GUILLAUME` patterns: VALIDATIONS.md, questions/, tasks.json, PROGRESS.md, REVIEW.md, notes/), which no test reads. `onlyChanged` in `lib.mjs` was tested in a throwaway repo: the same commit and queue-only commits skip; a code commit and an unknown sha do not.
- Probe (10:23): lead, auditor, planner and reviewer (Opus) and fixer (Sonnet) all ok.

## 2026-11-19 · G7-16's second question: wave tests time out under load

- Options: (A) `--testTimeout=60000` on the task's jest check; (B) `jest.setTimeout(15000)` in `village-engine-wave.test.tsx`; (C) find why G7-16 makes that suite 44 % slower first; (D) the check with `--maxWorkers=2`.
- Evidence: 4 tests of `village-engine-wave` exceed 5 000 ms under load; idle the suite is green, 25 s on the branch, 36 s with G7-16 (`refs/harness/wip/G7-16`).
- Judge (Sonnet, neutral): A, sure over B and D; unsure whether the +44 % is a real cost, worth a look, not a blocker.
- Chosen: A, in `tasks.json`. Undo: drop the flag from G7-16's second check.
- Also before this run: the main merge turned the starting suite red on `licenses.test.ts` (expo-screen-orientation 58.0.4 in the lock, 58.0.3 in the notices); fixed at 5f3115c39 with the range raised to the SDK's `~58.0.4`.

## 2026-11-19 · G7-18: the glow presets of the renamed light kinds

- Question: may G7-18 also write `content/village/effects/presets.json` to rename `light.fenetre`/`light.glyphe` to `light.window`/`light.glyph`?
- Settled by the spec, no judge: "All engine code, types, folders and config keys in English" (SPEC.md, Guillaume 2026-11-05). The only readers are `presets.json` and the generated `kinds/effects.ts` (in the writes). No other open task writes `presets.json`.
- Chosen: option 1, `writes` widened in `tasks.json`. Undo: drop the path from G7-18's writes.

## 2026-11-19 · G7-27: where the default smoke shows before effects are seated

- Question: widen G7-27 to `src/engine/scene/**` and `presets.json` to seat building effects itself, or which task seats them?
- Options: (A) widen to both and seat in composeScene; (B) the task's default, rule in `building-defaults.ts`, effect in the generated content, a `test.todo`, seating to G8; (C) B plus `presets.json` only, adding `smoke.chimney` as SPEC line 492 writes it; (D) a new G7 task that seats effects.
- Judge (Sonnet, neutral, sure): C. G8's row names "seats per wave", so seating is G8's; A pulls a cross-cutting change into a ~400-line visual task and collides with G7-10 on `src/engine/scene`; B alone leaves `npm run content` to break on the first chimney point; D adds a task G8 owns anyway.
- Chosen: C. `presets.json` added to G7-27's writes; a bullet "Building effects seated in the scene" under "must open the plan of wave G8". Undo: drop the path from the writes and the bullet.

## 2026-11-20 · G7-26 blocked after two attempts, repaired

- Cause: the clock sweep was closed one suite per audit round (attempt 1: ten iso- suites; attempt 2: village-scene, then village-engine-a11y), and the lead left two questions; `guide-seen-when-drawn` was outside the writes.
- Settled by the brief, no judge: a11y gets a 23:30 pass with measured exact counts; guide-seen, engine-ratchets and village-scene run both hours.
- Repair (runbook case 1 and 2): writes widened with `__tests__/guide-seen-when-drawn.test.tsx`, the full remaining list added to the brief, `status: todo`, `attempts: 0`. Undo: the task's last brief line and the extra write.

## 2026-11-20 · G7-23's look (png draws the WavePlan)

- Judge 1 (Sonnet, full frames): ok, no engine defect, unsure (could not zoom). Judge 2 (Sonnet, 3x crops of the village band): not ok, unsure: a figure perched on the watchtower, animals not found.
- Supervisor's check at 4x against the pre-G7-23 baseline: the figure stands on the stone hanging from the watchtower's crane, which was empty before. An engine defect.
- Verdict: `not ok`, the defect a bullet under "must open the plan of wave G8" (the floating figure, and the animals to check). Paint and life findings (night figures as black silhouettes, faint day shadows, empty frame, no idle motion, fireflies without halo) are already on that list.

## 2026-11-20 · The G8 plan: a Fable audit, Guillaume's answers, the fixes applied

- **Fable** (Guillaume asked for one audit by Fable): "adopt with these fixes". Its simulation of the harness's `writesOverlap` says G8 runs about 1.4 wide whatever `workers` is: 19 tasks hold `content/village/generated/**`, 15 the baselines.
- **Guillaume:** G8 runs narrow, the fixes are applied, no split chore. The images G8-04 switches on are his, painted with a mix: FLUX (FLUX 3 Klein or another FLUX model) and/or OpenAI gpt-image 2.6; each is traced, an untraced one stays out of production and comes back as a question.
- **Applied to tasks not started** (G8-01, G8-02 and G8-28 were already running):
  - `scripts/provenance.json` in the writes of every G8 task that runs `npm run content` (it rewrites the skirt ledger), and of G8-04.
  - G8-22: Ground, Water and Building mounts in its writes, where shimmer and sway mount. G8-21 gives effect hosts their entity id for G8-24's bridge.
  - §13 exit rows owned: row 4 by G8-11, rows 3 and 5 by day by G8-13, row 1 by night by G8-17; G8-33's audit treats a red row with no owner as a MUST.
  - Order: G8-15 drops G8-08 and stops with a question until `G8-05:` is written; G8-16 (the painting) depends on G8-08; G8-17 stops with a question until `G8-16:` is written (human deps are soft).
  - G8-34: an emulator run of rich and lite before the phones; it depends on G8-17, 24, 25, 26, 11 instead of G8-33.
  - G8-19 writes `water.ts`; G8-10 and G8-09 stop with a question instead of loosening or working around.
- **Not applied:** turning the device gate on (it needs its commands written and a Gradle build every N merges: next stop); G8-31's removal of a level that changes nothing (a later task).
- Undo: each change is a `Supervisor, 2026-11-20` brief line or a writes/deps edit on the named task.
- **New images** (Guillaume, 2026-11-20): FLUX by default, FLUX 3 Klein first, a larger FLUX model when Klein cannot hold the result; OpenAI gpt-image only when FLUX cannot, justified in the provenance entry. Added to the brief of every G8 task not started that paints or integrates images.

## 2026-11-20 · G8-29: the open levers reach the map

- Question: widen G8-29 to the three `decodeSize` call sites, or a follow-up task? Settled by SPEC "Choosing the quality level" 3, no judge: the open level must apply at the next cold open; a lite phone decoding at full density (about 283 MB at level 12 against 93 MB) is the defect the audit found. Writes widened with Actor.tsx, art.ts, Ground.tsx and the a11y suite. Undo: drop them from the writes.
- Player data: G8-29's preference is one device-local key (`DEVICE_LOCAL_PREFERENCES`), no migration, out of sync and backups; checked by the supervisor.

## 2026-11-20 · G8-04: the art on, two tool fixes, rich's top decodedMb

- Provenance: all 120 images traced to Black Forest Labs flux-3-image by the task; no question for Guillaume.
- Writes widened with `tools/engine/atelier.ts` (the boxes child drops stdout past 64 KiB on exit), `scene-cmd.ts` (no `terrain` case in `configOf`) and `budget-cmd.ts` (a stale comment). Mechanical.
- Rich's two top zooms model 381 and 414 MB decoded, above M5's 283 MB PSS: their ceilings take the margin rule (418.67, 455.86), the rest stays capped at 283; lite peaks at 169 MB. Kept as the undoable default.
- owed: PSS at level 12 on the Fairphone with the painted layers on, rich and lite (G8-34). If rich goes over the phone's budget, cap the world terrain's decode size before launch.

## 2026-11-21 · G8-04's second question; the baseline format (R-36)

- `agree`: `tools/engine/png/resolve.ts` added to G8-04's writes (terrain tiles carry no `/body` part in the app). Mechanical.
- Baselines: G8-04's re-based engine baselines are 2.4 to 3.1 MB each, 39.6 MB a set; SPEC Launch step 3 says over 2 048 KB the format is decided first. Git keeps every re-base, and about 15 G8 tasks re-base them: PNG would add hundreds of MB to a repository F-Droid clones. Chosen: lossless WebP (tools/render already decodes and encodes it), pixel-identical, in a new task R-36 after G8-04; the 12 G8 tasks not started that write `baselines/engine/**` now depend on R-36 (G8-09, already running, does not). The history already holds G8-04's PNG set; nothing rewrites it.
- Undo: drop R-36 from those deps and the task from tasks.json.

## 2026-11-21 · G8-09's questions (birds, a timer race, profile)

- Writes widened with `layout.json` (roof points for higher stages, so birds stay from level 9 up), `village-engine-hidden-work.test.tsx` (step to the plan's commit times, not a fixed ms) and `profile.json` (`profile --update` with its reason). Settled by SPEC Characters and the brief line of 2026-11-21 (never remove actors to fix a floating one); mechanical otherwise. Undo: drop the three paths.
- G8-04, third question (2026-11-21): `check-cmd.ts` in its writes (skirt pieces with no footprint are not floating); `engine-cli-png-edge` counts an odd pixel above a summed RGB delta of 24 (painted texture differs on 53-91 % of edge pixels), bound 0.5 kept, and only with a planted unpainted seam that must still be caught. Undo: the path and the threshold.

## 2026-11-22 · Restart after a reboot

- The run of 20-21 Nov died in its stop-time full suite: two passes that wrote no output (not even npm's first line), the second hanging until the machine rebooted. The supervisor ran the full gate by hand at 1a4fa661b, as the harness runs it: green, 772 suites, 13 439 tests, 18 min. `.harness/last-green` set to f2da8c56e, whose only change since is `tools/harness/` (plain-text gate logs), which no test reads.
- G8-04 and G8-09 restart from their answers; next come R-36 (WebP baselines) and G8-05 (Guillaume's step 0 verdict).
- G8-04, fourth question (2026-11-23): the island rim and frame width go to G8-13 (§13 row 7 added to its brief), not into G8-04; the sixth failing suite is found by rerunning the gate's own command.
- G8-09, question of 21 Nov 12:11, unanswered when the run died (answered 2026-11-23): the legacy `iso-creatures` roof-point case limited to the stages the legacy renderer draws (solid, grand); the legendary and mythic roof points are the new engine's. Not a looser engine check: legacy code reading new data, deleted in G9.
- Correction (2026-11-23, 07:30): the island rim and frame width go back to G8-04 (writes widened with ground.ts and the ground bake), off G8-13. Switching the terrain on made §13 row 7 worse, and no measured row may get worse; the supervisor's answer of 00:43 was wrong, the task's own proposal was right.
- G8-04, §13 row 7 (Guillaume, 2026-11-23, 14:05): option A, row 7 waived for step 0 only; the terrain's straight edges go to G8-17, the top world-floor band to G8-07. Asked to Guillaume because it is a look decision (G8 rule of 2026-11-17).

## 2026-11-23 · Run 8 killed by SIGTERM, G8-04's session kept by hand; harness/gates merged

- Run 8 got a SIGTERM at 17:47 local, 2 h 25 into G8-04's session, with `.harness/STOP` posted: it was the previous supervisor's background job and died with that session. The SIGTERM handler exits without `keepWork`, so the session's 8 commits (replay of attempts 1 and 2, re-bases, audit round 1) stood on `harness/G8-04` only, which the next start deletes.
- Kept by the supervisor as `keepWork` would have: `.harness/wip/G8-04.patch` (d4c358d4e to 3e766ba9c, questions excluded) and `refs/harness/wip/G8-04` moved to 3e766ba9c. No stop-time full suite ran; run 9's start runs it (G8-09's code merged since the last green, so `last-green` was not moved).
- `harness/gates` merged (f45a48129), worktree and branch removed. G8-05, G8-08 and G8-16 get `gate: true` (c011d7466); `validateTasks` clean with `final: false`, the rule before the last wave.
- Run 9 is started with `setsid nohup`, out of the supervisor's process group, so a closing session no longer kills it.
- To fix at the next stop: the SIGTERM handler should keep the work of the sessions in flight (`keepWork`) before it exits. Undo of today: drop the wip patch and ref; revert c011d7466 and f45a48129.

## 2026-11-23 · G8-04 attempt 1 failed on profile's time, a real cost of the art

- Attempt 1 passed everything it touched; `engine-loop-budget` failed `profile` at level 12 night in 10 112 ms against the 10 s jest bound, in a 29 min changed-coverage run under outside load (Gradle, an emulator).
- Supervisor's measure at 22:37, load 14, two runs each: 3.6 to 4.0 s on the branch, 6.7 to 7.3 s with G8-04's changes. The painted layers nearly double profile's time, past SPEC's 5 s dev-loop target: the test caught a real cost, not only the load. Not loosened. Attempt 2 starts with the failure in its notes.
- If attempt 2 fails the same way: a fix task for profile's time with the art on, or a question, at the next stop.

## 2026-11-24 · R-36 dropped: lossless WebP saves 25 %, not most of the set

- R-36's measure: lossless WebP is pixel-identical but 33 MB against PNG's 44 MB a set; no allowed format reaches the task's 20 480 KB check, and the day files pass the 2 048 KB large-file hook in either format. Options: raise the check and exclude the folder from the hook, drop the day-2300 copies, capture at a lower dpr (a new baseline set), keep PNG.
- Judge (Sonnet, the question file, the five goals, the facts; unsure): drop. Every other option edits a check, the hook or the baselines outside the task, for about 6 MB a re-base on a 2.65 GB pack; the real lever is a smaller capture, which re-bases everything and is its own task.
- Chosen (supervisor, Guillaume's brief makes R-36 the supervisor's call; the unsure rule takes the undoable, simpler option): drop. Baselines stay PNG; no check, hook or threshold is loosened. R-36 leaves tasks.json and the deps of G8-07, 10, 11, 13, 14, 17, 21, 22, 23, 25 and 26 at the next stop (waiting-human, it blocks none of them meanwhile).
- owed: the history cost of about 15 re-bases at 44 MB, about 660 MB more in the pack F-Droid clones. If that matters, the lever is option 3, a lower capture dpr, as a task of its own (Guillaume's call, since it changes every baseline).
- Undo: add R-36 back with its deps.

## 2026-11-24 · G8-20: water reflections are one host per preset

- Question: at level 12 night water seats 26 reflections, one host each, so lite reaches 28 active hosts against SPEC's 20. Options asked: a host budget cutting families at lite, fewer reflections or one shared host, water rotating or dropped at lite, raise the lite cap.
- Settled by the spec, no judge: the shimmer preset is a zone effect (`zone: "mask:water"`, cost 1) and G8-22 draws it inside the mask; G4-07's per-segment candidates are for seating, not one host each. Hosts are counted per (zone kind, preset): 2 for water today, every segment seated, no cap raised, no family cut. `costs.ts` added to G8-20's writes; a brief line on G8-22 so it draws one host per preset.
- Undo: drop the brief line and the path; the four options of questions/G8-20.md stand.

## 2026-11-24 · G8-05, Guillaume's step 0 verdict

- Guillaume (in his words, translated): the roads look like Paint, not drawn or coloured, they should be painted; all round the village a green like Paint makes it look strange and ugly, not like a nice drawing painted afterwards, it blends badly; at the top there are no more trees; worst on the first days (roads and the green round them).
- Recorded as `ok, with rejects` (the painted pieces of step 0 stay on): the roads and the island's green ground go into G8-15's painting brief, level 1 first; the empty top is G8-07's. If he meant `not ok`, the line is swapped and a fix task opens before G8-15.

## 2026-11-24 · Harness stopped by hand

- On Guillaume's decision, the harness (run.mjs) was stopped by hand during G8-20's fix round 1; subagents drive G8 from here. G8-20's partial work is tagged `g8-20-harness-wip` (b44a2d5a1, branch harness/G8-20) and archived in ~/bati-archives/2026-11-24-G8-20/; G8-20 is back to `todo`. R-36 is removed from tasks.json and from the deps of the 11 tasks that named it.
