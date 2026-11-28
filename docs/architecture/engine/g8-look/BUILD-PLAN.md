# G8 look build plan: from the experiments to shipped engine work

The work can ship without any owner decision up to roughly Mara's "faithful rebuild" scores. Painted ground, the island rim, road material, baked night and relit sprites all go into rasters the engine already bakes, so they add no host nodes. The 605 ratchet does not have to rise: one host change frees about 170 nodes at level 12. That estimate comes from my count of level-12 night scene entities (`engine scene --level 12 --light night --json`), not from running the render audit.

**Code facts the plan depends on (read):**
- png already draws the baked raster tiles (`pngInput` in `tools/engine/run.ts`, `GROUND_RASTER` in `png/resolve.ts`). Anything baked into a tile therefore shows in both renderers at once.
- The day and night veils sit in the `ambiance` layer, which is above ground and forest and below objects. Buildings never get the veil.
- Ground tiles are encoded lossless (`tools/render/codec.mjs:42`, `lossless: 1`). Painted tiles encoded that way would blow the paint brief's 12 MB world cap.
- **Cheat 1:** the round-2 spike paint covers dp x -392 to 464 (`out/ground-r2-box.json`). The level-12 `groundArea` is x -638 to 518. About 250 dp of the west (fields, arena) and 54 dp of the east are unpainted.
- Skirts are baked once per building and the same at every level (`skirtsToBake`). They are mounted only with the player's real buildings.
- Node count at level 12 night:
  - 65 forest pieces, 80 decor, 18 wall stretches, 3 hedges, 2 bridges and 1 statue, each a `View` plus an `Image` (`EntityView.tsx`).
  - 21 skirts and 33 skirt pieces are already one host each.
  - 8 ambiance entities: the veil and 7 pools.

## 1. Tasks

**G8L-00, true first view in the CLI (done by the integrator, before wave 1)**
- Goal: add `png --view app`, which crops to the 412 x 775 dp map box with today's camera and optionally draws the scrims. Width binds the zoom, so this is a pure crop.
- Player-visible: nothing. Every judgement afterwards uses it.
- Writes: `tools/engine/run.ts`, `tools/engine/png/resolve.ts` (an `APP_AREA` beside `PHONE_AREA`), `tools/engine/png/overlay.ts`, `__tests__/engine-cli-png*.test.ts`.
- Reads: framing `facts.json` (`app.cover`).
- Check: `npm run -s engine -- png --level 1 --light day --view app`, plus jest `engine-cli-png`.
- Moves no baseline. 0 $. Small. No decision.

**G8L-01, host-node diet**
- Goal: an entity with exactly one painted part, no contact shadow and no children renders its `Image` as the host, with no wrapping `View` (Skirt already works this way).
- Player-visible: nothing. It frees about 170 nodes at level 12.
- Writes: `components/village/engine/kinds/EntityView.tsx`, `Decor.tsx`, `Prop.tsx`, `__tests__/village-engine-render-audit.test.tsx`, `__tests__/village-engine-layers*.test.tsx`.
- Checks:
  - `npx jest village-engine-render-audit village-engine-layers village-engine-hidden-work`
  - `npm run -s engine -- agree --json`
  - the hidden and held entities still use `display: none`
  - `useLoadReport` keys are unchanged
- Ratchet: leave `engineViews` at 605 (not a widening). The integrator sets it to the measured count at the end of the stage, after the tasks that spend nodes. If this task lowers it to its own count, the headroom is gone.
- 0 $. Medium. No decision. If the audit's pairing truly needs the `View`, the ratchet becomes the sixth owner decision.

**G8L-02, painted layers in the ground bake**
- Goal: `groundPngInput` gains image layers, each with a dp box and a level range:
  - the interior paint, cut through the level's island alpha;
  - a rim per island extent;
  - a road material per look, drawn inside the existing road bands (approach B);
  - flat ground dressing with `from`/`until` levels.
- Also: lossy WebP for the raster (q around 85), and the digest of every source image inside `groundInputDigest`.
- Player-visible: the painted ground, all levels (with fixture paints first).
- Writes: `tools/engine/generate-ground-raster.ts`, new `tools/engine/ground-paint.ts` (the mask-and-sample compositor, kept out of `png/draw.ts`), `tools/render/codec.mjs`, new `tools/engine/schema/groundPaint.ts`, new `content/village/map/ground-paint.json`, `content/village/paint/ground/` (the spike's `stage01b`, `stage06`, `stage12` and `roadsr2` paints as the first sources), `__tests__/engine-ground-raster.test.ts`, `__tests__/engine-content-fresh.test.ts`.
- Reads: ground-roads `compose_r2.py` (cut rules, the 1.2 px edge, "only hedge pixels outside the island").
- Checks:
  - `npm run -s content && git diff --exit-code content/village/generated` run twice (same bytes)
  - `budget --quality all --json`
  - `check map` at levels 1, 6 and 12 in both lights
  - `png --view app` at level 1
- Moves: every ground-raster tile hash, plus the `look.json` `map:*` entries and `baselines/engine/level-*.png`. Those two move in integration only.
- 0 $. Large. No decision.

**G8L-03, ground art for every island extent**
- Goal:
  - repaint the interior over the whole `groundArea`, which fixes cheat 1;
  - one hedge and stone rim per distinct extent: levels 1 to 10 each add cells, so 10 rims, of which the spike already has 3;
  - level 1 to 3 dressing painted flat: staked plots, logs, stumps, turned earth;
  - day paints pre-compensated for the veil (`p' = (p - 0.2948 x cream) / 0.7052`).
- Player-visible: the ground at levels 1 to 12, with the level 1 clearing first.
- Writes: `content/village/paint/ground/**` (images and provenance), and `content/village/map/ground-paint.json`, which this task owns from wave 2.
- Reads: `paint.py` `STAGE`, and `inputs_r2.py` (a flat input, no blotches).
- Checks: G8L-02's checks, `measure.py align` on any road-bearing paint, and a look at 200 % crops.
- Cost: about 1.0 $ (interior in 4 to 6 Klein tiles, 7 rims at 0.042 $, dressing). Medium. No decision.

**G8L-04, road material and classes on the existing network**
- Goal:
  - a painted road texture per look;
  - in `bandPath`: width by traffic, a taper into each door, smoothing across cells.
- The layout and the walking cells are untouched.
- Player-visible: roads at all levels.
- Writes: `tools/engine/generate-roads.ts`, `src/engine/roads/network.ts` (a kind per edge, from traffic), `content/village/map/roads.json` (widths), `content/village/paint/roads/**`, `__tests__/engine-roads*.test.ts`.
- Checks:
  - `npm run -s engine -- roads ...`
  - `validate`
  - `npm run content`
  - walkers unchanged: life and placement tests, and `agree`
- About 0.1 $. Medium. No decision. The level 1 loop and the dead-end spur remain: pruning them is decision (2).

**G8L-05a, night relight by script**
- Goal: a new `scripts/bld/relight.py` (from night `emissive.py`) rebuilds the 102 `*.nuit.webp` from the shipped day paintings, keeping the day's lights.
  - Asserts the alpha is identical.
  - Includes the lanterns `lanterne_1` and `lanterne_2`.
  - `integrate.py` calls it, so a re-integration does not undo the relight.
- Player-visible: night buildings at all levels.
- Writes: `scripts/bld/relight.py`, `scripts/bld/integrate.py`, `content/village/buildings/*/*.nuit.webp` and their `provenance.json`, the lantern night files and their `art.json` provenance.
- Checks: `assets`, `validate`, `png --building <id> --light night` for 5 buildings, `look.json` `building:*` night values.
- 0 $. Medium. No decision.

**G8L-05b, Klein windows under point masks**
- Goal: a Klein repaint ("steady lamp, no flames"), pasted back under discs around window and door points, never under a colour-difference mask. The level 1 sprites come first.
- Writes: the same night files as 05a, plus `content/village/buildings/*/hand.json` (the points).
- Reads: night `paint.py` and `paste.py`.
- Cost: about 0.15 $ for level 1, about 2.30 $ for all 84 sprites. Medium. Decision (4) only changes which stages go first.

**G8L-06, night as a baked palette**
- Goal:
  - night tiles graded from the uncompensated day paint (night `night.py` grade), with the value order fixed: wilderness darker than the village;
  - warm pools of at most 1.5 tiles, shaped by the paint's luminance, baked into each building's night skirt and each lantern's skirt piece. They then follow the player's real buildings, which a per-level lightmap cannot do;
  - the `isoNuitVoile` veil and the code pools removed (`ambianceEntities`);
  - window lights only where a sprite lacks them (`NIGHT_LIT_BUILDINGS` goes);
  - the night terrain tiles and forest regraded by script.
- Player-visible: night at all levels.
- Writes: new `tools/engine/ground-night.ts` (one call added in `generate-ground-raster.ts`, after G8L-02), `tools/engine/generate-skirts.ts`, `src/engine/lighting/entities.ts`, `src/engine/lighting/lights.ts`, `content/village/map/ambiances.json`, `constants/rawColors.ts` (the grade tints), `assets/images/village/iso/sol/*.nuit.webp`, the forest night files, `tools/engine/png/draw.ts`, the lighting and ambiance tests.
- Checks: G8-10's check list as written in `tasks.json`.
- Moves: night baselines and `look.json`. It frees about 8 nodes.
- 0 $. Large. No decision.

**G8L-07, growth pieces for levels 10 to 12**
- Goal: apply `pieces-at-625.patch` (commit `0fe7945e5`).
- Player-visible: the 10 to 11 and 11 to 12 steps change.
- Writes: `content/village/map/decor.json`, `content/village/map/art.json`, `src/engine/scene/decor.ts`, `docs/architecture/engine/profile.json`, the patch's test pins.
- Cost in nodes: +20 as patched, +10 once G8L-01 is in.
- 0 $. Small. Depends on G8L-01. No decision.

**G8L-08, day veil off the painted ground**
- Goal: lower the veil and wash in `ambiances.json`, regrade the world tiles and forest offline, and re-bake the day ground without pre-compensation (that restores the deep darks).
- Writes: `ambiances.json`, `rawColors.ts`, the world and forest day files, `ground-paint.json` (from G8L-03).
- 0 $. Medium. No decision.

**Decision-gated tasks**
- **G8L-09, decision (1), opening framing.**
  - What: a `zoom.opening` table in `layout.json`, the title-band offset in `frameScene` and `VillageMap.tsx`, the `PHONE_AREA` default switched to the app box.
  - Moves: every baseline, `look.json`, and the `engine-camera` tests.
  - Small to medium.
- **G8L-10, decision (2), pruned network.**
  - What: remove the path cells of `layout.json` `ground` that are on no access path and no main route, as in `roads_r2.py`. Adds a painted square in place of `pavingStones`, and one path at level 1.
  - Re-check A* routes to `forestEdge` and `gate`.
  - This is G8-08's freeze.
  - Medium.
- **G8L-11, decision (3), top of the frame.**
  - What: the 12 terrain tiles repainted per band (1-3, 4-8, 9-12) as fields and forest. New `.t9-12` variants in `layout.json`. Painted, not placed as forest sprites, so 0 nodes.
  - About 1.5 $. Medium.
- **G8L-12, decision (4), judging fixture.**
  - What: a `--state` realistic-player profile in `scene-cmd.ts` `villageInput`.
  - Moves: which captures and `look.json` values are the reference.
  - Small.

**Money:** about 2.8 $ without the decision tasks, about 4.3 $ with G8L-11. That is under the 8 $ left, but each batch past 130 $ needs a `budget ack`.

## 2. Waves

- **Wave 0:** G8L-00, by the integrator.
- **Wave 1:** G8L-01, G8L-02 and G8L-05a. Their files are disjoint.
  - Integrate: `npm run content` once on `feat/village-engine`, then the level 1 day and night captures with `--view app`.
  - A fresh reviewer judges level 1.
  - One commit for baselines and `look.json`, listing the reasons.
- **Wave 2:** G8L-03, G8L-04 and G8L-06.
  - G8L-06 needs G8L-02 and 05a.
  - `ground-paint.json` belongs to 03. 04 writes only the road files. 06 writes only the night and skirt files.
  - Integrate: regenerate `content/village/generated/**` rather than merging it. Judge levels 1, 6 and 12 in both lights.
- **Wave 3:** G8L-05b, G8L-07 and G8L-08.
  - Then the end of the stage: the ratchet set to the measured count (never above 605), a release build on the emulator, `budget`, `profile --level 12 --light night`.
- **Wave 4 (decisions):** G8L-10, then G8L-09, then G8L-11, in that order because all three write `layout.json`. G8L-12 can run in parallel with them.
- **Between waves:** levels 2 to 5 and 7 to 11 are judged once their rims exist (wave 2).

**Shared files:** generated content and baselines are owned by the integrator only. `rawColors.ts` goes to 06, then 08. The night building files go to 05a, then 05b.

## 3. Shortest path to a level 1 worth a screenshot

- Tasks: G8L-00, 02, 03 (level 1 extent and dressing only), 04 (material only), 05a, 05b (the 5 level 1 sprites, about 0.15 $) and 06.
- Without decision (1), the framing track and Mara both say level 1 stays "a small camp in a pale field", which I estimate at about 5. So add G8L-09.
- Decision (2) would remove the loop and the spur. It improves level 1 but is not needed for the screenshot.

## 4. What this does to `tasks.json`

**Replaced:**
- G8-10 by G8L-06.
- G8-13 (code ink marks) by G8L-02 and 03, since the paint carries the marks.
- The "world: roads and island ground" part of G8-16 and G8-17 by G8L-03 and 04.

**Split:**
- G8-07: its closer camera becomes G8L-09 and its top fill G8L-11. Its layout moves stay with G8-08.

**Stay:**
- G8-14, re-based so the skirt earth matches the painted earth. Its night pool goes into G8L-06.
- G8-11, which now depends on G8L-06.
- G8-12, G8-16 and G8-17 for decor, actor backs, hen and plinths, and G8-18.
- G8-21 to 24: their effect hosts must be paid from G8L-01's freed nodes, counted per seat. I did not measure them.
- G8-25, and G8-26 for motion only (its warm ground is absorbed).
- G8-31 to 35. G8-33 uses `--view app`.

## 5. Risks in the code, and the cheapest test for each

1. **Lossless tiles.** About 360 painted tiles at roughly 1 MB each is far over 12 MB. Test: encode one painted 1024 px tile both ways with `codec.mjs`, compare the bytes, and encode it twice to check the bytes are identical.
2. **The paint does not cover the ground area** (cheat 1). Test: overlay `ground-r2-box.json` on the level 12 `groundArea`.
3. **Softness.** The spike painted at 2 px per dp and the bake is at 4, while decode at the deepest zoom reaches about 6.6. Test: `png --level 1 --scale 3`, cropped.
4. **The veil.** The spike's sheets are pre-compensated, which clips the darks. A raw paint under the shipped veil melts again (`wash-r2.png`). Test: bake the raw paint and the pre-compensated one and compare.
5. **Pools that ignore the player.** The night spike's lightmap and its by-eye points for 8 sprites assume rank = level and every building standing. The app builds per player. That is why pools go into skirts. Test: `png --state` with a rough-stage village.
6. **Glow over objects.** The spike's additive fire glow over villagers and trees has no engine equivalent. `plus-lighter` is Android 10+ only and unmeasured on the Fairphone. Test: one glow `View` in a release build on the emulator, frame time read with `profile`, then G8-34 on the phone.
7. **Memory and decode.** Decoded MB stays the same only if the tile plan stays the same. Fields painted out to the frame would add tiles, so they belong in the terrain tiles. Lossy decode time on the phone is unmeasured. Test: open time on the emulator release build.
8. **G8L-01 assumptions.** It assumes picking does not use the `View` (the framing report says picking is in map coordinates) and that the audit's `pairImages` can pair a host `Image`. Test: run the audit on level 12 alone right after the change.
9. **Bake time** goes up for every `npm run content`, since node must decode the paints. Test: time `npm run content` before and after.

I did not read SPEC.md or AGENTS.md in full, the `roads_r2` code, `decor.ts`, or the patch itself, and I did not run jest or the audit. The 170-node figure is an estimate from the scene's entity count. If the audit does not confirm it, the ratchet becomes the sixth decision.

### Critical files for implementation
- /home/guiforge/Documents/code/bati-engine/tools/engine/generate-ground-raster.ts
- /home/guiforge/Documents/code/bati-engine/components/village/engine/kinds/EntityView.tsx
- /home/guiforge/Documents/code/bati-engine/src/engine/lighting/entities.ts
- /home/guiforge/Documents/code/bati-engine/tools/engine/generate-skirts.ts
- /home/guiforge/Documents/code/bati-engine/tools/render/codec.mjs

Written 2026-11-24 by the planning agent, from the four experiment tracks. Status of each task lives in BOARD.md.
