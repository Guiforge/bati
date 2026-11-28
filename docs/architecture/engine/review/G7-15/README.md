# G7-15 review: skirts drawn

What changed in the picture: each building's earth patch (G7-14's skirt) is now an image of its own,
baked at content build time (`tools/engine/generate-skirts.ts`, 4 px per dp, the `skirt_earth` look:
`isoTerre` by day, `isoTerreNuit` by night) and drawn in the ground layer after the baked tiles and
before the cast shadows, by the app's `Skirt` kind and by `png` at the same box.

## Files

- `crop-<id>-<light>.png`: `png`, level 12, scale 3, a 240 x 170 dp window (about four buildings wide)
  centred on the building's skirt; forge, watchtower, barn, by day and by night.
- `atelier-crop-<id>-<light>.png`: the same windows cut from the atelier's `render --map --level 12`
  (about 1.26 px per dp). The two agree on placement; `engine agree` reports a 0.033 px maximum delta.
- `diff/level-*.diff.png`: the `engine diff` images taken before `diff --update` (the `-2300` captures changed exactly as their day ones and are left out). Each level and
  light changed by 0.04 % to 0.13 % of the pixels, every change a red rim at a building's foot: the
  patch where it shows past the painted base. Nothing else moved.

## Style bible §13, rows 7 and 8

| Crop | Row 7: the base still shows? | Row 8: a piece floats? |
| --- | --- | --- |
| forge, day / night | Partly. The patch shows as a thin earth rim on the front edge. Most of it sits under the painting, whose own cobbled footing still reads as a slab, more clearly by day. | No piece is drawn. |
| watchtower, day / night | Less than before. The painted rubble footing now meets trodden earth on its left and front edges, so the edge is no longer clean grass. At night the rim is dark and almost reads as shadow. | No piece is drawn. |
| barn, day / night | Yes. The painted earth slab under the barn is larger than the patch, so the patch adds only a sliver at its right corner and the slab's hard outline stays visible. | No piece is drawn. |

**Pieces.** No piece is drawn in any shipped capture. Pieces need decor art that is `production`, and
none is yet (0 of 67 in `map/art.json`), so `composeScene` drops them. Their drawing is proven in jest
with decor flagged production: `village-engine-skirt`, the render audit's level 12 day case, and
`engine-png-skirt`. In those, a front piece's host comes after its building's.

**Verdict.** The patch is a flat polygon of one earth colour, with no texture or soft edge. It grounds
buildings whose painting stops at the walls (the watchtower). It cannot hide a painted slab larger than
itself (the barn). Row 7 improves where the patch is wider than the painted base and stays as it was
elsewhere; no row gets worse. Row 7 is fully met only with production pieces and a textured edge, and
both are art work.

## Attempt 2 (2026-11-18)

The earlier commits were replayed onto today's branch. `npm run content` re-baked every skirt to the same
bytes, and `engine diff` against the baselines is clean, so the crops, the diff images and the baselines
are those of attempt 1. They were looked at again and the verdict above stands. This attempt changes no pixel. It moves
the ledger merge out of `content-main.ts`, which no test imports, so `tools/engine/` keeps 100 % function
coverage. It also bakes over `mapMeta.levels` instead of a literal 12.

## Attempt 3 (2026-11-18): the rim

Audit finding: the patch was one flat polygon with hard straight edges, and past the painted base it drew a
new earth line (high road, watchtower). `generate-skirts.ts` now cuts the outline into runs of at most 2 dp,
jitters each vertex by up to 0.6 dp (hash of the building id, so static and byte-stable) and draws the
outer 1.5 dp of the patch at half alpha. No straight run is longer than one cell any more, and the edge
reads as ragged, feathered earth instead of a cut. The `skirts/` images, the baselines and the crops moved;
the per-level tiles did not (each level and light still changes by under 0.15 % of the pixels, all at
building feet; the `diff/` images are those of this attempt, against the attempt 2 baselines).

Crops are now six buildings, day and night: forge, watchtower, barn, plus the long-front-edge cases
high_road, farm and tent. They are cut from `png --level 12 --scale 3` (240 x 170 dp windows). The atelier
crops of attempt 1 showed the old hard patch and were removed rather than left stale; `engine agree` still
checks `png` against the atelier on placement.

| Crop | Row 7 | Row 8 |
| --- | --- | --- |
| high_road | The base still shows. The rim is ragged and soft, and the hard wedge between the path blob and the cliff is gone. | No piece drawn. |
| farm, tent | The base still shows; the patch is mostly under the painted slab and its visible rim is feathered. | No piece drawn. |
| forge, watchtower, barn | As before for the base; the watchtower's rubble now fades into grass through a soft earth rim instead of a crisp band. | No piece drawn. |

Row 7 is not worse than the baseline from before G7-15 in these crops. Pieces are still absent (no
production decor art), so row 8 holds trivially.

## Attempt 4 (2026-11-18): the atelier crops

Re-rendered with `render --map --level 12` by day and by night. `atelier-crop-<id>-<light>.png` (forge,
watchtower, barn) are the same 240 x 170 dp windows as the png crops, cut at the camera's 1.26 px per dp
and enlarged to 720 x 510 (so they are softer). They show the ragged, feathered patch as the app draws it.

| Atelier crop | Row 7: the base still shows? | Row 8: a piece floats? |
| --- | --- | --- |
| forge, day / night | Yes. The painted cobbled footing reads as a slab; the patch adds only a thin soft earth rim at its front edge, no hard line. | No piece drawn. |
| watchtower, day / night | Yes. The rubble footing meets a soft, ragged earth rim into the grass; at night the rim is dark and reads as shadow. | No piece drawn. |
| barn, day / night | Yes. The painted earth slab shows; the patch's feathered rim blends into the grass at its right and front, no crisp outline. | No piece drawn. |

The atelier and png crops agree on placement and on the rim.
