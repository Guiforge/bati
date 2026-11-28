# G8L-24: the moment it changes

Branch `g8l/24-level-up-ritual`, from `f54614e17`. Prototype of the level-up and rank-up ritual (WOW-CHECKLIST rule 8).
Pass 3 supersedes pass 2, which supersedes pass 1, where they differ; pass 1 is kept for the inventory.

## Pass 3 (animation judge on pass 2: rank-ups 5, 5, 5, 4; level-ups 4, 3, 2, 1)

Sheets in `pass3/`, every 200 ms: `rank-forge-l6-{day,night}.png`, `rank-heroes-hall-l6-{day,night}.png`
(0 to 7200), `level-5-6-{day,night}.png`, `level-8-9-{day,night}.png` (0 to 9000). Saved as 128 or 256-colour PNGs to
pass the 2 MB hook. New art: Klein, 26 images, 0.208 $ (probe `g8l_24` now at **0.424 $**); scripts `pass3/inputs.py`,
`paint.py`, `cut.py`.

1. **A held before.** `RANK` in `src/engine/behaviour/ritual.ts`: the camera comes in over 900 ms to a zoom where the
   building fills about half the box (`rankShots`, the app's `cam.focus` gets the same zoom), then holds the old
   building clean to 1500 ms. Only then the bare timber frame is uncovered from the ground up (1500 to 2000: the box
   slides down and its painting the other way, so the art stays put), and its canvas drops in last (1850 to 2300).
2. **A reveal one can see.** The build beat (three puffs at the foot, 2350 to 3200), then four cover puffs swell over
   the whole site and are fully opaque at 3450, when the new body is cut in (no cross-fade, so no ghost) and the
   scaffold drops out behind them. The cover puffs then fall: they sink to their foot while still nearly opaque,
   uncovering the new building from the top, clear at 4050. Warm light on it to 5100, a glint (a slanted band of the
   painting itself, pale gold, `Glint` in `kinds/Ritual.tsx`) crossing it once at 4150 to 4750; the caption at 5100;
   the camera eases back at 6300 to 7100. In the sheets the dust thins a little before it has fully sunk, so a faint
   new body shows at 3800 to 4000: less than pass 2, not none.
3. **The scaffold.** Repainted: unbarked poles of uneven height, rope lashings, canvas hanging from rope rails and
   sagging in folds over a rope ridge, no flat top; three classes, and its bare frame painted from it (Klein edit), so
   the two share their feet. Its height is the taller of the old and new bodies (`maskTop` on the content masks of
   both stages). Night: painted from the day, graded darker and half-way to grey, the outer ring of the silhouette
   darkened so no keyed edge reads as light.
4. **Dust.** Repainted as three moments of one soft curl (thrown, billowing, thinning), cut with a feathered rim; each
   puff cross-fades its three moments on the clock and swells from its foot. Night graded to dark grey-brown. Day
   tops keep a slight olive cast from the chroma key.
5. **The burst.** Colour capped at warm gold (no white), alpha capped at 0.8, drawn at most 0.35 on a rank: the light
   lies on the new front and its neighbours without washing them out.
6. **Caption.** "The forge, rank 5" pattern from the existing `village.reward_title` ("{{building}}, rank
   {{level}}", in all six locales) with `village.buildings.<id>`: **no new key**. The `Caption` layer now passes
   interpolation params. It is drawn by the app only; the film tool draws no UI, so the sheets do not show it.
7. **Level-up.** `levelPlan`: minor pieces nearest the centre first, grouped into at most three beats; each beat the
   camera moves (600 ms) to its largest piece at a zoom where it fills a third of the box, the pieces land under
   their dust pair (with a warm glow at night), 1200 ms a beat; then the main thing (move 700 ms, its head with five
   puffs, the burst and the glint, its other parts such as a wall's segments rising around it), 2800 ms; then out to
   the opening frame (900 ms) and a held second. 5 to 6: 8.6 s; 8 to 9: 8.6 s. Walkers never jump (the new level is
   drawn only as the map draws any new level). Weak spots: a beat on a tiny piece (5 to 6's lantern) frames mostly
   grass; 8 to 9's second beat frames a piece at the map's top edge, so the dark world shows in that frame.
8. **Villagers.** Not done: no figure turns or cheers (a facing change outside the wave plan has no turn frames and
   would pop). The figures that appear around 2200 in the pass 2 sheets are the wave plan's walkers leaving their
   doors, which the film draws without a fade, as everywhere in the village; not changed here.

Reduced motion keeps pass 2's cross-fades. App: `RitualStart.top`, `useLevelRitual` (`opening`, `area`, `shoot`,
plans made again until the map is measured), `VillageMap` (`rankZoom`, the level's shots through `cam.focus`).
Tests: `__tests__/engine-ritual.test.ts` (the before is held clean, frame before canvas, cut only under full cover,
dust fallen before the glint, camera in and back, a piece glows at night only, the three dust moments sum to one, at
most three minor beats then one main, shots end on the opening frame) and `__tests__/village-engine-ritual.test.tsx`
(the caption in the hold, the level's first camera move once drawn); 30 green; the related suites green but
`village-engine-growth-parity` (red on the base).

**Not verified**: no device. In the app the glint uses `paintedPart` of the body (not run on a phone), and the
camera's level shots are `cam.focus` calls on JS timers clamped by the island limits, which the film does not clamp
the same way. Caption timing against a real screen reader announce.

## Pass 2 (coordinator's decisions of 2026-11-25)

1. **Evolve stays the door.** The automatic claim on opening the tab is gone (`components/village/useChangeRitual.ts`
   now only reads and marks the seen level). The rank ritual plays when the player taps Evolve, through the one
   `claimRequested` door; the level ritual plays by itself on the first opening of the tab after the level changed.
2. **Painted art** (Klein, 27 images, **0.216 $**, probe `g8l_24`; scripts `pass2/inputs.py`, `pass2/paint.py`,
   `pass2/cut.py`; renders in `~/.cache/bati-art-loop/iso/g8l-24`), shipped in `assets/images/village/iso/rituel/`:
   - a timber scaffold of lashed unbarked poles, plank walkways, ladder, rope and bucket, the body wrapped in a
     patched oatmeal canvas, in three classes that cover every footprint (`scaffoldClass`: s for 1x1, l for 3x3,
     m for the rest), day and night (night painted from the day one, then graded half-way to grey);
   - four earth dust puffs, day and night (night graded to dark grey-brown: Klein painted it cyan);
   - a warm painted light burst with dust motes, one for both lights, drawn with normal alpha (no additive).
   The pass 1 steel scaffold, peach dust and round glow are no longer used.
3. **The level ritual is a sequence.** `levelPlan` (`src/engine/behaviour/ritual.ts`) diffs the two levels' scenes:
   the entities the new level adds (buildings, walls, decor), grouped by config (a wall's segments are one piece).
   Minor pieces come one by one, nearest the opening frame's centre first, 520 ms apart, each fading in under its
   own small dust pair; the largest piece is the main thing and comes last: its biggest entity gets the long beat
   (five puffs, the burst), its other parts rise around that reveal, segment by segment. Then stillness. 5.0 to
   6.5 s; the camera holds the opening frame; a touch skips. **Walkers never jump**: the new level is drawn the
   way the map draws any new level (at once on a fresh mount, else at a wave boundary on a rest pose); the pieces
   are held hidden from the moment the change is known and the ritual starts once the new level is drawn. The
   `force` hold of pass 1 is removed.
4. **Reduced motion: a cross-fade, no camera.** A rank: the old painting is drawn over the new one and fades out
   in 600 ms (`CrossFade`, on every building while reduced motion and `RITUEL` are on). A level: the new pieces
   fade in together in 600 ms. No scaffold, dust or burst.
5. **Villagers turning at the reveal: skipped.** Inhabitants face where their planned segment goes; turning one
   needs a facing change outside its wave plan and a turn frame, and a facing flip on the spot is the pop rule 5
   forbids. Not done.
6. **Replay and before/after control: left out.** The copy it would need, in every locale: `village.ritual.replay`
   ("Replay"), `village.ritual.before` ("Before"), `village.ritual.after` ("After"), `village.ritual.compare_hint`
   (accessibility hint of the toggle), `village.ritual.level_done` (screen reader line after a level ritual, "The
   village has grown to level {{level}}").

Code: `kinds/Ritual.tsx` (`RitualPiece`, `CrossFade`), `layers/Objects.tsx` wraps the entities in the ritual (the
one shared render file touched; `Building.tsx` and `useWave.ts` are back to the base), `runtime/useRitual.ts`
(`useLevelRitual`, composes the two levels once per change through `useScene`'s now exported `compose`),
`VillageMap.tsx`. `film --ritual` uses the same `levelPlan` and art.

**Sheets** (`pass2/`, read; the reveal sheet at scale 1, the others 0.5):
`rank-forge-l6-{day,night}.png`, `rank-heroes-hall-l6-{day,night}.png` (13 frames, 0 to 4800 every 400),
`rank-forge-l6-day-reveal.png` (1200 to 3600 every 200), `level-5-6-{day,night}.png`, `level-11-12-{day,night}.png`
(16 frames, 0 to 6000 every 400).

**Would I show the reveal to a friend?** The rank-up, yes: a canvas-wrapped timber site stands where the old forge
was, earth dust builds at its foot, a warm burst, and the new forge stands lit while the dust clears (2400 to 2800).
The heroes' hall reads best: a big site, then the temple rising out of the light at night. The level 5 to 6, mostly:
small rises are hard to see at phone size, but the wall rising segment by segment along the bottom with a dust line,
ending on the gatehouse burst, is a sequence one can follow. The level 11 to 12, no: that level adds only decor (a
house outside the frame, a shop, wall pieces), so its main thing is a house at the top edge and the ritual says
little. That is a content gap (rule "the last level is spectacular"), not a ritual one.

**Tests**: `__tests__/engine-ritual.test.ts` (poses at rest, reveal under dust and burst, only a rank moves the
camera, the cross-fade, scaffold classes, level 6's pieces, one main thing last, 5 to 7 s) and
`__tests__/village-engine-ritual.test.tsx` (no play and no claim without a tap; a tapped rank plays, claims once at
its end, skips on touch; reduced motion: no camera, a claim alone, and the old painting fading over the new; the
level held hidden until drawn, seen once, skippable, a fade under reduced motion; the first read is a baseline; no
claim door in the tab). 23 tests green. `reduced-motion`, `village-engine-moment`, `village-engine-use-growth`,
`village-engine-growth*`, `engine-imports`, `engine-cli-film`, `iso-poc-flags`, `village-engine-map*` green.
`tsc` and dead code clean.

**Red before me**: `village-scene` and `village-engine-growth-parity` fail to load on `f54614e17` itself ("windmill:
sails is not supported", `components/village/iso/donneesContenu.ts`), run in a throwaway worktree of the base.

**Not verified**: no device or emulator; the app's ritual is seen only through `film`, which draws the same poses
and art but not the app's views (clipping, depth against neighbours, `contentFit` of the scaffold). The level
ritual's pieces hidden behind an `Animated.View` wrapper per entity, and the compose of the two levels on the JS
thread when a change is first known (once), are unmeasured. The ground of a new level (the island grows) appears at
once, with no beat. A pan during the level ritual skips it.

---

# Pass 1

## 1. Inventory: what a player sees today

Where the change is known:

- **End of the session.** `stores/session.ts` (about line 2478) computes `levelUp` (hero level) and `tierUp`
  (`db/village.ts` `diffVillageTier`: the village level 1 to 12) and `villageGrowth` (buildings whose level rose,
  `db/village.ts` around line 900). `components/session/feasts.ts` turns a `tierUp` into the one full-screen
  "tier" feast (`app/big-feast.tsx`), shown once per phone and marked in the `bigFeastsShown` preference
  (`db/preferences.ts` `markBigFeastShown`, key `tier:<n>`); each risen building is a "growth" line on the victory
  screen. "See your village" (`components/session/destinations.ts` `seeVillage`) pushes the Village tab with the
  `grown` route param.
- **Village tab, published builds** (`INTEGRATION` false, `constants/isoPoc.ts`): the painted scene. On a new
  `grown` value it leans the zoom on the risen building and shows the golden card `components/village/VillageReward.tsx`
  (`VillageScene.tsx`, the `playedFor` effect).
- **Village tab, local builds** (iso map, `components/village/engine/VillageMap.tsx`): `VillageScene.tsx`'s amorce
  writes the claimed stages at the pre-session level (`claimStage`), so what the session earned becomes *claimable*
  ("ready to improve": the Evolve action on the bubble, the sheet and the drawer list). Nothing evolves by itself
  (VI-29). Tapping Evolve dispatches `claimRequested` into `useGrowth`
  (`components/village/engine/runtime/useGrowth.ts`, reducer `src/village/growth.ts`: camera 120 ms, site 580,
  moment 1000 or 450, caption hold, pulse 1000). **But `MOMENT_CONTRE_JOUR` is false in every build** (true only
  under jest): the reducer then finishes at once, writes the claim, and the new body swaps in at the next rest
  pose of the clock. No camera, no site, no dust, no light.
- The village level itself: `SceneInput.village.villageLevel` (`scene.tier`) is held by `useHeldInput`
  (`runtime/useWave.ts`) until a wave boundary on a rest pose and then swaps silently. A new session key makes the
  next wave a "party" (`useWave` `party`, `villageRuntime.lastCelebratedKey`); under reduced motion villagers
  gather 20 s (`partyGathering`, which `composeScene` does not read yet). The pulse (`runtime/pulse.ts`, flares
  on improved buildings) only runs inside a played growth, so never on a device today.
- **What exists for the moment, all vector or test-only**: `runtime/moment.ts` (poses), `layers/Moment.tsx` (ink
  discs as dust), `kinds/MomentHosts.tsx` (SVG radial glow, ink copy, a dot for the lit windows),
  `kinds/Building.tsx` `Site` (SVG poles and planks as scaffold), the blockout sheet `burst.reveal`
  (`content/village/effects/presets.json`, `production: false`).
- **Sound**: `src/sounds.ts` `playHit` plays `assets/sounds/village/forge-hit.ogg` on the moment cue; ambient
  loops `day.ogg`, `night.ogg`, `forge.ogg`, `mill.ogg` (`runtime/useVillageSound.ts`); `tick`, `go`, `switch`
  for the session countdown. Nothing for a level-up or a reveal.

**Plainly**: on a phone today, a village level-up is a full-screen card at the end of the session and then a
village that is simply different next time. A building rank-up is an Evolve button; tapping it swaps the
painting a moment later with no ceremony. In published builds, a golden card and a slight zoom.

Painted art that exists and was reused: `assets/images/village/iso/pieces/echafaudage_2x2.webp` (FLUX scaffold,
steel-tube look), `mouvement/dust_1.webp`, `dust_2.webp` (painted dust clouds, daylight colours),
`moment/lueur_jour.webp`, `lueur_nuit.webp` (painted glow). Also `bouffee_*` (reads as a ground stain, unused),
`echafaudage_1x1` (black blockout, unused).

## 2. Design

**(a) A building ranks up or unlocks** (5.0 s, `RITUAL.rank` in `src/engine/behaviour/ritual.ts`):

| ms | beat |
| --- | --- |
| 0 to 900 | camera eases to the building (2x); the old body stays |
| 150 to 550 | scaffold fades in over the old body |
| 900 to 2000 | build beat: three dust puffs rise in turn from the footprint; a hammer hit at 150 ms (site cue) |
| 1840 to 2850 | two puffs burst low on either side of the base: the cover |
| 2100 | reveal: new painting swapped under the dust, scaffold gone by 2460, haptic, camera shake, hammer hit, warm light up in 160 ms then falling over 850 |
| 2100 to 2900 | the dust clears off the body: the new painting stands in the light |
| 2900 to 4000 | hold, with the existing stage caption when there is one |
| 4000 to 5000 | camera eases back to the opening frame; the existing pulse flares the improved neighbours |

**(b) The village reaches a new level** (3.8 s, `RITUAL.level`): no camera move (the opening frame is the whole
village); a ripple of dust from the centre outwards over every building (each delayed by its distance, 0 to
700 ms); the new level is drawn at 2250 ms, under the ripple's middle; a softer warm light on each building as the
ripple passes; the dust settles by 3800.

**Rules kept**: any touch skips (`grown.touch`, `rite.skip`) to the new state and marks it seen; reduced motion
plays nothing and moves no camera (the reducer's `noMoment`, `useLevelRitual`'s reduced path): the new state is
simply there. Once per change, surviving a close: a building is marked by its claim, which the growth writes only
at its end (or on skip, unmount); a level by `village-level:<n>` in `bigFeastsShown`, written at the ritual's end.
The first read ever marks today's level as seen, so the update replays nothing.

**Where**: on the first opening of the Village tab after the change. The owner decides whether it moves to the
end of the session (question below).

## 3. The prototype

Switch: `RITUEL` in `constants/isoPoc.ts`, on in local builds (like `INTEGRATION`), off in published builds and
under jest. With it, `VillageScene` passes `moment={MOMENT_CONTRE_JOUR || RITUEL}` and `ritual`, so the growth
plays its moment in ritual mode.

- `src/engine/behaviour/ritual.ts`: the one clock, as worklets (`scaffoldAt`, `puffAt`, `glowAt`, `revealAt`,
  `zoomAt`, `swapAt`) and the geometry (`ritualBoxes`, `rippleDelays`). Read by the app and by the film tool.
- `src/village/growth.ts`: `GrowthContext.ritual` gives the steps the ritual's durations (same five steps, same
  exits, same single claim write) and the camera its 900 ms glide.
- `components/village/engine/runtime/useGrowth.ts`: in ritual mode the old body is not masked and no vector site
  is held, every kind swaps at the moment's start, a ritual clock runs from the growth's start, `moment` (ink,
  vector light, ink discs) is off, and the site cue strikes a hammer hit.
- `components/village/engine/kinds/Ritual.tsx` (+ `useRite.ts`, `RitualContext` in `momentContext.ts`): the
  painted light behind the body, the painted scaffold and five painted dust puffs inside the building's host, all
  Reanimated styles on the ritual clock (no per-frame JS, no re-render).
- `components/village/engine/runtime/useRitual.ts` `useLevelRitual`: holds the old level until the reveal, then the
  new one; `useHeldInput` takes `force` so the level swap lands at the reveal and not at the next wave boundary.
  `VillageMap` drops the buildings the held level has no plot for.
- `components/village/useChangeRitual.ts`: the two doors on the Village tab: reads and marks the seen level, and
  once per opening (after the level ritual, after amorce) claims every ready building through `claimRequested`,
  the one door every other claim uses.
- `film --ritual forge:4-5` and `film --ritual level` (`tools/engine/ritual-film.ts`): png draws the old and the new
  village at the same instants, blended by `revealAt`, the same painted art laid over them, and the camera crop
  for a rank.
- Tests: `__tests__/engine-ritual.test.ts` (poses, film flag), `__tests__/village-engine-ritual.test.tsx` (plays
  once, claims once at its end, a touch skips, reduced motion moves no camera and plays nothing, level held until
  the reveal and seen once, the first read is a baseline, one claim per opening).

Sheets (all read; saved as 256-colour PNGs to pass the 2 MB hook, `film --ritual` regenerates the full ones):

- `rank-forge-l6-day.png`, `rank-forge-l6-night.png`: the forge, solid to grand (rank 4 to 5) in a level-6
  village, 0 to 4800 ms every 400. No building's stage changes at rank 6 itself, so a stage-changing rank was
  taken in a level-6 village.
- `rank-forge-l6-day-reveal.png`: 1900 to 3000 every 100, the reveal.
- `level-5-6-day.png`, `level-5-6-night.png`: level 5 to 6, 0 to 3600 every 300.

**My read.** The rank reads: the camera comes in, the scaffold stands on the old forge, dust builds, a low burst
and a warm light, and from 2600 ms the new forge stands lit while the dust clears; the before and after are
clearly different buildings. The level reads as a wave of dust crossing the village and walls standing where
there were none. It is a moment, not yet a wow, for three art reasons: the scaffold is a lilac steel-tube cage
(modern, cold, wrong period); the dust is peach-pink and reads as candyfloss more than earth, and at night it is
lit by nothing (drawn thinner, still too bright); the level's ripple at its peak (2400 to 2700) covers almost the
whole village, which is the "too much is allowed" moment but looks like fog. I would not give it 8 until the art
below exists.

**Not done**: villagers turning toward the building (the inhabitants' facing belongs to the wave plan, not
reachable without touching the planner); the replay and before/after control (needs copy in every locale and a
place in the drawer: left out rather than shipped wired to nothing); a cross-fade under reduced motion (the new
state appears at once, as today); the level ritual's camera "frame the whole village" (it stays on the opening
frame, which is the whole village on first open but not after a pan).

## Art missing

- A wooden scaffold with a hanging canvas (bache), 2x2 and 1x1 footprints, day and night: the current one is
  steel tubes. This is the piece that would make the build beat read.
- Earth-coloured dust puffs, 3 or 4 variants, with a night version (or a derived night): `dust_1/2` are peach and
  daylit.
- A reveal burst sheet (the `burst.reveal` preset is a blockout with `production: false`).
- Optionally a level-up mark for the town square (banner raised, bell) so the level has its own image.

## Sound

Exists: `forge-hit.ogg` (used twice: the site cue and the reveal). To add (not in this task): a short build
loop (hammers and wood, 1.5 s), a reveal swell (low brass or a choir breath, 1 s), and a village-level fanfare
with a bell; and a quieter variant for night.

## Figures moved

- `VillageMap` in ritual mode mounts per played building 1 glow, 1 scaffold, 5 dust hosts (7 animated views and
  7 images); a level ritual mounts per building 1 glow and 3 dust hosts, about 17 x 4 = 68 animated views for the
  3.8 s. Nothing per frame on JS.
- The level swap at the reveal recomposes the scene once (as a wave-boundary swap does), now at a chosen instant
  under the dust rather than on a rest pose.
- No `budget` or `profile` was re-measured; the stage's budgets are lifted.

## Not verified

- **No device or emulator run** (rule 8 of src/engine): the ritual has never been seen in the app, only in `film`.
  The app's positions are the same `ritualBoxes` as the film's, but the host clipping, the depth against
  neighbouring buildings and the scaffold image's aspect (`contentFit="fill"`) are unverified.
- The level swap under `force`: walkers planned on the old level may jump when the scene recomposes; the
  releasing of inhabitants on a level change was left as it is.
- The auto-claim changes VI-29 ("nothing evolves by itself") whenever `RITUEL` is on: a building ready from an old
  session also plays on the next opening.
- Full jest suite not run. Run: engine-ritual, village-engine-ritual (17 tests, green), village-engine-growth*, village-engine-moment, village-engine-use-growth, reduced-motion, engine-imports, engine-cli-film, iso-poc-flags, village-engine-map*. `village-scene` and `village-engine-growth-parity` fail to load with "windmill: sails is not supported" in `components/village/iso/donneesContenu.ts`, a legacy file and content this branch does not touch; believed red on the base, not proven by a run on it.

## Question for the owner

Where should the ritual play: on the Village tab at its first opening after the change (built here), or at the
end of the session, where the hero already is and the tier feast already plays? And should the Village tab claim
by itself, or keep the Evolve tap as the door and play the ritual on the tap?
