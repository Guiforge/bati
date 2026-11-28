# G8L-09b, framing the core: report

Base: `g8l/11-land` at e84ee7440. Branch `g8l/09b-framing-core`.

## 1. Why the village sat high

The usable box is right. The top scrim is 72 dp and the bottom scrim 184 dp, the title text starts 24 dp into the bottom scrim, and the box between them is 72 to 591 dp. The mass is not high either: the area-weighted centre of the buildings sits 0 to 35 dp below the centre of their outline, so it was a little below the box's middle.

The cause is the width. The village is about twice as wide as tall, so the width sets the zoom, and the outline was only 190 to 350 dp tall in a 519 dp box. Centred there, its lowest building stood 425 to 509 dp down. That left 80 to 165 dp of empty land, then the 184 dp scrim, under it.

**Fix (`frameScene`).** The opening box's foot now sits at the box's foot, inset as the margin insets it, so the slack goes above the village. The drop is capped at 15 % of the box (`DROP_MAX`), so a short village does not sink to the foot. Measured on the 412 x 775 map box:
- the lowest building now stands at 511 to 578 dp, for a foot at 591;
- the mass centre sits at 367 to 432 dp, for a box middle at 331. That is 36 to 101 dp below it, at most 19 % of the box.

## 2. The core, and the step rules (revised 25 Nov)

`layout.json` `zoom.openingSpan` gives, per level, the map dp the opening frames across. `compose` builds `Scene.opening` from it: the built extent's height, by the level's span. The span is placed as close to the built mass as allows these:
- the buildings the level unlocks sit whole inside the span;
- every other building keeps its centre on screen, so at least half of it shows.

A player village that cannot meet both keeps the unlocks first. A village narrower than the span is centred whole, still at the level's zoom. Outlying decor (the farms, the hamlet) does not count.

The step rules:
- level 1 opens at 1:1;
- into levels 2 to 4 the zoom may step down 15 %;
- after that, 8 %.

`derive.ts` (here) finds each level's closest legal zoom, then works back from level 12 within the step rules. Two hand edits follow (section 4): level 1 at 391 dp (1:1), and levels 8 and 10 to 12 at 653 dp (zoom 0.5994, just inside tier 0).

| level | zoom | tier | step | cut at the opening (share of width shown, side) | buildings, top to foot (dp) | mass (dp) |
|---|---|---|---|---|---|---|
| 1 | 1.000 | 1 | | none | 284-535 | 424 |
| 2 | 0.862 | 1 | -13.8 % | none | 290-528 | 433 |
| 3 | 0.734 | 1 | -14.8 % | none | 288-530 | 425 |
| 4 | 0.629 | 1 | -14.3 % | farm W 51 % | 306-513 | 416 |
| 5 | 0.659 | 1 | +4.7 % | farm W 51 %, wizard tower E 50 % | 248-570 | 432 |
| 6 | 0.659 | 1 | 0 | farm W 51 %, wizard tower E 50 % | 232-578 | 424 |
| 7 | 0.649 | 1 | -1.5 % | farm W 57 %, wizard tower E 50 % | 219-578 | 412 |
| 8 | 0.599 | 0 | -7.7 % | farm W 93 %, wizard tower E 72 % | 189-578 | 374 |
| 9 | 0.560 | 0 | -6.6 % | wizard tower E 51 % | 215-578 | 393 |
| 10-12 | 0.599 | 0 | +7.0 % at 10 | farm W 98 %, wizard tower E 50 %, champion arena W 76 % | 173-578 | 377 |

Before G8L-09: 0.795, 0.795, 0.662, 0.495 (4 to 8), 0.480 (9 to 12). G8L-09 first pass: 1.0, 1.0, 0.736, 0.571, 0.552, 0.552, 0.549, 0.549, 0.523 (9 to 12).

## 3. What forces the tight levels

- **Level 3 (0.735 at most):** it unlocks the farm at the west edge and the armory at the east, 532 dp of painted width that must be whole.
- **Level 4 (0.630 at most):** it unlocks the windmill and the wizard tower, and the farm (west) must stay half shown while the wizard tower (east) is whole.
- **Levels 5 to 8 (0.65 to 0.66):** the farm (west) and the wizard tower (east) each keep half.
- **Level 9 (0.560):** it unlocks the champion arena at the far west, which must be whole while the wizard tower at the far east keeps half. Their painted boxes span 748 dp, and nothing closer than 0.560 shows all of the arena and half of the tower.

## 4. Decode tier at the opening

Tier 1 starts above zoom 0.6 (`steps[0]`): an opening at 0.6 or less decodes at 0.636, above it at 1.06. Snapping:
- **Levels 8 and 10 to 12** (0.608 and 0.628, under 8 % above 0.6): snapped to 0.5994, tier 0.
- **Level 4 (0.629) is not snapped.** 0.6 there would be an 18 % step from level 3 (0.734). Lowering level 3 to keep 15 % would push level 1 under 1:1 (0.85^3 = 0.614 > 0.6, so 1.0 cannot reach 0.6 in three 15 % steps). The two rules conflict there, and I kept the step rule. Level 4 stays on tier 1, at +102 MB.
- **Levels 5 to 7** (0.659, 0.659, 0.649) are 8.2 to 9.8 % above 0.6. They keep tier 1.

**Softness:** `png` does not decode by tier, so I simulated it. Level 12 is drawn at the tier 0 texture density (0.636 x 3 = 1.908 px per dp) and at tier 1 (3.18), each resampled to the screen at zoom 0.599 (1.797 px per dp), centre crop side by side in `tier0-vs-tier1-l12.png`. I see no difference at full size: at 0.5994 the tier 0 texture is still 6 % denser than the screen, so nothing is upscaled.

Decoded MB at opening (`budget`, density 3, the whole scene at the opening's tier, on today's content for all three columns):

| level | before G8L-09 | after G8L-09 | now |
|---|---|---|---|
| 1 | 146 (t1) | 146 (t1) | 146 (t1) |
| 2 | 154 (t1) | 154 (t1) | 154 (t1) |
| 3 | 154 (t1) | 154 (t1) | 154 (t1) |
| 4 | 58 (t0) | 58 (t0) | 160 (t1) |
| 5 | 57 (t0) | 57 (t0) | 158 (t1) |
| 6 | 60 (t0) | 60 (t0) | 166 (t1) |
| 7 | 59 (t0) | 59 (t0) | 163 (t1) |
| 8 | 61 (t0) | 61 (t0) | 61 (t0) |
| 9 | 62 (t0) | 62 (t0) | 62 (t0) |
| 10-12 | 60-61 (t0) | 60-61 (t0) | 60-61 (t0) |

A pinch reaches tier 3 anyway (191 to 277 MB, `profile`'s figure), so the ceiling does not move.

**Above 1.0 at levels 1 to 3** would open on tier 2: 189, 210 and 211 MB, +43 to +57 MB. I keep the 1:1 cap.

## 5. Pan and pinch

The limits are unchanged. At every level, tests check two things:
- the view at each pan extreme, at the opening zoom, stays on the painted world tiles (G8L-11's land);
- from the opening zoom, a pan inside the limits (`focusOn`) shows every building whole.

The pinch floor is unchanged, and G8L-11 already covered it with land.

## Files

- `src/engine/core/camera.ts`: `frameScene` drops a short box to the band's foot, `DROP_MAX`.
- `src/engine/scene/compose.ts`: `openingCore` (the span, unlocks, half rule, mass), `paintedBox`.
- `tools/engine/schema/layout.ts`: `openingSpan`, optional.
- `content/village/map/layout.json`: `openingSpan`. Generated: `config.ts`, `map/data.ts`.
- Here: `derive.ts` (the table), renders, `growth-after.png`.

## Tests

- `engine-camera`:
  - unit: the foot rule, the drop cap, and the wide, tiny and margin-1 boxes re-asserted;
  - per level: the opening box is the span at the painted extent's height;
  - **new:** level 1 at 1:1, at most 15 % into levels 2 to 4 and 8 % after, and the zoom follows the span;
  - **new:** no opening sits less than 8 % above tier 1's start except level 4, and exactly levels 8 to 12 open on tier 0;
  - **new:** the level's unlocks are whole on screen and inside the band;
  - every other building shows at least half its width and all its height inside the band;
  - a pan reaches every building whole;
  - the clamp leaves the frame;
  - the view and the pan extremes stay on the land.
- `engine-agree`: the level 1 veil literal, worked by hand again.
- `engine-schema-layout`, `engine-content-fresh`: the zoom block with `openingSpan`.

Results (second pass):
- 11 suites: `engine-camera`, `engine-schema-layout`, `engine-content-fresh`, `village-engine-camera`, `engine-cli-png-view`, `-png-frame`, `-png-scene`, `engine-pick-padding`, `village-engine-use-growth`, `engine-agree`, `village-engine-pick`.
- 358 pass, 5 fail. `engine-cli-film` passed on the first pass and was not rerun.
- The 5 failures, also failing with the same names on the G8L-09 base (16b86ccc6), all in `__tests__/engine-agree.test.ts`:
  1. `drawnBoxes: the entities png draws, at their pose › the number of drawn entities at levels 1, 3, 6, 9 and 12`
  2. `drawnBoxes: the entities png draws, at their pose › with every decor, camp and forest art in production, level 12 is 65 forest, 67 decor, 21 buildings, 2 bridges, 18 walls and the veil`
  3. `drawnBoxes: the entities png draws, at their pose › with every decor, camp and forest art in production, the numbers of drawn entities at levels 1, 3, 6, 9 and 12`
  4. `runAgree › agreeing scenes: ok, 0 px, five scenes in level order, one JSON line`
  5. `runAgree › an entity the atelier does not draw fails with a null app box`
- `tsc` clean, biome clean, `engine validate` ok.

## Baselines expected to move

Every map png and capture (`baselines/level-*`, `rounds/*`), `look.json`, and `profile.json` (the opening camera moves at every level). Its decoded-MB figures are the maximum over the tiers, so they should not move.

## Not verified

- A device.
- A real player's partial village (the rules there are only "unlocks first").
- Night.
- The tier 0 softness check on a device: the side-by-side is a simulation (section 4).
- The opening's decoded MB on a phone: levels 4 to 8 and 10 to 12 now open on tier 1 (section 4).

Renders: `before-NN.png` are G8L-11's `after-level-NN-day.png`, the same head; `after-NN.png` are by day, `--view app --ui scrims`.

`derive.ts` is kept as `derive.ts.txt` since wave 5 (knip reads it as an unused file); rename to run.
