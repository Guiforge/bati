# R2-GLI-01 (+ R2-GLI-02) research

Confidence: arcs and clovers firm; seam location probable, not pixel-proven (screen to world mapping not confirmed; no render run).

## Root cause
- Yellow arcs: `content/village/paint/ground/land-l01.webp` (and `land-l02.webp` at tier 2). Kind `rim`, drawn "as painted, alpha included, never cut" (ground-paint.json entries `land-l01`, box -638,-230,1156x748). The Klein painting keeps stray partial-alpha hedge outline fragments inside the island, upper left (about world x -200..-40, y -40..70). They sit over the interior.
- Clover x6: not code. `interior.webp` (2048x1328, one Klein image, no scatter, no fixed list; provenance.json) paints the clovers; the bake stretches it 1.77 px/dp to the 4 px/dp raster, so each glyph is large and soft. Repeat comes from the painter. decor.json is not involved.
- Hard horizontal seam: not the baked ground tiles. Level-1 tiles (y=-230, 25, 280; `content/village/generated/ground-raster/level-01-day.ts`) agree at their shared strips (alpha-composited diff under 12/255). Seam is only visible where ground alpha is 0 (countryside), so it is the world terrain: row boundary y=146/147 between `terrain_1x` and `terrain_2x` (layout.json `terrain`, `rect` y -852 and 146, 1 dp overlap), each decoded separately (`components/village/engine/layers/World.tsx`, `worldScale`), tone differing a few levels at overlap in `assets/images/village/iso/sol/terrain_11/21.recul.webp`. Alternative suspect: the 4 px alpha edge of that overlap.

## Fix options (no repaint)
1. Script-clear alpha of the stray fragments in land-l01/l02 (mask polygon); for clovers, clone-erase 4 of 6 in interior.webp.
2. Seam: widen terrain row overlap to 24 dp and feather the top tile's bottom alpha (needs the art), or draw one tone-matching strip.
3. Overlay a low-contrast noise tint over the meadow to mask repeats.

Recommended: 1 for arcs and clovers, 2 for seam (check the seam's y first with an atelier crop).

## Sources
- https://docs.unity3d.com/Packages/com.unity.shadergraph@17.4/manual/Shader-Graph-Sample-Terrain-Solutions.html
- https://itch.io/post/14060211
- https://polycount.com/discussion/comment/2643125
- https://unity.com/vn/blog/engine-platform/procedural-stochastic-texturing-in-unity
