# R2-COMP-01 research: the outer tower and statue outbid the campfire at night

Web (2 queries): value contrast sets the focal point, and the brightest object is not automatically the focal point; one
hard-edged, saturated area wins, the rest stays softer. Plan the light sources first.
- https://tips.clip-studio.com/en-us/articles/11478
- https://jennarainey.com/painting-a-night-scene/
- https://www.krisdigiacomo.com/learning/six-contrast-manipulation-methods-that-direct-attention-most-painters-overlook-because-relying-only-on-brightness-ignores-how-color-temperature-and-saturation-differences-pull-eyes-powerfully/

## Cause
The round tower is `keep` and the statue `monument` (outside the wall, tier 12). Both keep the painted lights at full
value (`tonePixel` keeps nightLight pixels): six lit windows, a gold roof, two braziers, a beacon. `keep` has no
`POOL_LIGHT` row, so its 3 window emitters and beacon light the grass at DEFAULT 0.65. Alone in a dark corner,
contrast makes them the brightest spot (p99 luma 185 vs the campfire's 192, tower mean 79 vs 109).

## Options
1. Lower the emitters only: ground pool dims, but the windows and gold stay the hottest pixels.
2. Dim the baked paintings (lights and material) of the two hosts: bakes into `lit/`, one knob, reversible.
3. Dim the live flame effects: rejected, the owner loves the fire.

## Choice
2 plus a `keep` POOL_LIGHT row at 0.4: `OUTER_NIGHT` in tools/engine/trophy-light.ts (lights x0.72, material x0.88,
night only, set both to 1 to undo). Windows stay lit, the flames stay flames, the campfire untouched.
