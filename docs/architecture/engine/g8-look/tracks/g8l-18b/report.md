# G8L-18b, portrait layout: report

Branch `g8l/18b-portrait-layout`:
- base `a7ff96bae` (`g8l/wave4`);
- G8L-17's ten commits cherry-picked onto it (`a0e572cf9..87914b535`);
- then this work.

Spike: `tracks/g8l-18`. Judge: `rounds/g8l-18-spike/verdict-theo.md`.

## 1. Final layout

`apply.py` (here) writes the whole change from `a7ff96bae`'s map files, in this order:
1. moves, access paths, walk targets, the moved buildings' own decor and `openingSpan`;
2. `scripts/layout/paliers.py` rewrites `levels`;
3. `edge.ts` regenerates the lisiere (run under jest; see its header);
4. `UPDATE_ORDRE=1 npx jest iso-profondeur-ordre` regenerates `constants/isoOrdre.json`;
5. `npm run content`.

| building | level | from | to | d = gx - gy |
|---|---|---|---|---|
| wizard tower | 4 | `[16,1]` | `[0,-5]`, north street, west bank | 15 to 5 |
| windmill | 4 | `[-1,4]` | `[-8,-1]`, north-west rim | -5 to -7 |
| farm | 3 | `[-1,9]` | `[-1,4]`, the windmill's plot by the north bridge (request 3) | -10 to -5 |
| champion arena | 9 | `[5,17]` | `[-8,-6]`, north tip, approach road along gy -6 to its east face | -12 to -2 |
| observatory | 7 | stays at `[-6,3]` (request 1, the judge's second choice) | | -9 |

**Observatory, why it stays west.** Phase 1 put it in town at `[12,4]`. The full suite then showed three defects there:
- the forge's night shadow falls on it (iso-layout);
- the dragon lair takes two of its four tap edges (engine-pick-padding, iso-tap-precision);
- it adds to the forge's cover.

Every plot inside the rampart either hides the forge or campfire past 18.7 %, or is hidden itself (phase 1, `fastcover.ts`). Its old place is clean, and the judge named it as the alternative. The cost: levels 7 to 12 open at 0.696 instead of 0.747 and 0.703.

## 2. Opening

**Rule** (`openingCore`, `src/engine/scene/compose.ts`): every standing building's painted box, whole. The extent is rounded outward to round3 (G8L-17's invariant 4), then widened to the level's `openingSpan` when narrower. The "half shown" allowance is gone. G8L-17's first-framing hysteresis fix (`useCamera.ts`) is kept unchanged. The two meet in `compose.ts` only.

**Spans** (`derive.ts`, worked back on rounded spans): `[386, 386, 431, 442, 480, 521, 562, 562, 562, 562, 562, 562]`.

| L | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| zoom, wave4 | 1.00 | 0.86 | 0.73 | 0.63 | 0.66 | 0.66 | 0.65 | 0.60 | 0.56 | 0.60 | 0.60 | 0.60 |
| zoom, now | 1.000 | 1.000 | 0.908 | 0.886 | 0.815 | 0.751 | 0.696 | 0.696 | 0.696 | 0.696 | 0.696 | 0.696 |
| step | | 0 | -9.2 % | -2.5 % | -7.9 % | -7.9 % | -7.3 % | 0 | 0 | 0 | 0 | 0 |
| decode tier | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| opening decode MB (standard, density 3; day = night within 1) | 145 | 152 | 153 | 159 | 158 | 166 | 162 | 170 | 171 | 167 | 168 | 169 |

- The largest pull-back is 9.2 % (2 to 3).
- No earned building is cut at any level (`measure.ts`).

**Levels 1 to 3 above 1:1.** The rule allows them now, but the layout gives almost nothing:
- Level 1's five buildings span 386 dp of a 391 dp box. The well (d -7) and the training dummy (d +7) set that width.
- Framing them whole tops out at zoom 1.014. That is invisible (+1.4 %) and opens on tier 2: about +45 MB (G8L-09b measured 189 against 146).
- I kept 1:1 at levels 1 and 2 (tier 1) and 0.908 at level 3.

What would actually fill the box is moving the dummy and the well inward. The simulator gives 1.28 without the dummy alone. But every free core cell for them fails the 18.7 % cover rule at level 12, so I did not do it.

**Softness:** the island ground raster is 4 px per dp, so at density 3 it upsamples above zoom 1.33. Stop there.

## 3. Checks

- `validate`: ok.
- `roads`: 0 unreachable, levels 1 to 12.
- `paliers.py --check`: ok.
- **Cover, worst per level** (`coverAt`):

  | L | 3 | 4 | 6 | 7 | 9 | 12 |
  |---|---|---|---|---|---|---|
  | worst | 14.1 | 18.6 | 15.7 | 14.3 | 15.6 | 18.7 |

  Levels 3 to 9 are the forge behind the armory, as on the base; level 12 is the quarry, also as on the base. The castle gate is at 0 at levels 6 to 12.
- **Pan and pinch** (`pan.ts`, the limits `engine-camera` builds):
  - the opening view and the four pan extremes stay on the painted world tiles, at the opening zoom and at the pinch floor (0.356): 0 dp past the land, at every level;
  - the clamp leaves the opening alone;
  - a pan inside the limits shows every building whole.

## 4. Defects fixed (content and code)

1. **Access paths off the drawn paths.** Four of five new paths left the ground's path cells. The app's `isoLayout` threw at import and 123 suites failed to load. `validate` had passed them, so the layout schema now reports an access cell off a path or bridge, or one not next to the cell before (with a test). The content fixtures' forge path moved onto a path cell.
2. **Stale `levels`.** `levels` were not regenerated (`paliers.py --check` failed). Rewritten. `paliers.py` holds the south road's `[12,18]` with the gate (tier 7), or it showed cut off at tier 5.
3. **Wizard tower placement.** Its shadow fell off the island at `[1,-8]`. Its front path lay under the stream's water band at `[1,-6]`, and it took the fireflies' cell at `[0,-6]`. It is now at `[0,-5]`.
4. **Farm.** Its footprint stood on a drawn path cell (`[0,6]`). Its hens stood under the well's painting; its walk targets moved to the path row west of it.
5. **Hand-moved edge decor.** The lisiere is rule-generated, so `edge.ts` regenerates it, with `legacy-ids.json`'s lisiere ids. `constants/isoOrdre.json` is regenerated too.
6. **The legacy map's hen** moves to `[1,6]` with the farm (it was at `[1,12]`).
7. **Dead path.** The wizard tower's old spur east of the dragon's road (`[15..16,2..3]`) is grass. The stale `roads/level-10` module is deleted.
8. **`SHADOW_EXCEPTIONS` shrinks** by the farm's three lines. The test now asserts the farm passes with the list emptied.
9. **`openingSpan` rounding** had made level 4 to 5 an 8.1 % step. `derive.ts` now works back on rounded spans.

## 5. Budgets re-based

The G8L-17 rule applies: measure x 1.10, same caps. The owner decided on 2026-11-25, look first. Commits `892c8984a` and `41d3e4683`.

| figure | old | new | measure |
|---|---|---|---|
| pathViews (all qualities) | 62 | 59 | rich 55, standard 53 at level 12 |
| svgDrawnScreens rich | 2.12 | 2.04 | 1.848 |
| svgDrawnScreens standard, lite | 1.49 | 1.4 | 1.272 |
| totalSvgBitmapScreens standard, lite | 1.49 | 1.4 | 1.272 |
| render audit Svg totals, level 6 day / night | 1.64 / 1.02 | 1.98 / 1.37 | |
| render audit Svg totals, levels 9 and 12 day / night | 2.07 / 1.45 | 1.98 / 1.37 | levels 9 and 12 by day now fit rich's 2 |

**Not re-based:** decodedMb standard zoom 3 measures 284.10 (270.27 on the base) against its 283 ceiling. That ceiling is the M5 PSS cap, which the rule does not raise. It needs a decision.

## 6. Re-pinned tests (old value to new value, each noted in its test)

- **engine-camera:**
  - zoom = the span's or the painted height's (the span's alone);
  - no opening near tier 1's start, all on tier 1 (level 4 near, levels 8 to 12 on tier 0);
  - every other building whole (half its width).
- **engine-schema-layout, engine-content-fresh:** `openingSpan` table.
- **engine-content-fresh, engine-scene-order:**
  - order 176 to 174;
  - shown 171 to 169;
  - road modules 11 to 10.
- **engine-scene-island:**
  - counts per level `[187, 224, 285, 408, 476, 518, 580, 612, 639, 678, 678, 678]` to `[187, 225, 285, 434, 475, 508, 564, 596, 614, 670, 675, 678]`;
  - the arena footprint `[5..7,17..19]` to `[-8..-6,-6..-4]`;
  - the level 5 test cell `(-3,1)` to `(-4,-2)`;
  - the arena path cell `12,12` to `11,9`.
- **engine-scene-ground:** tile rects at levels 3 to 11.
- **engine-grid:** levels digest 1534181937 to 1210972296.
- **engine-scene-roads:** levels 1 to 10 to 1 to 9.
- **engine-agree:**
  - entity counts `[152, 186, 211, 234, 242]` to `[130, 168, 203, 219, 223]`;
  - flagged counts `[155, 195, 245, 278, 288]` to `[133, 177, 237, 261, 270]`;
  - level 12 forest 65 to 48, decor 70 to 70;
  - runAgree entities and lights `[0, 2, 5, 7, 6]` to `[0, 2, 4, 7, 6]`;
  - level 1 veil x -212.039 to -211.964, y -418.706 to -418.489.

  Part of these counts is G8L-11b's woods, red on the base too.
- **engine-agree-parts:** body keys `[111, 129, 140, 149, 157]` to `[89, 110, 132, 136, 140]`; the talking minstrel `@12,13` to `@10,11`.
- **engine-scene-properties:** 29 entity counts (in the test).
- **engine-agree-lights, engine-png-lights:** level 6 door stops 5 to 4; the windmill door y 96 to -48.
- **engine-cli-place:** the door-only cell `11,4` to `7,2`.
- **engine-cli-scene:** bush `bosquet_b@-6,-7` to `@15,6`.
- **engine-content-art-square:** the arena place cell `[8,17]` to `[-5,-5]`.
- **engine-scene-skirt:** the arena's pieces BBBF to BBBB.
- **engine-agree-wave:** birds `@-1,9` to `@-1,4`; hens `@-3,11` and `@1,10` to `@-2,7` and `@-3,7`.
- **village-engine-pick:** compose asks + castle_wall, and the load order.
- **village-engine-sound:** camera between the forge and the windmill (0.35203 and 0.09992 to 0.11306 and 0.12257).
- **Content fixtures:** `places.*.json` for the four moved buildings.
- **engine-legacy-ids:** the hen `animal:1,12` to `animal:1,6`.
- **iso-animaux:** the hen `1,12` to `1,6`.
- **iso-camera:** clamp y 249.908 to 322.44.
- **iso-dev-legacy:** nodes `{1: 28, 12: 95}` to `{1: 29, 12: 102}`.

## 7. Still red

Full suite: see section 8.

**From my layout, not fixed:**
- **engine-behaviour-plan (3).** At 2 of 1000 seeds, the champion trader is sampled at the exact start of a half-cell step onto the north bridge. `tileAt` puts that boundary point in the cell behind the bridge, while the segment's rank is already the bridge's next. This is a planner edge case at cell boundaries, newly hit by the arena's route. The third test pins walk counts that follow.
- **iso-marcheurs (3).** The legacy walker module: a three-role wave with the arena now moves no one, and two clock samples land late. Its arena routes are long since the north move.
- **engine-roads-traffic.** "More tracks than main street": main 52, tracks 33. The north street now carries four buildings, so it ranks main.
- **engine-pick-padding.** The wizard tower reaches 48 dp on 3 of 4 edges: the quarry's paint takes one.
- **engine-ratchets.** Level 12 night views 176 against the ratchet of 172. A ratchet, so not widened.
- **iso-perf-compteur.** Image sizes 46 against its ratchet of 45 (the regenerated lisiere). A ratchet, so not widened.
- **iso-bord-nord-r5.** The regenerated lisiere repeats an asset 8 times in the north tile box (limit 2): the arena sits there now.
- **iso-clairiere.** The legacy camera's starting zoom at tiers 1 and 2 is equal, not strictly falling.
- **engine-skirt-raster.** Two trophies' painted yard boxes are at their old plots. This is the yard repaint (paint list), another maker's.

**On the base too** (`a7ff96bae` + G8L-17, measured on a scratch worktree there):
- engine-scene-budget (96, distinctDecodePairs 99 to 109 against 62 to 70, from G8L-11b's stands);
- engine-cli-check, engine-cli-budget, engine-loop-budget, engine-scene-decode;
- png hashes;
- engine-cli-profile;
- engine-cli-check-map (cornersClosed);
- village-engine-a11y counts.

For the integrator: png hashes, `look.json`, `profile.json`.

## 8. Full suite

At `67648402f`, plus the last count re-pins committed with this report: 785 suites, 13658 tests, 13517 passed, 139 failed in 23 suites. That was before the four last re-pins (engine-agree, engine-scene-properties), which pass alone. The only timeout was village-engine-actors (1 test); rerun alone with `--testTimeout=30000`, it passes.

The 139 failures:
- 123 are on the base too (section 7);
- 16 are mine and listed in section 7: behaviour-plan 3, iso-marcheurs 3, ratchets 2, perf-compteur 2, skirt-raster, bord-nord-r5, roads-traffic, pick-padding, clairiere;
- the rest are the four re-pinned since.

## Files

- Here:
  - `apply.py`, `edge.ts`, `derive.ts`;
  - `measure.ts`, `sim.ts`, `search.ts`, `fastcover.ts`, `cover12.ts`, `pan.ts`, `decode.ts`, `map.ts`, `why.ts`;
  - `paint-list.md`;
  - renders: 12 days, nights 1, 6, 12, player 1, 6, 12, `growth-after.png`.

The `.ts` scripts here are kept as `.ts.txt` since wave 5 (knip reads them as unused files); rename to run.
