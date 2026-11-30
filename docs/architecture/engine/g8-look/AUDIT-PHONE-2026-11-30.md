# Owner's phone audit, 2026-11-30

Fairphone 6, `.perf` build of `feat/village-engine-clean`, dev route `bati://dev-iso` (max ranks per level,
not a hero's state). The owner's notes, in his order, then what each one points at.

| # | Note (owner's words, condensed) | Severity for him | Area |
| --- | --- | --- | --- |
| 1 | An effect (vignette or veil) covers only the screen size: as soon as you pan, its edges show, day and night, at every level | medium | lighting / overlay |
| 2 | You can zoom out too far; it does not need to go that far | low | camera |
| 3 | Zoomed out, at the top and bottom edges the forest looks seen from above instead of continuing like the rest | low | world tiles |
| 4 | Level 1, zoomed in: some villagers do not move at all; seen several times, at several levels | low | life |
| 5 | Fire and smoke effects: "trop chouettes", work very well | keep | effects |
| 6 | Water: small effects could be great, not sure it is worth it | idea | effects |
| 7 | The villager hitting a wooden dummy: the sword does anything, the animation is very odd | medium | animation |
| 8 | The big fire: people seem to walk under it; characters do not walk well | medium | life / depth |
| 9 | The little cat is very cute but does not move | low | life |
| 10 | The wells seem to do nothing | low | life |

Overall: "c'est super", "ça marche globalement super bien".

## Auditors' findings (env and anim, fresh, on six phone clips)

Clips: levels 1, 6, 12, zoomed in day and night, and zoom 0.6 panned to the edges. Not committed (scratchpad).

| Note | Finding | Cause | Smallest fix | Paint |
| --- | --- | --- | --- | --- |
| 1 | Confirmed: the vignette sits where the map opened; beyond the island a band is not tinted | `Ambiance.tsx:48-91` draws on `cover` (opening frame, `VillageMap.tsx:430`, `:455`); the boxShadow stops at `groundArea` | the ambiance layer follows the live camera, boxShadow dropped | no |
| 2 | Confirmed: 3 to 4 screens of countryside at 0.6 | `camera.ts:59` min of `steps[0]` and fitZoom | floor at 0.8 (tune on phone) | no |
| 3 | Confirmed: rows 0 and 3 of world tiles are in another hand (top-down canopies) | `camera.ts:50-55`, `:79` clamp the view centre only | clamp the whole view inside the island | no |
| 4 | Confirmed: inhabitants and working traders are still images | `art.ts:65-70`, `Actor.tsx:215`, `plan.ts:233` | a breathing loop per id; a body/legs rig later | no |
| 8 | Walkers glide, never mirror, show their face walking away | `gestures.ts:75-86`, `art.ts:114-118`, `walkBack` points at `*_face` | mirror on the walk direction; back views need paint | partly |
| new | Hens are blockout chevrons, frozen | `hen.json:18`, `hen_barn.json:18` | hide until painted | yes |
| 9 | Confirmed: the cat never moves (four locks) | `cat.json:36-76`, `plan.ts:485`, `:531`, `Actor.tsx:115` | play actor step frames, tail pose `[2,1,2]` | no |
| 10 | Water carrier bends slowly (5 s), hidden by the post, no water | `motion.ts:559`, `:653`, `well/building.json:20-40` | impact 0.7 and a splash, hand point in front of the rim | no |
| 7 | Not in the clips; by code: two blades (one painted in the body), the swinging one drawn under the body | `presets.json:1068-1098` | tool after the body, arc -40/+45; erase the painted blade | yes |
| 8 | Not seen in the clips; hypothesis: the party sends people onto the fire's cells | `plan.ts:403-467` | check with `png --wave`, then drop those cells | no |
| new | Figures' foot shadows are hard 25 x 3 dp strokes | `scene/art.ts:34-37` | shorter cast | no |
| 6 | Stream and fountain jets are still | `Water.tsx` re-exports EntityView | drifting glints, after the rest | no |
| new | Faint vertical seam at night, zoomed out | unmeasured | re-check after note 1 | ? |

## Lot B (code, no paint)

Done: still villagers breathe (`breathScale`, motion.ts), walkers mirror on a leftward segment, the cat plays its step
frames (`frameAt`, tail `[2,1,2]`), the water carrier hauls in 2.5 s from a hand point in front of the rim, softer foot
shadows (`FOOT_SHADOW`), hens hidden, the dummy soldier's tool drawn after the body on a narrow -15/+20 arc (the painted blade in `soldier_body.webp` stays under it).

Still owed, all paint: hens (restore `light: "any"` and both sheet paths in `hen.json` and `hen_barn.json`, the blockout was
`life/blockout/hen.webp`; see the `ponytail:` in `plan.ts` `placeSpots`), a splash for the well (no existing effect kind
fits: the rig burst is sparks), walk-away views for `walkBack`, the soldier's painted blade in `soldier_body.webp`.

## More owner notes (same day)

- The Grand Chemin bridge seems to enter the rampart: its painting overlaps the corner cell (17,16). Owner's choice: open
  the corner (remove that wall cell), the bridge becomes the town gate there.
- Level 1: on the road beside the campfire, two logs have their top cut by a dark grass tuft drawn over them. Not the
  painted ground or decor layers (toggling them changes nothing).
- Birds fly backwards (the crossing birds are never mirrored to their heading).
- Ideas he asked for: a light random mist; birds taking off now and then (2 or 3 painted loops, FLUX first); windows
  that light and fade slowly at random; the fire's light breathing with its flames; the fountain's jets shimmering.

## Fable's detail pass (30 phone stills, levels 1, 3, 6, 9, 12, day and night, three zooms)

Code or content: opaque orange discs at light points (one floats over the well's water); flag braziers impaled on the
observatory dome and the watchtower roof, four identical copies; the fountain's level 3 laundry left under the wall; a
villager sitting on nothing; hard blue-grey plinth shadows (lighter than the ground at night); the painted market glowing
at night with no source; a rank coin over a villager; red flags too saturated at night; a one-pixel orange spark line over
the arena. Local retouch: magenta fringes on the archery range at rank 3 (checked: two violet streaks); grey or white
plinths left in sprites (bench, fence, target); a broom and a tortoise the size of a door. New paint: fountain and barn
top ranks (known, blocked on paint), a cold grey millstone and rock, a flat brown torch.

## Order agreed with the owner

1. Lot B, village life (done: a593e1853 and the seven commits before it).
2. Rampart corner opened for the bridge; birds mirrored.
3. Fable's code and content items.
4. The cut logs.
5. Local retouches.
6. Mist, then windows, fire light, fountain shimmer.
7. New paint and birds taking off: FLUX trials judged on a page first.
Gags and the other ideas wait for the end.
