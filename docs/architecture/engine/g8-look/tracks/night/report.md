# Night spike (G8 look): status 2026-11-24

**Spent: 0 $.** The only paid test (Klein repaints of night sprites with lit windows) was refused by the guard before any call:
```
$ python3 docs/architecture/engine/g8-look/tracks/night/paint.py heroes_hall grand 1
alert stop, checkpoint: V1 spent 127.62 $ of 140.00 $,871 batches; tell the team lead, then `iso_loop.py budget ack`
```
budget.json holds `alert_ack: 11` against 127.62 $ counted (`by_balance`; see the ground-roads report for the 18.45 $ spent outside the ledger). I did not work around it. Everything below is free: composites built offline from the engine's own layers.

## Deliverables
- `sheet-01.png`, `sheet-06.png`, `sheet-12.png`: current night on the left (engine png), proposed on the right.
- `windows-3-buildings.png`: technique (b) on three buildings of different sizes.
- `out/level-NN-night-{full,windows,ground}.png` and `out/metrics-lN-*.json`: the composites and their numbers.
- `diag/`: `day-vs-night-sprites.png`, `emissive-registration.png`, `hand-light-points.png`, `emissive-key-test.png`, `windows-mask-test.png`, `lanterns.png`, `l1-crop.png`.
- Scripts:
- `split.ts`: one level split at the objects layer, with sprite overrides.
- `night.py`: the composite.
- `emissive.py`: keeps the day painting's lights.
- `windows.py`: an automatic window detector, rejected.
- `sheet.py`: the before-and-after sheets.
- `paint.py`: the Klein repaint, ready but never run.

## 1. Diagnosis

**Art pipeline (the main cause).**
- All 102 building night sprites in `content/village/buildings/<id>/<stage>.nuit.webp` are `famille_jour.nuit(day, None)`: every pixel is graded and nothing is relit (`scripts/bld/integrate.py:227`; the provenance says so for 97 + 5 of them).
- So a window is lit at night only if the day painting painted it lit, and the grade then halves it (`CHAUD` 0.56).
- Only 9 of 102 day paintings have panes bright enough for `vitres()`. The mythic stages are painted with more lit windows; the rough to grand stages have almost none.
- The street lanterns (`accessoires/lanterne_1`, `_2`) are lit by day and off at night: the grade turns them off.
- The older relight path is broken anyway. The blockout emissive masks are 896x1344 (or 512x1280, 1280x1600) and are resized with NEAREST onto 896x1152 paintings, so the light lands on walls and roofs, not on windows (`diag/emissive-registration.png`).

**Code.**
- The night veil `isoNuitVoile` `rgba(15,42,107,0.42)` sits in the `ambiance` layer, over the ground, the painted forest and the plain, and under the objects. This is the "blue filter".
- The island lawn is vector colour drawn under that veil. It comes out lighter and greener than the buildings.
- `NIGHT_LIT_BUILDINGS = 2` (`src/engine/lighting/entities.ts`) keeps the windows of the first 2 buildings by id. Only 9 of 21 buildings have `window` points, mostly from rank 5 to 10. At level 12 that means the hall and the arena.
- Ground pools: one radial at the front corner of a building, alpha 0.3, 0.7 to 0.85 cells wide. Level 1 gets one, the campfire's.
- Villagers are drawn at 0.5 brightness and nothing lights them.

Both halves have to move.

## 2. What was tried (levels 1, 6 and 12)

`split.ts` draws each level with `drawScene` in two passes:
- below the objects layer: floor, world, ground, painted forest, ambiance, building shadows;
- above it: objects, air, clouds, overlay, door glows, fireflies.

Below plus above gives back `full.png` with 0 pixels off by more than 8 on all three levels, and `full.png` matches the level 1 baseline capture (1.1 % of pixels off, from the actors). Relit sprites go back in as overrides, so the engine places and sorts them.

**a. Graded night ground with baked pools.**
- Source: the day ground with no veil.
- Grade:
- 60 % moonlight taken from the day value, (0.46, 0.56, 0.88);
- 40 % of the day hue kept, (0.60, 0.68, 0.90);
- a mild value curve, 1.1·v^1.1;
- darker away from the lights: ×0.95 near them, ×0.55 at the frame edge.
- Lightmap:
- every light from (b) throws a soft 2:1 ellipse at the foot of its building;
- the light takes 60 % of the ground's day colour and 40 % of `isoLueur`;
- it is saturated with 1−exp(−x), so crowded pools never burn white.
- No veil.

**b. Lit windows.**
- **Klein repaint:** blocked by the guard, not tested.
- **Automatic detector** (dark compact openings in the day painting): rejected. It finds the two watchtower windows but also eaves and tent gaps, and misses most real windows.
- **Emissive key** (`emissive.py`): warm, saturated, bright pixels that stand above their surroundings are taken from the day painting, ×1.15, with a soft halo. It needs no authored data. It catches the fires, the hall's panes, the mythic windows and the lanterns, and it grows with stage on its own.
- **Window points:** a warm pane snapped to the dark opening under each point, with a halo.
- Points come from the `hand.json` window points, which line up with the mythic stage only.
- For 8 grand or rough sprites and the 2 lanterns, I placed points by eye on a 50 px grid (`POINTS` in `night.py`). They stand in for points a Blender export would carry.
- The alpha channel is identical to the shipped sprite (asserted in `work/three.py`).

**c. Level 1.**
- Fires get a strength by kind rather than by painted area: campfire 3.0, forge 1.4, dragon lair 1.0.
- The campfire gets a wide pool, plus an additive glow over the objects around it. The glow lights the three villagers and the nearest trees.
- Everything away from the fire falls off to dark.

## 3. What won, and the growth rule

The winner is a + b (key plus points) + the fire glow: `out/level-NN-night-full.png`. Neither half works alone:
- relit sprites with the shipped veil and lawn: the lights sit in the same blue fog;
- the new ground with the shipped sprites: dark buildings on a dark ground.

| level | light sources | fires | warm lit px, before | warm lit px, after |
|---|---|---|---|---|
| 1 | 3 (fire, the dummy's hut, a lantern) | 1 | 0 | 3452 |
| 6 | 28 | 2 | 224 | 3469 |
| 12 | 91 | 3 | 232 | 2560 |

The number of sources grows: 3, then 28, then 91. The lit-pixel count does not grow from 6 to 12, because it measures area and is dominated by the campfire glow; at level 12 the campfire is painted as the fire tornado.

Style bible rows, using the `tools/engine/look.ts` definitions over the whole frame (old / new):

| level | valueRange (≥0.25) | nearBlack (0.12–0.2) | warmAccent (≥0.03) | largestFlat (<0.1) |
|---|---|---|---|---|
| 1 | 0.077 / 0.122 | 0.001 / 0.109 | 0 / 0.014 | 0.272 / 0.297 |
| 6 | 0.098 / 0.139 | 0.009 / 0.344 | 0.001 / 0.004 | 0.399 / 0.234 |
| 12 | 0.101 / 0.139 | 0.013 / 0.372 | 0.002 / 0.005 | 0.398 / 0.247 |

- nearBlack overshoots at 6 and 12: the empty top third and the far plain go too dark.
- warmAccent stays under 3 % everywhere.
- largestFlat is slightly worse at level 1.

## 4. Honest look at the sheets
- **Inhabited: yes at 6 and 12.** Lit panes on the hall, watchtower, wizard tower, windmill, barn, farm and arena; warm pools on the square by the forge; villagers standing in light.
- **Level 1** reads as a camp around a fire, with a hut window and a lantern. Much better than 2.5, still a small picture.
- **Blacks hold**, if anything too much at 6 and 12.
- **What is wrong:**
- The island lawn grades darker than the forest around it, so its scalloped edge reads as dark puddles, worst at level 1 (`diag/l1-crop.png`). This is the ground-roads track's subject, made visible.
- The palette went from blue to blue-grey. Variety held (stream, roads and roofs keep their hue), but the far ground could take more blue.
- Points that miss a real opening give a flat sticker pane: the dummy's hut and the barn door. The watchtower, where the points land on real windows, looks painted.
- The south farm houses belong to the painted world raster, not to entities, so they stay dark.
- The large halos (wizard tower, campfire) border on the spotlight Mara warned about.

## 5. Prompt and models
No model ran. The repaint is ready in `paint.py`:
- Model: Klein (`flux-3-image-klein`).
- 3 candidates at 896x1152, 0.009 $ each, through `iso_loop.reserve` / `settle`, probe `g8_night`.
- Image 1: the night sprite on black. Image 2: the day painting on black.

Prompt:
> Image 1 is a hand-painted building at night, inked like a Belgian comic, on a black background. Image 2 is the same building by day. Keep image 1 exactly: the same outline, the same roof, walls, timber and stones, the same blue moonlit colours and the same camera. Only change the windows and the door: every window and the doorway glow warm amber-orange from a fire inside, bright at the centre of each pane with dark wooden mullions, and a soft warm light spills from each opening onto the wall right around it and onto the ground just below the door. Each lit window is a small rectangle, about one fortieth of the image wide. The rest of the building stays dark blue. Black background.

To resume after `budget ack`:
1. Run `paint.py training_dummy rough 1`, `paint.py watchtower grand 1` and `paint.py barn grand 1` (9 images, about 0.09 $).
2. Paste each result back under a window mask.
3. Compare with `windows-3-buildings.png`.

## 6. Shipping cost

**Sprites (offline, no frame cost).**
- Change `famille_jour.nuit` / `integrate.py` to keep the day lights (`emissive.key`) and to light window points. That rebuilds all 102 sprites by script, at 0 $.
- The real work is the points. They exist for 9 of 21 buildings, and only line up with the mythic stage. About 84 non-mythic stage paintings need their own points, fewer once you drop those with no windows.
- If snapped panes look pasted on, the alternative is a Klein repaint of 84 to 102 sprites, 3 candidates each: about 2.50 to 3 $, pasted back under a mask.
- Bytes: the relit sprites re-encode 4 % smaller (37 sprites, 4.23 MB down to 4.06 MB at WebP q90). Decoded MB is unchanged.

**Engine.**
1. Bake the night ground per level from the day ground plus a lightmap, in `generate-ground-raster`. It needs the window, door and fire points of every building at its drawn stage, plus the lanterns from `decor.json`.
 - About 12 levels × 15 tiles × 30 KB ≈ 5.4 MB for the night, inside the 12 MB ground-raster budget in `paint-brief.md` (1.64 MB today).
 - Decoded MB is unchanged, because decode is set by the layout.
2. Drop `isoNuitVoile` over the ground and forest, and the code pools. The painted forest and plain need the same grade.
3. `NIGHT_LIT_BUILDINGS` becomes moot once the windows are in the sprites.
4. Live fires: 1 to 3 additive glow images (`mixBlendMode: "plus-lighter"`). Nobody has measured this on the Fairphone. The fallback is a normal-blend glow image.
5. The painted world raster (the farm houses) needs its own night lights.

## Limits
- The grade, the lightmap and the fire glow are Python on the engine's layers, not engine code.
- I placed 8 sprites' points by eye, and tuned strengths on these three levels only.
- The `windows` and `ground` variant metrics were taken one tuning step before the final `full`.
- `work/` is about 45 MB of split layers you can regenerate with `split.ts`.

## 7. Klein repaint vs snapped panes (2026-11-24, after `budget ack`)

**Run.**
- Command: `paint.py <building> <stage> 1` for `training_dummy rough`, `watchtower grand` and `barn grand`.
- 3 Klein candidates each (`flux-3-image-klein`, 896x1152), prompt as in section 5.
- Cost: 0.027 $ a building, **0.081 $ in total**, settled through `iso_loop`.
- Raw candidates: `paints/<b>_<s>_a1_cN.png`, montage in `diag/klein-candidates.png`.

**Pasted back under a mask (`paste.py`).**
- The mask is the pixels where the repaint is at least 25 brighter and 30 warmer (red minus blue) than the shipped sprite. It is opened, grown by 4 px and feathered (sigma 2.5), and kept inside the shipped alpha.
- The alpha is the shipped one, so **the silhouette and the tap mask stay the same by construction**.
- Picked: dummy c0, watchtower c2, barn c0. Results in `out/<b>_<s>.klein-masked.png`.
- Comparison: `windows-klein-vs-panes.png` (shipped night, snapped panes, Klein under mask).

**Did Klein keep the silhouette?**
- Close, not exact. Raw output against the shipped alpha, IoU 0.91 (dummy), 0.95 (watchtower) and 0.93 (barn).
- Mean colour drift outside the mask is 16, 10 and 8 levels.
- So the raw repaint cannot ship as is. Under the mask, the mask throws that drift away.

**Which reads as painted.**
- **Klein under mask.** Lit panes have mullions and uneven flame light, and warm light spills onto the wall and the threshold. On the barn it lights the open door and two windows.
- The snapped panes stay flat stickers on the dummy's hut and the barn door. They only pass on the watchtower, where the points land on real openings.

**Klein's faults.**
- It lights the wooden face of closed doors (the watchtower's right door, a barn door leaf) as if they glowed.
- On the dummy, the mask kept a fire-like doorway and lost the lit window, because that pane was not warm enough against the shipped pixel.
- Fix both by restricting the mask to window and door points (a disc around each), instead of "everything that got warmer".

**Recommendation for the 84 non-mythic sprites: a mix.**
1. All 102 sprites: the script with no data (`emissive.key`) keeps the lights already painted by day. This already covers most mythic stages. 0 $.
2. The rough to legendary stages with windows (about 84, fewer without the no-window buildings): a Klein repaint, 3 candidates each, pasted under a mask made from window and door points, not from the colour difference.
 - About 84 x 3 x 0.009 = **2.30 $**, plus one pick per sprite by eye.
 - The points are still needed, but only to place the mask, so a rough click per opening is enough.
3. Snapped script panes only as a fallback, where no Klein candidate keeps the openings.
