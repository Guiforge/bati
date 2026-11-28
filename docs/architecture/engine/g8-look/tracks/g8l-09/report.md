# G8L-09, opening framing: report

Base: `g8l/10-main-street` at 16b86ccc6. Branch `g8l/09-opening-framing`.

## What the app opens on now

1. **The built extent, not the canvases.** `composeScene` puts `Scene.opening` on every map scene: the union of the built buildings' painted boxes. Each box comes from the opaque cells of the stage mask the tap reads. A building's pose is a fixed 140 x 180 canvas whose art can be a quarter of it at rank 1, which is why level 1 used to open as small as level 2. The boxes are generated into `config.ts` (`opaqueBoxes`, by `generate.ts`), so composing decodes no mask. The lazy mask loading that `village-engine-pick` protects is unchanged. `openingBox` returns `scene.opening`, and falls back to the union of poses for a hand-made scene.
2. **The usable band.** `frameScene(box, area, zoom, band)` fits the box into the area less a `Band` (`top`, `bottom` dp) and puts its centre at the middle of what the band leaves. `VillageScene` passes the two scrims of `heroLayers` as the band: `insets.top + 48` at the top, `heroHeight - titleTop + 24` at the foot. `png` uses `APP_BAND` (72 / 184 on the reference phone).
3. **One cap.** The opening never zooms past `steps[1]` (1.0), down from the last step (2.667). Level 1 fits at 1.013 and would otherwise open on the 1.75 decode tier, which is 2.7 times the decoded pixels of every ground tile and sprite. A lone building no longer opens at 2.667 either.
4. **Margin** `layout.json` `zoom.frameMargin` 0.92 to 0.95, about 10 dp each side on a 412 dp phone.
5. **`PHONE_AREA` is the app's map box** (412 x 775). Every map png is framed under the band, and `--view app` is now the default render. It still works as a flag, and `--ui scrims` still needs it.

No `zoom.opening` table. The table was meant to be derived from the built extent, and the function that derives it runs at compose time. It also follows the player's real buildings instead of the CLI's full village. The only knobs are `frameMargin` and the cap. Nothing needed hand-tuning once the frame read the painted pixels. The numbers per level are below.

## Building scale per level

Day, the CLI's default village, reference phone (412 x 775 map box, band 72 / 184). Zoom is screen dp per map dp. The median building is the median painted height, in screen dp, of the buildings standing at that level.

| level | buildings | zoom before | zoom after | change | median building before | after |
|---|---|---|---|---|---|---|
| 1 | 5 | 0.795 | 1.000 | +26 % | 52 | 65 |
| 2 | 8 | 0.795 | 1.000 | +26 % | 52 | 65 |
| 3 | 11 | 0.662 | 0.736 | +11 % | 59 | 65 |
| 4 | 13 | 0.495 | 0.571 | +15 % | 44 | 51 |
| 5 | 15 | 0.495 | 0.552 | +12 % | 56 | 62 |
| 6 | 17 | 0.495 | 0.552 | +12 % | 55 | 61 |
| 7 | 18 | 0.495 | 0.549 | +11 % | 66 | 73 |
| 8 | 20 | 0.495 | 0.549 | +11 % | 66 | 73 |
| 9 | 21 | 0.480 | 0.523 | +9 % | 64 | 70 |
| 10-12 | 21 | 0.480 | 0.523 | +9 % | 77 | 84 |

(The "before" zooms were framed for the 411 x 914 calibration phone. Width bound them, so they are what the app showed.)

**Steps that zoom out:**
- **2 to 3: -26 %.** The farm stands at the west edge and the quarry at the north, and the extent widens from 386 to 532 dp. Ranks rise at the same step, so the median building holds at 65.
- **3 to 4: -22 %.** The windmill and, above all, the wizard tower at the east edge widen the extent from 532 to 685 dp. This is the only step where the median building visibly shrinks (65 to 51). Before it was -25 % and 59 to 44. It cannot shrink less while the tower's tap target stays on screen. Moving the tower inward is a layout decision (G8-08 / G8L-10).
- 4 to 5: -3 %, 6 to 7: -1 %, 8 to 9: -5 % (the arena at the west). These are below the 6 % that `engine-camera` holds.

## Checks per level

- Every building's painted box sits inside the band at every level: between x 0 and 412, and between the top scrim and the title scrim. This is asserted in `engine-camera`, from the decoded masks, not from the generated boxes.
- The opening view stays on the world terrain tiles at every level (asserted). It is not kept inside the painted plain. At levels 9 to 12 the top 10 % of the frame is still the brown noise outside the plain, mostly under the top scrim (`after-12.png`). Keeping all of it out needs zoom 0.62 at level 12, which cuts the arena and the wizard tower. The noise is the terrain tiles' paint, G8L-11's repaint. No sky, horizon or mountain enters the frame.
- The island clamp leaves every opening frame where it is (asserted).

Renders (all 12 levels by day, plus 1, 6 and 12 at night, before and after), scale 1, map dp per pixel: `before-NN.png`, `after-NN.png`, `*-night.png`. `growth-after.png` shows the 12 after views at one screen scale (0.5 px per screen dp), made with `film`'s `contactSheet`.

## Files

- `src/engine/core/camera.ts`: `Band`, `frameScene` band and cap, `openingBox` reads `scene.opening`, and `openingCover` passes the band.
- `src/engine/scene/compose.ts`, `types.ts`: `Scene.opening`, `builtExtent`.
- `tools/engine/generate.ts`: `opaqueBoxes` in `config.ts`.
- `content/village/map/layout.json` (`frameMargin`). Generated: `content/village/generated/config.ts`, `map/data.ts`.
- `components/village/engine/VillageMap.tsx` (`band` prop), `components/village/VillageScene.tsx` (passes the band).
- `tools/engine/png/resolve.ts` (`PHONE_AREA`, `APP_BAND`; `APP_AREA` removed), `run.ts`, `png/overlay.ts` (reads `APP_BAND`).

## Tests rewritten

- `engine-camera`:
  - band unit tests: fit and centre in the band, unmeasured area;
  - the cap at the second step;
  - per level: the opening box is the union of the mask boxes;
  - every building is painted inside the band, the box filling it to the margin or the cap;
  - the view stays on the world tiles;
  - the clamp leaves the frame;
  - level 1 opens at the cap, and only levels 3 and 4 open more than 6 % further out than the level before;
  - `openingCover` with and without a band.
- `engine-cli-png-view`: the map box and the band, `--view app` is pixel-identical to the default render, and the canvas is the banded cover.
- `engine-cli-png-frame`, `engine-cli-png-scene`: framed with `PHONE_AREA` and `APP_BAND`.
- `engine-agree`: the level 1 veil literal, worked by hand again.
- `engine-content-fresh`, `engine-schema-layout`: the margin 0.95.
- `village-engine-camera`: the pan helper sends an explicit 0 translation on its first active event. The gesture jest utils fill a missing one with 100, so every pan was 200 dp, and that only went unseen because the old frame sat at the clamp.

Results:
- Green: `engine-camera` (107 tests), `village-engine-camera` (37), `engine-cli-png-view`, `-png-frame`, `-png-scene`, `engine-cli-film`, `engine-pick-padding`, `engine-content-fresh`, `engine-schema-layout`, `village-engine-use-growth`.
- `render-audit` level 9 path views timed out in a `beforeAll` under load, then passed when rerun alone.
- `engine-cli-film`'s walker test failed once on the old cover offset. It was fixed and passed alone.
- Red on the base already, with the same failing test names before and after (base run in a worktree at 16b86ccc6):
  - `engine-agree*`: entity counts, level 12 lights and actors, `runAgree`;
  - `village-engine-pulse`: the quiet;
  - `village-engine-skirt`: level 12 pieces;
  - `village-engine-pick`: mask asks;
  - `village-engine-render-audit`: level 12 rows;
  - `village-engine-map-frame`: 48 tests, no veil in the scene that test composes.
- Nine base failures now pass: render-audit budget rows, skirt level 1, and one pick mask ask. They are not claimed as fixed: they may be order or load effects.
- `tsc` clean, biome clean on changed files, `engine validate` ok.

## Baselines expected to move (not re-captured here)

- Every map png and capture: `docs/architecture/engine/baselines/level-*-{day,night}.png`, `docs/architecture/engine/g8-look/rounds/baseline/*`, and the `check map` captures. The canvas is now the 412 x 775 map box at the new zoom.
- `docs/architecture/engine/look.json`.
- `profile.json` and anything measured at the opening camera: the zoom is 9 to 26 % closer, so fewer entities sit in the view. The decode tier does not move at any level: levels 4 to 12 stay at or under 0.6 (tier 0), and levels 1 to 3 stay on tier 1, thanks to the cap at 1.0 for levels 1 and 2.
- `engine agree` against the atelier: dev-iso mounts no band, so it agrees on the band-free frame, as before.

## Not verified

- On a device: the real `titleTop` and insets, the band on a phone that is not 412 x 915, landscape and tablet.
- The perf profile at the new opening camera (fewer entities in view, same decode tiers). The render-audit budget rows at level 12 were already red on the base.
- A real player's partial village (`--state player` does not exist on this base). The frame follows `scene.opening`, so it should fit what that player has built.
- Night was checked by eye at 1, 6 and 12 only.
- Renders over 2 MB were re-encoded with a 256-colour palette for the commit hook: `after-10..12`, `before-08..12`.
