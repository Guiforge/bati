# R1-ART-06 (+R1-COMP-09): market glows at night with no source

## Root cause
- content/village/map/ground-paint.json:378-401: `lamps` has 4 entries ((270,386) (232,430) (140,440) (285,420), tiers 8-12), notes say "lantern under awning/at booth", but no lantern sprite exists there (G8L-83 "painted with no sprite").
- tools/engine/night-light.ts:210-232 `emittersOf` -> `paintedLamps(level)` turns each into an Emitter; PAINTED_LAMP = { r: 44, p: 0.6 } (night-light.ts:~247), wider and stronger than a street lamp (LAMP r 30, p 0.4, line ~244), baked into the night ground raster. The pools are only ground light: the lamp itself is never drawn, so the glow has no source and washes the stall detail.
- Painted lantern props exist (lanterne_1/lanterne_2, assets/.../accessoires/lanterne_2.nuit.webp, decor.json) but decor lamps are mostly parked: src/engine/scene/parked.ts:27-45 (19 ids). None is placed at the market.

## Options
1. Remove the 4 `lamps` entries. Pros: one-line data change, no glow without source, stall detail returns. Cons: market goes dark/dead at night, against "village alive at night".
2. Dim (p 0.6 -> ~0.2, r 44 -> ~30). Pros: trivial. Cons: still sourceless, just fainter; fixes the loss of detail but not the logic.
3. Place painted lanterns (un-park/add decor:lanterne_2 near each lamp point; decor lamps already get a pool via night-light.ts LAMPS {lanterne_2:[0.42,0.96]}), then delete the 4 `lamps` entries so the sprite is the only emitter. Pros: motivated light, reuses existing painted art and bake path. Cons: needs cell mapping from pixel coords, props must not be mistaken for tappable places or stack on the stalls (lamp 2.2 scale, decor.ts:25); more props at 8-12 (parked-list "quiet village" rule).

## Recommendation
Option 3 for 2 or 3 of the lamps (front of cream booth, east stall), remove the other 2, and drop PAINTED_LAMP to a street-lamp pool (r 30, p 0.4) as the sprite now lights it. If props are unwanted, option 1 plus a small dim glow only where a painted lit window/fire exists.

## Sources
- Godot 2D lights: point lights represent torches/fire; background gets no light unless it has a visual: https://docs.godotengine.org/en/stable/tutorials/2d/2d_lights_and_shadows.html
- Innkeep dev: keep ambient darkness as base, keep glow layers separate, do not bake glow into sprites: https://www.indiedb.com/games/innkeep/features/innkeep-making-basic-lighting-in-a-2d-game
- No Thronebreaker night-art source found.
