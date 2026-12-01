# R1-ART-08: dark blobs on the T1-T3 meadow

## Cause
Not the cloud shadows. Atelier probes at tier 1, jour, zoom 1.75 (round 7, scratchpad `loop-r7/fix-R1-ART-08/`):
- `hide=cloudShadows`: pixel-identical to the baseline (the layer is not even in the frame; at opacity 0.13 with a
  radial gradient it cannot make a crisp contour anyway).
- `hide=ambiance` (day veil): blob unchanged.
- `hide=ground,paintedForest`: blob gone, plain meadow underneath.
So the blob is baked into the ground raster, in the painted meadow (`content/village/map/ground-paint.json`, interior
and `land-l01/02` layers, Klein paintings): a darker, wet-looking region with a hard contour left of the stream.

## Options
1. Soften the cloud shadows: changes nothing visible, rejected (the evidence says they are not the cause).
2. Repaint or re-tone the ground paint (`land-l01.webp` / `interior.webp`) then `npm run content`: touches painted
   art and re-bakes every level; out of the round's "light and shadow effects only" scope.
3. Park for the owner.

## Choice
Park (loop/PARKING.md). No code change.

## URLs
- https://erich.realtimerendering.com/plateaus.pdf (penumbra falloff is smooth, not a band)
- https://blog.cclarke-magrab.me/blogs/graphics/cloud-shadows-01 (hard edges in cloud shadows come from the mask, smoothstep fixes them)
