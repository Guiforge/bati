# G8L-03, ground art for every island extent (2026-11-24)

**Done, one paint batch, then the budget alert.** The ground paint is replaced: a new interior over the whole
`groundArea`, ten rims (levels 1 to 9 each, 10 for 10 to 12), a calm lighter patch under every building plot from the
level the building stands, the fields, and the level 1 to 3 dressing. **Spent 0.462 $** (one Klein batch, 11 jobs x 3
candidates at 0.014 $). The settle crossed the 130 $ alert (V1 now 130.47 $): no `budget ack` was run, no second
attempt was made. Everything after it needed no image.

Sheets (before left, after right, `png --view app --ui scrims`, day): `sheet-01.webp`, `sheet-06.webp`,
`sheet-12.webp`; the rims of the other levels: `sheet-rims-02-05.webp`, `sheet-rims-07-10.webp`. Every single render,
day 1 to 12 and night 1, 6, 12, is in `before/` and `after/` (webp q90).

## What was painted, and how

All Klein (`flux-3-image-klein`) at 2048 x 1328 over the ground area (`x -638, y -230, 1156 x 748 dp`, 1.77 px per dp,
one image, so no tile seams). Image 1 is an input drawn in context on the engine's own layers (`layers.ts`, the spike's
dumper, at that box), image 2 the spike's farm crop. Prompts in `paint.py`, inputs in `inputs.py`.

| job | input | kept | why |
| --- | --- | --- | --- |
| interior | level 12 lawn as flat green with small hard-edged drifts of three close greens (no soft patch to copy), stream as drawn, no fields, no plots | c1 | the most even rich green; c0 and c2 painted yellow light patches |
| rim01 | level 1 island, bays closed (100 px radius), a thin band (14 px in, 8 out, wobbling) in four kinds by a noise field: hedge, dry-stone, tall grass, rail fence; lighter plot patches; dressing shapes | c0 | stone walls, fences, hedge; dressing read best |
| rim02 to rim10 | the same for each level's own outline, plot patches of the buildings new at that level, fields from 4 | 02 c0, 03 c2, 04 c1, 05 c0, 06 c0, 07 c0, 08 c1, 09 c1, 10 c0 | the most varied border, no blotch beside the plots |

`cut.py` turns them into 24 sources (`content/village/paint/ground/`, provenance there), all pre-compensated for the
veil (`p' = (p - 0.2948 cream) / 0.7052`):
- `interior.webp`: local contrast x1.25 around a 12 px mean (see "check map" below for why).
- `rim-lNN.webp`: the bays (meadow), the band inside the outline, and outside it only what the paint added over the
  plain (colour difference from the input > 38, opened and closed). **Toned to the interior**: the low-frequency
  difference between the two meadows, measured on plain grass only (normalised gaussian, 40 px), is added to the stage
  paint, so where rim, bay or plot meets the interior no tone step shows (checked at 200 %).
- `plots-l01` to `plots-l09` (dressing, from N to 12), `fields.webp` (4 to 12), `dressing-l01.webp` (level 1: logs,
  stumps, the staked forge and fountain plots) and `dressing-l01-03.webp` (1 to 3: logs, stumps), each cropped to its
  own box.
- `roads.webp` and its entry are untouched (G8L-04's material). No paint here bears a road, so `measure.py align` does
  not apply.

## Against the judges' defects

1. **Heavy black hedge:** gone at every level. The rim is now about 12 dp of mixed low hedge, pale dry-stone wall, rail
   fence and tall grass, lighter than the meadow's shadows. It stays readable as an edge without outlining a sticker.
2. **Level 1 torn by beige pockets:** the bays narrower than about 1.2 cells are filled with meadow by the rim layer, so
   level 1 is one silhouette (the north pocket and the stream pocket are closed; the wide bay north of the stream
   stays plain, it is outside the village). The same closing pulls the blue tower of level 6 and the tall tower of
   level 12 onto island grass, which two judges flagged. The clearing has logs, stumps and two staked plots (forge,
   fountain, built at 2).
   **Not delivered: turned-earth beds.** All three candidates painted the brown furrowed beds as plank decks, so they
   are drawn in the input but kept out of the cut (`inputs.py` says so). The trophies' size is not a ground fix.
3. **No calmer ground under buildings:** each plot of `layout.json` gets a calm, lighter, close-cropped patch (footprint
   + a third of a cell, rounded, ragged), from the level its building stands, so no empty patch waits on an unbuilt
   plot. The heroes' hall and tent at level 1 show it most. The decor ground around stays the darker meadow.
4. **Flat green:** the interior is painted at full extent with tufts, clover, flowers and long grass, with soft
   variation and no blotch. It is still a fairly even olive green under the veil.

## Checks

- `engine validate`: ok. `npm run -s content`: ok (8 min 16 s at load ~19).
- `check map` levels 1, 6, 12, both lights: all ok. Night values equal their references (night raster unchanged).
  Day moves (value / reference):

  | level | largestFlat | valueRange | warmAccent |
  | --- | --- | --- | --- |
  | 1 | 0.093 / 0.097 | 0.208 / 0.217 | 0.087 / 0.082 |
  | 6 | 0.195 / 0.196 | 0.210 / 0.218 | 0.053 / 0.050 |
  | 12 | 0.199 / 0.200 | 0.214 / 0.222 | unchanged |

  valueRange drops because the near-black hedge was the frame's darkest value. With the plain paint level 1 day failed
  the ratchet (0.207, one tolerance worse); the interior's local contrast x1.25 brings it inside (0.208). Within
  tolerance, but lower: the integrator should know it moves.
- Jest, 13 suites that read the ground, the raster, the stream, check and agree (`engine-cli-check-map`, `engine-cli-check`, `engine-content-art-ground`, `engine-content-fresh`, `engine-ground-raster`, `engine-png-baked-ground`, `engine-scene-ground*`, `engine-scene-world`, `engine-stream`, `village-engine-ground`, `village-engine-stream`, `engine-agree`): 432 tests green, with the generated content regenerated in the worktree. `engine-content-fresh` first failed on `ground-paint.json` formatting, fixed by `biome format` (now in `write_json.py`'s usage line). On the committed branch, without the regenerated `generated/`, `engine-content-fresh` will report stale ground digests until the integrator runs `npm run -s content`.
- Bytes: `content/village/generated/ground-raster` 5 274 028 B before, 8 597 288 B after (day and night, night
  unchanged). Under the 12 MB of the brief at today's q85; no re-encode needed.
- Looked at 200 % crops of levels 1 and 6: no seam at rim, bay or plot edges, no transparent rim edge.

## What moves (for the integrator, not re-captured here)

- `content/village/generated/ground-raster/**` and its digests: every day level (all sources changed). **Not
  committed**: regenerate on integration (`npm run -s content`). Night is bit-exact.
- `look.json` `map:N:day` rows above, for every level; `building:*` day values whose crop shows ground (the forge was
  already off after G8L-02).
- Day baselines of every level (`rounds/baseline`, the png and agree tests that compare day pixels).

## What I would still fix

- **Turned earth** for level 1: paint it as dark soil with a separate input (a flat dark-brown shape reads as wood to
  Klein); about 0.042 $ once the budget is acked.
- **The interior is soft at deep zoom** (1.77 px per dp against a 4 px bake): a 4 px paint needs tiles and a seam
  blend.
- **Faint painted arcs** in the interior (Klein's edges around the drifts) show at 200 % as thin pencil curves.
- **Logs** read a little like boards from far.
- The plot patches are diamond-shaped and quite visible where a building is small (well, dummy); the skirt
  (G8L-06) will cover part of them.
- The roads, the top of the frame and the night are other tasks' and still the main weaknesses of every view.

## Files

`inputs.py`, `paint.py`, `cut.py`, `write_json.py` here, with `layers.ts.txt` (the spike's dumper, copied) and `dump-plots.ts.txt`, kept as `.txt` because the repo's `tsc` covers `docs/` and they are throwaway (rename to `.ts` and run with `npx tsx`: `layers.ts <level> day ~/.cache/bati-g8l-03/layers/lNN 1.77163 -638 -230 1156 748`, `dump-plots.ts ~/.cache/bati-g8l-03/plots.json`);
`content/village/paint/ground/**`, `content/village/map/ground-paint.json` and `ground-paint.md`. Renders and inputs
are in `~/.cache/bati-art-loop/iso/g8l-03/` and `~/.cache/bati-g8l-03/`.

## Integration (2026-11-24, integrator)

Landed as a072cb3f1 (fast-forward), generated content regenerated on the integrated tree in 4f4562aef, baselines
in 35c66d59b. With G8L-04's road material over this paint, `map:1:day` reads valueRange 0.211 (0.208 here alone)
and warmAccent 0.102 (earth roads).
