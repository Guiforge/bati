# R-29 review: png draws light pools and hearths as soft glows

The round-2 look on R-23 found png night captures with flat, hard-edged pale ellipses under every light. `drawAmbiance`
in `tools/engine/png/draw.ts` filled a pool or hearth's inscribed ellipse at a flat 0.3. It now draws the pool with the
compositor's existing `drawGradient` (closest-side ellipse over the pose, no rotation), two stops in the body token's
colour: `POOL_HEART_OPACITY` (0.3) at the heart, 0 at the edge. That is what `Ambiance.tsx` draws with its SVG
`RadialGradient`. The veil is unchanged.

`POOL_HEART_OPACITY` is exported from `draw.ts`, and `__tests__/engine-png-layers.test.ts` reads the app's literal out of
`Ambiance.tsx` and fails if the two differ. A single constant that both renderers import would mean editing
`Ambiance.tsx` and `src/engine/lighting/`, which this task cannot write (see `questions/R-29.md`).

One frozen hash moved: `level-6-night-shadow.json` (the only png fixture with pools). The others have no pool or
hearth and kept their hashes.

## Files

| File | What it is |
| --- | --- |
| `png-level-{1,6,12}-night.png` | `engine png --level N --light night`, no browser, 1 px per map dp |
| `level-{1,6,12}-night.png` | the atelier, copied from `docs/architecture/engine/baselines/engine/`, 1079 × 2399 |

## Does each light read as a soft glow in both?

- **Level 1.** The campfire's pool is a warm patch that fades into the grass with no visible rim, in png as in the
  atelier. Before, png showed a pale disc with a hard edge. **Yes in both.**
- **Level 6.** At R-23 png showed four hard yellow discs under the plaza villagers. They are gone. The pools under the
  plaza and by the forge now fade out like the atelier's. They are faint at 0.3 over the night veil, the same
  strength the app uses. **Yes in both.**
- **Level 12.** The arena fire (lower left) and the walkers' pools fade softly in both captures. **Yes in both.**

Out of scope, seen while comparing: the atelier shows small bright lantern points (two lamps by the oak at levels 6 and
12, a villager's lantern) that png does not draw. The atelier's night is also bluer overall. Neither is a pool or a
hearth. Walker positions also differ between captures.

## Style bible rows checked (§13), measured

Measured by `python3 rows.py <png>...` (in this folder) over the whole image of each capture. Value range is the luminance
(Rec. 709, 0 to 1) at the 95th percentile minus the 5th. Near-black means luminance under 0.08. Saturated means HSV
S > 0.5 and V > 0.3, and warm means its hue is under 70° or over 330°. "Before" is `engine png` rendered from this
same tree with `draw.ts` as of d268c3567 (the flat 0.3 fill). The renders are deterministic, so only the pools differ.

| Capture | Value range | Near-black | Saturated | Warm saturated |
| --- | --- | --- | --- | --- |
| png level 1, before | 0.037 | 0.08 % | 1.78 % | 0.00 % |
| png level 1, after | 0.037 | 0.08 % | 1.78 % | 0.00 % |
| png level 6, before | 0.065 | 0.12 % | 1.33 % | 0.00 % |
| png level 6, after | 0.065 | 0.12 % | 1.33 % | 0.00 % |
| png level 12, before | 0.0911 | 0.210 % | 1.135 % | 0.108 % |
| png level 12, after | 0.0901 | 0.211 % | 1.135 % | 0.108 % |
| atelier level 1 | 0.038 | 0.12 % | 87.77 % | 0.00 % |
| atelier level 6 | 0.057 | 0.21 % | 85.76 % | 0.03 % |
| atelier level 12 | 0.077 | 0.30 % | 83.61 % | 0.14 % |

- **Row 11, light sources spill.** Measured: warm saturated is unchanged at every level. A pool at 0.3 over the veil
  is not saturated, flat or graded, so the spill does not count as "saturated" either way. Seen: each fire and lantern
  now spills warm paint that fades within about a tile, with no rim. That is closer to the row than the flat disc.
- **Row 12, night is a palette (range ≥ 0.25, warm saturated ≥ 3 %).** Failed before and after, in both renderers.
  The night veil is the reason, and this task does not touch it. At levels 1 and 6 nothing moved. At level 12 the range
  drops by 0.001 (0.0911 to 0.0901): the flat discs lifted the brightest 5 % of pixels, and the gradient lifts them
  less. The spec has no exception for this: the conflict and the default (keep the gradient) are in `questions/R-29.md`. The atelier, which is what png must match, sits at 0.077, and the flat
  disc was the defect this task removes. Near-black moves by +0.001 points (rounding).
- The atelier's "saturated" share is the blue night veil (S > 0.5 on the dark blue), a different veil colour from png's.
  It is not a light. That gap belongs to the veil, not to the pools.
