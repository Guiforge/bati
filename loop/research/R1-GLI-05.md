# R1-GLI-05 (+ ART-02, GLI-11, GLI-06): hard shadow edges and pasted pads

## Root cause
1. Shadow edge is nearly hard. tools/engine/cast-shadows.ts:217-228 mixes the cast through two box blurs, SUN.soft [1.5, 7] dp weighted [0.6, 0.4] (src/engine/scene/shadows.ts:19-20). 60% of the coverage falls off inside ~4 dp. `put` (cast-shadows.ts:~110) also clamps the front to FRONT=3 dp, so the lit-side edge is a cut. Uniform penumbra, no widening with distance from the foot (contact hardening).
2. Tone: DAY_LOOK.shadow.mul [0.42,0.44,0.6] (tools/engine/day-look.ts:62), applied in shadeRgb (cast-shadows.ts:263-271) at SUN.mix.day 0.85. Blue keeps 43% more than red, so over warm path/sand it reads blue-grey, not "ground darker".
3. Pads/rims (ART-02, GLI-06, GLI-11): tools/engine/plinth.ts PLINTH.ids = ["quarry"] only (line ~45). Every other building keeps its raw sprite alpha rim (pale, sharp, no erosion, no yard tint).

## Options
A. Soften and warm the cast: soft [2.5, 9] / weights [0.35, 0.65], FRONT 3 -> 6, mul [0.46,0.45,0.52]. Pro: two constants, all buildings, walls too. Cons: CAST_PAD (2*soft[1]+2) grows, so every skirt pose and size moves (golden-hero, skirts rebake); mul retune moves all shadows.
B. Same without geometry: keep soft[1]=7, only weights [0.35,0.65] and mul warmer. Pro: no pose change, tiny diff. Con: edge softer only about half as much.
C. Pads: set PLINTH.ids to every building with a plinth (ring tint + erode + foot already built, variant B, lit copies only). Pro: fixes ART-02/GLI-06/GLI-11 with data. Cons: bake cost x buildings, per-building eyeball (shadeRgb gate/reach tuned on the quarry), erode noise may eat thin steps (well).

## Recommended
B now plus C (ids extended in 2-3 batches, one per tier-12 screenshot), A only if the edge still reads hard. Keeps the off switch (PLINTH.variant "off"; DAY_LOOK neutral).

## Sources
- https://wojtsterna.com/wp-content/uploads/2023/02/contact_hardening_soft_shadows.pdf (penumbra width from caster distance)
- https://archive.docs.nvidia.com/gameworks/content/gameworkslibrary/graphicssamples/d3d_samples/d3dsoftshadowssample.htm (PCSS)
- https://www.gamedev.net/blogs/entry/2270222-approximated-contact-shadows-from-bent-normals/ (contact shadows)
- Nothing found on painted 2D iso shadow tinting; the note docs/architecture/engine/notes/integration-batiments-recherche.md is the closest.
