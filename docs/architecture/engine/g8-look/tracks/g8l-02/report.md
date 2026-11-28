# G8L-02, painted layers in the ground bake (2026-11-24)

**Done.** The ground bake now lays painted image layers over the code fills of every day tile. The layers come from
`content/village/map/ground-paint.json` (schema `tools/engine/schema/groundPaint.ts`, README `ground-paint.md` beside
it), and the sources live in `content/village/paint/ground/`. The first sources are the spike's paints. The night
raster is unchanged. Sheets: `sheet-01.webp`, `sheet-06.webp` and `sheet-12.webp`, before on the left and after on the
right, each `engine png --level N --light day` at scale 1. The single images are in `before/` and `after/`. All of
them are kept as webp q90, because the pre-commit hook refuses files over 2 MB.

## What was built

- **`tools/engine/ground-paint.ts`**, the compositor, kept out of `png/draw.ts` (that file only exports `blend`,
  `flatten` and `cellOf` now). For each tile it reads the canvas that `drawScene` drew, then lays the layers over it
  in kind order:
  - `interior`: cut by the level's own lawn, which is each ground tile's first paint, the grass outline. The mask is
    built per tile cell, exactly as `drawScene` builds it.
  - `rim` and `dressing`: drawn with their own alpha and never cut.
  - `road`: drawn only inside the bands of its `looks`, inside the tile cells.
  - No layer lands on the stream (band and banks, in the tiles it runs through). Its geometry stays the engine's,
    like the roads': bridges and banks sit on it. A first bake let the interior cover it with the paint's own
    stream, more saturated but not where the bridges are by construction. `village-engine-stream` caught it, and
    the stream is now the code's at every level, continuous with the stream outside the island.
  - Each source is stretched to its `box` (map dp), sampled bilinearly with alpha weighting, and limited to the box
    (`from` and `until` select the levels).
  - A pixel depends only on its map position, with binary masks and the centre rule. Two tiles therefore agree in
    their shared bleed, so no seam can show.
- **`generate-ground-raster.ts`**:
  - `groundRaster(level, light, rect)` draws a tile as the bake stores it. The bake uses it, and so does the test.
  - `groundInputDigest` now also hashes each layer of the level, with the sha256 of its source's bytes in place of
    its name. A changed paint re-bakes exactly the levels that draw it (tested with `rim-l06`: only level 6 moves).
  - A level and light with at least one layer is encoded **lossy WebP q85** (`PAINTED_QUALITY`). A level with no
    layer stays lossless, so night is bit-exact as before.
- **`tools/render/codec.mjs`**: a `webp-lossy <quality>` mode using the default method 4, one thread and the
  non-SIMD encoder. Alpha stays lossless (`alpha_quality` 100).
- **`tools/engine/assets.ts`**: `paint/` is left out of the orphan scan. These are bake sources and never ship;
  `loadGroundPaint` checks that every named source exists.
- **Sources** (`prep_sources.py` here, provenance in `content/village/paint/ground/provenance.json`), all at 2 px per
  dp over the spike box `x -392.26, y -299.25, 856 x 880 dp`, pre-compensated for the day veil, WebP q92, 2.4 MB in
  total:

  | file | from | levels |
  | --- | --- | --- |
  | `interior-l12.webp` | `stage12_a1_c0` | 1 to 12 |
  | `rim-l01.webp` | `stage01b_a2_c1`, the level's hedge ring | 1 |
  | `rim-l06.webp` | `stage06_a1_c0` | 6 |
  | `rim-l12.webp` | `stage12_a1_c0`, hedge outside the island only | 10 to 12 (one island extent, checked) |
  | `roads.webp` | `roadson_a1_c1` | 1 to 12, all three looks |

- **Differs from the plan:** the road source is `roadson_a1_c1`, not `roadsr2`. `roadsr2` was painted on the pruned
  network of decision (2). Seen through today's bands, it shows grass wherever a pruned cell still has a band, which
  covers about half the level 12 network. `roadson` was painted on today's bands.

## Risks

1. **Lossless tiles.** Encoding the painted level 12 tile at (-128, 25) gives 903 042 B lossless against 68 202,
   106 014 and 145 238 B lossy at q75, q85 and q90. A lossless painted world would be about 90 MB, so lossy it is.
   Every lossy encode, run twice, gave identical bytes. `npm run -s content` run twice gave the same sha256 on all 384
   files under `content/village/generated` plus `scripts/provenance.json`.
2. **Paint does not cover the area (cheat 1).** The share of lawn outside the box, which keeps the code fill:

   | level | 1 | 3 | 6 | 9 | 10 to 12 |
   | --- | --- | --- | --- | --- | --- |
   | lawn outside the box | 0 % | 0.4 % | 2.7 % | 3.2 % | 7.7 % |

   All of it is west of x -392, which is also the left edge of the phone cover, so none of it shows in `png`'s frame.
   It will show in a wider view.
3. **Softness.** At scale 3 (`closeup-l01-x3-seams.webp`) the hedge stones and tufts read soft, not blocky. The
   source is 2 px per dp, the bake 4 and the deepest zoom about 6.6, so the paint is upscaled 3.3 times there. The
   bilinear sampling hides the steps but not the missing detail. The fix is to paint at 4 px per dp (G8L-03). In the
   same close-up, no seam shows at the tile edges x -128 and y 25.
4. **The veil.** `risk4-veil.webp` shows a level 12 tile under 0.2948 cream. On the left is the raw paint, then the
   pre-compensated paint, then the raw paint with no veil. Median luminance is 140.4 raw against 105.8 compensated;
   the paint as painted is 104.8. The raw paint melts, and compensation gives it back. The shipped sources are
   compensated.
5. **Memory and decode.** `budget --quality all --json`: decodedMb is unchanged (rich 414.47 / 455.93), because the
   tile plan is the same. Lossy decode time on the phone is not measured.
6. **Bake time.** `npm run -s content` used 254 s of user CPU before and 336 s, then 329 s after (+30 %), at a load
   of about 15. Wall time after is 5 min 39 s; before, the wall time includes a wait for a heavy slot. The final
   runs (with the stream excluded) took 510 s and 430 s of user CPU at a load of 22 to 33, which says more about the
   machine than the bake. The per-tile cost is the masks and one bilinear sample per painted pixel and layer. The
   source decode is cached per process.

## Bytes against the budgets

| | before | after |
| --- | --- | --- |
| distinct tiles | 160 | 190 (103 day, 87 night) |
| bytes | 1 635 044 | 5 194 992 (day 4 368 598 lossy, night 826 394 lossless, unchanged) |
| largest tile | | 114 026 |

The paint brief gives the world 12 MB, so 5.2 MB fits. Today the paint covers about 60 % of the island area at most
levels. Once G8L-03 paints the whole `groundArea` with 10 rims, every day tile of every level may become distinct.
That is 180 tiles at about 100 KB, around 18 MB with night, which is over the cap. G8L-03 should re-measure, and
either drop to q75 (about 68 KB a tile, about 13 MB) or keep tiles away from the island identical across levels.

## Checks

- `check map` at levels 1, 6 and 12 in both lights: ok. Night values equal their references. Day values change
  slightly:

  | level | largestFlat | valueRange | warmAccent |
  | --- | --- | --- | --- |
  | 1 | 0.119 to 0.097 (now meets the target) | 0.208 to 0.217 | 0.064 to 0.082 |
  | 6 | | 0.206 to 0.218 | 0.035 to 0.050 |
  | 12 | | 0.205 to 0.222 | 0.039 to 0.056 |

- `validate`: no error.
- `png --view app` does not exist on this branch: G8L-00 is not merged here.
- Jest, 41 suites that read the ground raster (ground raster, content fresh, png, agree, check, diff, budget,
  profile, village-engine ground, map and stream, scene world, square and shadows): 40 green. Red:
  `engine-cli-check`, two tests that expect `check building forge` to exit 0. It exits 1 because `look.json`
  `building:forge` day warmAccent reads 0.228 against 0.11: the forge's crop now shows painted ground. That is a
  baseline-only red, for integration.
- `engine-loop-budget` and `engine-cli-film` went over their 10 s limits (11.8 s and 12.6 s) at a load of 35. Its
  `check` case is the same forge baseline.
- Fast gate: biome ci, tsc and deadcode are green. Coverage on the changed engine files: 100 % of functions for
  `ground-paint.ts`, `generate-ground-raster.ts`, `assets.ts` and the schemas. The full
  `coverage-changed.mjs` run was killed by another agent, and I did not rerun it whole.
- Tests updated for painted tiles:
  - `engine-scene-world` compares an output pixel to the mean of the raster block under it, not to one raster pixel:
    painted texture varies inside a block.
  - `village-engine-stream` allows 8 levels of lossy error by day; night stays exact.

## What I saw on the sheets

- The painted meadow, hedge rims and road paint are visible at levels 1, 6 and 12, with roads on their lines. The
  stream is the code's: paler than the painted meadow around it, but continuous with the stream outside.
- The rims sit on each level's outline, with no transparent edge and no seam.
- The road paint is narrower than the band in places, so a thin strip of the road paint's own grass shows inside the
  band edge (hard cut). That is for G8L-04, the material.
- The hedge rings are heavy and uniform, as the spike said. At level 1 the hedge follows both banks of the stream on
  the north arm. The island's holes along the stream show the plain with crisp curved edges. All of that is fixture
  art and engine island holes.
- Levels 2 to 5 and 7 to 9 have no rim yet: the interior is simply cut at the code outline.

## Left for G8L-03

- The interior over the whole `groundArea` (cheat 1).
- 10 rims, one per extent: 1 to 9 each, and 10 to 12 shared. Only 1, 6 and 10-12 exist now.
- Dressing: the format and the compositor support it and it is tested, but the JSON has none yet.
- Painting at 4 px per dp, against the softness.
- The tile budget above.
- `night: []` stays empty until G8L-06.
