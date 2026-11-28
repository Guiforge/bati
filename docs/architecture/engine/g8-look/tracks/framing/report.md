# Framing track (G8 look): status 2026-11-24

No image generated, 0 $ spent. Everything here is crops and recomposites of engine renders and shipped art.
Nothing tracked was edited.

## Owner constraint

`docs/designs/village-iso-v1/DECISIONS.md` line 88, Guillaume, 30/10:
> Vue iso sans ciel (« dans l'iso y'a pas de ciel ») : plus d'horizon, de lune, d'étoiles, de brume ni de montagnes ; la nuit colorée passe par la teinte du sol (T23)

So the reviewers' backdrop asks (Mara: "crête de montagnes, brume", Theo: "un horizon", env: "collines, ciel ou brume") are out. Everything below fills the top with land seen from above, or keeps it out of the frame.

## 1. What the player sees when the tab opens

**Camera.** `VillageMap.tsx` line 294: `frame = frameScene(openingBox(scene), area, mapMeta.zoom)`.
- `openingBox` (`src/engine/core/camera.ts` 72-80): union of the shown buildings' poses.
- `frameScene` (87-93): zoom = `frameMargin` (0.92, `content/village/map/layout.json` 1849) x `fitZoom` (83-85, the box *contained* in the area), capped at the last step 2.667; the centre is the box centre.
- `useCamera.ts` 102-107: start = `clampCamera(frame, limits)` (or the camera remembered in `villageRuntime` from earlier in the session). Limits: `cameraLimits` (camera.ts 23-42), the centre stays in the middle half of the island, zoom floor `min(0.6, fitZoom(island))` = about 0.356. The clamp changes nothing at 1, 6 or 12 (`facts.json`).
- The box is wide and the phone tall, so width always binds: the zoom only follows the village's width, and the height shown is 2.2 times that width whatever is there.

**Mount.** `VillageScene.tsx` 1128-1160: the map box is the tab area less the drawer strip (`components/village/iso/disposition.ts` 5 and 11-13, 56 dp), the tab area being the window less the tab bar (60 dp, `iso/bulle.ts` 55) and the bottom inset. On a 412 x 915 dp phone (24 dp status bar, 24 dp gesture bar), that is **412 x 775 dp**. Over it, `heroLayers` (1014-1060) puts a top scrim 72 dp tall (`bgOverlaySoft`, 0.72), and the title block at the bottom (`titleTop` 751-753, `TITLE_BLOCK` 160 in `components/chorus/cameoAnchor.ts` 20) under a scrim 184 dp tall that is 0.92 dark at 80 % and solid at the foot. About the bottom 150 dp of the map box are hard to see.

**The baseline captures are not what a player sees.** `png` (`tools/engine/run.ts` 437-438) frames with `PHONE_AREA` = 1080/2.625 x 2400/2.625 = **411 x 914 dp** (`tools/engine/png/resolve.ts` 13): the whole screen given to the map, with no tab bar, drawer strip, title or scrims. Same zoom (width binds), but 18 % taller. The real view loses 88 map dp at the top and 88 at the bottom at L1 (142 and 146 at L12, `facts.json` `phone.cover` against `app.cover`), and the village sits at the map box's middle, 57 dp below the middle of the part not under the title. The reviewers judged a picture about one fifth taller than any phone shows, with no UI on it. The defect they named holds on the real screen: the brown-grey band is still about 25 % of the screen at L6 and L12. At L1 the top is mustard plain, not noise.

`first-screen-today.png`: the true first screen at L1, 6 and 12, cropped from engine renders, with the UI drawn as flat bars and the two scrims at their real values. Identity check: `renders/world-l*-day.png` cropped to the `png` cover and scaled to 1 px/dp is within a mean difference of 5 to 6 per channel of the baseline (resampling 1.5 to 1), and is visually identical.

## 2. What is in the top third today

Measured on the `png` cover's top third (`facts.json` `topThirdOfPhoneCover`; `facts.ts`):
- **L1-3:** world terrain tiles, the island's ground raster and water, 19 to 24 painted forest pieces, the veil. That top is land, just flat.
- **L4-12:** at L6 **only** the world terrain tiles (row 0 `terrain_00/01/02` and the top of row 1). No forest, no ground raster, no objects. At L9 and L12 the ground raster edge enters too.

**Why it is empty.**
- The world terrain is 12 tiles, 3 x 4 of 553 x 539 dp (`layout.json` 1789, composed by `src/engine/scene/world.ts` 7-27 and `compose.ts` 85-87, 194). Painted in them is a hexagonal plain from about y -415 (apex) to +897. Outside the hexagon, *inside the same tiles*, the paint is a uniform dark brown noise. That noise is the "brown-grey noise" (see the tile grid). Row 0 is nearly all noise.
- Above the tiles (y < -836) only the floor colour `forestGround` = `isoForetSol` shows (`content/village/map/ambiances.json` 94). That is the 30 dp band at the top from L5: the L5+ cover starts at y -846 to -862 in `png`. It is outside the real phone view (top -704 to -716), so **the band is a capture artefact a player does not see**.
- Painted forest is generated only inside the ground area (`src/engine/scene/decor.ts` 186-224: `inside(pose, bounds)` line 214, `FOREST_REACH` 6 line 16, `WOODED` 0.68 line 23), so it stops at the island's top y -230.
- **Level-to-extent rule:** the opening box grows from 476 dp wide (L1-2) to 764 (L4-8) and 788 (L9-12), and the zoom falls from 0.80 to 0.50 and 0.48. The view height in map dp rises from 973 to 1562 and 1611, while the painted land keeps the same height. From L4 the view is taller than the painted plain. The top suffers first because the village box sits in the island's upper half and the camera centres on it.

**Painted material that could fill it (no new art):**
- 9 forest pieces in `content/village/map/art.json` (`forest` 223-268), all `production: true`. Only `forestMasses` = feuillus, melangee, bouleaux, dense are placed by the engine (`content/village/map/decor.json` 977). **Painted, shipped and never placed by the engine:** `bord_coniferes`, `bord_crete` (a conifer edge on a rock shelf), `sousbois_1/2/3` (used by the legacy `components/village/iso/Alentours.tsx` only). `plan_dense.webp` and `plan_feuillus.webp` sit in `assets/images/village/iso/foret/` with no entry in `art.json` at all.
- The 7 decor blockouts (`arbre_a/b/c`, `bosquet_a/b`, `rochers_a/b`, `art.json` decor, `production` off): grey blockouts, unusable as they are.
- The world tiles' own painted plain: only inside the hexagon.

## 3. Experiments (day, levels 1, 6, 12)

Tools: `render.ts` (one level drawn the way `png` draws it, over any dp box; derived from `../ground-roads/layers.ts`), `renders/world-l{1,6,12}-day.png` (the whole world box x -830, y -900, 1940 x 2220 dp at 1.5 px/dp), `view.py` (the phone screen at any camera, with the UI), `fill.py` (experiment c), `sheets.py` (all sheets).

- **(a) Tighter first view.** `ladder-01/06/12.png`: zoom ladders. Chosen: L1 **1.05** (today 0.80), L6 **0.66** (0.50), L12 **0.62** (0.48). At 1.25, L1 cuts the well and the scarecrow. At 0.75, L6 cuts the west wall. Below 0.62 at L12 the noise comes back. The opening widens at every level the village widens, so the widening itself reads as growth.
- **(b) Vertical placement.** The village box centre goes to screen y 330 (the middle of the band above the title block) instead of 387 (the middle of the map box): camera y + 57/zoom. `rejected-raise-only.png` shows this alone at today's zooms: it gets the camp out from under the title, but the top noise at L6 and L12 barely moves. It is not enough alone, but it is part of the proposal.
- **(c) Fill the top with shipped forest pieces.** `fill.py` places about 2 000 copies of dense, plan_dense, feuillus, plan_feuillus, melangee and bord_coniferes, at the engine's forest size (63 x 54 dp), back to front, above the plain's top edge with a ragged edge, mixed 18 % toward `isoJourLavis` to stand in for the day veil. `rejected-forest-fill.png` (today's camera): the top reads as land, a forest seen from above, and that fits the 30/10 rule. But a third of the screen becomes one repeating canopy carpet, and the bare mustard band between it and the island still reads as empty. Rejected as the main fix. `combined-proposal-forest.png`: with the proposal's camera, the forest only shows at the top corners. It is worth placing for pinch-out and pan, which show the noise today.

## 4. Sheets

Today's first screen on the left, the proposal on the right, 412 x 915 dp phone with the UI:
`sheet-01.png`, `sheet-06.png`, `sheet-12.png` (proposal: tighter + raised). Rejected or teaching: `rejected-raise-only.png`, `rejected-forest-fill.png`, `ladder-*.png`; `combined-proposal-forest.png` is the proposal plus the forest.

**Honest reading.**
- L6 and L12: the proposal is the best picture of the set. The walled town fills the screen and spills past its sides, the farm leads in at the bottom, and no noise is left (the plain's apex only shows faintly under the top scrim).
- L1: much better. The camp fills the width, the river and its bridges cross the top, there is forest all round, nothing is empty. **But it is still not a picture worth a screenshot**: closer up, the flat road grid and lawn blobs are bigger and become the subject. L1 depends on the ground and roads track; framing removes the emptiness, it does not add beauty.

## 5. Recommendation and what shipping it takes

1. **Opening frame (code only, no art).**
   - `frameScene` (camera.ts 87-93) and its callers `VillageMap.tsx` 294 and `openingCover` 96-102 (used by `png`, `agree`, and the two sibling tracks' scripts).
   - (i) Frame into the band above the title: pass the title block's height (`TITLE_BLOCK` + scrim, or the measured `titleTop`) and centre the box at its middle. One offset on `y`. `VillageScene` already knows `titleTop`, so it has to reach `VillageMap` (a prop or the runtime store).
   - (ii) A tighter zoom. Either one content constant per level tier in `layout.json` `zoom` (for example `opening: [1.05, 1.05, 0.9, 0.72, 0.72, 0.66, 0.66, 0.66, 0.62, 0.62, 0.62, 0.62]`, to be tuned; only 1, 6 and 12 measured here), or a rule: the smallest zoom at which the view's top stays below the painted plain's top edge, floored at the contain-fit. The table is simpler and gives the owner the reward curve directly.
   - `PHONE_AREA` in `tools/engine/png/resolve.ts` 13 should become the real map box (412 x 775, with the title band), or the CLI keeps judging a picture no player sees. That moves every `png`/`check map` capture and `look.json` reference, and fails `__tests__/engine-cli-png-scene.test.ts` and `engine-camera.test.ts` 519-524 until they follow.
2. **Pan and zoom limits.** Unchanged by (1): the clamp leaves the proposed frames alone. The zoom floor of 0.356 still lets a pinch-out show the noise and the island's diamond edges. Raising `zmin` to `steps[0]` 0.6, and clamping the camera so the view stays inside the painted plain rather than the island's middle half (camera.ts 23-42, `useCamera.ts` 83-89 `pinchInto` and the pan clamp), would close that. That is a separate choice for the owner.
3. **Tap targets.** Nothing to change: picking runs in map coordinates through the same camera. At L12 the opening view crops the arena (west) and the bell tower (east), so they need a pan to tap. If `focusOn` from the drawer list is used, it pans there.
4. **Art.** None needed for the framing. To cover pinch-out and pan, place the forest beyond the island: let `forestEntities` (decor.ts 186-224) use the terrain rect instead of the ground area at line 214, and add `bord_coniferes`, `bord_crete` and `plan_*` to `forestMasses`. That is shipped art. It costs decoded memory and image hosts (budget unmeasured; the `costs.ts` 58 note already flags world memory). Better still would be repainting the noise in the 12 terrain tiles as forest or fields: 3 to 5 tiles per light. That would be new paint, belongs to the ground track, and was not done here.

Files: `facts.ts`, `facts.json` (all camera numbers, levels 1, 2, 3, 4, 6, 9, 12), `forest.ts`, `render.ts`, `view.py`, `fill.py`, `sheets.py`, `renders/`.
Not checked: night; a landscape or tablet screen; other phone heights; the exact `insets` of a real device (24/24 assumed); levels other than 1, 6 and 12 for the zoom table.
