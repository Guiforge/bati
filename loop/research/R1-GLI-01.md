# R1-GLI-01 research: rampart ends at road openings

Root cause: src/engine/scene/rampart.ts:21-31 (PIECES). A cell with 0 or 1 link takes `end*`. The `end`, `end_mgx`, `end_pgy` art (assets/images/village/iso/rempart/{rough,solid,high}_end*.webp, all three stretches exist) is a crumbled stub: ragged merlons and spilled blocks, drawn as a ruin end, not a finished terminus. Wherever layout.json `rampart` (content/village/map/layout.json) leaves a gap, both flanks become one of these raw cut faces. Gaps: (12,16) in the y=16 run (cells 3..11 and 13..16) and the corner (17,16) between (16,16) and (17,15). Only the gatehouse (castle_wall owner footprint 17,9-11, grandRoute gate 17,10) is a real gate; its end joins the line via rampartPiece's footprint bonus (rampart.ts:43). Gap (12,16) is a road opening (roads.json closes "rampart" cells, so roads must route through gaps); no end art knows it. There is no end_mgy (comment at rampart.ts:24), so (16,16) uses end_mgx / run_gy fallback. Stage 'high' (legendary, mythic) just reuses the same ruin ends. No tower/post piece exists in rampart/. Painted towers exist (watchtower at 17,6, wizard_tower 4,-6) but are 2-3 cell buildings with own footprints, wrong scale for a 1x1 cap.
Not verified: why the crop shows a third gap near x=520 (middle/right segments); check which cell is missing or filtered by `on`/missing art.

Options
1. Move the wall data: extend `rampart` so the opening is 1 cell wide and flank end cells use `end` art whose cut face faces away from view; plus a tiny layout change on tier 6 only. Cost: no paint. Pro: zero paint. Con: the ruin end stays, still reads unfinished.
2. Reuse the existing painted gatehouse or watchtower sprite as a cap, drawn as an overlay entity at the opening flanks (new piece kind `post` mapped from end-cells adjacent to a road). Cost: no paint, small code (new kind in rampart pieces + scale/anchor). Con: scale mismatch, 1x3 footprint will not fit 1x1; needs crop/scale, may look pasted.
3. Paint 3 new pieces (post_end, in solid/high/rough = ~6 day+night, ~12 FLUX images with retries) of a squared gate post/tower stub, replacing end* at gap flanks only (e.g. a PIECES variant when a neighbour gap is a road). Cost: roughly 1-2 USD (12-20 FLUX 2 pro generations, plus retries), within the 10 USD budget but needs approval. Pro: correct fix, works for t12.

Recommended: option 3 for solid and high (the stretches used at t6..t12), rough skipped (t6 uses solid at grand; check). Falling back to option 2 if budget is held.

Sources
- https://opengameart.org/content/500-isometric-wall-tiles
- https://lisanise.itch.io/dark-construction-tilemaps
- https://screamingbrainstudios.itch.io/isometric-doorways-pack
- https://forums.ageofempires.com/t/minor-bug-graphical-wall-door-proximity-causing-sprite-mistake-for-walls/286561
- https://ageofempires.fandom.com/wiki/Stone_Wall_Gate
Search found little about wall end-cap autotiling beyond: standard practice is dedicated end-cap/post/tower tiles per neighbour mask, gates as separate objects.
