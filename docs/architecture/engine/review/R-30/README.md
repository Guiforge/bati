# R-30 review: png draws the app's night lights

The round-3 look on R-29 found night lights in the atelier that png did not draw. They are not Scene entities. They come
from the wave plan, which png never planned:

- **Fireflies**, the "two lantern points by the oak". These are `air:fireflies@-1,-7` and `@-1,-8`, air actors with no
  art in either light. `components/village/engine/layers/Air.tsx` draws each as an 8 px `isoLueur` disc with
  `boxShadow: 0 0 10px 5px`, at `pointAt(actor, t)`.
- **Door glows**, the "lit villager by the windmill" and the "amber pool under a villager near the farm". At night, a
  trader act at a building's door carries `door`. `components/village/engine/kinds/DoorGlow.tsx` draws a 12 px
  `isoLueur` disc with `0 0 10px 6px` at the current stop's `from`, as the last child of that building. At t 0 the farmer
  stands at the windmill door, the smith at the forge, and (from level 9) the sage at the heroes' hall.

## What changed

- `tools/engine/png/lights.ts`:
  - `appWave(level, light)` is the wave the app plans at mount: day 1, wave 0 at 0 ms, standard quality, stages by
    `waveInputFor`'s rule.
  - `lightsAt` gives the lights the two components mount at `t`.
  - `DOOR_GLOW` and `FIREFLY_DOT` hold the app's numbers. `__tests__/engine-png-lights.test.ts` parses them out of
    `DoorGlow.tsx` and `Air.tsx` and fails if they drift (the same tie as R-29's `POOL_HEART_OPACITY`, because `tools/`
    may not import `components/`).
- `draw.ts` draws each light as the CSS box-shadow of the app's View: an opaque disc over a shadow: the disc of radius
  `size/2 + spread` convolved with a 2D Gaussian of σ = blur / 2, the way a browser blurs it. A door glow is drawn right after its building. Fireflies are drawn after
  the `air` layer.
- `png()` finds the plan from the level whose ground array the CLI passed. This is marked `shortcut:`, because
  `PngInput` has no level. A building alone has no ground, so it gets no plan and no lights, as in the app.
- `agree` now also reports `lights` and `missingLights` per scene, at night, at every agree level. It lists every light
  the app mounts by the app's own rule (every door stop at its middle instant, every artless air actor at t 0). It then
  draws each one with png's `drawScene` on a 1 px canvas at the expected centre. The light is missing unless that pixel
  is opaque `isoLueur`. Measured: `agree --json` gives `ok: true`, with lights 0, 3, 4, 7, 7 at levels 1, 3, 6, 9, 12 and
  none missing. With a renderer that ignores the plan, every light is reported missing (`__tests__/engine-agree-lights.test.ts`).
  The atelier's DOM boxes are not used for lights, because the bridge's `boxes()` reads only Scene entities and their
  parts (`bridge.ts` and `atelier.ts` are outside this task's writes).

## Files

| File | What it is |
| --- | --- |
| `png-level-{6,12}-night.png` | `engine png --level N --light night`, no browser, 1 px per map dp, t 0 |
| `level-{6,12}-night.png` | the atelier, copied from `docs/architecture/engine/baselines/engine/`, 1079 × 2399 |

## Does each light show in both?

| Light | Level 6 | Level 12 |
| --- | --- | --- |
| Two fireflies right of the oak | **both** | **both** |
| Farmer's door glow, windmill | **both**: the amber pool west of the windmill | **both**: same place |
| Sage's door glow, heroes' hall | n/a | **both**: a glow at the hall's front, partly behind the scaffolded tower drawn later in the depth order, in both (the atelier also shows the sage in it) |
| Smith's door glow, forge | **neither visible**: drawn, then covered by the art in front of the forge, in both | **neither visible**, same |

The png glows read a little larger than the atelier's because the two captures differ in scale (png is 1 px per dp,
the atelier is 1079 px wide for the same frame). The door glows light no villager in png, because png still draws no
wave walker. The farmer stands in his glow in the atelier, while png shows the glow alone. Walkers are a separate gap
that R-29 already listed.

## Style bible rows checked (§13), measured

Measured by `python3 rows.py <png>...` (in this folder), with the definitions R-29's README gives. "Before" is R-29's png
capture. The renders are deterministic, and the only pixels that differ are inside the lights' bounding box (5 214 px
at level 6, 6 485 at level 12).

| Capture | Value range | Near-black | Saturated | Warm saturated |
| --- | --- | --- | --- | --- |
| png level 6, before | 0.0654 | 0.123 % | 1.333 % | 0.002 % |
| png level 6, after | 0.0646 | 0.123 % | 1.366 % | 0.043 % |
| png level 12, before | 0.0901 | 0.211 % | 1.135 % | 0.108 % |
| png level 12, after | 0.0911 | 0.211 % | 1.173 % | 0.159 % |
| atelier level 6 | 0.0566 | 0.210 % | 85.759 % | 0.034 % |
| atelier level 12 | 0.0768 | 0.297 % | 83.608 % | 0.144 % |

- **Row 11, light sources spill.** Improved. Warm saturated is up at both levels (level 6 goes from almost nothing to
  0.043 %, above the atelier's 0.034 %). Seen: each light is a bright warm core whose halo fades into the night within
  about its own width.
- **Row 12, night is a palette (range ≥ 0.25, warm saturated ≥ 3 %).** It still fails in both renderers, because of
  the veil, which this task does not touch. Level 12's range goes up by 0.001. Level 6's range goes down by 0.0008:
  the 95th percentile does not move (0.2341), and the 5th rises from 0.1687 to 0.1695, because the glows lift dark
  pixels that sat right at that percentile. A light can only brighten pixels. The row's range figure reads that as a
  loss, which is a measurement artefact. It is written up with its default (keep the lights) in `questions/R-30.md`.
- Near-black is unchanged. The atelier's "saturated" share is its bluer veil (R-29's README), not a light.
