# Engine progress
chunk: C3 (M2b)           state: running
start: 7cbd51a5f726de9f6a6b0013b6a23717193548f1   last green: 03b54a491   turn: 12/40 (total 137/150)
node: v26.13.0            gstack: /home/guiforge/.claude/skills/gstack

Preflight at 7cbd51a5f: branch feat/village-engine, tree clean, node_modules present, hooks at
`git rev-parse --git-path hooks/*` (worktree), SPEC.md present. Fleet run (SPEC.md, Fleet). C2's PROGRESS.md moved to
`progress/C2.md` as it stood (done). C2's closing checks are this chunk's baseline: same tree, only docs changed since.

## Baseline (untouched tree, 7cbd51a5f)
| gate | result |
| --- | --- |
| npx biome ci --error-on-warnings . | exit 0 (2659 files, 33 infos) |
| npx tsc --noEmit --project tsconfig.json | exit 0 |
| npm test -- --coverage | exit 0: 599 suites passed, 1 skipped; 7915 tests passed, 1 skipped; no threshold message; log first line 7cbd51a5f (`node_modules/.cache/fleet-test.log`), node v26.13.0 |
| npm run deadcode | exit 0 |

## Exit items
Appendix C3 does not exist yet: the lead writes `docs/architecture/engine/appendices/C3.md`, an auditor checks it against the
M2 row and the Chunks table, then the items land here.

| id | done | item | proof command | last result | by |
| --- | --- | --- | --- | --- | --- |
| C3-00 | [x] | preflight and baseline gates recorded | this section | four gates exit 0 at 7cbd51a5f | agent |
| C3-H1 | [x] | O1 to O6 answered | Guillaume's line | "OK reco" (6 Nov 2026), on the lead's recommendation table; written as appendices/C3.md § Answers | Guillaume |
| C3-01 | [x] | appendix audited and committed | the audit's verdict | round 3 (narrow) fail, 4 MUST folded in; accepted without a fourth round (Guillaume, 6 Nov: "No fourth audit round on the appendix: fold the fixes in and accept it as it stands") | agent |
| C3a-lic | [x] | licences module: schema, `licences.json`, `providerOf`, in step with LICENSE | `npx jest engine-schema-licences engine-licences engine-content-fresh engine-cli` | 39 engine suites, 337 tests pass; `validate --json` ok (now walks all of `content/village/`, `generated/` skipped); tsc, biome, deadcode exit 0; audit (Opus) PASS, 1 MUST (freshness of licences.json) fixed, SHOULDs fixed | agent |
| C3a-forge | [x] | hand and building, the forge: schemas, `building.json`, `hand.json`, `checkBuilding` (id, stage, canvas, mask, hand, plot, caption, provenance), rule B as cited literals (`tools/engine/stages.ts`), caption ratchet | `npx jest engine-` | 45 suites, 440 tests pass; `validate --json` ok (runs `checkBuilding` per folder); tsc, biome, deadcode exit 0; tools/engine 96.2 lines / 88.7 branches / 100 functions. Audit round 1 fail (4 MUST, fixed), round 2 fail (1 MUST: the exception test too weak; fixed). Round 3 (narrow, Guillaume's "follow your reco", 7 Nov) fail: the fix is right (checks 1, 2, 4, 5 pass), 1 MUST: the negative test used `light0`, inside every forge stage's mask, so it held nothing; fixed with P = 200,656 (on mythic, off rough), and the lead's own mutation run (stale check reverted to any stage) turns 2 tests red, restored 32/32 green. Accepted by Guillaume (7 Nov: "Accepted"). Full run at 43e84d1a1: `npm test -- --coverage` exit 0, 607 suites passed, 1 skipped; 8039 tests passed, 1 skipped; no threshold message | agent |
| C3a-b15 | [x] | 15 buildings with no legacy effect (archery_range, armory, barn, campfire, castle_wall, champion_arena, farm, heroes_hall, high_road, quarry, tent, training_dummy, watchtower, well, windmill): `building.json`, `hand.json` (windmill `hub_<stage>`), explicit `EFFECT_USE` and `SOUND_LOOPS` tables (null = none, windmill loop `moulin`), castle_wall scale 1, `district` null for the two codes absent from `METIER`; equivalence test per code (`engine-equiv-content-buildings`, renamed from the forge's), captions per code | `npx jest engine-` | 45 suites, 799 tests pass; `validate --json` ok on 16 folders, the mask exceptions take effect and excuse nothing else (per-code test); tsc, deadcode exit 0, biome clean on the engine files; tools/engine 97.3 lines / 89.1 branches / 100 functions. Audit round 1 fail (1 MUST: windmill hubs dropped; fixed, 4 SHOULD fixed), round 2 PASS (3 SHOULD fixed; the `NO_DISTRICT` throw is unreachable from tests, a `ponytail:` note). Full run at d1c92f0c0: `npm test -- --coverage` exit 0, 607 suites passed, 1 skipped; 8398 tests passed, 1 skipped; no threshold message | agent |
| C3a-fx | [x] | the 5 effect buildings (wizard_tower, druid_grove, dragon_lair, observatory, fountain): `building.json`, `hand.json`, effects per stage (`effect_<stage>` points, `from`/`until` stage gates, `until` added to the schema), by Guillaume's (c) of 7 Nov: forge sparks on `hand:light0`; `porte` mapped from the Blender canvas onto the painting (ground anchors aligned, scaled by width); `bassin` legacy `centreBassin` on the painted sprite; `faite` and any off-mask or missing point the roof top (centre of the middle cell of the top row's widest opaque run); `effectPoints()` lists each point's source | `npx jest engine-` | 45 suites, 880 tests pass; `validate --json` ok on 21 folders, no new mask exception (observatory's now covered per code); biome ci, tsc, deadcode exit 0; tools/engine 97.31 lines / 88.53 branches / 100 functions. Audit (Opus) PASS: an independent Python probe reproduced all 24 points; 4 SHOULD fixed (roof top from leftmost cell to the widest run's middle, legacy `sommet`'s x; the header row; points computed once per code; fixed figures on fragmented rows) plus Biome's cognitive-complexity warning on `convertBuilding` (split, no suppression) | agent |
| C3a-cov | [x] | coverage keys | `package.json` `./tools/engine/` | lines 96 to 97 (actual 97.31); branches 88 (actual 88.53) and functions 100 kept | agent |
| C3-02 (C3a) | [x] | schemas with fixtures: licences, building, hand | `npx jest engine-schema-` | green in the full run at 03b54a491 | agent |
| C3-03 (C3a) | [x] | every C3a content file valid | `npm run -s engine -- validate --json` | `{"ok":true,"errors":[]}`, 21 building folders, exit 0 | agent |
| C3-04 (C3a) | [x] | content equals the legacy | `npx jest engine-equiv-content-` | green in the full run at 03b54a491 (per-code buildings suite) | agent |
| C3-09 (C3a) | [x] | no `test.failing` left | `rg -l "(test\|it)\.failing" __tests__ -g "*engine-*" \| wc -l` | 0 | agent |
| C3-10 (C3a) | [x] | repo gates | the four CI commands | at 03b54a491: `npm test -- --coverage --coverageReporters=text-summary` exit=0 (log first line 03b54a4911563c6a068cdd4a84da841d014f7a19, 607 suites passed, 1 skipped; 8479 tests passed, 1 skipped; no threshold message; statements 89.86, branches 84.14, functions 84.2, lines 91.27); `npx biome ci --error-on-warnings .` exit 0 (2750 files, 33 infos, the baseline; it exits 1 only when its stdout goes to `/dev/null`, a quirk, not a finding); `npx tsc --noEmit` exit 0; `npm run deadcode` exit 0; scope fence since 7cbd51a5f prints 0 | agent |

## Next step
C3a is closed (all 21 buildings, licences, hand; the rows above). Next: C3b (effects and families, actors, styles and trade, placements, life), C3c, C4, C5.
The WIP patch `progress/patches/c3a-effects-wip.patch.gz` is applied and superseded by the C3a-fx commit; kept as a record.

## Effect points to check visually (Guillaume, 7 Nov)
Passing `validate` only proves a point is on the silhouette. Every point below comes from the mapping or a computed rule,
not from a hand pick; Guillaume checks each on its painting and moves a wrong one into `hand.json` in the next run. Painting
px (896x1152 canvas, origin top left). Source: `mapped` (Blender `porte` mapped onto the painting), `roof top` (the rule
above; legacy `faite` or a fallback), `basin` (legacy `centreBassin`). The forge (338,808 on every stage) is `hand:light0`,
Guillaume's own pick, not listed.

| building | stage | x,y | source |
| --- | --- | --- | --- |
| dragon_lair | rough | 390.88,892.38 | mapped |
| dragon_lair | solid | 378.11,896.76 | mapped |
| dragon_lair | grand | 363.33,910.15 | mapped |
| dragon_lair | mythic | 572,84 | roof top (fallback: no legacy `porte`) |
| wizard_tower | rough | 452,684 | roof top |
| wizard_tower | solid | 420,540 | roof top |
| wizard_tower | grand | 412,364 | roof top |
| wizard_tower | legendary | 412,236 | roof top |
| wizard_tower | mythic | 412,28 | roof top |
| druid_grove | rough | 508,692 | roof top |
| druid_grove | solid | 532,540 | roof top |
| druid_grove | grand | 492,364 | roof top |
| druid_grove | legendary | 540,188 | roof top |
| druid_grove | mythic | 500,12 | roof top |
| observatory | rough | 524,700 | roof top |
| observatory | solid | 556,556 | roof top |
| observatory | grand | 476,388 | roof top |
| observatory | legendary | 700,220 | roof top |
| observatory | mythic | 636,44 | roof top |
| fountain | rough to mythic | 448,794.13 | basin (one point, all five stages) |

Known legacy bug, not a regression: `boiteEffet` (`components/village/iso/effets.ts:234-255`) applies `isoAccroches.json`
points, measured on the Blender renders (896x1344; dragon_lair 1280x1600), to the paintings (896x1152) unchanged. So the
current app, in a build that draws the paintings, likely shows some effects at the wrong place: the dragon lair's embers
below its door (y 1279 to 1299, under the canvas), the forge's sparks off its painted hearth (Blender foyer 635,1015 vs the
painted fire light 338,808). The engine content does not carry that bug over.

## Questions for Guillaume
- [x] Effect points: settled by Guillaume (7 Nov): (c), forge on `hand:light0`, the others mapped, roof-top fallback; the
  points to check are listed above.
- [ ] Mapping decisions not in SPEC (forge equiv test header holds the table): `mesure` to `measure {top, contact}`,
  `placeholder` dropped (the converter throws on `true`), `seasonDecor.roofMask` null, `sounds` from `VOLUME_BATIMENT`, `stages`
  keys in ladder order (exempt from the sorted-keys rule), image paths `assets/images/village/iso/peints/<id>/<visual>.<light>.webp`.
  (not blocking)
- [ ] Windmill `sails`: SPEC leaves its shape open, so `sails` stays `[]`; the hubs are in `hand.json` as `hub_<stage>`,
  and the painting's `ailes` (`peints.ts:62`: sprite sheets, `pivotGrille`, `echelle`) are not converted. Name the shape in SPEC
  (e.g. per stage, `at: "hand:hub_<stage>"`), or keep `[]` until C4? (not blocking)
- [ ] Campfire smoke: no `EFFETS` entry, so `effects: []`, but `feux.ts:131-136` draws smoke above its `foyer`
  (`isoAccroches.json`), outside `EFFETS`. Same family as the sparks question: carry it as an effect? (not blocking)
- [ ] `district: null` for campfire and high_road (no `METIER` entry, `quartiers.ts:55`); the schema allows null, the converter
  only for its `NO_DISTRICT` list. (decision, not blocking)
- [ ] The plot rule treats every decor prop as blocking whatever its level. (not blocking)
- [ ] C3-H2: check the `licences.json` providers and licence texts once it lands (Black Forest Labs; OpenAI, gpt-image-2.5,
  OpenAI Images API). The `LICENSE` OpenAI paragraph says OpenAI's terms assign the output to the account holder: please confirm
  that wording. (not blocking)
- [ ] Five points outside their first stage's mask, a named shrink-only exception list (accepted 6 Nov; Guillaume moves them
  in `constants/`): the magic anchors of archery_range 350,345, heroes_hall 476,207, observatory 470,150, tent 462,280, and
  campfire's smoke 460,830 on rough. (not blocking)
- [ ] Shadow-spacing rule deferred to C5 (composed shadows, C2 Default 3). (not blocking)

## OpenAI pieces (Guillaume, 6 Nov: "declare OpenAI")
Found bundled at a641fd078: the 16 stump, chip and mat pieces of 8fe26db38, `require()`d by `piecesImages.ts:59-95` through
`Alentours.tsx`; store images predate them (54b9509ce, 28 Oct). Done in this commit: `LICENSE` names OpenAI for them, and
`scripts/provenance.json` holds 16 entries under their `assets/` paths. The 8 day versions are conclusive, not "to confirm":
`scripts/growth/poser.py:203-228` (`copy_images`) writes `piece_<id>.webp` from `scratch/final/<id>.jour.webp`, whose entry is
derived from `raw/souches_1.png` or `raw/mat_3.png`, both gpt-image-2.5-sunburst through the OpenAI Images API
(`finals_cut.py:156-164` records `"source": "openai"`). Follow-up for the next run: widen the licence rule to every image the app
ships. `licenses.test.ts` and `license-lib.test.ts` pass after the change (36 tests).

## Log
7cbd51a5f C2 done (progress/C2.md)
6d8896eb9 C2 closed to progress/C2.md; C3 opened with its baseline at 7cbd51a5f
4a51e3865 appendices/C3.md drafted; audit round 1 fail; six open questions; blocked
a641fd078 O1 to O6 answered; appendix rewritten, split into C3a/C3b/C3c; audit round 2 fail, fixes folded in; blocked
a27dd3f0e round 3 (narrow) fail, 4 MUST; OpenAI pieces found bundled; blocked
03f8be900 appendix accepted; OpenAI declared in LICENSE, 16 provenance entries; C3a starts
3d3ef84f6 C3a licences module done
43e84d1a1 C3a forge building and hand; audit round 2 fail, fixed; blocked
f39764d2f full run green at 43e84d1a1 recorded
66fc6a06c forge round 3 fail, the negative test's fixture fixed; blocked
d1c92f0c0 forge accepted; 15 buildings with no legacy effect converted; blocked on the sparks question
1c8f296a2 full run green at d1c92f0c0 recorded
136ee0eb2 effect points: "OK reco" built, legacy points off the paintings; WIP saved as a patch; blocked
6b1d5eef2 WIP patch kept under progress/patches (gzipped)
03b54a491 the 5 effect buildings (option c); coverage key lines 97; C3a content complete
(this commit) C3a closed: full run green at 03b54a491, closing checks recorded
- 2026-11-07T19:16:38.530Z run started at e312ee969, full suite red
- 2026-11-07T20:37:03.364Z G0-01 done at 3fc849a48: Green gates on the untouched branch (Appendix C0)
- 2026-11-07T20:48:34.133Z HALT: the full suite is red and was never green in this run: fix it (see the last gate log), then rerun
- 2026-11-07T20:48:34.156Z run ended: stopped: the full suite is red and was never green in this run: fix it (see the last gate log), then rerun
- 2026-11-07T21:03:09.662Z run started at 8641d26f7, full suite green
- 2026-11-07T21:13:50.796Z G1-01 done at 3d9b23fc2: src/engine/CLAUDE.md brought to spec v2.0 (no ENGINE_V2, no flag matrix of M8a, png in rule 3) and docs/architecture/engine/baselines/README.md: one line per baseline image, the atelier check's exit code and GATE lines as printed
- 2026-11-07T21:13:52.692Z G1-02 waiting for Guillaume
- 2026-11-07T21:25:09.204Z G1-04 done at cd51cd98a: scripts/iso/perf.sh and perf-summary.sh measure what the spec's baseline needs (never run by the agent, no device here): `phase cold-open` x5 with `am start -W` and gfxinfo over the first 120 frames; `phase life`, 60 s untouched with UI, render and JS thread CPU from /proc/<pid>/task; `phase rest`, started only after the life ends, with the `uiautomator dump` time; `phase pan-0.6`, `phase pan-framing`, `phase pan-max`; `phase meminfo-12` (dumpsys meminfo at village level 12); the refresh rate per phase (dumpsys display), thermal (dumpsys thermalservice) and battery (dumpsys battery) before and after; output under docs/architecture/engine/perf/M1-<yyyymmdd>/ instead of docs/designs/village-iso-v1/evidence/; the header says how map-ready is read on today's map (the first frame after the village tab's mount in logcat), or writes that it is not measurable there and why; perf-summary.sh tabulates every new phase into summary.md
- 2026-11-07T21:25:10.848Z G1-03 waiting for Guillaume
- 2026-11-07T22:06:58.038Z G2-01 done at 3b46b8948: Projection: diamondPath and tiles(ratio) (ground tiles of at most 1024 px), seeded round-trip property tests over rng.ts; the legacy equivalence test retired
- 2026-11-07T22:07:00.389Z G1-02 validated by Guillaume
- 2026-11-07T22:11:13.608Z G2-02 done at 9832cae5f: Depth: filterThenInsert(order, shown, inserts) and the tie-break (farCorner, kindOrder, configId, gx, gy); property tests that the order is valid for every behind pair of seeded footprint sets, negatives included; legacy equivalence tests retired
- 2026-11-07T22:39:41.980Z G2-04 done at 40db192fe: Grid, rng and time: seeded determinism and grid round-trip property tests (negative origin, dense typed array, no ordering on Math.sin); legacy equivalence tests retired
- 2026-11-07T23:26:27.001Z full suite red: G2-04 sent back, branch rewound to 32f74f7d2
- 2026-11-07T23:28:48.819Z G2-03 done at 4812236ef: Navigation: A* shortest-path property tests against a brute-force Dijkstra on seeded cost grids (road 1, grass 3, closed cells), occupancy none/stop/cross properties; legacy equivalence tests retired
- 2026-11-08T00:09:23.395Z G2-04 done at c5f324dc0: Grid, rng and time: seeded determinism and grid round-trip property tests (negative origin, dense typed array, no ordering on Math.sin); legacy equivalence tests retired
- 2026-11-08T00:18:59.144Z full suite green at a78765721
- 2026-11-08T00:18:59.156Z run ended: stopped: STOP file
- 2026-11-08T00:27:59.787Z run started at c22a8adb1, full suite green
- 2026-11-08T00:39:39.831Z G3-01 done at 77af855f5: Content is the source: tools/engine/convert.ts and convert-main.ts deleted with their tests and the content-equals-legacy tests; content-fresh, licences and building-rules read the committed files (same test count); places-check takes footprints from building.json, not isoSpec.json
- 2026-11-08T01:14:42.423Z G3-02 done at d57f92679: Effects content: schemas and files for the effect presets and families.json (12 families, 9 seats, the rotation) written from motion/*.json, EFFETS, planche.ts and familles.ts; the effect kind registry with one numeric node cost per kind; validate checks every building's effects[].use and lights against the presets; validate reads the kind of a file under content/village/effects/ from its folder (as G3-03 does for actors/), so the whole-repo validate reads every effects file, and __tests__/fixtures/engine/content/effects.bad-unknown-kind.json is a planted invalid file that makes validate exit 1
- 2026-11-08T01:35:44.582Z G3-03 done at 936f78f38: Trades content: actor, styles and trade schemas; content/village/actors/<id>.json for the 7 trades (home, places, styles, sheets, gesture, practice, lines, reserved looks by village level; the smith's home is the forge, Answers O5 of appendices/C3.md; the farmer's home is the farm, decided in SPEC.md Also carried), actors/styles.json and behaviours/trade.json; validate reads the kind of a file from its folder under actors/
- 2026-11-08T01:47:07.047Z G3-07 done at 920cb5355: One provenance.json per building folder, merged into scripts/provenance.json by `npm run content` (other entries kept as they are); the licence rule reads the folder files
- 2026-11-08T01:48:27.986Z G3-04 done at 8b68dccf0: Inhabitants content: placements schema and content/village/placements/inhabitants.json (count by village level 3 to 12, roles, trade of the nearest building, ground places, practice-to-trade, line moments, the 30 % cover rule, rest poses, the small stories); validate reads the kind of a file under content/village/placements/ from its folder (as G3-03 does for actors/), so the whole-repo validate reads every placements file, and __tests__/fixtures/engine/content/placements.bad-cover.json is a planted invalid file that makes validate exit 1
- 2026-11-08T02:20:22.266Z full suite red: G3-04 sent back, branch rewound to e40c93bf6
- 2026-11-08T02:20:24.806Z run ended: stopped: STOP file
- 2026-11-08T02:28:51.207Z run started at 49e31d939, full suite green
- 2026-11-08T02:42:41.462Z G3-04 done at 283a2d9a4: Inhabitants content: placements schema and content/village/placements/inhabitants.json (count by village level 3 to 12, roles, trade of the nearest building, ground places, practice-to-trade, line moments, the 30 % cover rule, rest poses, the small stories); validate reads the kind of a file under content/village/placements/ from its folder (as G3-03 does for actors/), so the whole-repo validate reads every placements file, and __tests__/fixtures/engine/content/placements.bad-cover.json is a planted invalid file that makes validate exit 1
- 2026-11-08T02:58:39.583Z G3-05 done at 35d975fab: Animal life content: life schema and content/village/life/<animal>.json for the hen (2 a wave at most, rare act), mice, the wall cat, roof birds by day, fireflies by night and the dragon at mythic: pose tables with weight, duration, next poses, rare act and one walk loop; validate reads the kind of a file under content/village/life/ from its folder (as G3-03 does for actors/), so the whole-repo validate reads every life file, and __tests__/fixtures/engine/content/life.bad-rare-act.json is a planted invalid file that makes validate exit 1
- 2026-11-08T03:00:46.061Z G3-08 stopped on a question for Guillaume
- 2026-11-08T03:34:06.631Z G3-09 attempt 1 failed
- 2026-11-08T03:34:10.079Z G3-08 answered by Guillaume, back in the queue
- 2026-11-08T03:46:32.861Z G3-08 stopped on a question for Guillaume
- 2026-11-08T04:19:18.176Z G3-09 attempt 2 failed
- 2026-11-08T04:19:22.151Z G3-08 answered by Guillaume, back in the queue
- 2026-11-08T04:28:52.432Z G3-08 done at d209a7499: Paintings and silhouette masks move next to building.json: assets/images/village/iso/peints/<id>/ to content/village/buildings/<id>/, masks out of components/village/iso/peints/<id>.ts into files of the folder; peints/<id>.ts require them from there, building-check reads them there, provenance keys and the scripts that name the old path follow; LICENSE extends its CC BY-SA artwork note to the images under content/village/ (decided in SPEC.md Hard rules, Licences)
- 2026-11-08T05:02:40.012Z G3-09 done at 3d6d8ae5a: index.node.ts carries every content kind (exports map, buildings, effects, families, actors, styles, trade, inhabitants, life): image keys and sizes only, each building's rank-to-stage ladder under rule B; plus content/village/generated/cast.ts, the actor ids as an `as const` tuple and each actor's home, no require(), for app code (imported by engine-content-index.test.ts until G3-06 wires it); sorted keys, LF, no timestamp, no absolute path; the freshness test covers both
- 2026-11-08T05:09:44.279Z G3-06 done at b79d1f04f: One villager registry: constants/villagers.ts takes VILLAGER_IDS from content/village/generated/cast.ts (a typed `as const` import, so VillagerId stays a literal union; no require(), no raw JSON import), its building table and docs/gameplay/villagers.md say the smith lives at the forge and the farmer at the farm (barn becomes farm in the chorus table and the doc); __tests__/villagers.test.ts reads content/village/actors/*.json with fs and asserts VILLAGER_IDS equals the actor ids and each villager's building in both tables equals its actor's home
- 2026-11-08T05:17:28.535Z full suite green at 95d99193b
- 2026-11-08T05:31:26.109Z G3-10 done at 27473d7e1: index.app.ts (judged, production stages only, every painted require() as a literal, each image with { w, h, anchor }) and index.dev.ts (every painted stage plus the blockout mock-ups of stages without art); the freshness test covers all three; a test fails if index.app.ts reaches blockout/; both are knip entries
- 2026-11-08T06:11:18.929Z G3-11 done at 5128d5fbb: Ground-side map visuals named in content and carried by the three indexes: decor props, forest edge and forest masses, camp props, fields with their hedge rows, world land; new exports decor, forest, camp, fields, world in index.node.ts, each entry with its image keys and sizes, checked by __tests__/engine-content-art-ground.test.ts; the unpainted decor pieces (today's assets/images/village/iso/blockout/pieces/decor_*) are marked production: false and reach index.dev.ts only, the first blockout items of the indexes
- 2026-11-08T07:07:28.222Z G3-24 done at 69e51e51f: Square-side map visuals named in content and carried by the three indexes: rampart stretches by stage with castle_wall as owner, water pieces (stream ribbon, reflections, bridges, waterfall), statue materials by crest stage and plinth, vocation grounds, objects and banners, earned-object slots in places.json; new exports rampart, water, statue, vocation, earnedSlots in index.node.ts, checked by __tests__/engine-content-art-square.test.ts
- 2026-11-08T07:12:02.686Z review added validate runs the art, square and earned-slot cross-file rules that only the generator runs today: one check module returning ContentError[], called by validateFile and by the generator (which throws on the first error); trophy and monument slots refused on wall and place cells; SPEC Map table lists art.json and square.json; Generator: one layer-to-require helper in generate-app.ts instead of one copy per art family, content read and sized once per `npm run content`, and each generated text built once per test file
- 2026-11-08T07:36:07.432Z G3-25 done at 38342123e: Sheets named in content and carried by the three indexes: walk and pose sheets of the 7 actors, the animals' pose sheets, the effect sheets (frame count, frame size, fps, anchor); new exports actorSheets, animalSheets, effectSheets in index.node.ts with one entry per actor file, life file and sheet effect, checked by __tests__/engine-content-art-sheets.test.ts
- 2026-11-08T07:46:07.477Z R-02 stopped on a question for Guillaume
- 2026-11-08T08:06:39.909Z G3-12 attempt 1 failed
- 2026-11-08T08:06:46.464Z R-02 answered by Guillaume, back in the queue
- 2026-11-08T08:11:55.037Z R-02 done at 37ae2d8c3: Generator: one layer-to-require helper in generate-app.ts instead of one copy per art family, content read and sized once per `npm run content`, and each generated text built once per test file
- 2026-11-08T08:19:09.333Z full suite green at 4ac899027
- 2026-11-08T08:31:06.320Z G3-12 done at c0bd9eb3c: CLI `assets`: missing or orphan images, anchors outside the canvas, sheet frame counts against config, stages without art, provenance entries for every image the app ships; `assets --production` lists every entity reachable from index.app.ts without judged art; content fixed until `assets` is clean
- 2026-11-08T08:37:09.680Z full suite green at 7a47a3aae
- 2026-11-08T08:37:09.689Z run ended: stopped: STOP file
- 2026-11-08T08:45:33.716Z run started at 2e1129e60, full suite green
- 2026-11-08T08:53:52.692Z G3-13 done at 75b514958: No content id in engine code: __tests__/engine-content-literals.test.ts parses every .ts/.tsx under src/engine/** and components/village/engine/** (missing folders scan as empty) with @babel/parser and fails on a string or template literal that is a bare building code (the folder names of content/village/buildings), a bare actor id (the id of each content/village/actors/<id>.json, styles.json excluded), or a `building:`, `actor:` or `place:` prefix followed by a content id; place keys (the keys of places.json and of its cells, such as statue, fire, square, gate, terrain) count only in their `place:` form, so the entity kind `statue` and the light kind `fire` stay legal; the id sets are read from content at test time, and the test proves itself on planted files under __tests__/fixtures/engine/literals/, named *.ts.txt so tsc, biome and knip never see them (one of each forbidden form flagged, `statue` and `fire` as kind names not flagged)
- 2026-11-08T09:19:01.147Z G3-15 done at 24115f7fc: CLI `new building <id>`, `new actor <id>`, `new animal <id>`: the folder, hand.json, provenance.json, the fr locale keys and stubs in the five other languages that fail validate until written (tested against a temp root)
- 2026-11-08T09:43:28.218Z G3-23 done at 704984dfb: The ambiance sections of constants/isoSpec.json (ambiances, biomes, vieParAmbiance) are read from content/village/map/ambiances.json by components/village/iso/isoSpec.ts, then removed from isoSpec.json
- 2026-11-08T09:48:23.715Z G4-01 done at b56c0fe8b: Scene types and kind registry: VillageState, SceneInput, Entity, SlotPart, Scene, LayerId; the id grammar <kind>:<configId>[@gx,gy][/part]; src/engine/scene/kinds.ts (layer, rankRule, blocks, kindOrder, a11yDoor, minHitDp 48, trophy and monument reserved) and costs.ts (host views, animated hosts, Fabric-commit props, Svg sizes, images per entity, slot-part and effect kind)
- 2026-11-08T09:57:17.468Z G3-14 stopped on a question for Guillaume
- 2026-11-08T10:07:36.060Z G4-02 done at 2e3a85e15: Island per village level: a cell shows from its level, a standing building reveals its plot plus 2 cells and its path to the campfire; the island only grows and never has a hole (seeded property test over levels and standing sets)
- 2026-11-08T10:19:54.974Z full suite green at bfe0c28ea
- 2026-11-08T10:19:54.976Z G3-14 answered by Guillaume, back in the queue
- 2026-11-08T10:46:27.403Z G3-16 done at 5557c7d53: isoSpec.json `batiments` keeps only what no content file holds (the Blender note `repere`): `emprise`, `tier` and `stades` are read from building.json, db/schema.ts and the ladder by the legacy code and the Python scripts
- 2026-11-08T10:53:10.050Z G3-14 done at 50746ef32: The old-to-new id table for the port only (content/village/legacy-ids.json, with its schema): every legacy key (<code>, piece:x,y, pan:<index>, h<index>, ...) to one id of the grammar, one to one, every new id naming existing content
- 2026-11-08T11:20:29.442Z G3-17 done at e766e92b9: constants/isoLisiere.json deleted: lisiere.ts and lisiereChoix.ts read the forest edge from content/village/map/decor.json, iso-lisiere follows
- 2026-11-08T11:22:05.101Z review added One island rule: tools/engine/places-check.ts islandAt delegates to src/engine/scene/island.ts, its own reveal and flood fill deleted, and the island test drops the mirror oracle for asserted cells
- 2026-11-08T11:42:39.810Z G4-03 done at 6a88ba6d4: World and ground layers: the land around the island, ground kinds, organic ground, variants, pebbles and rim as static path strings seeded by hash, cut in tiles of at most 1024 px, precomputed per village level into lazy generated modules
- 2026-11-08T12:08:23.233Z G4-04 done at fd3b8eafe: composeScene(input, content) with buildings: drawn stage visual from the rank ladder, pose from plot, anchor and scale through artToMap, footprint, ids; every painted stage draws its own painting, a building on its last stage never draws an earlier one (test per building), the dev-index-only fallback to the highest painted stage below; the fixtures under __tests__/fixtures/engine/scene/ are frozen SceneInput JSON files only (never an expected Scene), and the tests assert on the building entities they name, never a whole-scene snapshot, so later scene tasks add entities without touching them; every float of an entity is rounded to 1e-3 where it is emitted, by one helper in src/engine/scene/round.ts that every later scene module uses (G4-11 only tests the rule); scene tests, here and in G4-05 to G4-10, find entities by id and assert only the fields their own task adds: never a whole entity, a whole slot array or the order of a layer before G4-10
- 2026-11-08T12:17:35.858Z full suite green at a712e949a
- 2026-11-08T12:44:57.600Z G4-05 done at 172d297c0: Building slot parts in order (behind, shadowSocle, body, seasonDecor, underParts, parts, site, effects, front, ui): add-ons, gag beats, teasers, night sprites, guardian, clan mark in four forms, per-stage site, sails per rank with pivot, magic, pride banner on the last stage, each gated by rank, stage or base; floats through scene/round.ts; its tests find entities by id and assert only the fields this task adds (G4-04's rule)
- 2026-11-08T12:52:41.664Z G3-18 done at b33f30bd3: constants/isoAccroches.json deleted: feux.ts takes fire, smoke and window points from building.json and hand.json (the painting's points, not the Blender canvas's), iso-accroches and the export script follow
- 2026-11-08T13:45:09.047Z G4-06 done at 4d232011a: Decor, forest edge, painted forest (behind its layer flag), camp props on level-1 cells (never removed), fields with hedge rows (drawn once all their cells show); field furrows and hedge rows computed once by tools/engine/generate-fields.ts and shipped as path strings in lazy per-level generated modules, composeScene only picks them; a decor shows only if the ground under its whole shadow is on the island; roof props onTop; floats through scene/round.ts; its tests find entities by id and assert only the fields this task adds (G4-04's rule)
- 2026-11-08T13:58:03.703Z G3-19 done at 8b082e0ea: The app readers of constants/isoLayout.json (isoLayout.ts, carteDemo, champs, creatures, pieces, rempart, rues) and scripts/atelier/check.js read content/village/map/*.json instead; their iso- tests follow
- 2026-11-08T14:26:58.592Z G3-20 stopped on a question for Guillaume
- 2026-11-08T14:31:51.155Z G4-07 done at 885adb49c: Rampart stretches by stage owned by castle_wall (from content, always obstacles), water pieces (stream ribbon, reflections, bridges with walkers onTop, waterfall), the totem statue by crest stage with its empty plinth, the vocation set (same-size swap), districts (nothing recedes, seeded by VillageState.seed), earned-object slots; floats through scene/round.ts; its tests find entities by id and assert only the fields this task adds (G4-04's rule)
- 2026-11-08T14:38:13.237Z full suite green at 39a982cf3
- 2026-11-08T14:38:13.238Z G3-20 answered by Guillaume, back in the queue
- 2026-11-08T14:50:02.229Z G3-21 done at f1881ebff: scripts/bld/integrate.py takes --src as required and writes only under content/village/buildings/<id>/ (images, masks, stage anchors in building.json, never hand.json), no more constants/buildings, peints/<id>.ts or iso-bld tests; the other Python readers of constants/buildings move with it
- 2026-11-08T14:52:56.753Z review added Typed content for the scene: the generator emits named types for the content exports the engine reads (map, buildings, decor, rampart, water, vocation, statue, earnedSlots, effects), and src/engine/scene reads them with no `as unknown as` cast and no local re-declaration of a content shape; One drawn-stage rule and one pose module: rampart stretches and roof props take the stage buildingEntities actually draws (app or dev index, painted fallback) through one exported helper; artPose and diamondPose move out of rampart.ts into scene/poses.ts; Districts computed once per (content, seed, vocation): districtCandidates memoized, so composeScene stops rebuilding 12 islands, the reserved cells and the nearest-trade search on every call
- 2026-11-08T14:52:58.655Z R-06 waiting for Guillaume
- 2026-11-08T15:13:04.197Z G3-20 done at c8cf4c409: constants/isoLayout.json deleted: scripts/layout/paliers.py writes the levels and steps of content/village/map/layout.json (byte-identical once Biome-formatted), the other Python readers read layout.json
- 2026-11-08T15:48:42.268Z G3-22 done at b1c888601: Legacy building data from content: peints.ts and donneesBld.ts build their tables from index.dev.ts and the building folders; components/village/iso/peints/<id>.ts, constants/buildings/*.ts and constants/buildingData.ts deleted (the BuildingData type and the essai test building move into components/village/iso/), the 21 generated iso-bld-<id> tests retired
- 2026-11-08T16:24:21.929Z R-04 done at 958ff5fc1: Typed content for the scene: the generator emits named types for the content exports the engine reads (map, buildings, decor, rampart, water, vocation, statue, earnedSlots, effects), and src/engine/scene reads them with no `as unknown as` cast and no local re-declaration of a content shape
- 2026-11-08T17:24:16.897Z G4-08 done at fcef577ba: Poses and shadows: traits.shadow polygons in map dp, cast shadows clipped inside the ground tiles, both computed once by tools/engine/generate-shadows.ts into lazy per-building generated modules of path strings (unions with clipRule nonzero), composeScene only picks them; validate's shadow-spacing rule (no stage's largest shadow touches another building or decor, sails' sweep counted), with a named shrink-only exception list for pairs that touch today; floats through scene/round.ts; its tests find entities by id and assert only the fields this task adds (G4-04's rule)
- 2026-11-08T17:30:26.519Z full suite green at 1dc5395b2
- 2026-11-08T18:09:01.994Z R-01 done at a3722495d: validate runs the art, square and earned-slot cross-file rules that only the generator runs today: one check module returning ContentError[], called by validateFile and by the generator (which throws on the first error); trophy and monument slots refused on wall and place cells; SPEC Map table lists art.json and square.json
- 2026-11-08T18:20:57.539Z R-03 done at 2d49855b2: One island rule: tools/engine/places-check.ts islandAt delegates to src/engine/scene/island.ts, its own reveal and flood fill deleted, and the island test drops the mirror oracle for asserted cells
- 2026-11-08T18:30:44.319Z G4-09 done at da9e7388b: Lighting: ambiance(light, biome) gives ground palettes, veil tint, pools and the lights that burn; the ambiance layer holds the veil then the warm pools (order fixed); static night lights on building windows, light rays by day; two cloud shadows by day where the quality level allows; floats through scene/round.ts; its tests find entities by id and assert only the fields this task adds (G4-04's rule)
- 2026-11-08T19:16:03.203Z G4-10 done at 90779bd92: Depth of objects: the global static order precomputed in a lazy generated module, filterThenInsert per level, mergeRanks(staticOrder, actorFootprints) in scene/merge.ts (walkers per segment, fixed slots, talking pairs as one box, far corner then id); every behind and onTop pair valid at every level; Scene.occupancy and bounds; floats through scene/round.ts; its tests find entities by id and assert only the fields this task adds (G4-04's rule)
- 2026-11-08T19:22:21.200Z review added Night pools follow the lit windows: a window pool only under the 2 buildings whose windows withLights keeps, a hearth under any live fire; the ambiance test's pool list and the literal well pose updated to the capped set; withShadows takes the stage buildingEntities draws, through R-05's drawn-stage helper, instead of the first stage whose visual matches the body; the shortcut comment in compose.ts goes; engine-content-fresh computes each generator once per describe: generateGroundModules, generateShadowModules and generateOrderModules run once each instead of 2, 3 and 3 times, about 10 s off a 28 s suite
- 2026-11-08T19:58:18.899Z R-07 done at 8fd419de5: Night pools follow the lit windows: a window pool only under the 2 buildings whose windows withLights keeps, a hearth under any live fire; the ambiance test's pool list and the literal well pose updated to the capped set
- 2026-11-08T20:05:14.005Z full suite green at 941178dfa
- 2026-11-08T20:11:24.831Z G4-11 attempt 1 failed
- 2026-11-08T20:14:58.631Z R-09 done at 2766c7303: engine-content-fresh computes each generator once per describe: generateGroundModules, generateShadowModules and generateOrderModules run once each instead of 2, 3 and 3 times, about 10 s off a 28 s suite
- 2026-11-08T20:59:04.691Z G4-11 done at b56b12dbe: Scene properties and diffScenes: monotonic property test (scene(l+1) contains scene(l), stages never lower, only cyclic entities come and go), byte-identical JSON for the same input, floats rounded to 1e-3 (the round.ts rule of G4-04, tested over every entity), no function in an entity, ids unchanged when the grid grows, modes still and single, diffScenes added/removed/restaged and a lower input as a plain swap
- 2026-11-08T21:13:01.881Z R-05 done at 38ba12d8e: One drawn-stage rule and one pose module: rampart stretches and roof props take the stage buildingEntities actually draws (app or dev index, painted fallback) through one exported helper; artPose and diamondPose move out of rampart.ts into scene/poses.ts
- 2026-11-08T21:22:51.369Z G4-12 done at 7b393f161: budget(scene, plan, quality, env): sums the declared costs per kind and checks each budget of the Static budgets table for rich, standard and lite against quality.json, as ceilings; jest holds the composed scenes of levels 1, 3, 6, 9, 12, day and night, under them
- 2026-11-08T21:27:10.178Z R-06 done at 59187e5fa: Districts computed once per (content, seed, vocation): districtCandidates memoized, so composeScene stops rebuilding 12 islands, the reserved cells and the nearest-trade search on every call
- 2026-11-08T21:34:02.256Z full suite green at 0e5334b5d
- 2026-11-08T21:40:41.040Z R-08 done at dcbbfbaec: withShadows takes the stage buildingEntities draws, through R-05's drawn-stage helper, instead of the first stage whose visual matches the body; the shortcut comment in compose.ts goes
- 2026-11-08T22:37:11.518Z G4-13 stopped on a question for Guillaume
- 2026-11-08T22:44:01.612Z G4-16 done at ebd2f0105: tools/render/package.json with its own lockfile (pngjs 7.0.0, @jsquash/webp 1.5.0) and `npm run render:setup`, so F-Droid's npm ci never installs them; licences checked; knip.json ignores pngjs and @jsquash/webp (declared only in tools/render/package.json), so tools/render/*.mjs passes deadcode
- 2026-11-08T22:48:04.416Z review added engine-imports lints every GritQL probe in one biome run: the probes are laid out once under one throwaway root in beforeAll and each test reads its own file's diagnostics, instead of one `biome lint` spawn per test; budget() rejects a walker id missing from the scene, as it already does an unknown effect owner; the walker tests use real entities, the 69-animals test asserts the exact mounted count, and SPEC shows budget's fifth `content` parameter
- 2026-11-08T22:48:06.243Z G4-13 answered by Guillaume, back in the queue
- 2026-11-08T23:21:42.061Z G4-13 done at b60f5ff04: Decode size in the budget: the zoom steps and their decode factors move into content/village/map/layout.json (zoom.steps 0.6, 1, 1.75, 2.667 and zoom.decode 0.636, 1.06, 1.75, 2.2, from detail.ts:21) with their schema and carried by index.node.ts; decode px = layout dp x min(density, decodeCap) x zoom.decode[level] read from content, capped at the source size; decoded MB per zoom level with the zone at its worst at densities 2.0, 2.625 and 3.0; distinct (asset, decode size) pairs; image hosts at opacity under 1; scripts/layout/paliers.py keeps the zoom block when it rewrites layout.json
- 2026-11-08T23:28:53.574Z R-10 done at 5498eb64e: engine-imports lints every GritQL probe in one biome run: the probes are laid out once under one throwaway root in beforeAll and each test reads its own file's diagnostics, instead of one `biome lint` spawn per test
- 2026-11-08T23:35:28.877Z R-11 done at 7c2e429d9: budget() rejects a walker id missing from the scene, as it already does an unknown effect owner; the walker tests use real entities, the 69-animals test asserts the exact mounted count, and SPEC shows budget's fifth `content` parameter
- 2026-11-08T23:42:18.336Z full suite green at 95e04ec20
- 2026-11-09T00:16:00.938Z G4-17 done at e4d79a41e: `engine png` of the map, first cut (as early as the first entity kind draws): the ground tiles and each entity's body image at its screen box in depth order; compositing in typed arrays under tools/engine/png/, the codec in tools/render/*.mjs, decoded images cached under $ENGINE_CACHE/engine-png/; same input, same bytes: the test hashes png(fixtureScene) for frozen Scene JSON files under __tests__/fixtures/engine/png/, never a live composeScene, so later scene tasks never move a hash; exit 3 when tools/render is not installed. Shadows, veil, pools, slot parts, sheet frames and effects are G4-20
- 2026-11-09T01:41:48.488Z G4-20 done at b9f8c3c4d: `engine png` draws the rest of What it draws: building and decor shadows and cast shadows as flat translucent layers, the ambiance veil then the warm pools as flat layers, every slot part of a building in slot order, the frame of a sheet for time t, and the resting pose of each effect; __tests__/engine-png-layers.test.ts probes pixels on frozen Scene JSON fixtures (darker under a shadow, tinted under the veil, lighter in a pool, a slot part's pixels over the body, frame f of a sheet at t) and adds one hash per new fixture; the G4-17 hashes stay as they are
- 2026-11-09T02:25:44.746Z G4-18 done at 1671395bc: `engine png --building <id> --stage <s>` cropped to the art with every slot part, `--overlay ids,footprints,ranks,grid,budget` in a built-in 5x7 pixel font with its legend in <out>.json, `--scale` and `--crop <entityId>`
- 2026-11-09T02:36:43.087Z G4-19 done at c32fcac27: Look at the composed scene: `engine png` of village levels 1, 3, 6, 9, 12 by day and night and of three buildings at every stage, under docs/architecture/engine/review/G4-19/, each looked at and described in its README, for Guillaume's queue
- 2026-11-09T03:20:53.998Z G4-14 done at a6a19bcc3: CLI `scene --level --light --quality --day` (the composed Scene) and `inspect <entityId>` (resolved config, chosen visual, depth rank, slot parts, shadow, lights, effect candidates), stable JSON, exit 2 on a bad flag or an unknown id
- 2026-11-09T03:27:11.487Z full suite green at 1cbcc97a8
- 2026-11-09T03:28:59.329Z review added `engine png` draws the Scene that `scene` prints: one composer for scene, inspect and png (shadows and static order passed), `--t` reaches the frame, and `pngInput` renamed `villageInput`; One body-art lookup per entity kind in src/engine/scene: decode.ts `artOf` and png's `bodyKey` become one typed function, so the budget counts the image png draws
- 2026-11-09T04:02:12.638Z R-13 done at 3e6b2521b: One body-art lookup per entity kind in src/engine/scene: decode.ts `artOf` and png's `bodyKey` become one typed function, so the budget counts the image png draws
- 2026-11-09T04:05:15.113Z G4-15 done at 04a585ddd: CLI `budget [--quality all]`: each budget against its ceiling per quality level, plus the shipped bytes reachable from index.app.ts (images by family and light, generated TS)
- 2026-11-09T04:31:56.695Z R-12 attempt 1 failed
- 2026-11-09T04:32:56.538Z R-12 stopped on a question for Guillaume
- 2026-11-09T04:39:12.395Z full suite green at 5a6a1ff96
- 2026-11-09T04:39:12.396Z R-12 answered by Guillaume, back in the queue
- 2026-11-09T05:16:37.228Z R-12 done at 188a3d1ce: `engine png` draws the Scene that `scene` prints: one composer for scene, inspect and png (shadows and static order passed), `--t` reaches the frame, and `pngInput` renamed `villageInput`
- 2026-11-09T05:22:51.264Z full suite green at b595d0f9d
- 2026-11-09T08:00:44.000Z plan wave 2 adopted by hand (Claude, on Guillaume's instruction) after 12 audit rounds: 131 tasks; the last round's one blocking finding (G5-11 coverage check) fixed in the adoption, earlier findings in .harness/plan/findings.md
- 2026-11-09T08:07:03.997Z run started at c49f26254, full suite green
- 2026-11-09T08:14:45.462Z G5-01 done at 013ab4304: Playwright out of the root lockfile: tools/atelier/package.json with its own lockfile (playwright-core pinned) and `npm run atelier:setup`; scripts/atelier/atelier.js takes Playwright from tools/atelier, not from gstack's copy; licences checked; knip ignores playwright-core
- 2026-11-09T08:21:55.043Z G5-21 done at 9b9ef37c7: The light rule, pure: src/village/light.ts lightAt(date, { dayOnly }) gives day from 7:00 to 19:59 and night otherwise, day always when dayOnly (the Play channel without Bati+, decided by the caller from src/distribution.ts)
- 2026-11-09T08:36:54.889Z G6-01 done at 8e7de440a: Events and the growth reducer: src/village/events.ts (the VillageEvent union of SPEC Events) and src/village/growth.ts step(g, e, nowMs) through idle, ready, playing (camera, site, moment, hold, pulse) and done, with one writeClaims at the end, at most 2 growths played and the rest swapped at once
- 2026-11-09T08:50:31.670Z G5-25 done at 9f4f56935: The app indexes carry the typed Content the engine composes: index.app.ts and index.dev.ts export every config export of index.node.ts (map, buildings, effects, families, actors, styles, trade, inhabitants, life, decor, camp, forest, fields, world, rampart, water, statue, vocation, earnedSlots and the sheets) under the generated types, plus their own require() table of painted images by key as one export `art` (the legacy peints.ts moves to it) and a re-export of the lazy accessors (shadowsOf, staticOrder, groundAt, fieldsAt); `Content` in src/engine/scene/types.ts is a type all three indexes satisfy, so composeScene(input, appContent) compiles and, on index.dev.ts, draws buildings
- 2026-11-09T09:03:41.644Z G6-02 stopped on a question for Guillaume
- 2026-11-09T09:13:23.963Z G6-03 done at 5ed36b251: Village state from the journal: src/village/state.ts builds VillageState (village level, building levels, crest, vocation, seed from the first session's id, season reserved null, earned and residents empty) and src/village/drawn.ts gives drawn = min(level, claimed) and the claimable ids (ready by rank, rule B bases); the new derived fields join the golden-hero tests
- 2026-11-09T09:21:08.724Z full suite green at 4e5b3b9e5
- 2026-11-09T09:21:08.725Z G6-02 answered by Guillaume, back in the queue
- 2026-11-09T09:25:45.680Z G6-05 done at 30fac6223: Village state on restore: keepDeviceSettings max-merges villageScenesPlayed and villageUpgradeBases per code between this phone's claims and the backup's, a data rule beside R34 in docs/testing/data-rules.md, and the test in __tests__/db-keep-device-settings.test.ts
- 2026-11-09T09:37:13.256Z G6-02 done at 547d95d46: Growth rules in the reducer: one announce (village.evolve_done or village.evolve_done_all) whenever a claim ends without its moment on screen (reduced motion, a screen reader, fige, E2E, the moment off, beyond 2), a screen reader counting as reduced motion; captions village.iso.legende.<id>.<visualStage> lasting max(1 500, 70 x characters) ms scaled by the font, none for a rise to legendary or mythic without its line; haptics and cues gated by hapticsEnabled, soundEnabled and fige; the first-run amorce rule
- 2026-11-09T09:53:02.886Z G5-02 done at 3bd2749e2: The content index chosen at build time: components/village/engine/content.ts re-exports index.app.ts; metro.config.js resolves it to index.dev.ts under ATELIER_WEB, BATI_CONTENT=dev or a non-production bundle; `npm run android:release` (the .perf build) sets BATI_CONTENT=dev; a test drives the resolver
- 2026-11-09T09:55:41.347Z review added One door to the generated content, enforced: components/village/engine/** reaches content/village/generated only through components/village/engine/content.ts (engineImports.grit rule plus a fixture), legacy components/village/iso/peints.ts listed as the one exception, and src/engine/CLAUDE.md's import table says so; The app's inputs to VillageState pinned: db BuildingCode and content BuildingId proven equal by a type (the shortcut and the `as` cast in src/village/state.ts go), and the first-session reader lives once in db/ so the golden helper and the Village tab compute the same seed
- 2026-11-09T10:21:22.833Z G5-07 done at dc3823ef7: Worklet rules as checks: a GritQL plugin rejects an array or object literal, .map, .join or a template string inside a "worklet" function under src/engine/** and components/village/engine/**; __tests__/engine-worklet-lint.test.ts proves it on planted *.ts.txt fixtures and asserts that every function called from a useAnimatedStyle or a reaction under components/village/engine/** carries "worklet"
- 2026-11-09T10:54:18.169Z G5-08 done at 6baf96dfb: Camera maths, pure: src/engine/core/camera.ts with pan decay 0.985, pinch bounds and zoom steps from layout.json, double-tap reframe target, half the island always in view, framing on the built village (Scene.bounds), focus on a building, the zoom level for decode with its hysteresis
- 2026-11-09T11:03:23.399Z full suite green at f978ae354
- 2026-11-09T11:12:50.033Z G5-03 done at 932e571f0: VillageMap.tsx with the objects layer and the kind table: components/village/engine/kinds/index.ts maps every EntityKind of src/engine/scene/kinds.ts to Building, Decor, Water, Statue, Prop or Actor (a still idle frame for now); each entity draws its slot parts in order, keyed by its id; image sources { uri, width, height } at the decode size of src/engine/scene/decode.ts, contentFit contain or cover; the scene composed in one memo per (input hash, quality); the map hidden from TalkBack
- 2026-11-09T11:17:45.694Z R-14 done at 24da96aed: One door to the generated content, enforced: components/village/engine/** reaches content/village/generated only through components/village/engine/content.ts (engineImports.grit rule plus a fixture), legacy components/village/iso/peints.ts listed as the one exception, and src/engine/CLAUDE.md's import table says so
- 2026-11-09T11:34:28.148Z R-15 done at 41060580c: The app's inputs to VillageState pinned: db BuildingCode and content BuildingId proven equal by a type (the shortcut and the `as` cast in src/village/state.ts go), and the first-session reader lives once in db/ so the golden helper and the Village tab compute the same seed
- 2026-11-09T11:42:53.926Z G5-04 stopped on a question for Guillaume
- 2026-11-09T12:25:46.068Z G5-05 done at 76d137fbb: The other layers: Ambiance (the veil, the vignette and the day wash read from src/engine/lighting/ambiance.ts as questions/G4-09.md item 8 decided, the rays bands by day, then one small Svg per warm pool, so pools are never dimmed), PaintedForest behind SceneInput.layers.paintedForest, CloudShadows by day, Air and Overlay as empty layers ready for G6; layer order of The map held by a render test
- 2026-11-09T12:25:49.187Z G5-04 answered by Guillaume, back in the queue
- 2026-11-09T12:56:20.773Z G5-04 done at ae45819fc: Ground and world layers: the land around the island, ground tiles of at most 1024 px from the lazy per-level ground modules, flat fields and furrows, the stream ribbon, cast shadows clipped inside the tiles with clipRule nonzero; mounted from VillageMap
- 2026-11-09T13:03:18.339Z full suite green at 5423f3650
- 2026-11-09T13:29:54.689Z G5-06 done at 52525b694: The clock: runtime/useClock.ts (one shared value t, timing bounded to the next multiple of CYCLE_MS, life duration from quality.json at rich, never started under reduced motion, a screen reader, fige or E2E, ended at a rest pose when one of them arrives mid-wave) and runtime/villageRuntime.ts (the store that outlives a remount); cloud shadows drift by transform from t
- 2026-11-09T13:33:04.197Z review added One copy of the map view helpers: the held-entities rule of Objects.tsx and PaintedForest.tsx becomes one hook in components/village/engine/runtime/, and the throwing rawColors lookup of Ground.tsx (colourOf) and Ambiance.tsx (colour) becomes one function; The scene names each building's shadow stage: composeScene's withShadows puts the stage key on the entity next to traits.shadow, and Ground.tsx reads shadowsOf(configId)[stage] directly instead of searching every stage for the same polygons array by reference
- 2026-11-09T14:17:34.446Z G5-09 done at 744ecfdb7: runtime/useCamera.ts and the camera view: pan, pinch, double tap, focus, bounds, memory across rotation through the runtime store, the 450 ms opening fade after the ground tiles load (at most 1.5 s), re-decode at rest through the svgVariables reload contract of PlancheCarte.tsx, the old sprite kept until the new one fires onLoad
- 2026-11-09T14:56:30.268Z G5-10 done at ddf3b20ba: Dev tools of the map: dev/perfMarks.ts (performance.now() per open step: to window.__BATI__ in the atelier, `[bati-perf]` through console.error in .perf), dev/bridge.ts (window.__BATI__: ready, state, advanceTime, setDay, setQuality, show), dev/overlays.tsx (?overlay=footprints,ranks,budget)
- 2026-11-09T16:00:47.270Z G5-11 attempt 1 failed
- 2026-11-09T16:18:41.181Z G5-15 attempt 1 failed
- 2026-11-09T16:29:10.159Z G5-11 attempt 2 failed
- 2026-11-09T16:46:39.645Z G5-15 done at 12f65b4e7: The render audit: __tests__/village-engine-render-audit.test.tsx renders VillageMap for the scenes of levels 1, 3, 6, 9, 12, day and night, and asserts the host tree matches the costs of src/engine/scene/costs.ts exactly (host views, animated hosts, Svg count and sizes, images, opacity below 1 per host type), with every image host's source and contentFit and every clipped G's clipRule checked, and the host nodes at level 12 under the ratchet
- 2026-11-09T17:00:06.212Z G5-11 attempt 1 failed
- 2026-11-09T17:03:24.419Z G5-20 done at 7411d567a: perf.sh measures the new map (never run by the agent): the open phase x5 reads the `[bati-perf]` marks from logcat (map ready, map delta against the Village tab without the map), a warm-start growth phase, one run per quality level through bati://dev-iso?quality=, one Perfetto trace of a pan and one of the opening; output under docs/architecture/engine/perf/M<n>-<yyyymmdd>/ for the milestone given; perf-summary.sh tabulates them
- 2026-11-10T09:03:04.664Z run started at bc8fdaeda, full suite red
- 2026-11-10T09:13:56.829Z R-16 done at 43f144285: One copy of the map view helpers: the held-entities rule of Objects.tsx and PaintedForest.tsx becomes one hook in components/village/engine/runtime/, and the throwing rawColors lookup of Ground.tsx (colourOf) and Ambiance.tsx (colour) becomes one function
- 2026-11-10T09:27:49.161Z G5-11 done at cf91c05c6: The dev route draws with the new engine: app/dev-iso.tsx mounts VillageMap with its link parameters (palier, ambiance, fige, nu, bld, rang, peint, dump, quality, ...); dev-route tests rewritten for the new map, the legacy dev-route suites retired with their lines backfilled by direct tests, unused legacy exports tagged @legacy
- 2026-11-10T09:29:24.254Z R-17 done at a1078c805: The scene names each building's shadow stage: composeScene's withShadows puts the stage key on the entity next to traits.shadow, and Ground.tsx reads shadowsOf(configId)[stage] directly instead of searching every stage for the same polygons array by reference
- 2026-11-10T09:48:49.128Z G5-16 done at 5758f821e: The hidden-work guards of the static map: a Profiler around VillageMap counts 0 commits after the life ends; composeScene runs once per (state hash, quality level); a zoom level change touches image hosts only; after life no scheduleOnRN call, the frame callback inactive and jest.getTimerCount() === 0
- 2026-11-10T10:14:17.276Z G5-27 done at b322711ac: The atelier draws through the bridge: scripts/atelier/web/index.tsx installs __BATI__ and drops __atelierStades, __atelierAncres and __atelierPiedProp; atelier.js waits on __BATI__.ready() instead of a fixed pause; check.js reads bridge data in place of the legacy globals (or drops a GATE it can no longer compute, said in the commit)
- 2026-11-10T10:21:11.100Z HALT: the full suite is red and was never green in this run: fix it (see the last gate log), then rerun
- 2026-11-10T10:22:38.112Z G5-18 done at 71e40b28b: The 13 contentFit="fill" sites converted to contain or cover (Alentours.tsx x6, Monde.tsx, Rempart.tsx, Statue.tsx x2, MouvementBld.tsx, Creatures.tsx x2), and __tests__/village-engine-content-fit.test.ts fails on any `fill` under components/
- 2026-11-10T10:22:40.742Z run ended: stopped: the full suite is red and was never green in this run: fix it (see the last gate log), then rerun
- 2026-11-10T10:30:00.119Z run started at a5f68664a, full suite red
- 2026-11-10T10:52:06.192Z R-18 stopped on a question for Guillaume
- 2026-11-10T11:29:00.249Z G5-12 done at b2cf74830: CLI `render --building <id> --stage <s> --light <l> --t <ms>`, `render --map --level <n> --t <ms>` (with `--at HH:MM` and `--day-only`) and `sheet <id>` (every stage x day and night on one image), through the atelier with Playwright from tools/atelier; engine flags mapped to the atelier's (--level 6 --light night to --tier 6 --light nuit); `--keep` reuses one atelier; exit 3 "skipped: no browser" when Playwright or Chromium is missing
- 2026-11-10T11:29:02.916Z R-18 answered by Guillaume, back in the queue
- 2026-11-10T11:40:21.458Z R-18 done at cd0ef292e: The camera honours reduced motion: runtime/useCamera.ts reads the reduced-motion setting, so fling, focus and the double-tap zoom snap with no easing when it is on; reduced-motion.test.ts goes green again
- 2026-11-10T11:53:17.390Z G5-19 done at ba8360b6e: The image cache follows the new indexes: the generator writes an imageFingerprint (a hash of every shipped image's bytes) into index.app.ts and index.dev.ts, and cacheImages.ts and app/_layout.tsx clear the image cache when it changes
- 2026-11-10T12:25:50.061Z G5-13 done at f1db87f09: CLI `diff [--update]`: renders every baseline under docs/architecture/engine/baselines/engine/ again and fails when more than 0.1 % of pixels differ by a ΔE above 2, writing a diff image to .cache/; `--update` rewrites the baselines; the comparison is a pure function tested on synthetic images
- 2026-11-10T13:58:51.640Z G5-14 stopped on a question for Guillaume
- 2026-11-10T15:02:10.964Z G5-28 stopped on a question for Guillaume
- 2026-11-10T15:02:13.330Z G5-14 answered by Guillaume, back in the queue
- 2026-11-10T15:45:16.763Z G5-14 stopped on a question for Guillaume
- 2026-11-10T15:45:19.572Z G5-28 answered by Guillaume, back in the queue
- 2026-11-10T16:38:06.752Z run started at bfd0705e9, full suite green
- 2026-11-10T16:38:06.754Z G5-14 answered by Guillaume, back in the queue
- 2026-11-10T18:13:23.184Z G5-14 done at 491c0bde6: png and the app agree: `engine agree --json` draws five fixture scenes (levels 1, 3, 6, 9, 12) with `png` and with the atelier and fails when any entity's box differs by more than 1 px; the boxes come from png's resolver and from the bridge's DOM boxes per entity id
- 2026-11-10T19:19:12.370Z G5-28 done at 9898395df: Building tables behind a per-building accessor: the eager app and dev indexes keep each building's ids, image require(), sizes and anchors; its ladder, traits, slots, effects and shadow data load through buildingOf(id) from lazy generated modules; every reader of content.buildings in src/engine, tools/engine and components/village/engine follows; the eager size before and after is written in the commit
- 2026-11-10T20:04:21.320Z G5-29 stopped on a question for Guillaume
- 2026-11-10T20:55:06.871Z G5-30 done at 9778e72f6: Map-side config behind per-kind accessors: decor, camp, forest, fields, world, rampart, water, statue, vocation and earnedSlots leave the eager app and dev indexes for lazy generated modules, each reached through its own accessor re-exported by index.node.ts, index.app.ts, index.dev.ts and components/village/engine/content.ts; every reader in src/engine, tools/engine and components/village/engine follows
- 2026-11-10T20:55:09.353Z G5-29 answered by Guillaume, back in the queue
- 2026-11-10T21:23:16.663Z G5-32 done at c83e54d53: Actor-side config behind per-kind accessors: actors, styles, trade, inhabitants, life, effects, families and the sheet tables (actorSheets, animalSheets, effectSheets) leave the eager app and dev indexes for lazy generated modules, each reached through its own accessor re-exported by the four content modules; every reader follows, so the eager indexes keep only ids, `art`, sizes, anchors, the open scalars and accessors
- 2026-11-10T21:29:56.563Z G5-31 stopped on a question for Guillaume
- 2026-11-10T22:01:49.970Z G5-22 attempt 1 failed
- 2026-11-10T22:01:52.675Z G5-31 answered by Guillaume, back in the queue
- 2026-11-10T22:18:40.184Z G5-29 done at 545717b20: Map cell data behind a per-level accessor: content.map leaves the eager Content; the scalars the open needs (grid size and origin, zoom steps and decode factors) stay eager as content.mapMeta, while cells, places, districts and island inputs load through mapAt(level) from lazy generated modules; every reader follows (camera.ts of G5-08 included) and the eager size before and after is written in the commit
- 2026-11-10T22:40:29.129Z run started at 582786da3, full suite red
- 2026-11-10T22:53:01.632Z G5-31 done at 37b91f7d7: The lazy rule as a test: __tests__/village-engine-eager.test.ts walks the static import graph from VillageMap.tsx and fails when it reaches a generated module that exports data (a data-free accessor module, every export a function or a type and every require() inside a function body, passes, as does the ids module cast.ts) or any content JSON, or when either eager index exports a non-function value outside a named allowlist (ids, art, eager building entries, mapMeta, imageFingerprint); it prints the graph's size and module count and never fails on them
- 2026-11-10T22:59:37.996Z G6-04 done at db9d9faa8: Coverage key for src/village: package.json coverageThreshold gets ./src/village/ at its measured values rounded down
- 2026-11-10T23:43:12.454Z G6-14 done at 85d54fe15: Roads, the network: src/engine/roads/network.ts buildRoads(layout, island, doors, places) -> RoadNetwork from path and bridge cells (an edge shows when both its cells do, its rank the higher end's, ranks by Chebyshev distance to place:roadRank from roads.json, the camp rule at 100 cells, footpaths from each door to the nearest street, end stones, exits west, east and south) and src/engine/roads/costs.ts (walker costs from roads.json: road 1, grass 3, the rest closed, animals, statue, vocation cells and rampart as obstacles); seeded property tests
- 2026-11-10T23:44:39.103Z G6-08 done at 80517afe7: Tap masks shipped lazily: tools/engine/generate-masks.ts turns each building folder's masks.json into a per-building generated module of packed bits, decoded to a Uint8Array by an accessor that require()s it on first use; the freshness test covers them
- 2026-11-10T23:45:56.160Z G6-16 stopped on a question for Guillaume
- 2026-11-11T00:26:05.120Z G6-18 done at 9309952be: Trades as data: src/engine/behaviour/trade.ts runs the wait, choose, walk, act machine of behaviours/trade.json over actors/*.json and styles.json: a trade shows when its home stands; choose scores route cost plus a seeded nudge, own places first; legs chained while one fits the 14 s horizon, up to 4; movers per wave capped; the favoured trade; property tests over 1 000 seeds
- 2026-11-11T00:32:41.347Z HALT: the full suite is red and was never green in this run: fix it (see the last gate log), then rerun
- 2026-11-11T00:32:41.348Z G6-16 answered by Guillaume, back in the queue
- 2026-11-11T00:37:38.958Z G6-19 done at e09cad774: Animal life as data: src/engine/behaviour/life.ts plays each life/<animal>.json pose table (weight, duration, next poses, rare act, one walk loop that fits its fixed slot): the hen at most 2 a wave, mice, the wall cat, roof birds by day, 10 fireflies by night, the dragon breathing at mythic; and CLI `life <id> --days 30`, how often the rare act fires
- 2026-11-11T00:37:41.493Z run ended: stopped: the full suite is red and was never green in this run: fix it (see the last gate log), then rerun
- 2026-11-11T00:48:42.690Z run started at fe572d8ed, full suite green
- 2026-11-11T01:02:32.795Z G6-33 done at 25481dfb7: Gestures procedural in src/engine/behaviour/gestures.ts: a pure function from (actor, gesture, segment, t) to the sprite's transform (bob, lean, tool swing) with no added node, test-first over seeded actors
- 2026-11-11T01:24:47.582Z G6-16 done at ab7e71c60: CLI `roads --level <n>` (edges, ranks, footpaths, unreachable doors and places) and validate checks every walk-target place reachable over the road costs
- 2026-11-11T01:47:05.583Z G5-33 done at 4ea3da9d6: No dev warning in the map's captures: the 'Unknown event handler property' warning the engine mount raises in the atelier is fixed at its source (the prop passed to a host that does not take it), so no LogBox toast is burned into an atelier capture
- 2026-11-11T02:36:08.962Z G5-34 done at d3570dbd8: The ground covers the whole map mount and the ambiance (veil, rays, warm pools) is clipped to the map: no veil-only beige or second blue tone beside the ground, no light shaft spilling past the map
- 2026-11-11T03:18:46.055Z G5-35 stopped on a question for Guillaume
- 2026-11-11T04:20:30.917Z G5-36 attempt 1 failed
- 2026-11-11T04:20:33.199Z G5-35 answered by Guillaume, back in the queue
- 2026-11-11T05:13:40.107Z G5-35 stopped on a question for Guillaume
- 2026-11-11T05:17:12.740Z G5-36 stopped on a question for Guillaume
- 2026-11-11T05:17:14.969Z G5-35 answered by Guillaume, back in the queue
- 2026-11-11T06:16:18.400Z G5-35 stopped on a question for Guillaume
- 2026-11-11T06:16:20.880Z G5-36 answered by Guillaume, back in the queue
- 2026-11-11T06:59:20.109Z G5-36 done at b67a057ca: No blockout art in the scene: art marked `production: false` in content/village/map/art.json (arbre_a, rochers_a, rochers_b, bosquet_*) is never drawn by composeScene, png or the app; its decor uses a painted production piece with day and night images, or is left out
- 2026-11-11T07:05:55.217Z full suite green at 85f8e5665
- 2026-11-11T07:05:55.219Z G5-35 answered by Guillaume, back in the queue
- 2026-11-11T07:58:56.796Z G5-35 done at fb7feabaf: The stream drawn whole: one continuous ribbon with its banks at every level that has water, under every bridge, never ending in the grass
- 2026-11-11T08:22:28.079Z G5-22 attempt 2 failed
- 2026-11-11T08:54:42.879Z G5-37 done at 132f45bf6: `render --map` frames the village as the app does: the atelier mounts VillageMap at the app's map frame (the device viewport the Village tab gives it), so the world floor, edge mist and vignette cover the whole capture with no flat page colour, and the stream ends in the world, never on the page
- 2026-11-11T09:33:29.710Z G5-38 done at bff7eae48: The day rays breathe: Ambiance's ray bands fade in and out along their length (an alpha gradient at each end) and stay inside the world, never a hard horizontal edge
- 2026-11-11T09:35:36.685Z review added The cover rect is computed by the engine: coverOf(frame, area) beside frameScene in src/engine/core/camera.ts, VillageMap only calls it; tested on portrait, landscape, short mounts and before layout, with the rotated ray bands inside the cover on every mount; The atelier's page waits survive a loaded machine: one shared wait constant in scripts/atelier/atelier.js in place of the fixed 30 s waitForFunction timeouts, so `engine diff --json` stops failing at random
- 2026-11-11T09:35:38.508Z G1-03 validated by Guillaume
- 2026-11-11T10:06:55.862Z R-19 done at 3c3ab6b38: The cover rect is computed by the engine: coverOf(frame, area) beside frameScene in src/engine/core/camera.ts, VillageMap only calls it; tested on portrait, landscape, short mounts and before layout, with the rotated ray bands inside the cover on every mount
- 2026-11-11T10:11:57.509Z G5-22 attempt 2 failed
- 2026-11-11T10:14:20.410Z R-20 done at 5faaadfed: The atelier's page waits survive a loaded machine: one shared wait constant in scripts/atelier/atelier.js in place of the fixed 30 s waitForFunction timeouts, so `engine diff --json` stops failing at random
- 2026-11-11T10:21:52.898Z full suite green at 032546640
- 2026-11-11T10:49:18.023Z G5-22 done at 32c71df6b: The engine baselines: `engine render --map` of village levels 1, 3, 6, 9, 12 by day and by night, and by day at 23:00 with --day-only, written under docs/architecture/engine/baselines/engine/, each looked at and described in its README; copies under docs/architecture/engine/review/G5-22/ for Guillaume's queue; `diff` clean
- 2026-11-11T10:49:20.812Z G5-23 waiting for Guillaume
- 2026-11-11T10:49:20.819Z G5-24 waiting for Guillaume
- 2026-11-11T10:49:20.819Z G5-26 waiting for Guillaume
- 2026-11-11T12:42:26.532Z G6-06 done at 1ac91989f: runtime/useGrowth.ts, the only place that runs growth effects: steps the reducer on its events, feeds GrowthView into the scene input, raises onClaim(items) once at the end, drives the camera glide and shake through useCamera, plays cues through src/sounds.ts, haptics and the spoken announcement; a tap during a growth skips
- 2026-11-11T12:42:29.296Z G5-23 validated by Guillaume
- 2026-11-11T13:03:50.118Z G6-15 stopped on a question for Guillaume
- 2026-11-11T13:11:08.583Z full suite green at a8acbacc2
- 2026-11-11T13:11:08.585Z G6-15 answered by Guillaume, back in the queue
- 2026-11-11T13:11:10.671Z run ended: stopped: STOP file
- 2026-11-11T13:18:16.693Z run started at 5dfb4eb33, full suite green
- 2026-11-11T14:25:57.767Z G6-07 attempt 1 failed
- 2026-11-11T14:26:00.541Z G5-24 validated by Guillaume
- 2026-11-11T14:26:00.541Z G5-26 validated by Guillaume
- 2026-11-11T14:34:05.593Z run started at f07a16026, full suite green
- 2026-11-11T15:30:41.803Z run started at b9737e7f6, full suite green
- 2026-11-11T16:06:55.699Z G6-07 done at ef518cd6e: Ready markers and the site in the scene and on screen: composeScene emits overlay entities (a fixed hammer on every ready building, an upgrade's marker from its base rank, up to 4 claim glows during a wave) from GrowthView.ready; the Overlay layer draws them; the Building kind draws the heap of stones and the scaffold, swaps at a rest pose, keeps the old sprite until onLoad
- 2026-11-11T16:27:45.534Z G6-29 done at 193bbb02b: The growth caption on screen: during a growth's hold step the Overlay layer shows the text of village.iso.legende.<id>.<visualStage> from locales/*.json in the hero's language, for the duration the reducer gives (max(1 500, 70 x characters) ms, longer with the font scale), and nothing for a rise to legendary or mythic without its line
- 2026-11-11T17:02:02.091Z G5-39 done at a7b9afd23: No non-finite number ever reaches an Svg: every path builder (generated ground and stream paths, Ground, World, Ambiance, CloudShadows, EntityView) guards its numbers, and a test renders the map at levels 1 to 12, day and night, and fails on any `d`, `points`, x, y, width, height or transform holding NaN or Infinity
- 2026-11-11T17:24:37.661Z G5-40 done at 7215f9974: png and the app agree on the veil again: the ambiance veil's box comes from one rule (coverOf in src/engine/core/camera.ts, R-19) for both png and VillageMap, so `engine agree --json` is ok at levels 1, 3, 6, 9 and 12
- 2026-11-11T17:31:40.921Z full suite green at 0c26a1208
- 2026-11-11T17:31:40.935Z run ended: stopped: STOP file
- 2026-11-11T18:44:36.276Z run started at 0d6ea8b70, full suite green
- 2026-11-11T19:41:51.949Z G6-15 done at 8464b66aa: Road geometry precomputed: tools/engine/generate-roads.ts writes the jittered meandering bands (nodeJitter, sway, period, seed of roads.json), the paved square and its vector paving as path strings in lazy per-level generated modules; composeScene picks them into ground-layer road entities (a kind row and a cost row each), with the look named per edge
- 2026-11-11T20:59:45.126Z G6-17 done at 0226338b2: Roads drawn: the Ground layer draws the road entities in vector with their texture looks (a look registry in components/village/engine, today's MotifsSol patterns by name), png draws them too; the engine baselines re-captured with `diff --update`, under review/G6-17/
- 2026-11-11T22:21:28.443Z G6-20 stopped on a question for Guillaume
- 2026-11-11T23:37:38.536Z G6-21 done at 9a041c56d: planWave(input) -> WavePlan in src/engine/behaviour/plan.ts: the trades' segments and the animals' loops of one wave from the previous ends, the party (the first wave after a new session key gathers everyone on the square, once per key), reservations across the three systems, depth by mergeRanks per segment with the rank taken 120 ms early and a leg cut at its middle until a rank fits; budget.ts takes this WavePlan in place of its placeholder
- 2026-11-11T23:47:06.274Z full suite green at 88b35e86d
- 2026-11-11T23:47:06.287Z run ended: stopped: STOP file
- 2026-11-12T00:42:19.581Z run started at e401c671c, full suite green
- 2026-11-12T00:42:19.583Z G6-20 answered by Guillaume, back in the queue
- 2026-11-12T01:24:41.798Z G6-09 done at df6bef62a: Picking: src/engine/pick/pick.ts pick(point, scene, plan, tMs, overlays) -> PickTarget | null, with actors first (box 0.5 x 0.9 cell), then claim markers, then masks front to back; a wall stretch resolves to its owner; animals are no targets; a 48 dp minimum hit area in screen dp as a second pass only (a tap that hit no box and no mask goes to the nearest pickable thing within the minimum, so a villager never takes a tap from the building behind it); criterion 4: 100 % correct on 2 000 seeded random points outside an 8 px band
- 2026-11-12T01:54:43.846Z G6-10 done at 14356de9c: runtime/usePick.ts: a tap on the map goes through pick and out through an onTap(target) prop; masks load after ready() or on the first tap; double tap reframes except during a growth
- 2026-11-12T02:05:39.679Z G6-20 stopped on a question for Guillaume
- 2026-11-12T02:58:25.227Z G6-22 done at 9f9b0ff7d: The two clock bugs fixed: the next wave starts at waveTarget(lastStart), so no wave lasts under 15 s, and a replan starts from each actor's position at the replan time, not its planned end; a property test checks that no actor moves more than its speed x one frame between two frames
- 2026-11-12T03:25:25.976Z G6-11 done at c77fb4c15: The Village tab draws the new map: VillageScene.tsx mounts VillageMap in place of IsoVillageLazy, builds its input with src/village/state.ts and light.ts, writes claims through claimStage and claimBases from onClaim, and sends the map's Evolve, the building sheet, the TalkBack list and claim all through one claimRequested handler; rotation unlocked on the Village tab only, the map the page minus the 56 dp drawer strip
- 2026-11-12T03:33:40.555Z full suite green at 76ed9d8de
- 2026-11-12T03:33:40.567Z run ended: stopped: STOP file
- 2026-11-12T03:44:45.848Z run started at a3475c574, full suite green
- 2026-11-12T03:44:45.850Z G6-20 answered by Guillaume, back in the queue
- 2026-11-12T04:09:07.506Z G6-23 done at 71b1c99ca: CLI `wave --day <d> --wave <n>`: the WavePlan (segments, ends, effect seats) as stable JSON, exit 2 on a bad flag
- 2026-11-12T04:27:15.436Z G6-12 done at 4a8e169a1: The bubble: a building's docked panel from a tap or the end of a session (on the first ready building 10 s after a sessionCompleted, once per session key), a bottom sheet above 130 % text or in landscape with VillageDetailSheet as fallback, Back closes it, a tap on the statue opens the crest sheet
- 2026-11-12T04:43:55.801Z R-21 attempt 1 failed
- 2026-11-12T05:07:55.299Z R-21 attempt 2 failed
- 2026-11-12T05:28:24.166Z G6-13 done at b05fd11bc: Village sound from content: runtime/useVillageSound.ts plays the day and night bed at 0.35 and each building's `sounds` loops by zoom and closeness (at most 0.7), muted unfocused, in background, frozen or with sound off; the forge's anvil loop moves into its building.json, ending the hard-coded pair of sonVillage.ts
- 2026-11-12T05:37:43.098Z R-21 attempt 3 failed, BLOCKED
- 2026-11-12T07:25:00.270Z G6-20 attempt 1 failed
- 2026-11-12T07:37:13.907Z G6-20 stopped on a question for Guillaume
- 2026-11-12T09:02:38.015Z G6-24 done at 11a55888f: runtime/useWave.ts: planWave once per wave boundary, after ready() and never before the first frame; ends, waveSinceMount, the last session key celebrated and facing overrides live in villageRuntime.ts and survive a remount; sessionCompleted makes the next wave a party once per key; under reduced motion the party is partyGathering, 20 s still; a change of light, village level or drawn stages outside a growth is held until the next rest pose (the wave boundary) and applies at once when the clock is stopped
- 2026-11-12T09:55:12.993Z full suite red: G6-13 sent back, branch rewound to f45391896
- 2026-11-12T10:15:04.459Z G6-13 done at 1ff3a7b8a: Village sound from content: runtime/useVillageSound.ts plays the day and night bed at 0.35 and each building's `sounds` loops by zoom and closeness (at most 0.7), muted unfocused, in background, frozen or with sound off; the forge's anvil loop moves into its building.json, ending the hard-coded pair of sonVillage.ts
- 2026-11-12T10:23:11.397Z full suite green at a17a34d9e
- 2026-11-12T11:40:46.185Z G6-24 done at b94f416a6: runtime/useWave.ts: planWave once per wave boundary, after ready() and never before the first frame; ends, waveSinceMount, the last session key celebrated and facing overrides live in villageRuntime.ts and survive a remount; sessionCompleted makes the next wave a party once per key; under reduced motion the party is partyGathering, 20 s still; a change of light, village level or drawn stages outside a growth is held until the next rest pose (the wave boundary) and applies at once when the clock is stopped
- 2026-11-12T11:50:04.545Z full suite green at 95129e5b0
- 2026-11-12T11:50:04.547Z G6-20 answered by Guillaume, back in the queue
- 2026-11-12T13:36:48.918Z G6-20 done at 9b86904e9: Inhabitants placed in composeScene: src/engine/behaviour/placements.ts reads placements/inhabitants.json (3 at village level 1 to 12 at level 12, the trade of the nearest building, ground places, rest poses, talking pairs as one box, the small stories, no cell more than 30 % hidden) and the reduced-motion party (partyGathering: everyone on the square); png draws them; the engine baselines re-captured
- 2026-11-12T14:35:23.213Z G6-34 done at e2d502e36: The nine rest poses as actor sheets: each rest pose of placements/inhabitants.json (repos_balaie, repos_dort, ...) is registered as an actor sheet with its anchor and size in the generated content, an inhabitant body visual becomes <role>.<pose> in composeScene, png and the app, and traits.tap is a plain mask key again; the engine baselines re-captured
- 2026-11-12T14:38:27.951Z review added Slot parts reach the app: the element images (gags, teasers) a reachable ladder rank shows join the app and dev indexes, hand.json points join the generated building content, composeScene puts each non-body part's box (map dp) on its SlotPart, and png and EntityView both draw a part at that box; The camera frames the built village again: frameScene fits the box of the shown buildings' poses with a margin from layout.json (the legacy cadrage rule), not Scene.bounds, which is the whole island at every level; VillageMap, the atelier render and engine png use that one frame; the look captures re-taken for round 2 of G6-17, G5-22 and G4-19
- 2026-11-12T17:13:45.150Z G6-25 done at 969562316: Walkers and animals drawn: kinds/Actor.tsx moves walkers by transform only from the clock in a worklet and re-renders an actor only on a segment change, walk and walkBack sheets, walker shadows for their wave, animals in their slots; VillageMap passes the WavePlan to the Objects layer, which merges actor ranks at segment changes; the render audit compares the tree with budget(scene, plan, ...); baselines re-captured
- 2026-11-12T17:24:53.937Z full suite green at 342909cb5
- 2026-11-12T17:24:53.953Z run ended: stopped: STOP file
- 2026-11-12T17:50:42.774Z run started at 4672880bf, full suite green
- 2026-11-12T19:14:20.833Z G6-32 stopped on a question for Guillaume
- 2026-11-12T20:35:58.335Z R-22 done at 35a279784: Slot parts reach the app: the element images (gags, teasers) a reachable ladder rank shows join the app and dev indexes, hand.json points join the generated building content, composeScene puts each non-body part's box (map dp) on its SlotPart, and png and EntityView both draw a part at that box
- 2026-11-12T21:01:14.278Z full suite red: R-22 sent back, branch rewound to bf45ff4d2
- 2026-11-12T22:01:01.832Z R-22 stopped on a question for Guillaume
- 2026-11-12T22:01:05.038Z G6-32 answered by Guillaume, back in the queue
- 2026-11-12T23:50:55.522Z G6-32 done at 2c3eb0b16: Air and life details drawn: birds by day and fireflies by night in the Air layer from the WavePlan, G6-33's gestures applied in Actor.tsx's worklet with no added node, the door glow while a villager stands at a door; the render audit counts the air rows; baselines re-captured
- 2026-11-13T00:19:01.107Z full suite red: G6-32 sent back, branch rewound to 847a33372
- 2026-11-13T00:19:05.092Z R-22 answered by Guillaume, back in the queue
- 2026-11-13T00:38:30.880Z G6-32 stopped on a question for Guillaume
- 2026-11-13T01:27:02.890Z R-22 done at d8ce01158: Slot parts reach the app: the element images (gags, teasers) a reachable ladder rank shows join the app and dev indexes, hand.json points join the generated building content, composeScene puts each non-body part's box (map dp) on its SlotPart, and png and EntityView both draw a part at that box
- 2026-11-13T01:35:53.825Z full suite green at 6b00df55d
- 2026-11-13T01:35:53.827Z G6-32 answered by Guillaume, back in the queue
- 2026-11-13T02:35:37.718Z R-21 done at 39d586506: png and the app agree per drawn part: `engine agree` compares each entity part (<id>/<part> test ids for slot parts at their hand points, the body with contain fit from the art aspect, effect rest sheets at their anchor box), not only the entity host, and whichever renderer draws a part elsewhere is fixed
- 2026-11-13T02:45:25.270Z full suite green at 5bea20456
- 2026-11-13T04:39:19.729Z G6-32 done at 0ba626734: Air and life details drawn: birds by day and fireflies by night in the Air layer from the WavePlan, G6-33's gestures applied in Actor.tsx's worklet with no added node, the door glow while a villager stands at a door; the render audit counts the air rows; baselines re-captured
- 2026-11-13T04:48:05.875Z full suite green at a152dea2b
- 2026-11-13T05:57:39.199Z G6-26 done at c49fe23d3: Tap a villager: pick hands the actor to the screen, the villager turns in 180 ms (a facing override in the runtime store, held until its next walking segment, never a plan change) and the bubble shows a daily line villagers.<role>.<moment> with its tail
- 2026-11-13T06:23:52.752Z full suite red: G6-26 sent back, branch rewound to a152dea2b
- 2026-11-13T07:01:55.184Z G6-26 done at a40a21660: Tap a villager: pick hands the actor to the screen, the villager turns in 180 ms (a facing override in the runtime store, held until its next walking segment, never a plan change) and the bubble shows a daily line villagers.<role>.<moment> with its tail
- 2026-11-13T07:10:40.704Z full suite green at f29a36e04
- 2026-11-13T08:39:35.673Z G6-30 done at 754c397a0: The growth moment on screen: during the moment step the Building kind plays the stage moment (1 000 ms: light behind the body, old stage and scaffold to ink, the 200 ms swap to the new silhouette with a small overshoot, lights on in the black mass, colour back) or the rank beat (450 ms: the new piece in ink with a small light, colour back, body still), and the dark dust at the footprint corners, all from the clock in worklets; the moment plays only when useGrowth is given moment: true (VillageScene passes MOMENT_CONTRE_JOUR), otherwise a clean swap
- 2026-11-13T08:48:44.793Z full suite green at 2461d3129
- 2026-11-13T08:52:43.726Z review added A tap's turn ends: a Facing whose hold is over is removed from villageRuntime.facing and its Mirror unmounts, a new day or a reset clears the inhabitants' facings and tells the actors, and VillageMap's onTap carries usePick's anchor in its type; One segment walk for the drawn, the picked and the planned walker: a scalar worklet in src/engine/behaviour/plan.ts that pointAt, pick.ts traderFeet, Actor's worklet and usePick all call; components/village/engine/kinds/coord.ts deleted; The growth moment's render computes nothing and its costs are true: dust corners and the moment's entities reach Moment.tsx and Overlay.tsx as data (no project() or find() in a render body), MOMENT_COSTS declares the light Svg at its real size and the opacity hosts, the stage body swaps from the moment clock and not a JS setTimeout
- 2026-11-13T08:52:45.606Z run ended: stopped: STOP file
- 2026-11-13T09:37:06.454Z run started at fc925f25c, full suite green
- 2026-11-13T10:26:58.700Z G6-31 attempt 1 failed
- 2026-11-13T11:52:07.358Z G6-31 done at 6241f5c74: The pulse and the quiet village: after the moment a pulse of light crosses the improved buildings, nearest first (the planOnde rule of revelation.ts: delay by distance, IMPACT_MS, FRONT_MS, PORTEE_DP), and from the tap until the pulse has crossed the map shows no night lights, trade effects, claim glows or glints; then the camera goes back to the view the player had before the growth (not after a drag, once on a skip)
- 2026-11-13T12:03:30.775Z full suite green at 5a2eebd9a
- 2026-11-13T12:28:14.256Z G6-27 stopped on a question for Guillaume
- 2026-11-13T12:28:51.839Z G6-28 stopped on a question for Guillaume
- 2026-11-13T12:30:18.237Z R-23 stopped on a question for Guillaume
- 2026-11-13T15:23:59.077Z R-24 attempt 1 failed
- 2026-11-13T15:24:03.451Z G6-27 answered by Guillaume, back in the queue
- 2026-11-13T15:24:03.451Z G6-28 answered by Guillaume, back in the queue
- 2026-11-13T15:24:03.452Z R-23 answered by Guillaume, back in the queue
- 2026-11-13T16:21:10.791Z G6-27 stopped on a question for Guillaume
- 2026-11-13T16:38:33.179Z G6-28 stopped on a question for Guillaume
- 2026-11-13T16:38:37.559Z G6-27 answered by Guillaume, back in the queue
- 2026-11-13T19:02:11.221Z G6-27 done at 2c88830ce: The per-wave hidden-work guards: with fake timers over full waves, React commits at most 1 + legs per wave and 0 between waves and after life, at most 3 host nodes per walker change props around a segment change, planWave once per wave and composeScene once per (state hash, quality)
- 2026-11-13T19:14:29.419Z full suite green at e900b562d
- 2026-11-13T19:14:29.421Z G6-28 answered by Guillaume, back in the queue
- 2026-11-13T19:14:33.002Z run ended: stopped: STOP file
- 2026-11-13T19:30:32.906Z run started at a90098d3f, full suite green
- 2026-11-13T20:51:17.804Z G6-28 done at 36ba6920a: Today's growth tests rewritten against the new path: docs/architecture/engine/growth-tests.md maps each behaviour pinned by iso-croissance-duree, iso-revelation, iso-revelation-sequence, iso-chantier, iso-moment, iso-montee-base, iso-village-rang-on, iso-village-rang-off and village-claim to the village-engine test that now holds it, and __tests__/village-engine-growth-parity.test.tsx adds every one no G6 test holds yet; the legacy suites stay until G8 deletes their code
- 2026-11-13T21:39:29.095Z full suite red: G6-28 sent back, branch rewound to a90098d3f
- 2026-11-13T22:03:49.542Z G6-28 done at ca94df7a7: Today's growth tests rewritten against the new path: docs/architecture/engine/growth-tests.md maps each behaviour pinned by iso-croissance-duree, iso-revelation, iso-revelation-sequence, iso-chantier, iso-moment, iso-montee-base, iso-village-rang-on, iso-village-rang-off and village-claim to the village-engine test that now holds it, and __tests__/village-engine-growth-parity.test.tsx adds every one no G6 test holds yet; the legacy suites stay until G8 deletes their code
- 2026-11-13T22:33:04.601Z full suite red then green at e3a209f38: a flaky test, see the gate logs
- 2026-11-13T22:33:04.601Z full suite green at e3a209f38
- 2026-11-13T23:35:36.401Z R-23 stopped on a question for Guillaume
- 2026-11-14T00:12:15.511Z R-24 done at f67ee1f79: Rest figures and animals stand on the ground: a contact shadow under every inhabitant at rest and every animal, drawn by png and the app alike, and the figure seated on the stone block under the water wheel moved to a ground place; figure-sized crops by day and night for the next look
- 2026-11-14T00:23:31.327Z full suite green at d1aafdbe4
- 2026-11-14T00:23:31.329Z R-23 answered by Guillaume, back in the queue
- 2026-11-14T02:58:34.349Z R-23 done at 6f582ed5f: The camera frames the built village again: frameScene fits the box of the shown buildings' poses with a margin from layout.json (the legacy cadrage rule), not Scene.bounds, which is the whole island at every level; VillageMap, the atelier render and engine png use that one frame; the look captures re-taken for round 2 of G6-17, G5-22 and G4-19
- 2026-11-14T03:12:49.912Z full suite green at d2c5e5192
- 2026-11-14T03:14:47.079Z R-27 stopped on a question for Guillaume
- 2026-11-14T04:54:41.565Z R-28 done at e4bc0420d: The old man asleep at the fire sits against a wall: the old_man_asleep story's seats move from [11,9],[12,10] (air behind) to walled cells, the generated mirror is regenerated, and the shortcut and the test exemption go
- 2026-11-14T05:11:10.345Z full suite green at e58b01496
- 2026-11-14T05:11:10.347Z R-27 answered by Guillaume, back in the queue
- 2026-11-14T05:27:21.604Z R-25 done at 633bcb737: A tap's turn ends: a Facing whose hold is over is removed from villageRuntime.facing and its Mirror unmounts, a new day or a reset clears the inhabitants' facings and tells the actors, and VillageMap's onTap carries usePick's anchor in its type
- 2026-11-14T05:46:40.314Z full suite green at 46aa05e11
- 2026-11-14T06:19:51.532Z R-26 stopped on a question for Guillaume
- 2026-11-14T06:39:33.756Z R-29 done at 4fd6cd4a8: png draws a light pool and a hearth as the app does: a radial gradient from 0.3 at the heart to 0 at the edge, not a flat ellipse at 0.3
- 2026-11-14T07:00:43.905Z full suite green at e0ed2e3e4
- 2026-11-14T07:00:43.907Z R-26 answered by Guillaume, back in the queue
- 2026-11-14T08:51:57.240Z R-30 done at 2299abafa: png draws every night light the app draws: the small lantern points (two by the oak at levels 6 and 12), a lit villager's glow and the door glows, at the app's place, size and opacity
- 2026-11-14T09:09:33.351Z full suite green at 2f73a162a
- 2026-11-14T09:11:43.602Z review added One source for the night lights: door stops, the wave input, the glow and firefly sizes, the pool heart opacity and the firefly rule live in src/engine, imported by the app and by png alike, and the source-reading tie tests go
- 2026-11-14T09:24:15.222Z R-27 done at 5acd293c1: The growth moment's render computes nothing and its costs are true: dust corners and the moment's entities reach Moment.tsx and Overlay.tsx as data (no project() or find() in a render body), MOMENT_COSTS declares the light Svg at its real size and the opacity hosts, the stage body swaps from the moment clock and not a JS setTimeout
- 2026-11-14T09:41:48.219Z full suite green at 4af641fe5
- 2026-11-14T11:03:09.520Z R-26 done at 9015b7ce5: One segment walk for the drawn, the picked and the planned walker: a scalar worklet in src/engine/behaviour/plan.ts that pointAt, pick.ts traderFeet, Actor's worklet and usePick all call; components/village/engine/kinds/coord.ts deleted
- 2026-11-14T11:20:49.088Z full suite green at a84ad4705
- 2026-11-14T12:04:06.247Z R-31 stopped on a question for Guillaume
- 2026-11-14T13:07:53.683Z plan wave 3 adopted: 185 tasks (round 3)
- 2026-11-14T13:07:58.304Z R-31 answered by Guillaume, back in the queue
- 2026-11-14T16:30:42.733Z G7-01 done at 6605d694d: Rung 0 sees the open's cost: budget counts the path views (RNSVGPath and RNSVGGroup hosts) and the Svg area drawn in the first frame, in screens, per kind from costs.ts (ground and road rows from the path counts of the entities they draw, never a constant), with ceilings in quality.json at today's measured value; the render audit holds the mounted tree to both
- 2026-11-14T16:48:39.027Z full suite green at dd66e5702
- 2026-11-14T16:48:40.915Z R-31 attempt 1 failed
- 2026-11-14T17:52:22.847Z R-31 stopped on a question for Guillaume
- 2026-11-14T18:39:25.433Z G7-07 done at 93f57678a: perf.sh tells a stuffed queue from a slow frame and runs on an emulator: each pan pass records the frame timeline's jank types (Buffer Stuffing apart from App Deadline Missed) and summary.md shows both; every `[bati-perf] <name>` mark is tabulated by its name; `--emulator` runs the same phases on an AVD into docs/architecture/engine/perf/emulator/<avd>/<stamp>/; scripts/iso/perf-emulator.sh (the .perf build, install, perf.sh --emulator, compare) and scripts/iso/perf-compare.mjs (red on a regression over 15 % twice in a row against the same AVD) are the device gate's commands
- 2026-11-14T18:59:33.740Z full suite green at 63c39adc0
- 2026-11-14T18:59:33.742Z R-31 answered by Guillaume, back in the queue
- 2026-11-14T21:13:09.916Z R-31 done at 269f07105: One source for the night lights: door stops, the wave input, the glow and firefly sizes, the pool heart opacity and the firefly rule live in src/engine, imported by the app and by png alike, and the source-reading tie tests go
- 2026-11-14T21:31:12.398Z full suite green at 3a6fd2c52
- 2026-11-14T22:50:51.131Z G7-02 done at 4ad17bc1e: CLI `profile --level <n> --light <l> [--without <layers>] [--update]`: the time of each step (content load, each phase of composeScene through an optional timer in ComposeOptions, planWave, budget) as a median of 5 normalised by a calibration loop of the same run, and the counters of each layer (views, Svg, path commands, drawn area in screens, decoded MB, animated hosts), against the committed docs/architecture/engine/profile.json; exit 1 on a step 25 % slower or a counter above its reference
- 2026-11-14T23:13:57.187Z full suite green at b4cab181d
- 2026-11-15T00:58:59.066Z G7-03 done at dda9e4037: The same layer switch on every rung: `bati://dev-iso?hide=ground,air` hides layers on the dev route through the VillageMap prop that the bridge's show() drives, both reading LayerId from kinds.ts LAYERS like `profile --without`; and the mount carries the ceiling's `ponytail:` note (v1 mounts the whole 29 x 29 map, a larger map is the trigger for zones around the camera)
- 2026-11-15T01:17:45.221Z full suite green at 3495a4865
- 2026-11-15T05:14:04.181Z G7-04 done at 9a8cb0d97: The open's fix, first half: tools/engine/generate-ground-raster.ts bakes every static vector path of the world and ground layers (ground tiles, pebbles and rim, fields and furrows, roads and the paved square, the stream ribbon) per village level, light and biome into lossless webp tiles of at most 1024 px with png's rasteriser, deduplicated by hash, behind a lazy accessor groundRasterAt(level, light) that index.node.ts, index.app.ts, index.dev.ts and components/village/engine/content.ts re-export; same content, same bytes
- 2026-11-15T05:34:09.509Z full suite green at d17716fd0
- 2026-11-15T05:35:44.667Z review added profile measures the village a phone opens: counters with the first wave's plan at budget's own density, a counter below its reference fails as stale, and --without times compose with those layers off; The ground bake fails loudly and runs once: levels from the content, an unresolved floor token throws, and npm run content no longer runs every generator twice
- 2026-11-15T05:40:36.770Z G7-05 stopped on a question for Guillaume
- 2026-11-15T10:21:21.439Z G7-11 done at e92f2104d: A definition holds no position, in content: every building's cell leaves building.json `plot` for `placements: [{ building, at }]` in map/layout.json (in place of its `plots` table, today a second copy of the same cells), the old_man_asleep story's seats leave placements/inhabitants.json for map/places.json, tools/engine and paliers.py read and write them there, and the generated indexes stay byte-identical; __tests__/engine-content-no-coordinate.test.ts fails on an absolute cell under buildings/, actors/, behaviours/, placements/, life/ or effects/
- 2026-11-15T10:41:19.963Z full suite green at c93a19419
- 2026-11-15T10:41:19.966Z G7-05 answered by Guillaume, back in the queue
- 2026-11-15T12:44:48.113Z G7-17 done at a7d4ce471: The smallest valid building: building.json's schema gives every field but id, footprint and stages its default (no add-on, no gag, no teaser, no sound, banner true, perch false, scale 1, passable empty, ...), the 21 files state only what differs (no `"guardian": null`, no empty list), a three-field fixture building validates, and the generated indexes stay byte-identical
- 2026-11-15T13:05:04.056Z full suite green at 6a9377d06
- 2026-11-15T13:05:06.009Z G7-05 stopped on a question for Guillaume
- 2026-11-15T17:33:13.444Z G7-19 attempt 1 failed
- 2026-11-15T17:33:18.819Z G7-05 answered by Guillaume, back in the queue
- 2026-11-15T19:14:57.435Z G7-19 done at eb8ac43ca: Points come from the blockout: each folder's masks.json holds the export's named points (door, chimney, hearth, window*, clanMark) and each stage's contact polygon beside the masks, building.json loses `measure`, hand.json only overrides or adds, a building with no hand.json is valid, scripts/bld/integrate.py writes masks.json that way; the generated content stays byte-identical
- 2026-11-15T19:32:59.047Z full suite green at f0ad7d16d
- 2026-11-15T20:10:27.825Z G7-05 stopped on a question for Guillaume
- 2026-11-16T00:55:01.874Z G7-22 done at 7c9aadc3d: `new villager <id> --as trade|inhabitant|animal`, the one door for a new character: the right file from the right template (actors/<id>.json with home and default places, styles, gesture and lines; a role in placements/inhabitants.json; life/<id>.json with one pose and its walk loop), its sheets' slots, its fr line keys and stubs in the five other languages that fail validate until written; tested against a temp root
- 2026-11-16T01:13:02.669Z full suite green at de702dfdf
- 2026-11-16T01:13:02.672Z G7-05 answered by Guillaume, back in the queue
- 2026-11-16T04:55:27.577Z G7-05 done at 7eb0f692b: The open's fix, second half: Ground.tsx and World.tsx mount one image per baked tile (contentFit contain, the decode size of decode.ts) in place of the static vector paths, png composites the same tiles, cast shadows stay vector; path views at level 12 fall, their ceiling and profile.json follow; the engine baselines re-captured under review/G7-05/
- 2026-11-16T05:14:50.493Z full suite green at 592160aa8
- 2026-11-16T09:30:03.108Z G7-12 attempt 1 failed
- 2026-11-16T09:30:09.767Z G7-06 attempt 1 failed
- 2026-11-16T09:30:15.310Z run ended: stopped: STOP file
- 2026-11-17T08:52:25.165Z run started at 55053758e, full suite green
- 2026-11-17T10:37:20.071Z G7-12 done at 19be9c911: One position in the generated content too: the generated building modules lose `plot`, and every reader in src/engine and tools/engine takes a building's cell from the map's placements (through mapMeta or mapAt); composeScene, the plans and png output stay byte-identical
- 2026-11-17T10:55:00.895Z full suite green at a0704146b
- 2026-11-17T11:16:41.857Z G7-06 done at d9b5f80f5: A pan does no JS work: from the first touch to the end of the fling no React commit, no scheduleOnRN, no decode-size change and no new host, and the camera's animated style writes transform only; what still goes through a Fabric commit on every pan frame (traces.md: 136 mounts, one per frame) and what makes a gesture's first frames late are found and written in docs/architecture/engine/perf/pans.md, and removed where the code allows
- 2026-11-17T11:40:22.973Z full suite green at 7397d2fd6
- 2026-11-17T14:27:45.467Z G7-08 done at 8454fd759: The open's JS thread in parts: perfMarks adds `content` (eager modules evaluated), `compose` (first scene composed) and `plan` (first planWave) between mount and ready, the bridge returns them, and docs/architecture/engine/perf/open-js.md ranks the open's JS work at rung 0 (eager-graph evaluation, composeScene, first render and commit, first planWave, mask and lazy-module loads) from profile and jest, naming what to fix for the 611 ms of traces.md
- 2026-11-17T14:54:18.763Z full suite green at 5199f9198
- 2026-11-17T16:25:00.918Z G7-13 done at 228d54201: The engine proposes a place: `engine place <building>` lists the cells where a building fits (on the island at its plot's level, overlapping no footprint, wall or place, its largest shadow touching no other building or decor with the sails' sweep counted, a door whose footpath reaches a road), and validate checks the same rules on every placement of layout.json through the same module
- 2026-11-17T16:40:16.084Z full suite green at 93cb42bc6
- 2026-11-17T16:40:23.349Z G7-09 attempt 1 failed
- 2026-11-17T18:00:03.233Z G7-09 done at bc3e52d03: The rest dump under 3 s: the map leaves the accessibility tree for real, its root that carries importantForAccessibility no-hide-descendants and accessibilityElementsHidden surviving Fabric's view flattening (collapsable={false}), so uiautomator no longer walks the map's native views (M5: 564 nodes, 81 svg groups, 42 images inside, dump 3 426 ms against 3 s); a test holds every host of VillageMap under that one non-collapsable hidden root, and the Village tab exposes only its list and controls
- 2026-11-17T18:18:03.587Z full suite green at 8e6bb9afa
- 2026-11-17T19:00:38.400Z G7-14 stopped on a question for Guillaume
- 2026-11-17T19:00:42.477Z run ended: stopped: STOP file
- 2026-11-17T20:11:37.168Z run started at 8164c9761, full suite red
- 2026-11-17T20:11:37.170Z HALT: the full suite is red on the starting point, twice: fix it (see the last gate log), then rerun
- 2026-11-17T20:11:37.172Z G7-14 answered by Guillaume, back in the queue
- 2026-11-17T20:11:41.627Z run ended: stopped: the full suite is red on the starting point, twice: fix it (see the last gate log), then rerun
- 2026-11-17T20:34:41.245Z run started at 79fa8b97f, full suite green
- 2026-11-17T23:24:37.105Z G7-14 done at 48d3944a7: A building grounds itself, in the scene: map/dressing.json (a kit per ground kind: trodden earth, pieces and their density along the contact polygon) with its schema, and composeScene gives every building its skirt from its contact polygon, seeded by its id and cell (a `skirt` kind with its kind and cost rows: the earth patch in the ground layer, the pieces in objects, behind or in front of the body by the base); not drawn yet (zero-host cost rows, a kinds/index.ts row that renders nothing, no png body), so the render audit, agree and diff stay clean
- 2026-11-17T23:45:15.126Z full suite green at e9516d33c
- 2026-11-18T02:55:45.583Z G7-15 stopped on a question for Guillaume
- 2026-11-18T05:43:25.540Z R-32 done at 438f6e6f2: profile measures the village a phone opens: counters with the first wave's plan at budget's own density, a counter below its reference fails as stale, and --without times compose with those layers off
- 2026-11-18T06:43:36.167Z full suite red: R-32 sent back, branch rewound to f8d47dac5
- 2026-11-18T06:43:44.559Z G7-15 answered by Guillaume, back in the queue
- 2026-11-18T09:39:03.801Z R-32 done at d59a8b091: profile measures the village a phone opens: counters with the first wave's plan at budget's own density, a counter below its reference fails as stale, and --without times compose with those layers off
- 2026-11-18T09:59:53.195Z full suite green at 7238fa830
- 2026-11-18T12:23:56.673Z G7-15 done at 5aa450227: Skirts drawn: each building's earth patch rasterised at content build time into its own small day and night image (tools/engine/generate-skirts.ts, seeded by the building's id and placement), shipped in `art` and mounted with the building entity by a Skirt kind in the ground layer, never baked into the per-level ground tiles; the pieces drawn by the Skirt kind in the app and by png at their boxes, front pieces after the body; true cost rows and an exact render audit; the engine baselines re-captured, with day and night crops of three buildings' feet, under review/G7-15/
- 2026-11-18T13:16:48.303Z full suite red: G7-15 sent back, branch rewound to 0362920b3
- 2026-11-18T17:20:15.830Z G7-15 done at 90cd521b6: Skirts drawn: each building's earth patch rasterised at content build time into its own small day and night image (tools/engine/generate-skirts.ts, seeded by the building's id and placement), shipped in `art` and mounted with the building entity by a Skirt kind in the ground layer, never baked into the per-level ground tiles; the pieces drawn by the Skirt kind in the app and by png at their boxes, front pieces after the body; true cost rows and an exact render audit; the engine baselines re-captured, with day and night crops of three buildings' feet, under review/G7-15/
- 2026-11-18T17:42:53.108Z full suite green at 7910162d7
- 2026-11-18T17:42:53.165Z run ended: stopped: STOP file
- 2026-11-18T18:08:26.580Z run started at 9cf00df21, full suite green
- 2026-11-18T22:59:57.744Z G7-16 attempt 1 failed
- 2026-11-19T00:45:37.311Z G7-16 stopped on a question for Guillaume
- 2026-11-19T02:37:39.620Z R-33 done at 90c673e2e: The ground bake fails loudly and runs once: levels from the content, an unresolved floor token throws, and npm run content no longer runs every generator twice
- 2026-11-19T03:03:43.538Z full suite green at cab139206
- 2026-11-19T03:03:43.540Z G7-16 answered by Guillaume, back in the queue
- 2026-11-19T03:11:05.356Z R-34 stopped on a question for Guillaume
- 2026-11-19T03:11:10.571Z run ended: nothing can start: G7-10, G7-16, G7-18, G7-23, G7-24, G7-25, G7-26, G7-27 wait on blocked or human work
- 2026-11-19T03:40:49.502Z run started at 01c6d4c08, full suite green
- 2026-11-19T03:40:49.505Z R-34 answered by Guillaume, back in the queue
- 2026-11-19T05:05:10.093Z R-34 stopped on a question for Guillaume
- 2026-11-19T05:05:16.292Z run ended: nothing can start: G7-10, G7-16, G7-18, G7-23, G7-24, G7-25, G7-26, G7-27 wait on blocked or human work
- 2026-11-19T05:36:14.502Z run started at a0f0ae16b, full suite green
- 2026-11-19T05:36:14.505Z R-34 answered by Guillaume, back in the queue
- 2026-11-19T06:26:24.482Z R-34 stopped on a question for Guillaume
- 2026-11-19T06:26:30.554Z run ended: nothing can start: G7-10, G7-16, G7-18, G7-23, G7-24, G7-25, G7-26, G7-27, R-35 wait on blocked or human work
- 2026-11-19T06:53:05.766Z run started at dc24ecba7, full suite green
- 2026-11-19T06:53:05.768Z R-34 answered by Guillaume, back in the queue
- 2026-11-19T08:22:53.404Z R-34 done at 56d9eb48b: profile's budget step holds under load: a stale reference told apart from a noisy estimator, then a measure that passes 5 of 5 on the base under load, LIMIT unchanged
- 2026-11-19T08:45:38.731Z full suite green at b854dfa12
- 2026-11-19T08:45:38.760Z run ended: stopped: STOP file
- 2026-11-19T09:47:38.902Z run started at e2f4b22a0, full suite green
- 2026-11-19T11:56:58.679Z run started at f977834ff, full suite red
- 2026-11-19T11:56:58.682Z HALT: the full suite is red on the starting point, twice: fix it (see the last gate log), then rerun
- 2026-11-19T11:56:58.719Z run ended: stopped: the full suite is red on the starting point, twice: fix it (see the last gate log), then rerun
- 2026-11-19T12:23:52.922Z run started at 5f3115c39, full suite green
- 2026-11-19T13:49:56.105Z G7-16 stopped on a question for Guillaume
- 2026-11-19T13:50:00.217Z run ended: nothing can start: G7-10, G7-18, G7-23, G7-24, G7-25, G7-26, G7-27 wait on blocked or human work
- 2026-11-19T13:55:08.349Z run started at d992331b7, full suite green at 5f3115c39 (queue files only since)
- 2026-11-19T13:55:08.350Z G7-16 answered by Guillaume, back in the queue
- 2026-11-19T15:03:29.275Z G7-16 done at 847bab9db: Life follows the day: bandAt(date) in src/village/light.ts gives dawn, day, dusk or night beside lightAt; SceneInput.band and WaveInput.band are filled by VillageScene, useScene, useWave, scene-cmd, wave-cmd and png; actors, trade, inhabitants and life schemas take an optional byBand block (weights of places and poses, movers per wave), equal weights by default; without byBand every scene and plan is byte-identical to today's, and a weighted fixture changes them
- 2026-11-19T15:34:55.642Z G7-18 stopped on a question for Guillaume
- 2026-11-19T17:10:06.530Z G7-23 done at 7e3e989ca: png draws the WavePlan: at time t every trader at its plan position with its walk or idle sheet frame and its shadow, every animal in its loop, birds by day and fireflies by night, in depth order from mergeRanks, as the app draws them; `png --day <d> --wave <n> --t <ms>` picks the plan, and agree compares the actors' boxes too
- 2026-11-19T17:10:10.515Z G7-18 answered by Guillaume, back in the queue
- 2026-11-19T18:16:33.416Z G7-18 done at 44b8a881b: No untyped field in building.json: guardian, magic, site, sails and nightSprites get schemas with named keys (no z.json(), no loose record), field values in English (fenetre, drapeau, aile, eau, sousAiles, parJour renamed), and every reader (the generator, src/engine/scene, the lighting, png, the app kinds) follows; scenes and pixels unchanged
- 2026-11-19T22:00:00.740Z G7-27 stopped on a question for Guillaume
- 2026-11-20T00:06:21.949Z G7-24 done at b13924444: CLI `film --level <n> --from <ms> --to <ms> --step <ms> --out <file>`: a contact sheet of png frames of the same view at t, t + step, ..., on one image, each cell labelled with its t in the 5x7 font, the WavePlan of that day and wave drawn at each instant (walkers on their segments, sheets at their frame, effects at their phase)
- 2026-11-20T00:06:25.829Z G7-27 answered by Guillaume, back in the queue
- 2026-11-20T00:44:31.505Z G7-27 done at 7ec80ca54: A building is good by default: one with a resolved `chimney` point (masks.json, or hand.json overriding) and no `effects` stated gets the smoke.chimney candidate at it, one with `window*` points and no `lights` stated gets a window light at night on each; one function where the generator parses the building, proven on the three-field fixture with masks.json points
- 2026-11-20T02:50:25.479Z G7-25 done at c8ca26b8f: `check building <id>` and `check actor <id>`: validate for that id, the budget delta it causes, a png of it in its place by day and by night beside the JSON, and the measurable rows of the style bible on those two images (value range, near-black share, warm accent share, largest flat colour, skirt present, nothing floating) against the committed docs/architecture/engine/look.json, one verdict, exit 0 or 1, `--update` re-bases
- 2026-11-20T02:52:15.957Z G7-10 done at ea9e11055: Every static ceiling re-based on what this engine measures: quality.json and ratchets.json at the measured value plus a small margin, the first wave's plan counted (budget-cmd passes it), budgets at densities 2.0, 2.625 and 3.0 with 3.0 the default (the reference phone's 480 dpi), a decoded-MB ceiling per zoom level set from M5's PSS, and the render audit reading an engine key of ratchets.json (the legacy `views` stays for engine-ratchets until G9)
- 2026-11-20T04:23:21.374Z G7-26 attempt 1 failed
- 2026-11-20T04:37:38.905Z full suite green at 68c7cd807
- 2026-11-20T04:37:38.919Z run ended: stopped: STOP file
- 2026-11-20T04:52:35.046Z run started at f08632c26, full suite green
- 2026-11-20T07:38:18.526Z G7-26 attempt 2 failed, BLOCKED
- 2026-11-20T07:38:22.606Z run ended: every task is done or waiting
- 2026-11-20T07:39:34.715Z run started at ea786c24d, full suite green at f08632c26 (queue files only since)
- 2026-11-20T08:21:14.494Z G7-26 done at 9c87591a9: The loop budget and the clock-tied tests: __tests__/engine-loop-budget.test.ts times png, film (20 frames), profile and check on the level-12 fixture and fails one above 10 s; the tests that read the real clock or chance are fixed at their source (p2p-meeting's changed byte, every suite that renders a component reading new Date() or Date.now() for the light or the day pins the time and runs at noon and at 23:30)
- 2026-11-20T08:59:20.995Z full suite red then green at 324737dcd: a flaky test, see the gate logs
- 2026-11-20T08:59:20.996Z full suite green at 324737dcd
- 2026-11-20T09:39:22.781Z plan wave 4 adopted: 221 tasks (round 3)
- 2026-11-20T10:44:13.289Z G8-28 done at 0b9648453: The initial quality level from the device: a memory-class function in the local Kotlin module modules/bati-save (ActivityManager.isLowRamDevice and MemoryInfo.totalMem, no permission, no .so, no expo-device) with its JS wrapper, and src/engine/quality/levels.ts initialLevel({ lowRam, totalMemBytes }): lite on a low-RAM class or under 4 GB, rich otherwise
- 2026-11-20T12:33:58.953Z G8-01 attempt 1 failed
- 2026-11-20T13:41:56.421Z G8-02 done at 04075c8eb: `check map --level <n> --light <l>`: the measurable §13 rows on the map at its opening frame (row 1 largestFlat, row 2 villageWidth, row 3 valueRange, row 4 nearBlack, row 5 warmAccent, row 10 cornersClosed), each with its value, its §13 target, whether it meets it and its reference in look.json `map:<n>:<light>`; exit 1 only when a row is worse than its reference, `--update` re-bases
- 2026-11-20T13:58:27.107Z full suite green at 1706cb9f1
- 2026-11-20T13:58:27.123Z run ended: stopped: STOP file
- 2026-11-20T14:19:01.992Z run started at 61f0a5280, full suite green
- 2026-11-20T14:47:24.773Z G8-01 done at 9f5815195: The day rays out and the style bible's §13 settled: the `rays` entity leaves both renderers (lighting, Ambiance.tsx, png, its cost row, agree), the style bible and the rubric take the three rulings of DECISIONS 2026-11-17, and the day baselines move once
- 2026-11-20T16:48:14.555Z G8-29 stopped on a question for Guillaume
- 2026-11-20T16:49:20.684Z G8-29 answered by Guillaume, back in the queue
- 2026-11-20T17:42:51.950Z G8-29 done at 83e6200de: The quality level stored and used: villageQualityLevel = { level, source, appVersion, device: { model, ramClass } } in user_preferences, in DEVICE_LOCAL_PREFERENCES and out of MERGED_PREFERENCES, ignored on a device that does not match, its data rule in docs/testing/data-rules.md; VillageScene passes it to the map (no more `quality: "rich"` literal), live levers at a rest pose, open levers at the next cold open, onQualityChange written by the screen
- 2026-11-20T17:52:27.912Z G8-03 done at 5b3a15cfd: The world's 21 painted terrain tiles get a reader in the new engine: their places written in content/village/map/, composeScene emits a `terrain` kind in the world layer from art.json's world group (dropped by inProduction while production: false), World.tsx and png draw it, its kind and cost rows counted; no pixel moves while the art is off
- 2026-11-20T18:25:27.183Z G8-30 attempt 1 failed
- 2026-11-20T18:54:00.318Z G8-04 stopped on a question for Guillaume
- 2026-11-20T18:55:09.773Z G8-04 answered by Guillaume, back in the queue
- 2026-11-20T19:13:13.449Z G8-30 done at 6d480723a: The setting "Village animations: rich, lite" in app/settings.tsx, its copy under village.engine.* in the six locales (tu, no em dash), writing the stored level with source "setting", which overrides the device's initial level
- 2026-11-21T03:02:13.427Z G8-06 done at 2758414c5: Step 1, the level 1 skeleton: the roads stop reading as a maze of rectangular loops (fewer than 5 independent loops in the level 1 network, 11 today) and the stream stops being one straight line, every door still reaching a road; every later level moves with it and is re-captured
- 2026-11-21T03:43:59.440Z G8-04 stopped on a question for Guillaume
- 2026-11-21T03:45:05.746Z G8-04 answered by Guillaume, back in the queue
- 2026-11-21T09:31:37.979Z G8-09 stopped on a question for Guillaume
- 2026-11-21T09:32:45.311Z G8-09 answered by Guillaume, back in the queue
- 2026-11-21T09:53:25.185Z G8-04 stopped on a question for Guillaume
- 2026-11-21T09:54:32.423Z G8-04 answered by Guillaume, back in the queue
- 2026-11-21T11:11:15.570Z G8-09 stopped on a question for Guillaume
- 2026-11-22T21:51:21.861Z run started at 3f67b52c6, full suite green at f2da8c56e (queue files only since)
- 2026-11-22T23:43:17.855Z G8-04 stopped on a question for Guillaume
- 2026-11-22T23:44:24.271Z G8-04 answered by Guillaume, back in the queue
- 2026-11-23T00:22:31.444Z G8-09 answered by Guillaume, back in the queue
- 2026-11-23T05:18:12.905Z G8-19 done at 4c558179a: Building effects in the scene: src/engine/effects/resolve.ts resolveEffects gives every building entity its traits.effects from building.json `effects` and the presets (use, kind, family, cost, count, gated by from and until, each at its point in map dp), composeScene carries them, and engine-building-defaults' test.todo becomes its assertion
- 2026-11-23T06:26:12.572Z G8-04 stopped on a question for Guillaume
- 2026-11-23T06:27:20.233Z G8-04 answered by Guillaume, back in the queue
- 2026-11-23T09:39:10.115Z G8-09 attempt 1 failed
- 2026-11-23T09:58:23.269Z full suite green at ee8da9cd2
- 2026-11-23T09:58:23.289Z run ended: stopped: STOP file
- 2026-11-23T10:20:03.658Z run started at 04fc98792, full suite green at 04fc98792 (queue files only since)
- 2026-11-23T13:01:58.268Z G8-04 stopped on a question for Guillaume
- 2026-11-23T13:23:11.954Z G8-04 answered by Guillaume, back in the queue
- 2026-11-23T14:22:23.587Z G8-09 done at 429e5e8f7: No wave actor in mid-air: the trader standing on the watchtower crane's hoisted stone at level 12 (day 3, wave 0, t 7500) is fixed at its source, a property test holds every trader and ground animal (hens, mice) on a ground cell of the island at every level and every other animal on its own home (the cat on its wall, birds on their perches, fireflies and the dragon in the air or the lair), and the two hens and the cat of G7-23's README are shown drawn
- 2026-11-23T17:58:32.695Z run started at c011d7466, full suite green
- 2026-11-23T21:36:48.981Z G8-04 attempt 1 failed
- 2026-11-24T03:57:34.209Z G8-04 done at 87300a0f0: Step 0, the art that exists switched on: every painted piece of art.json's camp, decor, forest and world groups (60 today, every path not under blockout/) becomes production: true, the new map's painted layers on by default on the Village tab and the dev route, budgets re-based with reasons; levels 1, 6 and 12 by day and night captured with `check map`, for Guillaume's step-0 verdict
- 2026-11-24T03:57:42.646Z G8-05 waiting for Guillaume
- 2026-11-24T04:03:08.597Z R-36 stopped on a question for Guillaume
- 2026-11-24T04:07:34.683Z G8-20 stopped on a question for Guillaume
- 2026-11-24T04:09:41.760Z G8-20 answered by Guillaume, back in the queue
- 2026-11-24T07:46:15.625Z G8-05 validated by Guillaume
- 2026-11-24T08:02:51.966Z G8-15 done at cc20d5381: The painting brief and its budget, written before any painting: docs/architecture/engine/paint-brief.md names every piece to paint (every art.json piece still off, step 0's rejects, night actor sheets, figures' accent and modelling, plinths at contact edges), the prompt rules (ink marks inside, no edge line, §13), and a size and decode budget per group from `budget`
