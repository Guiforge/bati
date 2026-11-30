# R2-GLI-04 (+ R2-GLI-05): archery gag floats on the stream bank

Web (brief): no standard; engine docs agree a prop's origin must be its ground contact point (also its Y-sort key) and a contact shadow is a flat ellipse ~3x wider than tall.

## Root cause (both objects are the same thing: the archery_range gag)
- Hay ball = gag_4 (rank 4), stray target = gag_6/8/10 (ranks 6+). Both are `gag` beats in content/village/buildings/archery_range/building.json (slot "hand:gagSlot").
- content/village/buildings/archery_range/hand.json `points.gagSlot` = [170,1008] on the 896x1152 canvas. Overlaying it on solid.jour.webp shows it is far outside the dirt pad (bottom-left, empty canvas), so the gag (placed bottom-centre on the slot) lands on the stream bank/water. Not a skirt or decor piece.
- No shadow: element sprites only carry a faint baked shadow, no code contact shadow (docs/designs/village/layout/flottants.md). gagSlot is hand-placed, "not measurable without ground truth".
- White blob: baked in the keyed sprites. gag_8 has ~345 and gag_10 ~272 pale low-saturation opaque px in the bottom 20% (gag_10: 272 of 772). Commit 131d6d7b8 erased it only for gag_6; gag_8, gag_10 (and gag_2, kept on purpose) still carry it.

## Fix options
1. Move `gagSlot` onto the pad's front dirt, about [420,975] (check by overlay, keep clear of flag pole ~x270 and the two targets), re-render t4/t7.
2. Also erase the pale patch from gag_8/gag_10 (same flood-from-edge method as 131d6d7b8, jour then nuit takes the alpha).
Drop-at-tier is worse: rule "nothing disappears".

## Recommended
Option 1 first (fixes float, water edge, missing pad in one data edit), then option 2 for ranks 8-9.

Sources: https://threadbare-docs.readthedocs.io/en/latest/visual_style/perspective/ , https://engine.needle.tools/docs/how-to-guides/components/contact-shadows
