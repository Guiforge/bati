# G8 look: where the village stands

The G8 design phase (tasks G8L-00 to G8L-93, 2026-11-24 to 2026-11-28) is over. This page replaces the task journal
(`docs/architecture/engine/g8-look/BOARD.md`, readable in git history: `g8l/wave20`, `g8l/92-land-residues`,
`g8l/93-ladder-tops`). The final tree is wave 20 plus G8L-92 and G8L-93. G8L-91 (night light) was abandoned and is not
in it. Everything here is the last state; reversed decisions are left out. "Verify" marks a point the journal does
not settle. Paths are from the repo root.

Tests were not run during the design phase (owner's "design first, tests at the end" rule, 2026-11-26): the full jest
suite is red in many places by design. Section 5 is the list.

## 1. What the village is now

- **Land by level**: one island painting per level, carved down from level 12 (G8L-50 chain: level n is level n+1
  except under the change mask), so land does not shimmer between levels. Countryside in world tiles: heath and mixed
  woods at 1 to 3 (G8L-62), worked gardens on the era-1 plots (G8L-80), first fields at 3 (ghost, 0.45) and 4
  (`.t4`), `.t5`, the whole farmland `.t4-8` from 6 (G8L-66), haystacks and the level 6 palette from 7 (the gold
  harvest was removed, G8L-80), market from 8 (`.v8`), orchards at 9 (`.v9`), paved road west at 10 (`.v10`), hamlets
  at 11 (`.v11`, two dropped, one shrunk, G8L-76). A brook leaves the arched bridge's basin from 8 (dark slate water,
  grown over at 4 to 7, G8L-92). Stamped forest masses are off at every level (`FOREST_FROM` 13 in
  `src/engine/scene/decor.ts`); painted woods carry the countryside.
- **Streets**: no engine road layer since G8L-47; streets are land paint under each level's walked bands (`land76.py`
  rule): earth to 4, gravel with edge stones from 5 (grey-brown, G8L-92), cobbles in the heart and the round square
  from 7, dressed flagstones on the avenue at 10 and every heart street at 11, the star square at 12 (G8L-66 paint,
  star rebuilt by G8L-89, reads as light tips round the campfire's yard). Network pruned with main streets (G8L-10).
- **Keep**: rankless building `keep` at cell (15, 19), south edge (`content/village/buildings/keep/building.json`,
  crowns from 7, 9, 10, 11, 12, `scale` 1.156 since G8L-89, growing to 1.23 at 11 and 1.3 at 12 (lot D, a silhouette step at
  the opening; above 1.3 the sprite softens at zoom 2.667); stages `keep_base`, `keep_roofed`, `keep_full`,
  `keep_hoard`, `keep`, level 12 cones in aged brass). Hidden 0 % and hides 0 % at every level (wave 20 cover). Earth
  ring at its foot (G8L-92). Opens the village drawer, wears no coin.
- **Monument**: rankless `monument` (`RanklessId = "monument" | "keep"`, hand-kept in
  `content/village/generated/types.ts`), crowns `scale` 1.3694 (70 %, G8L-82) at 10, 1.44 at 11, 1.5 at 12 (lot D). 10: plinth with a planted sword,
  braziers; 11: statue under a crimson veil (moonlit, `VEIL_NIGHT`); 12: unveiled weathered bronze hero (G8L-65,
  muted by G8L-75). Stands at the gate, not at the heart (G8L-48; wave 11 puts its yard at cell (10, 18), verify).
- **Plaza banners** (lot D): two red `etendard_1` at cells (13, 14) and (15, 12), the fire plaza's south corners,
  from 10 until 12; at 12 two gold `etendard_or_1` take the same cells (red turns gold), the third gold one stays at
  (13, 19) beside the keep.
- **Heart**: the campfire is the heart at every level (solid ring, grand flagstone circle with torches, legendary
  bronze bowl on wrought-iron feet, mythic brazier on four stone piers since G8L-82: no lions). Mythic lays no yard
  (`YARD_PAVED`).
- **Market** (level 8 to 12): painted into world tiles `terrain_21.v8` and `terrain_22.v8` east of the gate, outside
  the walls, ten stalls with plain awnings (G8L-80, repainted G8L-84), east cart shrunk x0.72 (G8L-92). By night four
  painted lamps (`content/village/map/ground-paint.json` `lamps`, `PAINTED_LAMP` r 44, p 0.6).
- **Tournament ground** (9 to 12): land paint only, level 8's land laid over `TOUR_BOX` and the list's painted things
  on it, 30 dp west of G8L-84's place, stand end about 11 dp inside the frame at 12 (G8L-92). Soft: a x1.3 resample.
- **Night light model**: no painted night land (`ground-paint.json` `night: []`); night is a moonlight grade of the
  day ground (`NIGHT_GRADE`, `tools/engine/ground-night.ts`) plus baked firelight added on top
  (`tools/engine/night-light.ts`), on ground, yards (`yardLights`) and the ground plates painted into buildings
  (`tools/engine/plate-light.ts`). Day look is `golden` (`tools/engine/day-look.ts`). Details in section 2.
- **Marks**: a coin on every tappable ranked building, visible a pinch in; at the opening, the three best ten-rank
  buildings wear the same coin bigger on their roofs; ready buildings get a braise teardrop pin, the first three a
  light column and a brush-stroke ring (rules in section 2).
- **Sheet (building panel)**: `components/village/bubbleModel.ts` is the one source for the app panel
  (`iso/Bulle.tsx`, `VillageDetailSheet.tsx` BuildingFacts) and the still mock. "Rang 9 sur 10", the painting's caption
  (`village.iso.legende.<code>.<stage>`, three per building: legendary and mythic read the grand line), driver
  sentence with the total ("Monte avec tes pectoraux : 13 500 reps faites", `village.feeds_done`), bar from the rank's
  floor to the next ("10 000" | "rang 9 · 20 000 reps"), hold note only if a held movement fed it, summit line "Le
  sommet, gagné à la sueur de ton front" with a full gold bar at the top rank, colour portrait of the current painting
  (`Portrait.tsx`).
- **Title**: full block "tier · Niveau N · hero title" with the crest line; while walking (past 1.04 x the opening
  zoom) a folded one-line title "Rochebrune Capitale éternelle" over an 80 dp scrim (`WALK_SCRIM`); drawer strip "Ton
  village, palier 12".
- **Camera**: opening frame at `OPENING_FLOOR` 0.69 for 7 to 12 (width-bound), `OPENING_INSET` 12 dp, lifted by
  `layout.json` `zoom.openingLift` (screen dp) as far as no trophy is cut: 30 at 1, then a ramp 8, 14, 25 from 7 to 9
  and 25 to 12 (lot D, was a 73 dp jump at 10 that saturated at 25), so the town's foot holds still from 8 to 12. The walking clamp (G8L-87 and G8L-93's `TOWN`, the view held on the
  built hull past the opening) was removed on 2026-12-03 after the owner's phone test: pinched in, the pan reached less
  far than zoomed out. The centre now stays on the island's box at every zoom, the view on the painted rows (`holdView`).
- **Life**: walkers back (`content/village/map/quality.json` `walkersPerWave` lite 2, standard 3, rich 4, G8L-49);
  level-up ritual (`components/village/useChangeRitual.ts`) glides to each level's new pieces, monument main at 10 to
  12, keep beats; whole engine map behind the engine flags (on in every build since 3.0.0, off under jest).

## 2. Decisions in force

**Ladders and rank-to-painting map**

- One table: `constants/stageLadders.ts`, read by `constants/buildingStages.ts` (app) and `tools/engine/stages.ts`.
  `TEN_RANK_LADDER` rough 1, solid 3, grand 5, legendary 7, mythic 9 (G8L-77b, owner adopted the 2-4-6-8 map so 10, 11,
  12 differ); `DEED_LADDER` 1/3/4/5 (no legendary; deeds are dragon_lair, heroes_hall, champion_arena);
  `UPGRADE_LADDER` 1/2/3; `UPGRADE_BASE_LADDER` legendary 7, mythic 9 on the extended building's rank. Content gates
  moved rank 10 to 9 with it; the rank-9 teasers were removed. `png --stage-map old` draws the old map.
- `png --state max` clamps each rank to `buildingCeiling` (10, deed 5, upgrade 3) and claims every rule-B base (G8L-81,
  G8L-54 `claimedBases`); `app/dev-iso.tsx` clamps the same way.

**Marks (as G8L-93 left them, `src/engine/scene/overlay.ts` `markOf`, `coinFigure`, `coinLook`)**

- Laurel = a completed ladder of any length (3 of 3, 5 of 5, 10 of 10). Plain gold = a ten-rank ladder's last painting
  one short of its top (9 of 10). Everything else iron (`marks/medal-solid.webp`; gold `marks/coin-gold.webp`).
- Every coin prints the bare rank at `numeralSize`; a short ladder adds one tick per rank on the ring's lower arc,
  filled up to the rank (`coinTicks`, owner 2026-11-28, "2/3" was unreadable at one pinch). Keep and
  monument wear none. By night a thin gold100 rim (`COIN_RIM`), nothing by day.
- Coins: 18 map dp, opacity ramp `PLAQUE.zoom` 1.04 to 1.12 x the level's opening zoom (none at the opening), fade
  under the folded title (`underTitle`, `PLAQUE.under` 0.5), placed by `clearCoin` off other paintings and off the
  wall's stretches (`paintedAt`, `onWall`). None while a panel is open.
- Roof coins (medals): `MEDAL.dp` 27 screen dp on a stem at the body's top (`bodyTop`), cross-fade with the foot coins
  on the same ramp; `MEDAL.fewest` 2, `most` 3.
- **Three-best rule** (`components/village/training.ts` `bestOf(ranks, held)`): ten-rank buildings only once three
  stand (every ladder while fewer), by rank, then the ones held last time while tied, then the fixed order (trained,
  deeds, starters, upgrades in `db/schema` order). `shownBest` is in memory only (`shortcut:` there: a cold start
  falls back to the fixed order). No volume tiebreak.
- Ready pin: vector braise teardrop, `MARKER_DP` 36, tip on the highest painted point; `PIN_CROWD` (24 screen dp)
  moves a crowded pin to its footprint's middle. Columns cap 3, glows cap 4. Selected: map desaturated 60 % and dimmed
  (isoInk 0.5 day, 0.36 night), a lifted copy with a gold rim (day painting by night), small soft glow.
- Marks colour rule (laurel on short ladders) is the owner's to confirm (section 7).

**Light model** (knobs listed in `docs/architecture/engine/g8-look/LIGHT-KNOBS.md`; keep that file)

- One light: sun from the upper left, one shadow length `SUN.len` 1.25, soft `FADE` 0.6, `CONTACT` seam under every
  building (`tools/engine/cast-shadows.ts`, `shadows.ts`); day shadows a violet multiply (`DAY_LOOK.shadow.mul`).
- Day look: `DAY_LOOK` presets `golden` (shipped) and `neutral`, chosen by `BATI_DAY_LOOK` at bake time (anything else
  refused). Day land grade `DAY_LAND` (`tools/engine/day-land.ts`), trophies `ONE_LIGHT` pop, split tone and sun rim
  (`tools/engine/trophy-light.ts`), heart lift `HEART`; scenery (rampart pieces, decor props) receded by
  `DAY_LOOK.scenery` (0.32 desat, 0.15 contrast, 0.88 value; wall x0.84). Exact land values moved often: verify in the
  files.
- Night: `NIGHT_GRADE` = day value x `value` (village 0.9, wild 0.62) in the moon tilt, shoulder from 60 (keep 0.15,
  `desat` 50; `shoulder.wild` 72), water 0.72 with sheen and glints. Night paintings: family pull `ONE_LIGHT.cast.night`
  0.2, `NIGHT_LOCAL`, `nightLift` 1.1, `MOON_RIM` 0.95 at 1/60. `DAY_PAINTED` is empty.
- Firelight (`FIRELIGHT`, `night-light.ts`): one emitter `min(1, p x amp) x (1 - q)^pow` (pool pow 3, reach 2.2,
  focus 1), a source lights with its strongest emitter, other sources join at `others` 0.2; added light, lit value
  mostly flat (grass and earth told apart by hue, `surface.grass`), glaze past the land's outline on a lit copy of
  the countryside (`underOf`). `POOL_LIGHT` campfire 1.2, monument 0.35, fountain 0.3; `LAMP` r 30 p 0.4;
  `PAINTED_LAMP` r 44 p 0.6; `light.window` r 38 p 0.6; `brazier` p 1.2.
- **No level-keyed or stage-keyed light constant** (G8L-88): a fix is taken from the neighbours' gains, never from a
  fire's own tail (the first pass of G8L-88 cooled levels 1 to 6 and was reverted).
- Yards take every light of the level's max night scene that reaches them (`generate-skirts.ts` `yardLights`); plates
  in front of a footprint's front line are lit as ground and fade over `PLATE.fade` 5 dp (night alpha now differs from
  day alpha at plate edges).

**Land grading and continuity**

- Never repaint a level alone: land changes go through the chain (`tracks/g8l-50/chain50.py`, then each task's
  `landNN.py` over the last) and are measured with `measureNN.py` (G8L-50's measure: outside the intended mask, % of
  the box). Bar: every day pair under 2 %. Night pairs 2-3, 4-5, 8-9 sit over 2 % from lights and the level-gated
  keep, not land (last: 2.91, 2.06, 2.89, G8L-92).
- The countryside's day grade (`haze`, push-back `decor-recede.ts` `CALM.back` 0.78 / 0.72) is shared; counter-grade
  a tile's source instead of touching it (G8L-92 south forest).

**Bake, cache and proof**

- `npm run -s content` caches each stage (`tools/engine/bake-cache.ts`); `BATI_BAKE_FULL=1` ignores the cache,
  `BATI_BAKE_JOBS` (default 6). Rule: incremental equals full, byte for byte. A code constant misses every key.
- Proof (done at every wave since 18): sha256 of all 2047 files under `content/village/generated`,
  `assets/images/village/iso`, `scripts/provenance.json`; R0 = full bake; a content edit (`lamps[2].at` (140, 440) to
  (150, 446)) baked incrementally equals the full bake of the edited tree (0 differ); undone, incremental = R0; a
  second `npm run content` changes nothing. Full about 600 to 650 s, no-change about 21 to 26 s.
- Heavy commands (full jest, tsc, bakes) through `scripts/iso/team/heavy.sh`, two at a time at most.

**Fixtures**

- `--state hero` (`tools/engine/heroRanks.ts`): a balanced real player at each village level's floor (hero levels 1,
  3, 5, 8, 10, 13, 15, 18, 20, 25, 32, 40), from the golden hero's seeded history; no rank 10 anywhere; village 12
  extrapolated. This is the judging reference; `max` stays the second case, `player` unchanged.

**Copy rules that blocked work**

- No count of reps left: `village-copy-no-chores` rejects it and says never loosen the pattern. Distance is shown as
  the total done against the scale's end. Changing that is an owner decision first.
- No em dash, `tu`, no new string without its six locales (`locale-style`, `built-locale-keys`,
  `village-copy-forbidden-words`).

**House rules (owner)**

- No crest, emblem or animal on any building or banner (G8L-72 removed G8L-71's hall emblem; G8L-85 swept the
  paintings). The crest lives on the title shield only (`png --crest` mock). Living animals in gags stay (G8L-92 owl
  revert); the dragon on the lair stays.
- Nothing level-tied on the rampart (G8L-82 removed banners, beacon and pennant there; lamp `lanterne_2@11,16`
  parked). No mark on the wall.
- No layout moves: buildings keep their cells (frozen since G8L-26). The keep and observatory one-cell moves are
  open (section 7).
- The statue is not central: it stands at the gate, below the keep (70 % scale).
- Gags and their animals are judged at the end, not removed piecemeal.
- Totem statue: entity kept, not drawn, no tap box (G8L-71).
- A building is a trophy: distinct from decor, whole at the opening, tap 48 dp (`engine-cover` ceiling 0.187).

## 3. How to work on it

**Engine CLI** (`npm run -s engine -- <cmd>`)

- `validate`, `agree --json` (app vs png, max 0.033 px is normal; needs the bake committed, `git diff HEAD` overflows
  its buffer; one run failed on "the boxes child exited 1", rerun), `roads` (0 unreachable at 5, 8, 9, 12), `check`,
  `budget --quality all`, `profile --update`, `diff --update`, `film`, `render`.
- `png --view app --ui scrims|app --state max|player|hero --scale 3 --t 7000`, plus `--ready N`, `--selected <b>`,
  `--zoom z [--focus <b>]` (not with `--open-zoom`), `--title compact`, `--crest <animal>:<stage>`,
  `--stage-map a-b-c-d|old`, `--building --stage`. 3x PNGs stay out of git (2 MB hook): JPEG or WebP.
- Cover: `coverAt(level, { state, bases })` (`tools/engine/cover.ts`); run engine-cover's assertion
  outside jest with `tracks/g8l-85/cover.ts.txt` copied under `tools/engine/` (max and hero states).
- Quick loops without a full bake: `tracks/g8l-83/quick83.ts.txt`, `preview83.ts.txt` + `pv83.sh` (night raster rect
  with `FIRELIGHT`/`NIGHT_GRADE` overrides), `tracks/g8l-88/` profile scripts.

**Kit**: each task's `tracks/g8l-NN/stills.sh <raw dir>` and `pair.py <kit> <raw> <out>`; the last judge kit is
`scratchpad/kit20/` (outside git, 189 JPEGs).

**Bake**: `ENGINE_CACHE=$PWD/.cache/engine TMPDIR=$PWD/.cache/tmp` per worktree (or under `~/.cache/bati-engine/<task>/`),
never the shared `node_modules/.cache`. The cache grows about 90 MB per code change and nothing prunes it.

**Paint pipeline**: OpenAI `gpt-image-2.6-sunburst` through `openai_loop.py` (each task's `oai.py`), crops on a
magenta or grey sheet, two candidates, pasted back under a feathered mask with the alpha kept, keyed plus `defringe`,
night by `scripts/bld/relight.py` (or `mon.py` / `keep68.py night`), hand points moved, spend in each task's
`ledger.jsonl`. Provenance `how` lines in each building's `provenance.json`, `content/village/paint/ground/provenance.json`,
`scripts/provenance.json` (the bake rewrites generated rows only).

**Pitfalls that cost time**

- `/tmp` is a per-user tmpfs quota shared by every agent: EDQUOT (errno -122, "UNKNOWN: unknown error, write") with
  `df` showing space. Put caches under `~/.cache`.
- The rtk hook breaks `git` in worktrees: use `/usr/bin/git`. `pkill -f` and `pgrep -f` match themselves.
- A fresh tree dies with ENOENT in `content-main` on a derived file that does not exist yet (`.recul`, `.nuit`,
  `.lueur`): run `recedeDecorArt()` (or `regradeNightArt()`) once by hand, then bake; write their provenance rows by
  hand. Wants fixing in `content-main`.
- Generated-content merge collisions: leave out commits that hold only `content/village/generated/`, derived assets
  and engine-written provenance; take generated files from either side, remove stale rename/rename names, rebake once;
  merge `scripts/provenance.json` per row. Exceptions not generated: `content/village/generated/types.ts`
  (`RanklessId`), building `provenance.json` files (they come with the art commits).
- Track scripts read other tasks' work folders (`~/.cache/bati-art-loop/iso/g8l-5x/`, `~/.cache/g8l80/work` through
  the `/tmp/g8l80/work` link, `~/.cache/g8l84/work`, `~/.cache/g8l89/work`, `~/.cache/g8l92/work`); `/tmp/g8l-76/work`
  is gone. A repaint later starts from the shipped files, not a rerun.
- Content commits were made with `--no-verify` and tsc by hand; heavy suites OOM under load (rerun alone first).

## 4. Known defects, by layer

**Land**

- Tournament ground repainted at size and irregular flagstones on 10 to 12 (G8L-94, 2026-11-28, commit 094c84680;
  night only partly looked at). Before: tournament ground soft at one pinch (x1.3 resample at 2 px per dp): needs a repaint at size (`TOUR_BOX`,
  `tracks/g8l-92/land92.py`); a thin yellow-green rim on rails and bales.
- Levels 7 to 9 pay too little: 8 and 9 are one town under the hero state (one painting changes, G8L-77); the
  tournament ground is small at the frame's edge.
- Heart props (bench, trough, logs, worn patches) laid on 4 to 12 by G8L-94, but they show at 12 only: at 4 to 11
  the campfire yard and rampart cover that strip. Heart lawn still the largest even green; heart's radial day lift (`HEART`) brightens it below-left of the square.
- Star at 12 only light tips (the campfire's yard covers it); flagstones a regular grid at 11 (repaint needed).
- Keep's earth ring tiled from a small patch; market cart on a smooth inpainted patch; market earth the palest of its
  corner by day; awning colours lose saturation under the day grade.
- Brook: one short dark channel, no gaps under the canopy; no night sheen under the arches at 12.
- Level 1: lower-left of the campfire pool still follows the island's diagonal; the tent's yard pale rim.
- Hamlets small at frame corners; level 3 ghost fields hardly read; heath to farmland at 5 to 6 changes colour at once.

**Buildings**

- Observatory moved to (-6, 4) on 2026-11-28 (owner): the windmill is hidden 5.6 / 5.6 / 5.7 / 9.9 % at 9 to 12
  (was 18 / 18 / 20 / 30); the opening's across inset now shrinks to share what is left at the zoom floor (camera.ts, `mx`), so the dome
  and the watchtower both stand 4.1 dp inside the edges at 7 to 12. The land under its old footprint is plain grass
  (G8L-94 checked, nothing to repaint). The windmill's painted mythic sails still do not turn (G8L-67).
- Keep reads as a rampart tower (G8L-89 point 6): stays put (owner, 2026-11-28). South-west is outside the grid
  (`size` 29, last row 19), and stills of (14, 19) and (16, 19) did not take it off the wall.
- Monument changes identity 10 to 12 (white plinth and sword, red veil, bronze hero): the face and folds of 12 are a
  repaint, not G8L-59's file; still the largest thing on the front edge.
- Top stages: farm, barn and fountain mythic repainted as new buildings on 2026-11-28 (`top85.py`, c0 each, $0.36,
  commit 076a165b2; hand points by eye, smoke and night lights not seen in motion). The windmill's mythic is still
  only degilded.
- Newer paintings smoother and more gilded than the older inked ones (G8L-59, G8L-67); quarry block the palest thing
  of its corner; armory `grand.nuit.webp` disc repainted as a low lantern light (G8L-94, not relit: `relight.py` would bring the
  disc back); stone piers pale by night.
- Breaches noted, not fixed: heroes hall carved beast heads (rough to grand) and atlantes (mythic); tent mythic laurel
  sprays; vocation banners carry the practice emblem (`map/square.json`, `square.ts` `vocation.banner`); the castle
  wall's cat walks the parapet (`life/cat.json`).
- Night: armory, archery, tent and dummy low ranks have no light of their own; beacons (`fanal_1`) cast no pool.

**Light**

- Market at night too bright after G8L-88's fourth lamp and `PAINTED_LAMP` (round 10 judges; G8L-91's fix was
  abandoned). Look at `PAINTED_LAMP`, the `lamps` list.
- Heart yard at levels 5 to 8 flat at night; pale yards at night (a plate lighter than the land, quarry and tent yard,
  reads as a lighter patch with a soft edge, G8L-88).
- Night darker overall away from fires since G8L-83/88; level 12 flagstone ring still the brightest shape round the
  fire; gates' torches keep a floor at the square's rim.
- Edge buildings still in a blue-violet family by night; `isoNuitVignette` untouched; rampart seam the same thickness
  on every side; no night-only darker contact at a building's foot.
- Contact shadow tone `isoOmbrePeinte` reads mauve on warm yard earth (shared token, owner of the shadow pass).

**Marks and UI**

- Coins since 2026-11-28/29 (owner, two judging rounds): the laurel only at 10 of 10; every coin shows the bare rank at
  one size; a short ladder's length is a small arc of light ticks under the coin (filled up to the rank, left to
  right), dropped under 16 screen dp of coin (`PLAQUE.ticks.min`); a ready pin keeps `PIN_APART` (14 dp at the floor)
  off every other pin and medal, a medal it cannot clear steps aside until the claim (`engine-pin-apart`). Foot
  coins are not covered by `PIN_APART`.
- Half a pinch shows each best building twice (cross-fade); iron reads silver by night, grey by day; at 6 the three
  roof coins all say 6; windmill's roof coin sits on its hub over the sails; three identical "1" coins at level 1.
- Pin is graphic, not painted; ring strokes read as thin lines by day.
- Panel: "13 500 / 20 000 reps" reads as two thirds while the bar is a third; caption repeats across ranks 5 to 10;
  summit bar has no ends; portrait small for wide paintings; reps sentence wraps at 390 dp.

**Copy**

- Fixed village sentence: the crest line ("Un ours veille sur Rochebrune.") is the same at every level.
- "Niveau 40" (hero) in the title block against "palier 12" (village) in the drawer: two numbers, no owner named.
- Legendary and mythic show the grand caption (three captions for five paintings). Draft in section 7.

**Camera**

- At 10 and 11 the keep and statue sit on the opening gradient's soft top (lift only 9 to 21 dp; a real fix needs a
  smaller scrim, a lower floor or a smaller town top).
- Walking at 12: bottom strip of forest under the bridge (the 15 % margin); market and fields are not in the hull.

## 5. Securing pass

Rule for every baseline, golden and digest: re-capture after reading what moved, never re-pin blind; `look.json` only
the fields the change moves (several rows were already off it); keep a diff file whose `changedShare` is 0. Run the
full suite through `heavy.sh` on the current LTS, and read `Test Suites:` through `rtk proxy` (rtk hides failed loads).

**A. Overlay and marks (current rule: G8L-93; earlier pins from G8L-53, 57, 61, 64, 70, 74, 81, 87, 90 are all stale)**

- [ ] `engine-scene-overlay`: `markOf` (`of`, laurel on short ladders, gold at 9 of 10), `coinFigure`, `coinLook(gold)`,
  `mark.gold`, `mark.top`, coin counts at every level (one per tappable ranked building, none on keep and monument),
  `clearCoin` near the wall (`paintedAt`, `onWall`, `overlayEntities`' `walls` argument), `plaqueFade` and `walking`
  at 1.04 to 1.12 x opening, `underTitle`, medals from `bestOf` (first three placeable, none under two), `MEDAL.dp` 27,
  `medalPose`, `clearMark`, `bodyTop` (windmill hub, a flag skipped, no mask), `COIN_RIM`/`coinRim` (closed ring
  paths), `MARKER_DP` 36, `markerPose`, `pinShape`, `PIN_CROWD` poses and ring sizes, `ringStrokes`, `ringPose`,
  `liftLook`, `SELECT`, "no growth gives an empty overlay layer", "phase site/reveal keeps the hammers", "overlay
  entities are cyclic", "every glow before every hammer", the two hammers + two glows budget, reduced motion.
- [ ] `village-engine-overlay` render tests: `Plaque` as an `Animated.View` with its own style; `Coin` `gold` and
  `mark` (fraction text), laurel, rim by night only; `Plaque` and `Medal` take `light`; Medal stem and `opening` prop,
  no `MEDAL_ART`, no glyph image; `Overlay` `under` and `camera` props; Marker as an Svg (no PIN_ART/SHIELD_ART); Ring
  paths; columns and glows mount from `Glows`; halo without motes; Focus, Lifted (day art by night, effects host
  animated with the pop), column pool; lifted copy duplicates effect testIDs (`selected/` prefix).
- [ ] Training: `trainingOf(ranks, held)` signature (no volume), `bestOf`, `best` is every ranked building but the
  campfire, `muscleOf` (upgrade to base muscle). `village-marks-rule` and `village-walk-clamp` exist (G8L-90, 93).
- [ ] `engine-cli-png-*`: flag list (`--open-zoom`, `--ready`, `--title`, `--ui app`, `--selected`, `--zoom`,
  `--focus`, `--crest`, `--state hero`, `--stage-map`); tests for `--ready` (pin and glow count), `--selected`,
  columns; `png/ttf.ts` (one glyph's outline); `svgPolys` in `png/app-ui.ts`; `buildingPanel` strings follow `fr.json`.

**B. Camera and frame**

- [ ] `engine-camera`: `clampAxis` `share`; opening frames at 10 to 12
  (`openingLift`); "newest" at 7, 9, 10 to 12 (keep from 7, crowned campfire; `landmarks` gone); opening box heights at
  10 to 12; "the opening box is the level's span" fails at 4 to 8 (sails widen the box); floor and heart pins;
  `OPENING_FLOOR` 0.69, `OPENING_INSET` 12.
- [ ] Wherever the opening zoom is read: `engine-pick-padding` (wizard tower's 48 dp reach list),
  `village-engine-map-frame`, `engine-cli-png-frame`, `-view`, `-scene`, `engine-cli-film`, `engine-agree*`.
- [ ] Schema test's zoom fixture and `engine-content-fresh`'s expected zoom (`openingLift` new).
- [ ] `VillageScene` tests for `village-title-line` (tier name, nothing when unnamed) under `onWalk`; reveal glide in
  `village-engine-map*`.

**C. Ladders and stages (G8L-77b map)**

- [ ] Pinned on the old map (mythic at 10): `engine-scene-buildings` (armory base 10 mythic), `engine-scene-shadows`
  ([10, "mythic"]), `engine-content-index`, `engine-content-app-typed`, `engine-scene-slots` (fountain's
  `teaser_b9_mythic_site` removed; G8L-71 slot test removed), `iso-building-stages` (f(3, 9), f(9, 10), the tables),
  `iso-montee-base` ("8 to 9: legendary both times", base 10), `village-silhouette` (no caller left: delete with
  `components/village/stadeSuivant.ts` and `village.silhouette_a11y`), `engine-scene-rampart` ([3, 10, mythic]),
  `engine-building-rules` (forge mythic at 10), `iso-mouvement`.
- Village repair (PR2): only the gag gates moved: `gag_10` is rank 10 for the ranked buildings and base 10
  (rank 3) for the six upgrades; the ladders above stay as G8L-77b set them (mythic at rank 9, base 9).
  A hero who had the rank-9 gag keeps it through `villageGagKept` (`docs/architecture/data-safety.md`).
- [ ] Tests for `heroRanks` (full history gives back `hero.village.levels`), `drawnRank`, `stageMapOf`; a CLI test for
  `png --state hero` and `--stage-map`; `check --state hero` untested.
- [ ] Legacy, not the engine path: `components/village/iso/motion/*.json` gate mythic at `fromRank: 10` (29 entries);
  `scripts/life/p1_ancres.py` keeps a ten-rank table. Fountain water rigs gate on ranks 5, 7, 9 an upgrade never reaches.

**D. Scene content, counts and snapshots**

- [ ] `engine-agree`, `-wave`, `-lights`, `-parts`: entity counts at 6, 7, 9, 10 to 12 (keep, monument crown, decor
  removed by G8L-82, cart gone, lamps parked), actor ids at 12, light counts, `minstrel@10,10`, `runAgree` 209/295.
- [ ] `engine-scene-parked`: G8L-33's 63 names, G8L-69's six lanterns, G8L-79's six (13,15, 15,11, 7,11, 2,8, 19,15,
  13,18), wave 18's `lanterne_2@11,16`: 4 lamps drawn at 11 and 12; `charrette_cassee_1@15,19` gone.
- [ ] Decor and order snapshots at 10 to 12 (`fanal_1`, pennants, standards, seven rampart decor gone),
  `engine-scene-order` (windmill back piece after `cloture_1`, "a decor that blocks stop"), `engine-scene-properties`,
  art.json decor count, `PROP_SCALE` pins, `roofPoints` schema/count, forest counts at every level (`FOREST_FROM` 13).
- [ ] `engine-scene-world`, `engine-content-art-ground`: tile variants `.t3`, `.t4`, `.t5`, `.t4-8` from 6, `.t7-12`,
  `.v8`, `.v9`, `.v10`, `.v11` (`terrain_11.t3`, `terrain_11.v9`, `terrain_21.v8`, `terrain_22.v8`, ...), `PROPS`
  (three `piece_monument*` gone), the `.recul`/`.nuit` keys, `.lune` keys.
- [ ] `engine-ground-raster`: still expects an interior layer per level and `night: []`; `fg-l01`/`fg-l03` out of the
  spec; add `bakeGroundCached(1, "day")` equals `bakeGroundRaster(1, "day")` under a temp `ENGINE_CACHE`.
- [ ] `engine-skirt-raster`: graded yard reference (`nightLand`, yard lights), add `bakeSkirts([e])` equals
  `bakeSkirt(e, light)`.
- [ ] `engine-content-fresh`: layout zoom block (`landmarks` gone), static order count, ground input digest now holds
  the world tiles' bytes; G8L-04's three scene types.
- [ ] Ritual: `engine-ritual`, `village-engine-ritual` plans at 7, 9 (keep beat), 10, 11, 12 (lanterns, banners and
  beacons beats changed), main piece and caption; three "a level's ritual" tests already red at wave 10 (no starts 5
  to 6). Test for building over decor.
- [ ] `engine-scene-square`: statue a11y door and hit size undefined; `districts` and invariant 5 already red on main.
  `village-scene.test.tsx` "a tap on the statue opens the crest sheet": delete (no door can open it).
- [ ] `iso-donnees-contenu` (four content-pinned cases already red), `engine-provenance` (ledger via `mergeProvenance`).
- [ ] Monument tests to write: visible at least 90 % at 10 to 12 with only its braziers in front, tap 48 dp owned
  alone, nothing on its yard, the campfire's ladder at 10 to 12, a hero-state village at 12 shows the bronze.
- [ ] Keep tests to write: whole at the opening at 7 to 12, tap opens the village panel, cover ceiling 8 % at 11 and
  12, a `from` 7 crown drawn at 7 and gone at 6, a new crown entry needs no code.
- [ ] Rule tests to write: `openingLift` raises the frame and never cuts a trophy; no level-gated decor on a rampart
  cell or `onTop: castle_wall`; `coverAt`'s optional state argument.
- [ ] `engine-cover`: green in max at all twelve (worst forge 17.9 % at 4, armory 12.6 % at 9 to 12, keep 0.0); hero 1
  fails `all.length >= 5` (four trophies). Re-pin hidden shares only after reading them.
- [ ] `village-engine-pick`: the well in the pickable list; three "masks load when the scene is composed" tests.
- [ ] `engine-cli-check-map` level 1 `cornersClosed` pin (1, test pins 2); `engine-cli-check` (`check actor smith`).

**E. Walkers and life (older reds, wave 5 to 8: verify which are still red)**

- [ ] `engine-shipped-walkers` pins `walkersPerWave` 0: re-pin to 2/3/4. `helpers/walkingContent` (3, 6, 8) to align.
- [ ] `engine-schema-trade`: `trade.json` `maxMovers` 8 against rich `walkersPerWave` (now 4). Budget's walker line
  (`engine-scene-budget` "3 walkers pass at standard and fail at lite", `engine-cli-budget`).
- [ ] `engine-behaviour-plan` (depth: champion behind hay, guard behind crates, watcher; herbalist in wave 2; the
  half-cell step under `bridge:water.bridge@2,2`), `-band`, `-feet` (cat_hall), `-replan`, `-life`, `engine-cli-film`,
  `engine-roads-walkers`, `engine-png-wave` (7 pins), `engine-png-lights`, `engine-png-skirt`, `village-engine-stream`.
- [ ] Owner calls on assertions: `engine-roads-traffic` ("more tracks than main", proposed `main < lane + track`);
  `engine-effects-living` "hens at the barn by 6" (red on purpose, the barn needs a free place cell);
  `village-engine-hidden-work` and `village-engine-actors` (180 s life length).
- [ ] Legacy iso suites: `iso-marcheurs` (4), `iso-bord-nord-r5`, `iso-clairiere`.
- [ ] `actor:watcher` is in no wave: remove or repoint his `look.json` row and `check`'s claim; actor rows herbalist,
  minstrel, sage, smith not re-measured.
- [ ] `engine-loop-budget` film at 12 took 10.36 s against 10 under load (green alone).

**F. Light, land and bake constants**

- [ ] Tests on `FIRELIGHT` (`pool` pow/reach/focus, `others` 0.2, `beyond.fade`, `bright`, `sat`, `hue`,
  `surface.grass`, `mid`, `fineDp`, `flatten`, `albedo`, `blurDp`, `detail`, `detailCap`; gone: `edgeDp`, `k`,
  `falloff`, `max`, `floor`, `opacity`, `under`), `layFirelight`'s last argument (`Under`), `lightAt` (t in 0 to 1),
  `Emitter.src`, `EMITS` (window, brazier), `LAMP.p` 0.4, `PAINTED_LAMP`, `paintedLamps`, the four `lamps` and their
  schema (`groundPaint.ts`), `emittersOf`'s level, `POOL_LIGHT` (campfire, monument 0.35, fountain 0.3),
  `CAST_LIGHT`, `underOf`, `worldInput`.
- [ ] `NIGHT_GRADE` (`value`, `shoulder` and `desat`, `shoulder.wild`, `water`, `wildTilt`) and the removed
  `NIGHT_LAND`, `NIGHT_LOOK`, `asSeenByDay`, `PAINT_VEIL`; `scripts/atelier/live/params.ts` names `NIGHT_GRADE`.
- [ ] `ONE_LIGHT` (`cast.night`, `nightLift`, `pop`, `dayKnee`), `NIGHT_LOCAL`, `MOON_RIM`, `SUN_RIM`, `FIRE_SPILL`,
  `fireSpill`'s signature, `SPILLS`, `DAY_PAINTED` (empty), `VEIL_NIGHT`, `FLAMES` (`decor-recede.ts`), `RECEDE` (now
  `DAY_LOOK.scenery`), `recede`'s mean, `regradeNightArt` (source, not `.recul`).
- [ ] `SUN` (`len` 1.25, `soft`, `mix`), `FADE`, `CONTACT`, `HEART`, `castBox` and every skirt's pose and size,
  figure-shadow tests, `shadeRgb`, `UNDER`, `shadeGround`'s `outside`, `Caster.seam`, `WALL_SEAM` (`down` 16, `add`,
  `soft` 4), `WALL_FOOT`, `EDGE_FEATHER`, `LAND_SHARE`/`islandShareWide`, `DAY_LAND` (sat, value, yard, gamma),
  `DAY_LOOK.scenery.wall`, `YARD_LAY`, `YARD_PAVED`.
- [ ] Day look tokens: `ambiances.json`/`rawColors` veil, wash and vignette (`engine-agree-look`, `engine-lighting`,
  `engine-scene-ambiance`, png layer fixtures).
- [ ] Dawn (7:00 to 8:59) and dusk (18:00 to 19:59) are the day light with another wash, `ambiance(..., band)`: dawn
  `isoAubeLavis` (salmon rose haze `#E8A18C`) at 0.12, dusk `isoSoirLavis` (dark burnt amber `#8A4A2A`, it lowers the light first) at 0.20, never above 0.22, against the day's
  `isoJourLavis` at 0.04. Veil, vignette, baked art and lights are the day's; the night has no wash. Both renderers read
  the one view (`engine-ambiance-twilight`, `village-engine-twilight`); `png --light day --band dawn|dusk` draws it.
- [ ] `plate-light.ts` (`lightPlates`, `PLATE` fade/back/feather, `backLine`, `edgeFade`, `bodyOf`, `frontEdgeY`
  exported; its cache: a plate equals the uncached one under a temp `ENGINE_CACHE`), `yardLights` (replaces
  `neighbourLights`; `ownLightsOfSkirt` gone).
- [ ] Any test comparing day and night alpha (IoU 1.0): plate edges now differ (G8L-88).
- [ ] `engine-bake-cache`: only `sourcesDigest` is tested.

**G. Baselines, digests, goldens, profile**

- [x] The `diff` baselines (`docs/architecture/engine/baselines/engine/level-*`): removed from the repo on 2026-12-04
  (79 to 98 % of pixels stale at every level); the folder is gitignored and `diff` runs on baselines rendered locally.
- [ ] Ground-raster, skirt, world, lit, mask, cast-shadow and night digests at every level (land rewritten 1 to 12;
  every lit copy moves when any painting changes: the family pull reads all of them).
- [ ] `__tests__/fixtures/engine/png/hashes.json` for night changes; road fixture hash.
- [ ] `docs/architecture/engine/look.json` map and crop rows; `docs/architecture/engine/profile.json`
  (`profile --update`).
- [ ] Golden files (the journal does not name them: agree goldens if any pin coin or plaque boxes; `golden-hero*` only
  if a hero figure moved, verify).
- [ ] Masks and pick boxes of every repainted building: well, campfire, fountain, monument (tap at 1.1 then 0.7 x not
  measured), barn, farm, tent, windmill, keep, castle wall, high road, armory, archery, heroes hall, quarry.
- [ ] Hand-point pins: heroes hall and forge (G8L-58), well, campfire, fountain, monument (G8L-59, 65), barn light gates,
  tent's two dropped lights, windmill `doorway_mythic_*` renamed `pane_mythic_*`, `hub_mythic` (G8L-67), keep
  `g8l68_*` to `g8l75_*`, `keep_tower` deleted; campfire effect and light lists, `rig.cook`, well and fountain
  `rig.water.left` (eye-checked only).

**H. Budgets and costs**

- [ ] `quality.json` budgets: lower to measure plus margin (G8L-33 left them high); `engine-cli-budget`,
  `engine-scene-budget` (rich wave at 12, effect seats at 12 night).
- [ ] `decodedMb` standard zoom 3 ceiling 310.62 (measure 285.18 at wave 7; phone line 283): re-measure with the
  current land and skirts (`SUN.len` 1.25 grew skirts), verify on a device. `distinctDecodePairs`, `engineViews`
  ratchet 605 (left high on purpose until the end of the stage).
- [ ] `OVERLAY_COSTS` (`src/engine/scene/costs.ts`): coin with one animated style per coin, Svg paths and a Text, laurel
  image at the top, rim Svg by night; medal stem View, Svg, Text; pin Svg of 4 paths; ring 8 paths; column 8 paths;
  lifted effects host animated. The G8L-27 effect `cost` field is read by nothing: wire it or remove field and rule.
- [ ] Render audit and profile host counts; lite mounts 87 animated hosts at 12 night.

**I. Copy and locale suites**

- [ ] Locale tests for `monument`, `village.buildings.keep` (six locales), `village.rank_of`, `village.summit`,
  `village.feeds_done`; `village.rank_next` deleted; `village.silhouette_a11y` unused.
- [ ] `iso-bulle-vue`: labels "Forge, Rank 3 of 10", `iso-bulle-portrait`, cases for `iso-bulle-rang`,
  `-legende`, `-sommet`, `-sommet-barre`, `iso-bulle-note` only with `extra.holds`, the card's bar ends.
- [ ] Unit tests for `bubbleModel` (ends, summit, feeds rule, caption fallback), `rows.ts` `feedsLine` through
  `repFeeds`, `detailExtra` holds (mock `getExerciseById`).

**J. Provenance and assets**

- [ ] `how` lines not written: G8L-92 (`paint/ground/provenance.json` tags on land and night 4 to 12;
  `scripts/provenance.json` `terrain_20*`, `terrain_21*`, `terrain_22.v8`, the keep's yard). Lines that do not name
  their step: lit rampart pieces (foot), monument night (veil), lit night paintings (plate step).
- [ ] Provenance tests for the new `how` lines of G8L-58, 59, 62, 65, 66 (24 hand-written `.t4`/`.t5` entries), 67, 68,
  72, 75, 76 (four variants' `.recul`/`.nuit` written by hand), 80, 82, 84, 85, 89; G8L-71's 24 emblem entries gone.
- [ ] Unreferenced marks: `marks/medal-*.webp` except `medal-solid`, `marks/icon-*.webp`; deleted `pin.webp`,
  `shield.webp`, `plaque-*.webp` still listed in `tracks/g8l-64/provenance.json`; marks' entries live under candidate
  paths in `tracks/g8l-64/` and `tracks/g8l-70/provenance.json` (glyphs game-icons.net CC BY 3.0, credited). Provenance
  for `marks/coin-gold.webp` (derived by `tracks/g8l-81/coin.py`). Android permission and asset suites that walk
  `assets/`.
- [ ] Dead layers: G8L-47 round 3's roads, plots, fields, plaza, rims, `fg-*` files and provenance;
  `paint/ground/night-lNN.webp` (unread since G8L-60). `oldplots.json` reads round 3's `plots-*`/`fields.webp`: freeze
  their alphas before deleting. Update `content/village/map/ground-paint.md`.
- [ ] **Before deleting `g8-look/tracks/`**: about 490 provenance rows (`scripts/provenance.json`, building
  `provenance.json`, `paint/ground/provenance.json`, `paint/yards/provenance.json`) and comments in
  `components/village/engine/kinds/marks.ts`, `scripts/bld/relight.py`, `content/village/map/ground-paint.md` point at
  `g8-look/tracks/...`; `tools/engine/day-look.ts` and `day-land.ts` point at `LIGHT-KNOBS.md`; `tools/engine/heroRanks.ts`
  at `rounds/g8l-77/derive-hero-ranks.ts.txt`. Decide what stays (section 7).

**K. knip, coverage, shortcuts, tooling debt**

- [ ] `npm run deadcode`: new exports `decodeSource`, `sampleAt`, `calmSource`, `underOf`, `frontEdgeY`, `BEST_MAX`;
  `SceneInput.training.muscle` has no reader; `VillageScene`'s statue tap branch unreachable; `stadeSuivant.ts`.
  Track `.ts.txt` and Python/shell scripts need no ignore once `tracks/` goes.
- [ ] Coverage, `tools/engine` held at 100 % functions: `groundKey`, `bakeGroundCached`, `bakeSkirts`, `skirtKey`,
  `casterArt`, `groundCasterArt`, `lookup`, `keep`, `cached`, `isKept`, `bakeJobs`, `inChildren`, `codecInChildren`,
  `lap`, `fileDigest`, `bakeKey`, the `cached` callbacks in `trophy-light.ts`, `decor-recede.ts`, `ground-night.ts`;
  `paintedLamps`, `lightRaster`, `worldTiles`, `worldDay`, `underOf`. Thresholds are a ratchet.
- [ ] `shortcut:` markers: `components/village/training.ts` (`shownBest` in memory); the panel mock's claim button
  (`tools/engine/png/app-ui.ts`). Mock leaves out milestone line, claim button, follows link, deed bar.
- [ ] `content-main` ENOENT on missing derived files (bootstrap by hand today): fix. Cache pruning under
  `$ENGINE_CACHE/bake`. Next speed-up: recede and regrade split per image (byte-safe).
- [ ] png brightens only the selected body, the app's filter the whole host (front parts, gags).

## 6. Never verified

**Emulator smoke run, 2026-11-28** (dev build, API 35 `bati-bench` and API 28 `rec-api28`, hero seeded by the `/dev`
screen at village levels 1 and 12; captures in `~/.cache/bati-engine/emu-smoke/`). No app crash, no red box; pinch,
tap to sheet and night work. Found:

- **Ground tile seams**: hard straight edges where two baked ground tiles differed in tone, worst at night. Fixed the
  same day (ebdafebcd, a581bea51): `featherEdge` and `calm` blurred each tile's alpha alone, clamped at its border, so
  neighbours disagreed by up to 255/255 on their shared strip; tiles are now feathered over a 16 dp margin and cropped
  (largest difference 1). The still tool showed them too: `agree` is geometric and cannot see pixels.
  `engine-ground-raster` now holds every neighbouring pair.
- Below API 29: a selection dims everything else to near black and the gold halo is missing (blend mode, expected).
- A plain coin's numeral sits about 2 px low on API 28; a fraction coin's figures touch the rim after a pinch
  (superseded by the coin ticks decision of the same day).
- Stair-stepped ground edge on the level 12 archery range, a hard edge on the level 1 tent's yard at night.
- First launch over an old dev database: `healthExport.sync` "no such table: user_preferences" toast before the
  migrations finish. Dev-client reload crash (`App react context shouldn't be created before`) is dev tooling.

Nothing below was run; each is a device, full-suite or perf question.

- Full jest suite since wave 7 (only the four copy suites, `village-marks-rule`, `village-walk-clamp` and a few touched
  suites ran); Maestro flows; `scripts/upgrade-check.sh`.
- Performance on the reference phone: decoded memory against the 283 MB line, 87 animated hosts at lite, per-coin
  animated styles while panning (20-odd worklets a frame), cost of ~20 coins and their night rim Svgs, the focus
  `mixBlendMode: "saturation"` offscreen layer, `filter: brightness` on three ready hosts at all times, the lifted
  copy's 4-stage RenderEffect, columns and rings.
- Android rendering: blend mode below API 29 (dim only), drop-shadow filter before Android 12, `Npx` blur against png's
  sigma, Halo ClipPath, `skewY`, expo-image `tintColor`, Svg RadialGradient ids per coin, `includeFontPadding` and
  vertical centring of Noto Sans Bold numerals, sharpness of an 18 dp coin and the "2/3" fraction at 3x.
- Gestures: the town clamp and `TOWN.foot` through a real pinch and fling (does the ramp glide, no jitter at the
  opening zoom), `Band.walk` against the app's real folded title height, the folded title toggling through a pinch
  (`scheduleOnRN`, no hysteresis: flicker at the threshold), the coin fade under the real title, the selection pop and
  bob, the reveal glide (350 ms), a pop cut short by a second tap, the lifted effects' pop, first-tap decode of the day
  art at night.
- `shownBest` after a session's claim (does a tie hold), the after-session party lifting the walker cap, the level-up
  ritual on device, `getExerciseById` five lookups on panel open, reps sentence wrap at 130 % text, gold summit line on
  parchment by night.
- The keep's and monument's tap boxes at their current scales; the monument tap owned alone.

## 7. Open decisions for the owner

- **Paint credit**: the owner added $20 on 2026-11-28 (the account answers again; the ledger's ceiling stays at
  20 until `BUDGET_OPENAI_V1` is written in VALIDATIONS.md). Before that: OpenAI was out of credit (HTTP 429 `credit_balance_exhausted` since G8L-84/85; `openai_loop.py`
  books a refused call at its full reservation, nothing billed). FLUX V1 ledger (`~/.cache/bati-art-loop/iso/budget.json`)
  is at about 120 of 160 USD (110.12 on 2026-11-24; the 160 line in `docs/designs/village-iso-v1/VALIDATIONS.md` is
  the owner's to write). Blocked on paint: top stages (farm, barn, fountain; `tracks/g8l-85/top85.py`), heart props
  (`land84.py spot ... heart`), tournament ground at size, irregular flagstones, armory night disc.
- ~~Two one-cell moves~~: settled 2026-11-28, the observatory to (-6, 4), the keep stays (section 4, Buildings).
- ~~Marks colour rule~~: settled 2026-11-28, the laurel only at 10 of 10; a completed short ladder is plain gold
  (`markOf`, `village-marks-rule`).
- **French copy draft** (`scratchpad/copy-draft-village-fr.md`, not in the repo): a line per village level replacing
  the fixed crest sentence (animal variants optional), legendary and mythic captions for every five-painting building
  (and three deeds' mythic), the summit line (five options, 1 recommended: "Chaque pierre ici est une de tes séances."),
  and "Niveau" against "palier" (three options, 2 recommended: "Capitale éternelle · Palier 12 · Divin", drawer "Ton
  village"). Also: allow a reps-left count or keep the total.
- **Vocation banners and ornaments**: the vocation banner's practice emblem, the hall's beast heads and atlantes, the
  tent's laurel sprays, the wall's cat on the parapet, the windmill's static mythic sails.
- **What survives the folder cleanup**: `LIGHT-KNOBS.md`, `growth-map.md` (`BUILD-PLAN.md`, `RED-BEFORE.md`, the rounds, notes and
  questions were archived on 2026-12-04, outside the repository), and the track scripts the provenance rows cite (at least the land chain `land92.py`/`world92.py` and
  their inputs, `top85.py`, `land84.py`, `cover.ts.txt`, `measure92.py`, `stills.sh`/`pair.py`).
- Smaller calls left open: the opening's top scrim or zoom floor at 10 and 11, the contact-shadow tone
  (`isoOmbrePeinte`), the life length behind two red suites, the road-hierarchy assertion, the herbalist's grass
  crossing, a hint that there is more village off screen.
