# R2-ART-02 research (merged R2-PRO-02, R2-NEW-01, R2-COMP-04)

Web: no direct reference for painted night lantern pools. Generic practice: each lantern is a radial light with its own falloff, plus an additive glow layer; light at night is the focal point; fog softens it.

## Root cause
BUGS.json's cause ("no emitter entry") is wrong. tools/engine/night-light.ts:236 `LAMPS = { lanterne_2: [0.42,0.96] }` is keyed by configId (art name), lampEmitters (l.249) emits for every lanterne_2 entity in the night scene, and generate-ground-raster.ts:370 feeds them to layFirelight. The pool is simply too weak to read: LAMP = { r: 30, p: 0.4 } (l.243, cut 0.6 -> 0.4 by G8L-88) and the sprite has no night glow. Other causes:
- lanterne_1 (decor.json:994, 9,11) is not in LAMPS, and is parked.
- src/engine/scene/parked.ts:27-44 parks 17 of 23 lanterne_2 plus lanterne_1; only 14,9 / 16,11 / 5,11 / 12,5 / 19,15 / 20,16 are placed (11 and up). Gate and rampart lamps are parked, so the wall has no light source.
- The wall and gatehouse have no `effects`, so entityEmitters gives them nothing (no torches).
- 19,15 and 20,16 do emit (not parked), but outside the land the pool may land off the baked ground raster (not verified; no bake run).
- Posts off paths: cells were placed without snapping to path cells.

## Fix options
1. Raise LAMP (r ~44, p ~0.7, as PAINTED_LAMP) and add lanterne_1 to LAMPS. One-line, covers all placed lamps.
2. Un-park the gate and rampart lanterns (delete lines in parked.ts, `npm run content`) so a visible source ringed the wall; or add `effects` torches to wall and gate entities.
3. Move or remove the 14,9 / 16,11 / 5,11 / 12,5 posts to path cells in decor.json.

## Recommended
1 plus 2 (un-park the 4 to 6 lamps at the gates and rampart), then check that 19,15 pools land on the raster. 3 only for posts still off paths.

Sources: https://tips.clip-studio.com/en-us/articles/11478 , https://unity.com/en/how-to/use-2d-lights-unity-set-mood
