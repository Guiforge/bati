# G8-04: step 0, the art that exists switched on

The order of wave G8, step 0: every painted piece of `content/village/map/art.json`'s camp, decor, forest and world groups is `production: true` (60 pieces, 120 day and night images), and the new map's painted layers (`paintedGround`, `paintedForest`, `paintedDecor`) are on by default on the Village tab and the dev route (`peint` still turns one off). The 7 blockout decor pieces (`arbre_a`, `arbre_b`, `arbre_c`, `bosquet_a`, `bosquet_b`, `rochers_a`, `rochers_b`) stay off (G5-36). Nothing is painted and nothing is decided on the look here: this page is for Guillaume's step-0 verdict (G8-05).

## The files

| File | What it is |
| --- | --- |
| `diff-level-{1,3,6,9,12}-{day,night}.png` | `engine diff`'s images before `diff --update`: changed pixels in red over the dimmed old baseline. Changed share: level 1 77.9 %, 3 78.1 %, 6 78.2 %, 9 74.4 %, 12 74.3 % by day (night within 0.2 point). Nearly everything off the island is red: the painted terrain now shows wherever the flat floor was. |
| `level-{1,6,12}-{day,night}.png` | The atelier (the app's own renderer on the web), the new engine baselines (`render --map`, 1079 x 2399), reduced to 256 colours to stay under 2 MiB; the full-colour files are `baselines/engine/level-*.png`. |
| `png-level-{1,6,12}-{day,night}.png` | `engine check map --level N --light L`, the Node renderer (`png`), same frame (6 and 12 reduced to 256 colours where over 2 MB). |

## Every piece now on

| Group | Count | Pieces |
| --- | --- | --- |
| camp | 5 | `caisses_2`, `lanterne_1`, `sacs_de_grain_2`, `tas_de_bois_2`, `tonneaux_1` |
| decor | 25 | `bottes_de_foin_1`, `bottes_de_foin_2`, `caisses_1`, `charrette_1`, `charrette_cassee_1`, `chat_1`, `cloture_1`, `epouvantail_2`, `etal_1`, `lanterne_2`, `linge_1`, `menhir_1`, `menhir_2`, `menhir_3`, `pecheur_1`, `potager_1`, `poteau_indicateur_1`, `poulailler_2`, `ratelier_1`, `ratelier_2`, `renard_1`, `sacs_de_grain_1`, `sacs_de_grain_3`, `tas_de_bois_1`, `tonneaux_3` |
| forest | 9 | `bord_coniferes`, `bord_crete`, `bouleaux`, `dense`, `feuillus`, `melangee`, `sousbois_1`, `sousbois_2`, `sousbois_3` |
| world | 21 | `terrain_00`, `terrain_01`, `terrain_02`, `terrain_10`, `terrain_10.t4-6`, `terrain_11`, `terrain_11.t4-6`, `terrain_12`, `terrain_12.t4-6`, `terrain_20`, `terrain_20.t4-6`, `terrain_21`, `terrain_21.t4-6`, `terrain_22`, `terrain_22.t4-6`, `terrain_30`, `terrain_30.t4-6`, `terrain_31`, `terrain_31.t4-6`, `terrain_32`, `terrain_32.t4-6` |

Camp and decor are the props (`assets/images/village/iso/accessoires/`), forest the six masses and three undergrowth strips (`foret/`), world the 12 ground tiles and their 9 `t4-6` bands (`sol/`). All are FLUX 3 Image (Black Forest Labs, `flux-3-image`), each traced in `scripts/provenance.json` to its sidecar or generating script; every night file is graded from its day file.

## What looks wrong in place (for Guillaume to look at)

Looked at whole with Read: all twelve captures, atelier and png, levels 1, 6 and 12 by day and night, and the ten `diff` images. The points below hold on each of them unless said.

1. **The island sits on the painted terrain, with no straight seam across the frame.** The baked island raster (G8-03) used to be a full-width rectangle of flat olive drawn over the world terrain, cut by two straight horizontal seams (§13 row 7). It is now baked with the island's cells, rim and plinth shadow only, transparent elsewhere (`src/engine/scene/ground.ts` `buildTile`, `tools/engine/generate-ground-raster.ts`), so the terrain runs under and round the island at every level, day and night. The island's own edge is its rim of rounded bushes, never a line. **Look at the rim against the terrain**: the island's lawn is a cooler, darker green than the painted meadow round it, and the plinth shadow reads as a dark band under the rim (`level-12-day.png`, `png-level-6-day.png`). **Colour against the baked ground.**
2. **The painted terrain is a hexagon and a bottom rectangle inside a code-made mottle.** `terrain_00` to `terrain_32` are painted only in a hexagon round the island and a rectangle below it (the beauty corner); the rest of each tile is a blurred brown mottle. At levels 6 and 12 the frame shows the mottle as the whole top third, and the rectangle's two vertical edges as darker side bands at the bottom (level 12 atelier x about 0-75 and 1000-1079 from y about 1700). The terrain covers the whole frame width (its tiles span x -828 to 829 dp, wider than every frame): these bands are in the images themselves, and the hexagon's and rectangle's straight edges against the mottle are the only straight material edges left in the frame. Known for step 0, owned by G8-17 (the terrain edges). A thin flat olive band (the world floor above the top terrain row, about 35 px) sits at the very top at 6 and 12: known for step 0, owned by G8-07 (the band, the frame). **Seam, finish.** At level 1 the frame shows the mottle as four corner triangles cut by the hexagon's straight diagonals (`level-1-day.png`: top left from about (0, 320) to (465, 55), bottom left from about (0, 1880) to (440, 2100), the same on the right), by day and by night.
3. **The bottom rectangle is the beauty corner at another scale.** Its two cottages and the sheep pen are about the size of the village's houses although they sit off the island, and the road and flowers are drawn at a much finer grain than the island ground. **Scale.**
4. **Forest masses repeat in rows.** The same two or three masses (feuillus, bouleaux) recur at one size round the island at every level, now on the painted meadow instead of flat olive, with no undergrowth strip between them (`level-1-day.png` above all). Grounded, none floating. **Repetition.**
5. **Props are small and scattered.** Crates, barrels, the scarecrow, menhirs and the like are on: readable at level 1 (by the camp and the well), lost in the frame at 6 and 12. None seen floating. Three moved this round so the walkers' depth holds (below): `caisses_2` 7,11 to 7,12, `tonneaux_1` 8,12 to 6,12 (both camp, still by the fire), `cloture_1` 10,18 to 10,19 (the arena's fence). **Scale.**
6. **Night: colour against the baked ground.** Terrain and forest take a flat blue grade, but the island keeps a teal-green grade they do not share: its rim reads as a colour seam at night, and the forest and the bottom rectangle almost vanish into the blue (`level-12-night.png`, `png-level-6-night.png`, `png-level-1-night.png`). **Colour against the baked ground, night palette.**

## This round (2026-11-23): what the audit asked and what changed

- **§13 row 7, the seams (the MUST).** Fixed at the bake, as the supervisor's correction of 07:30 asked: no floor rectangle in the raster (`floor` dropped from `groundPngInput`, the tile's `rectPath` floor paint dropped from `buildTile`). The raster was re-baked (`npm run content`); the island band no longer has its two frame-wide seams. Row 7 is still worse than the merge base, which had no terrain at all: the world-floor band at the top at 6 and 12 and the straight edges of the painted terrain against its mottle (point 2, the row 7 line below). Guillaume waived row 7 for step 0 only (2026-11-23, 14:05, option A of `questions/G8-04.md`): the top band goes to G8-07, the terrain edges to G8-17.
- **The walker depth rule with the art on** (engine-behaviour-plan, both depth tests). Moving `caisses_2` off 7,11, the supervisor's answer, was not enough on its own: a district piece takes any freed grass cell, and `district.shop@7,11` gave the same 64 hits. A district piece now never stands on an inner path turn (a path behind it on both axes, `innerTurn` in `src/engine/scene/square.ts`; district counts unchanged, 25, 37 and 50 at levels 6, 9 and 12). `cloture_1@10,18` (4 hits, the same geometry) moved to 10,19, and `tonneaux_1@8,12`, which a champion route crossed once 7,11 was free, to 6,12. The art also made skirt pieces exist, and the well's back piece, sorted by the building's corner (the `shortcut:` of `skirt.ts`), sat ahead of `district.wall@6,14`, leaving a farmer no rank that fits (48 segments over 1000 seeds): `sortObjects` now moves each piece toward its own building past every entity it has no depth relation with (`src/engine/scene/order.ts`). Both source files are in `extra-writes.md`.
- **The OVER_PSS exception and G8-34.** Tied in code on both sides: the re-base rule's comment in `tools/engine/budget-cmd.ts` names G8-34, and `__tests__/engine-cli-budget.test.ts` holds the exception in `OVER_PSS` with a `ponytail:` line saying G8-34 deletes it.

## `check map` rows (png images only)

`check map` renders and measures with png alone; the atelier captures `level-<n>-<light>.png` have no rows of their own. They show the same framing (same scene, same camera), smaller: png renders 518 x 1150 at level 1, 832 x 1847 at 6 and 858 x 1905 at 12 against the atelier's 1079 x 2399, so pixel coordinates do not carry from one to the other, and `agree` holds the two renderers' boxes together.

Each cell: value (reference before this task, at the merge base 04fc98792, target band of the style bible §13). No row is worse than before this task; `check map --update` moved the six `map:*` references in `look.json` to these values.

| Image | cornersClosed | largestFlat | nearBlack | valueRange | villageWidth | warmAccent |
| --- | --- | --- | --- | --- | --- | --- |
| png-level-1-day | 0.000 (0.000, misses [2, 4]) | 0.119 (0.638, misses [0, 0.1]) | 0.000 (0.000, misses [0.12, 0.2]) | 0.208 (0.047, misses [0.25, 1]) | 0.911 (0.911, meets [0.6, 1]) | 0.064 (0.036, meets [0.05, 0.15]) |
| png-level-1-night | 0.000 (0.000, misses [2, 4]) | 0.272 (0.841, misses [0, 0.1]) | 0.001 (0.001, misses [0.12, 0.2]) | 0.077 (0.020, misses [0.25, 1]) | 0.911 (0.911, meets [0.6, 1]) | 0.000 (0.000, misses [0.03, 0.15]) |
| png-level-6-day | 0.000 (0.000, misses [2, 4]) | 0.194 (0.637, misses [0, 0.1]) | 0.000 (0.000, misses [0.12, 0.2]) | 0.206 (0.047, misses [0.25, 1]) | 0.918 (0.918, meets [0.6, 1]) | 0.035 (0.015, misses [0.05, 0.15]) |
| png-level-6-night | 0.000 (0.000, misses [2, 4]) | 0.400 (0.832, misses [0, 0.1]) | 0.008 (0.004, misses [0.12, 0.2]) | 0.097 (0.016, misses [0.25, 1]) | 0.918 (0.918, meets [0.6, 1]) | 0.001 (0.001, misses [0.03, 0.15]) |
| png-level-12-day | 0.000 (0.000, misses [2, 4]) | 0.198 (0.625, misses [0, 0.1]) | 0.000 (0.000, misses [0.12, 0.2]) | 0.205 (0.060, misses [0.25, 1]) | 0.918 (0.918, meets [0.6, 1]) | 0.039 (0.022, misses [0.05, 0.15]) |
| png-level-12-night | 0.000 (0.000, misses [2, 4]) | 0.398 (0.801, misses [0, 0.1]) | 0.012 (0.006, misses [0.12, 0.2]) | 0.101 (0.030, misses [0.25, 1]) | 0.918 (0.918, meets [0.6, 1]) | 0.002 (0.002, misses [0.03, 0.15]) |

What moved: the largest flat area falls by two thirds or more (0.63-0.84 to 0.12-0.40; level 1 by day is now 0.119, near its band), the value range is three to five times wider (day 0.05-0.06 to 0.21, night 0.02-0.03 to 0.08-0.10), the warm accent rises by day (level 1 inside its band), near black rises a little at night. Against the previous session's references (seams still in), largestFlat at 6 and 12 moved by 0.001 to 0.004, under `look.ts`'s TOLERANCE of 0.01: the largest flat area is now the top mottle (point 2), which shows a little more round the island's top since the olive rectangle went. Still out of band: full frame (row 1), corners closed (0), near black, value range under 0.25, warm accent at night and at levels 6 and 12 by day.

## Rows checked (style bible §13, rubric)

| Row | Verdict | What the captures show |
| --- | --- | --- |
| 1, full frame | better, not met | The flat olive rectangle is gone; the largest flat is the terrain's top mottle (0.19-0.40 at 6 and 12), 0.12 at level 1 by day. |
| 2, the village fills the frame | held | villageWidth 0.911-0.918 at every capture, unchanged from the merge base. |
| 3, three value tiers | better, not met | valueRange 0.21 by day (0.05-0.06 before), 0.08-0.10 at night (0.02-0.03). |
| 4, black is a colour | held or better, not met | nearBlack 0 by day as before, 0.001-0.012 at night (0.001-0.006 before). |
| 5, one accent family | better by day, not met at 6 and 12 or at night | warmAccent 0.064 / 0.035 / 0.039 by day (0.036 / 0.015 / 0.022 before); night 0-0.002 as before. |
| 6, the ground is drawn | better off the island | The painted terrain carries tufts, stones and flowers in ink where flat olive was; the island's own ground is unchanged. |
| 7, no material edge is a line | **waived for step 0** (Guillaume, 2026-11-23 14:05), known, not met | At 04fc98792 the frame was flat olive round the island's wavy rim, with no straight material edge. Now, with the terrain on, known and owned elsewhere: the flat world-floor band across the full width at the top at levels 6 and 12 (about y 0-40), **owned by G8-07** (the band, the frame); the painted terrain's straight edges against the code-made mottle, the hexagon's diagonals at every level (level 1: the four corners) and the bottom rectangle's vertical edges at x about 75 and 1000 at levels 6 and 12, **owned by G8-17** (the terrain edges). The island meets the terrain on its rim of bushes, and the two frame-wide seams across the island band are gone. |
| 8, nothing on a visible base | not changed | Skirt pieces show at building feet (the decor art). |
| 9, density | not changed | The island's props and districts are the same; decor props added off the paths. |
| 10, framed by content | not met | Content touches the top and bottom edges (terrain), the sides are terrain or mottle; cornersClosed stays 0. |
| 11, flat light sources | not changed | Windows, lanterns and the fire as before; `lanterne_1` and `lanterne_2` added. |
| 12, night palette | not met | Range up (0.077-0.101) but far under 0.25; little near black; warm lights only at windows, lanterns and the fire. |
| 13, small dark characters on a light path | not changed | Same walkers, same paths. |
| 14, depth from overlap | held | Bank, wall and bridge as before; the forest masses now overlap the terrain. |
| Rubric, finish | not met for the ground | The mottle round the painted terrain and the beauty corner's scale (points 2, 3) are what a player sees first off the island. |

## Budgets and perf model

Raised by design, by G7-10's margin rule on the new measured value; the reason for each is the painted hosts and their decodes:

- `distinctDecodePairs`: rich 58 to 70 (63 measured), standard 51 to 62 (56), lite 51 to 62 (56).
- `decodedMb` per zoom: rich [39.23, 108.93, 252.72, 283] to [97.96, 255, 418.67, 455.93] (89.05, 231.81, 380.60, 414.47 measured); standard [17.43, 48.5, 132.05, 157.4] to [43.55, 121.05, 280.57, 251.36] (39.59, 110.04, 255.06, 228.60); lite [9.83, 27.25, 74.32, 93.18] to [24.54, 68.04, 185.6, 174.01] (22.30, 61.85, 168.73, 158.24).
 Rich's two top zooms model 381 and 415 MB (ceilings 418.67 and 455.93 with the margin), above M5's 283 MB phone PSS: kept on the plain rule by Guillaume's answer to `questions/G8-04.md` section 2, answer item 3; G8-34 measures PSS at level 12 on the phone with the layers on. `profile.json` (12 day and night) re-based: world decodedMb 0 to 122.35, paintedForest 65 views and 10.36 MB, objects 142/147 to 174/177 views and 90.45 to 91.63 MB (camp and decor props and their skirt pieces, animatedHosts 11 to 13 by day); the budget step's ratio rose from about 5-6 to 16-19 because it now walks the terrain, forest and decor hosts (advisory, the phone decides).

`ratchets.json` `engineViews` 370 to 605: the level-12 host count measured by `village-engine-render-audit` is now 605 at night and 580 by day (370 and 348 before), and the ratchet is the night count itself, G7-10's convention, with no margin. It rose by the hosts the art now mounts: 65 `paintedForest` views, the 12 terrain tiles, the camp and decor props and their skirt pieces. It stays far under the legacy `views` 1410.


## The harness's changed-coverage run

`node tools/harness/coverage-changed.mjs feat/village-engine` (Node 26.13.1, 2026-11-23, on d4c358d4e plus this task, under a load average of about 20 from other projects): 260 suites, 5848 tests. Three red, each run again alone:

- `engine-cli-budget`, real: G8-09's plans moved two measured values since attempt 2, so two ceilings sat above the margin rule. Re-based (rich `decodedMb` zoom 3 455.93, lite `distinctDecodePairs` 62); green alone.
- `village-engine-hidden-work`, real in the probe: three seeds (level 6 days 13 and 17, level 12 day 16) put a rank lead at a half millisecond, which jest's ms timers fire a half step early, so a commit at a leg was counted as stray. The probe floors its leg times as the timers do; the assertion is unchanged; green alone (73 of 73 with engine-cli-budget).
- `engine-loop-budget`, timing: "profile on the level-12 fixture answers within 10 s" over its bound under the parallel coverage run; green alone.
