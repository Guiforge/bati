# R1-GLI-04 (+ R1-COMP-05): rank coins cover walkers and building bases

## Root cause
- components/village/engine/VillageMap.tsx:673: `Overlay` is the topmost layer, above `Objects` (buildings and figures). Coins (Overlay.tsx Plaque, host opacity from `plaqueFade`) always draw over any figure.
- src/engine/scene/overlay.ts:742-777 `clearCoin` puts the coin's foot on the footprint's front corner (then slides up the front edges). It only avoids other buildings, walls, other coins (`coinHits`), never walkers.
- src/engine/behaviour/plan.ts / placements.ts know nothing about coin poses (rg: no "coin"/"plaque" there); walkers path through the same front-corner area, and at close zoom an 18 map dp coin is large.
- R1-COMP-05 is the same coin (front corner over plinths), duplicate_of R1-GLI-04.

## Research (web search was thin: no source states CoC/Township/Kingdom Rush/Frostpunk rules)
- Cities: Skylines shows level bar on selection/hover only (on-demand, not permanent): https://www.gamepressure.com/citiesskylines/building-levels/z9758e
- Screen-space UI ignores occlusion; common fix is fade/hide by line trace or depth: https://forums.unrealengine.com/t/widget-component-screen-space-occlusion/23449 , https://forums.unrealengine.com/t/how-to-hide-a-widget-behind-objects/418853
- Supercell added troop number overlays in Builder Base 2.0 (no occlusion detail): https://supercell.com/en/games/clashofclans/blog/news/builder-base-2-0-layouts-troop-levels-and-bob
- Unverified, from general knowledge: genre practice is a small badge at the building's edge/foot, sized in screen px, units drawn above or badge dimmed.

## Options
1. Fade a coin while a figure is under it. Walker positions are live (animated shared values?), so a per-coin check = per-frame worklet over N walkers. Pros: fixes walkers whatever the path, coin stays readable otherwise. Cons: a per-frame distance test per coin (about 20 coins x walkers), the coin flickers when a crowd passes; does not fix plinth cover (COMP-05). Cost: 0 new views, 0 new animated hosts (extend the existing per-coin `useAnimatedStyle` opacity in Plaque), but new worklet reads of figure positions.
2. Keep stop spots/paths off the coin's box (feed coin poses into plan.ts as blocked cells). Pros: zero runtime, no extra views. Cons: coins are placed at scene time from camera-free map coords but the coin is a fixed 18 dp at screen scale (grows relative to map at close zoom), walkers still cross while passing; ordering dependency scene -> plan. Cost: 0 views, 0 hosts; planning code and tests.
3. Draw coins smaller at close zoom / move to a corner. Pros: cheap (size is already `PLAQUE.d`; ticks drop under 16 dp). Cons: contradicts "readable at every zoom"; smaller coin still covers a walker briefly. Cost: 0 views.

## Recommendation
Option 1 with a short ramp (opacity to about 0.35, not 0), reusing the existing Plaque `useAnimatedStyle` (no new host), plus for COMP-05 nudge `clearCoin` to prefer the side edge over the front corner when a plinth is there (cost: none at runtime). Option 2 as a cheap complement only for stop spots (idle figures), not for passers-by.
