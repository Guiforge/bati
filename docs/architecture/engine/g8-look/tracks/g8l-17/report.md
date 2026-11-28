# G8L-17, wave 4 green: report (2026-11-25)

Base `g8l/16-night-from-buildings` at a0e572cf9, branch `g8l/17-wave4-green`. `npm run -s content` on the base
changed no byte. Reference for "before": `feat/village-engine` at c0407398d, in a detached worktree of its own.

## How the list was taken

The first full run (on the base) was stopped part way: I had started editing while it ran, so the suites it reached
late were reading half-written code. The list below is the full run on 492cd485e (my first three commits), 785
suites: 13558 passed, 97 failed in 12 suites. Every failure there is named below; the two timeouts and every suite I
changed were rerun alone afterwards (9 suites, 620 tests, all green). The known reds of the base that this run no
longer shows (render audit, skirt, eager, scene properties) are the (b) rows, fixed before it.

## Every failing test

| Suite, tests | Class | What, and what was done |
| --- | --- | --- |
| `village-engine-render-audit` level 12 tiles (541 px against 324), `village-engine-skirt` piece decode sizes | b | Decode tier leak, section 1. Fixed in `useCamera.ts`, no test touched. |
| `village-engine-eager` (1) | b | G8L-09 put `opaqueBoxes` in `config.ts`: 4 KB of eager data the lazy rule refuses. Moved into each building's lazy module (`opaque`), which compose already loads for every built building. The allow list is untouched. |
| `engine-scene-properties` invariant 4 (2) | b | `scene.opening.h = 251.53199999999998`: G8L-09b's opening box was not round3. Rounded outward in `openingCore`, and a camera centre held at a bound rounds inward, or the wizard tower kept at exactly half (levels 5 and 6) loses a hair. |
| `engine-camera` opening box at levels 3 and 4 (2) | b, follow-up | The test pinned the unrounded extent to 9 decimals. It now holds the box outside the painted extent by less than 0.001 at the top and 0.002 at the foot: the same geometry, at the scene's precision. |
| `engine-content-app-typed` forge keys (3) | b, follow-up | The forge entry's key list gains `opaque`. |
| `village-engine-pan` (1) | b, mine | My first fix wrapped `release` in a closure, so a pinch no longer scheduled `settle` by name. Reworked: `settle` is unchanged, the fresh level is set beside it. |
| `engine-cli-check-map` (2): `cornersClosed` 0 | a | Section 2. Re-pinned to 2; the band test keeps a named worse row (largestFlat against the fixture's 0.05) and the meets-false test reads nearBlack (0, still under its band). |
| `engine-scene-budget` (73), `engine-cli-budget` (5), `engine-cli-check` (7), `engine-loop-budget` check (1) | c | One cause, decodedMb, section 3. **Waiting for your decision.** Nothing widened. 52 of the scene-budget tests name decodedMb in their diff; the other 21 stop at `r.ok` before printing the line, and I checked the line by hand on the CLI and at level 12. |
| `engine-png` level-6-night-cut, `engine-png-layers` level-6-night-cut#full, `engine-png-roads` road fixture (3) | baseline | Frozen png hashes in `__tests__/fixtures/engine/png/hashes.json`: the night yards (G8L-16) and the road plan (G8L-10) move them. For the integrator. |
| `village-engine-claim-doors` (1), `iso-familles` (1) | timeout | 5 s and 60 s exceeded at load average 25 to 30. Green alone (`--testTimeout=30000`). |
| `engine-png-skirt` | none | Green: G8L-16's fix holds on this base. |

Counts: (a) 2 tests, (b) 3 defects of the assembly (decode tier leak, eager opaque boxes, opening not round3) plus
their follow-ups and one regression of my own, (c) 86 tests on one cause.

## 1. Level 12 tiles decoded at 541 px, not 324

What decodes larger: the 15 baked ground raster tiles, and with them every image host of the scene (the skirt pieces
in `village-engine-skirt` are the same fault). 541 / 324 = 1.67 = 1.06 / 0.636: they decode at tier 1 where the
opening asks for tier 0.

Why: `useCamera` seeds `level` at 1 while the map box is still zero-wide (first render, no remembered camera). The
first real area then framed the scene and called `settle()`, which reads the new level with hysteresis from the
current one: from 1, the level only drops to 0 below 0.6 x 0.94 = 0.564. Before G8L-09 level 12 opened at 0.480, far
below that; G8L-09b opens levels 8 and 10 to 12 at 0.5994, inside the band, so they stayed on tier 1. Level 9 (0.560)
just escapes it.

So it is the accepted tier 1 opening leaking into levels that should open on tier 0, not a memory rise of the
content and not the test measuring elsewhere: the audit's `restLevel` reads the opening zoom from level -1 (no
hysteresis), which is what the app means to do. It happens on a device too: the map's first render has no layout on a
cold open. Cost of the leak at levels 10 to 12: about 60 MB at the opening becomes about 160 MB (G8L-09b's table, tier
0 against tier 1).

Fix: the first framing reads its level from -1 (`components/village/engine/runtime/useCamera.ts`). Later area changes
and every gesture keep the hysteresis.

## 2. `cornersClosed` 0 to 2

This is `check map --level 1 --light day` against the fixtures' references, on the frame the app opens on. With the
G8L-09b 1:1 opening the frame is 412 x 775 dp at x -212, y -234 (before, 0.795 framed about 518 dp across). Which
corners close, by entity pose:
- north-west: `forest:feuillus@-10,-2` (x -224, y -186) and `forest:feuillus@-10,0` (x -272, y -162);
- south-west: `forest:melangee@16,22` (x -176, y 414, 4 dp into the corner square);
- east: none.

Not the stretched terrain rects, the river or the new tiles: `cornersClosed` counts decor, forest, `world` and
buildings, and the terrain tiles are kind `terrain`, so they never count. Levels 6 and 12 stay at 0. The trees show in
the render (top left and lower left of `check map`'s image). 2 is inside the style bible's [2, 4] band and `look.json`
already holds 2 for `map:1:day`, so the new value is right; only the fixture tests pinned 0.

## 3. decodedMb: the terrain tiles, a budget that does not hold with the decided land

Cause: G8L-11 grew each of the 12 terrain places from 553 x 539 dp to 591 x 999 dp (1.98 times the area, to cover the
pan extremes and the pinch floor) and painted them at 1257 x 2124 px, 2.1 px per dp. Its report says decode does not
rise because the sources hold fewer pixels; that is true only where the source caps the decode, the top tiers. At tier
0 a place asks 591 x 1.908 = 1128 px wide, under the 1257 of the source, so nothing caps it and the decode follows
the area: terrain alone at tier 0 (level 9, rich) is 98.4 MB against 49.6 before. Standard and lite (lower density
caps) stay uncapped on more tiers. `profile` takes each layer's worst tier, which is why G8L-11 saw no move.

`budget --quality all`, MB, before (`feat/village-engine`) / now / ceiling, failing cells in bold:

| quality | zoom 0 | zoom 1 | zoom 2 | zoom 3 |
| --- | --- | --- | --- | --- |
| rich | 90.88 / **139.67** / 97.96 | 232.50 / 232.40 / 255 | 379.99 / 379.95 / 417.99 | 414.38 / 415.57 / 455.82 |
| standard | 40.40 / **62.08** / 43.55 | 111.95 / **172.13** / 121.05 | 255.28 / 255.19 / 280.57 | 228.91 / **272.06** / 251.36 |
| lite | 22.76 / **34.94** / 24.54 | 63.12 / **96.97** / 68.04 | 170.11 / **198.30** / 185.6 | 159.11 / 167.51 / 174.01 |

`check building forge` fails on the same line (standard, top zoom, whole level 12: 265.24 against 251.36), and so
does `engine-loop-budget`'s `check` timing test, which runs it. `engine-cli-budget`'s margin test also lists rich
zoom 2 and lite zoom 3: their ceilings are re-based to the exact value and the terrain moved it.

Options (each yours to pick, none done):
1. Re-base the decodedMb ceilings to the new measure (a widening: standard zoom 3 at 272 is under M5's 283 MB PSS
   line by 11 MB, standard zoom 1 rises by half).
2. Decode the terrain at a capped density, for example its old pixel count (about 1.35 px per dp at density 3): the
   far land, already veiled and graded quieter, is softer when zoomed out. Gives back about the "before" column.
3. Shrink the painted places to what the opening zoom's pan reaches and leave the pinch floor on the floor colour
   (G8L-11 chose to paint it).
4. Mount only the terrain places in view (culling): engine work, and the budget model counts every host, so it would
   need the model to follow.

## Checks

- `validate` ok; `roads` at 1, 6 and 12: no unreachable building; `agree` ok (max 0.033 px).
- biome clean on the changed files, `tsc` clean (hooks on every commit).
- Full suite on 492cd485e as above; then the 9 suites touched or timed out, alone: 620 passed.

## Moves for the integrator (not re-captured here)

- `__tests__/fixtures/engine/png/hashes.json`: level-6-night-cut, level-6-night-cut#full, the road fixture.
- `look.json` `building:forge` night `largestFlat` (0.186 to 0.204, the night yards), shown once the budget is green.
- The opening box now rounds to 0.001: `profile.json` and the level baselines may move by that much; I did not run
  them.

## Not checked

- A device: the decode tier at the opening is read from the jest tree, not from a phone.
- The full suite after the last code commit (36ae9cecb); only the 9 suites it touches.
- `npm run content` fails on a fresh worktree until `.cache/` exists (`decor-recede.ts` `mkdtempSync`); I made the
  folder by hand and did not fix it.

## 4. Decision and re-base (2026-11-25, after this report)

Option 2 (terrain decoded at 0.71 of its place) was built (788a1bfb5) and then reverted (97733d430) on the owner's
decision: the look comes first in the G8 look stage, the terrain keeps its full sharpness, the budgets are re-based.
While it stood, the level 12 opening simulated at tier 0 showed the far land softer and no line or frame at the
island rim (the rim is in the sharp ground raster and already reads as a border).

Re-base (c6f7cc144). Reason: terrain tiles repainted over a larger area (G8L-11); owner decision of 2026-11-25, look
first, budgets may rise during the G8 look stage. Same margin rule as before (measure x 1.10, rounded up to 0.01,
capped at M5's 283 MB PSS except rich zooms 2 and 3):

| quality, zoom | old | new | measure |
| --- | --- | --- | --- |
| rich 0 | 97.96 | 153.64 | 139.67 |
| rich 2 | 417.99 | 417.94 | 379.95 (the rule's cap, down) |
| standard 0 | 43.55 | 68.29 | 62.08 |
| standard 1 | 121.05 | 189.35 | 172.13 |
| standard 3 | 251.36 | 283 | 272.06 (capped at PSS 283) |
| lite 0 | 24.54 | 38.44 | 34.94 |
| lite 1 | 68.04 | 106.68 | 96.97 |
| lite 2 | 185.6 | 218.14 | 198.30 |

Unchanged: rich 1 and 3, standard 2, lite 3. No test assertion was loosened. `check building forge` now has its
budget ok; it still exits 1 on `look.json` (`building:forge` night largestFlat 0.186 against 0.204, the night yards),
which is the integrator's re-capture, and `engine-loop-budget`'s check test follows it.

`tools/engine/decor-recede.ts` now creates its cache folder (7225a83a8).

Full suite at c6f7cc144: 13554 passed, 101 failed in 18 suites at load average 12 to 15. 96 were timeouts in 13
suites (actors, finite-svg, render audit, dev-route, claim-doors, alentours, bridge, air, open-marks, a7 night
opening, sol-rendu, layers, worklets): rerun alone with `--testTimeout=30000`, 488 passed, 0 failed. Still red, all
for the integrator's re-capture: the three png hashes (`engine-png`, `engine-png-layers`, `engine-png-roads`), and
two tests reading the committed `look.json` forge entry (`engine-cli-check` "a day entry without nearBlack",
`engine-loop-budget` check). `profile.json` was not run.
