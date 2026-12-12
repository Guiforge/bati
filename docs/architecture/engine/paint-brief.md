# Painting brief and budget (G8-15)

The order of wave G8, step 3: what the painting session (G8-16, FLUX, with Guillaume there) paints, and the size and decode
budget it paints inside. This page is the list and the budget only. It decides nothing about the look: colours, accents and
compositions are chosen in the session, against `docs/designs/village-style-bible.md` and its §13.

Sources, read on 2026-11-24:

- `VALIDATIONS.md`, `G8-05: ok, with rejects`: the roads read as a flat MS Paint fill, and the green round the village as
  mouse-painted flat colour that blends badly with the painted art, worst at level 1. Both are to be painted, the roads
  and the island ground first, level 1 first. The empty top of the frame (no trees) is G8-07's, not this brief's.
- `VALIDATIONS.md` has no `G8-08:` line yet: the layout is not frozen. This brief does not wait for it, the painting does
  (G8-16 depends on G8-08). Sizes below that depend on the layout (the island ground) are given per level and must be
  re-read from the bake once G8-08 is in.
- `content/village/map/art.json`: of camp (5), decor (32), forest (9) and world (21), only 7 decor pieces are still
  `production: false`, the blockouts G5-36 left off. Every other piece was switched on by G8-04 and passed step 0.
- `docs/architecture/engine/questions/DECISIONS.md` § must open the plan of wave G8: Night as its own palette (night actor sheets, G6-20 item 14), Figures
  (one accent colour and lighter modelling per figure), Slot parts at the opening zoom (plinths still missing at most
  contact edges), Painted dense ground.
- `npm run -s engine -- budget --quality all --json` on this commit (density 3.0, viewport 425 x 946 dp, day 1, wave 0,
  levels 1, 3, 6, 9, 12).

## The budget today

### Decoded MB per zoom level (`decodedMb`, from `budget`)

Value / `quality.json` ceiling (room left). Zoom levels are `DECODE_ZOOM` 0.636, 1.06, 1.75, 2.2; the deepest is 2.2.

| Quality | zoom 0.636 | zoom 1.06 | zoom 1.75 | zoom 2.2 (deepest) |
| --- | --- | --- | --- | --- |
| rich | 89.05 / 97.96 MB (8.91) | 231.81 / 255 MB (23.19) | 380.60 / 418.67 MB (38.07) | 414.47 / 455.93 MB (41.46) |
| standard | 39.59 / 43.55 MB (3.96) | 110.04 / 121.05 MB (11.01) | 255.06 / 280.57 MB (25.51) | 228.60 / 251.36 MB (22.76) |
| lite | 22.30 / 24.54 MB (2.24) | 61.85 / 68.04 MB (6.19) | 168.73 / 185.6 MB (16.87) | 158.24 / 174.01 MB (15.77) |

### Shipped bytes per group (`shipped.images`, from `budget`)

No size ceiling exists (SPEC, Static budgets: Guillaume sets it; `AGENTS.md` has had no APK size gate since 2026-10-18), so
"room" here is the brief's own allowance below, not a gate.

| Group | Day | Night | Shipped MB |
| --- | --- | --- | --- |
| camp | 20 486 | 14 130 | 0.03 MB |
| decor | 151 200 | 101 226 | 0.25 MB |
| forest | 335 642 | 208 242 | 0.54 MB |
| world | 3 376 116 | 1 167 068 | 4.54 MB |
| actorSheets | 607 982 | 607 982 | 1.22 MB (the night entries are the day files, counted twice) |
| fields, rampart, skirts, statue, water | 30 948 to 450 772 a group, day + night | | 0.93 MB; not briefed: fields, rampart and water were not rejected at step 0, skirts are baked by code (G7-15), and the statues' night entry is the day file, a missing night not in this wave's findings (left to a later look) |
| ground raster | 1 635 044 (160 distinct tiles for all 12 levels, both lights; a tile shared by several levels counted once) | | 1.64 MB, measured from the files the `level-*.ts` of `content/village/generated/ground-raster/` name; `budget` does not list it, it counts the images of `index.app.ts` only |
| all images in `index.app.ts` | | | 6.81 MB |
| generated TS | | | 4.44 MB |
| total | | | 11.25 MB |

### The budget the painting stays inside

Pieces that are `production: false` today (the 7 decor blockouts, the 7 `walkBack` sheets, the hen) are absent from
`index.app.ts` (SPEC, Look gate), so `budget` counts none of their bytes yet: turning them on adds decoded MB as much as a
new plinth does. A piece that replaces a shipped one at the same source size (the 7 `face` sheets, the ground raster
tiles) leaves decoded MB unchanged, because decode px is set by the layout and capped at the source size (SPEC, Decode
size).

1. **Decode, per group.** Everything this brief adds takes at most **half the room left** at every zoom and quality, the
   other half kept for the rest of G8, split per group as below. Decoded MB at zoom 0.636 / 1.06 / 1.75 / 2.2:

   | Group | Share | rich | standard | lite |
   | --- | --- | --- | --- | --- |
   | decor (7 pieces) | 25 % | 1.11 / 2.90 / 4.76 / 5.18 MB | 0.49 / 1.38 / 3.19 / 2.85 MB | 0.28 / 0.77 / 2.11 / 1.97 MB |
   | actor sheets (7 backs) | 30 % | 1.34 / 3.48 / 5.71 / 6.22 MB | 0.59 / 1.65 / 3.83 / 3.41 MB | 0.34 / 0.93 / 2.53 / 2.37 MB |
   | life (hen) | 5 % | 0.22 / 0.58 / 0.95 / 1.04 MB | 0.10 / 0.28 / 0.64 / 0.57 MB | 0.06 / 0.15 / 0.42 / 0.39 MB |
   | plinths | 40 % | 1.78 / 4.64 / 7.61 / 8.29 MB | 0.79 / 2.20 / 5.10 / 4.55 MB | 0.45 / 1.24 / 3.37 / 3.15 MB |
   | world (roads, island ground), face sheets | 0 | unchanged: same tiles, same sources | same | same |
   | all | 100 % | 4.46 / 11.60 / 19.04 / 20.73 MB | 1.98 / 5.50 / 12.76 / 11.38 MB | 1.12 / 3.10 / 8.44 / 7.88 MB |

   The tightest cell is lite at zoom 0.636. A group may lend its share to another; the total line may not move. G8-17
   proves it with the same `budget --quality all --json`: the rise of each `decodedMb.perZoom` value over the table
   above stays under the total line, every value still `ok`, no ceiling raised. `budget` has no per-group decode figure,
   so only the total is measured; G8-17 writes its estimate per group, before and after, in its commit.

2. **Size, per group.** Lossy WebP for every painted piece, alpha where it has a cut-out. Shipped day + night: world (the
   ground raster after re-bake, all 12 levels) at most 12 MB; actor sheets at most 2 MB; plinths at most 1 MB; decor at
   most 0.5 MB; life at most 0.1 MB. Total shipped images at most 22 MB (today 6.81 MB plus the raster's 1.64 MB).

## Pieces to paint

Each piece is painted by day and graded or painted by night: a night file that is the day file is a missing night.
Every new image is FLUX by default (Guillaume, 2026-11-20): FLUX 3 Klein first, a larger FLUX model when Klein cannot hold
the result (the reason in the image's provenance entry), OpenAI gpt-image only when FLUX cannot do it, said and justified
in the same entry.

### camp

Nothing off and nothing rejected at step 0: `caisses_2`, `lanterne_1`, `sacs_de_grain_2`, `tas_de_bois_2`, `tonneaux_1`
stay as they are.

| Piece | Why | Size px |
| --- | --- | --- |
| (none) | | |

### decor

The seven blockouts left off by G5-36; the 25 painted pieces passed step 0.

| Piece | Why | Size px | On disk (not shipped while off) |
| --- | --- | --- | --- |
| `arbre_a` | missing: blockout, `production: false`, night is the day file | 512 x 768 | 6 438 B |
| `arbre_b` | missing: blockout, night is the day file | 512 x 768 | 6 708 B |
| `arbre_c` | missing: blockout, night is the day file | 512 x 768 | 7 730 B |
| `bosquet_a` | missing: blockout, night is the day file | 512 x 768 | 8 196 B |
| `bosquet_b` | missing: blockout, night is the day file | 512 x 768 | 7 882 B |
| `rochers_a` | missing: blockout, night is the day file | 512 x 768 | 4 446 B |
| `rochers_b` | missing: blockout, night is the day file | 512 x 768 | 4 254 B |

### forest

Nothing off and nothing rejected at step 0 (the repetition G8-04 noted is placement, not paint).

| Piece | Why | Size px |
| --- | --- | --- |
| (none) | | |

### world: the roads and the island ground

The terrain tiles (`terrain_00` to `terrain_32`) passed step 0 at 1656 x 1614 px; G8L-11 repainted them at 1257 x 2124 px as the land
around the village, one set per band (1 to 3, `t4-8`, `t9-12`, plus `t10` to `t12` under the off-island pieces), each
place stretched to 591 x 999 dp so the land covers every pan and the pinch floor (`tracks/g8l-11/report.md`). What G8-05
rejected is drawn by code, not by an `art.json` piece: the flat fills of the ground raster.

| Piece | Why | What the paint replaces | Size px | Shipped today |
| --- | --- | --- | --- | --- |
| roads, level 1 first | rejected (G8-05): flat fill | the `ROAD_LOOKS` fills of `src/engine/scene/art.ts` (`road_earth`, `road_stones`, `road_paving` with its stones and joints), baked into the ground raster by `tools/engine/generate-ground-raster.ts` | the raster's: 15 tiles of at most 1024 x 1024, 4 px per dp, over 1156 x 748 dp (4624 x 2992 px) per level and light | 1.64 MB, roads and lawn together |
| island ground (the lawn), level 1 first | rejected (G8-05): mouse-painted flat colour | the lawn colours and patches of `src/engine/scene/ground.ts` (`v.grass`, `cell.patch`), same bake | same raster | (in the line above) |

How it meets the painted terrain: the raster is already transparent off the island (G8-04), so the terrain tiles run under
it; the island's edge stays its rim of rounded bushes, never a line (§13 row 7). A road meets the lawn through a band of
pebbles and tufts 0.3 to 0.5 cell wide, not an edge. Level 1 is painted and judged first. The night versions are their
own palette (§9, §13 row 12), not a blue grade of the day.

The roads change with the level (`content/village/generated/roads/`), so the paint takes one of two forms, chosen in the
session (G8-16), both inside the 12 MB of budget 2:

| Option | What is painted | Shipped cost | What it needs |
| --- | --- | --- | --- |
| A, textures | one texture per road look (earth, stones, paving) and one or two for the lawn, by day and by night, filled into each level's shapes when the raster is baked | the textures (under 1 MB) plus the re-baked raster, which grows as painted tiles compress worse than flat ones | a change to the bake: `tools/engine/generate-ground-raster.ts` and `src/engine/scene/ground.ts`, which are not in G8-17's writes today |
| B, painted levels | the island ground of each level painted whole, over the baked layout, cut into the same 15 tiles | up to 360 painted tiles (15 x 2 lights x 12 levels); lossy WebP at about 30 KB a tile fits 12 MB, more does not | the bake reads painted tiles in place of the fills: the same two files |

Either way G8-17, which integrates, needs `tools/engine/generate-ground-raster.ts` and `src/engine/scene/ground.ts` in its
writes, or a task of its own for the bake.

### Actor sheets

Seven villagers: each `walk` and `idle` sheet is one `face` file whose night entry is the day file (G6-20 item 14), each
`walkBack` is a blockout off. Figures (G6-34, G6-25): one accent colour and lighter modelling per figure so it reads at
phone size; the accent is chosen in the session (§13 rows 5 and 13), not here.

| Piece | Why | Size px | On disk (not shipped while off; `face` sheets shipped) |
| --- | --- | --- | --- |
| `villageois_champion_face` | night only (night is the day file); accent and modelling | 768 x 768 | 12 064 B |
| `villageois_farmer_face` | night only; accent and modelling | 768 x 768 | 14 722 B |
| `villageois_herbalist_face` | night only; accent and modelling | 768 x 768 | 20 640 B |
| `villageois_minstrel_face` | night only; accent and modelling | 768 x 768 | 15 868 B |
| `villageois_sage_face` | night only; accent and modelling | 768 x 768 | 12 886 B |
| `villageois_smith_face` | night only; accent and modelling | 768 x 768 | 19 664 B |
| `villageois_watcher_face` | night only; accent and modelling | 768 x 768 | 11 682 B |
| `villageois_champion_dos` | missing: blockout `walkBack`, day and night | 768 x 768 | 7 164 B |
| `villageois_farmer_dos` | missing: blockout, day and night | 768 x 768 | 6 366 B |
| `villageois_herbalist_dos` | missing: blockout, day and night | 768 x 768 | 6 590 B |
| `villageois_minstrel_dos` | missing: blockout, day and night | 768 x 768 | 6 594 B |
| `villageois_sage_dos` | missing: blockout, day and night | 768 x 768 | 5 650 B |
| `villageois_smith_dos` | missing: blockout, day and night | 768 x 768 | 6 654 B |
| `villageois_watcher_dos` | missing: blockout, day and night | 768 x 768 | 5 480 B |
| `hen` (`content/village/life/hen.json`) | missing: blockout strip, night is the day file | 450 x 95, 3 frames | 16 064 B |

The cat, birds and mice already have their own night strips and are not briefed. The mice are still `production: false`;
the cat was repainted as Tiggy on 2026-12-12 (`docs/product/lore.md`) and ships. The dragon and the fireflies have no image (`day` and `night` are `null`): they are drawn by code and
are not briefed either.

### Plinths at contact edges

§13 row 8: nothing stands on a visible base; at least two overlaps per building, half the contact line hidden. R-22's slot
parts covered a few contact edges, most stay bare. The pieces are foot dressing (overhanging grass, pebbles, low plants,
beaten earth) painted to pass in front of a building's foot, one per contact edge, left and right. They are new pieces, held to
the plinths share of budget 1.

| Piece | Why | Size px |
| --- | --- | --- |
| `archery_range`, `armory`, `barn`, `campfire`, `castle_wall`, `champion_arena`, `dragon_lair`, `druid_grove`, `farm`, `forge`, `fountain`, `heroes_hall`, `high_road`, `observatory`, `quarry`, `tent`, `training_dummy`, `watchtower`, `well`, `windmill`, `wizard_tower`: left and right foot | missing: §13 row 8, contact edges bare at most stages in R-22's look (`review/R-22/README.md`; not yet measured per building) | budget unit 512 x 256 each at the S scale (384 px a cell, the decor pieces' scale); the shape is the session's |

A shared set (six to eight strips reused across buildings) is cheaper than 42 pieces and fits the 1 MB more easily; which
one is the session's call, measured by budget 1.

## Prompt rules (style bible, as settled)

- §1 rule 2, ink marks inside: buildings, solid decor and figures have an ink outline (`#0F1518`, 8 px outer, 4 px inner at
  the S scale, §4). The ground, the roads and the water never have an outline: their inside carries short 4 px ink marks
  (tufts, cobbles, cracks, ripples), 3 to 6 per cell (§13 row 6). No edge line along a road, a bank or the water (§12).
- §1 rule 1 and §4: painted, never flat; three tones per material, warm on the light side, cold in the shade; no flat
  colour over a quarter of a cell; light from the left (azimuth 225°).
- §4, no slab: a piece meets the grass through overhanging grass, pebbles and beaten earth, never a dark square.
- §13 rows to hold on every capture: 1 (no flat colour over 10 %), 3 (paths lightest, buildings middle, vegetation
  darkest, a range of 0.25), 4 (12 to 20 % near-black), 5 (one warm accent family), 6, 7 (no straight material edge over a
  cell), 8, 12 (night keeps a 0.25 range and 3 % warm saturated), 13 (figures small and darker than the path).
- Palettes: day from §3 (17 hex, `constants/rawColors.ts`); night from §9, its own palette (warm spill, near-black shadows,
  colour kept in moss and muted ochre), never a blue veil or green on green.
- Nothing from Thronebreaker, no image of it sent to FLUX (§12).

## Integration path

The session drops each image as `content/village/incoming/<group>/<name>.day.webp` and `<name>.night.webp`, groups
`decor`, `world` (the road and lawn textures), `actors`, `life`, `plinths`, with one `provenance.json` per folder (model,
prompt, seed, and the reason when it is not Klein). G8-17 moves them into place (art.json, dressing.json, actor files,
the ground bake once its writes include `tools/engine/generate-ground-raster.ts` and
`src/engine/scene/ground.ts`, see the world section), turns them `production: true`, and re-runs `budget --quality all --json` against budget 1 and 2.
