# Growth tests: legacy suite to engine path

G6-28. Each legacy iso suite (kept until G8) and the village-engine test that now holds each
behaviour it pins. `parity` is `__tests__/village-engine-growth-parity.test.tsx`. A behaviour the
spec dropped or changed quotes the SPEC line (`docs/architecture/engine/SPEC.md`).

Hold timing: with `ctx.captions` wired the hold lasts `captionMs(chars, fontScale)`, not 1 000 ms.
Tests that play a whole growth through the screen compute it from the real locale line.

## iso-croissance-duree

| Behaviour | Holder |
| --- | --- |
| A growth is over after glide, moment and hold from the tap | `village-engine-growth` "ticks at each boundary walk camera, site, moment, hold, pulse"; `parity` "the reducer walks camera, site, moment, hold (the caption's length), pulse, done at those instants" |
| The camera goes back to the view the player had | `village-engine-pulse` "after the hold the camera is back on the view at the tap, and was on the building before" |
| The glide never lands after the return | `village-engine-pulse` "a skip during the camera step: the glide toward the building never lands after the return" |
| A skip gives the view back, once | `village-engine-pulse` "a skip gives the view back once: a second touch moves nothing"; "a skip, an unmount and reduced motion mid-growth each give the view back once" |
| A touch in the hold gives the view back at once | `parity` "a touch in the hold gives the view back and the map no longer shows the line" |
| A drag keeps the camera in the hand | `village-engine-pulse` "a drag during the growth keeps the camera where the hand left it, from the first touch" |
| Six touch timings all end on the player's view | `parity` "a touch at any instant, the camera ends on the view at the tap" (six cases, each named by its step) |
| The slide never lands after the return when the owner is slow to drop the growth | Dropped: the reducer ends itself (`done` is terminal), `village-engine-growth` "skip returns exactly one writeClaims and ticks after give nothing" |
| The scene lasts 2.7 s | Changed: the pulse is a fifth step, and the hold is the caption. SPEC: "camera glide 700 ms, shake, a stage moment (1 000 ms pulse) or a rank beat (450 ms), quiet village, caption by visual stage" and "caption (the `hold` step), pulse" |
| `croissanceDemo` always changes stage | Dropped with the demo. SPEC Milestones: "the old iso code is a source of ideas to read, never a reference to match, and it is deleted once the new engine draws the map" |

## iso-revelation

| Behaviour | Holder |
| --- | --- |
| Haptic and hammer only where the settings allow | `village-engine-growth-rules` "haptics need hapticsEnabled and cues need soundEnabled, steps still advance"; `village-engine-use-growth` "sound off plays no hit and still sends the impact", "haptics off sends no impact and keeps the hit" |
| Story line lasts 1.5 s, starts after the moment | Changed: the line is the hold, `captionMs`. `village-engine-growth-rules` "captionMs is 70 ms a character, 1500 ms at least, scaled by the font"; `village-engine-caption` "a short line stays up exactly its reducer duration". SPEC: "Caption key `village.iso.legende.<id>.<visualStage>`" |
| Reduced motion: no layer, one announcement | `village-engine-use-growth` "reduced motion plays nothing: one announcement, one claim" |
| A played growth is announced once at the tap | Changed: announced only when no moment plays. SPEC: "`announce` ... is emitted whenever a claim ends without its moment on screen"; `village-engine-claim-doors` "a claim in flight" asserts no announcement for a played one |
| The pulse ends inside its second | `village-engine-pulse` "flare is 0 until its delay, a half sine over FLARE_MS, 0 from the end"; `parity` "the farthest flare ends at 960 ms, before the 1 000 ms pulse step does" |
| The pulse reaches the near ones first, skips the plain stage, distance is `abs(dx) + 2 abs(dy)` | `village-engine-pulse` "a nearer building flares before a farther one", "a rough building never flares", "every grown building in reach gets its delay from its distance to the improved one, nearest first" |
| The delay is capped at `ARRIVEE_MAX_MS` | Changed: a building beyond `PORTEE_DP` is not planned (`village-engine-pulse` "a building beyond the reach is absent"). SPEC states no reach; the pulse module owns it |

## iso-revelation-sequence

| Behaviour | Holder |
| --- | --- |
| Dust at the footprint's corners | `village-engine-moment` "three dust hosts sit centred on the footprint's left, front and right corners, in the overlay layer" (the forge; one code path for every building) |
| Light under the bodies, dust over them | `village-engine-moment` "the light is a sibling before the entity's host, the ink and the lights are inside it" |
| Story line from the locales, one sentence per building and stage | `engine-captions` (rough, solid, grand in six locales, legendary and mythic ratcheted); `parity` "the caption lines" (80 characters, forbidden turns, the forge's last line) |
| A rise to legendary or mythic shows no line | `village-engine-caption` "a rise to %s with no line shows no caption and the growth still ends"; `village-engine-growth-rules` "no caption without its key, or for a rank-only first building" |
| Old stage, swap, overshoot, settle | `village-engine-moment` "stage pose at %i ms", "the ink overshoots after the swap: scale above 1 near 410 ms, back to 1 by 490", "the old body and its scaffold stand before the swap, the new body and no scaffold after". The swap is at 270 ms, not 200. SPEC: "a stage moment (1 000 ms pulse)" |
| Never a frame without the building (old stage stays until the new image decodes) | `village-engine-camera` "the old source stays drawn on top until the new one fires onLoad" |
| A touch shows the final building at once | `village-engine-moment` "a touch ends the growth: no moment host, the new stage drawn, no scaffold"; `village-engine-use-growth` "a touch on the map while growing skips to the end and claims at once" |
| The scene's tap is not held back by the double tap's wait | Changed: the skip is on the finger landing (`useGrowth.touch`), no tap race. SPEC: "a tap skips"; `village-engine-camera` "a double tap while the village is growing leaves the camera where it is" |
| Reduced motion, a reader, fige, e2e or the flag off: no layer, no line | `village-engine-moment` "VillageMap without a moment"; `parity` "the caption needs a moment on screen" (five causes) |
| Nothing at rest | `village-engine-use-growth` "the view is null idle, site then reveal while playing, null once done", "an idle hook schedules no timer"; `village-engine-caption` (no line before the hold) |
| The line is gone after the moment | `village-engine-caption` "a short line stays up exactly its reducer duration" |
| A touch during the moment: the line never shows | `parity` "a touch in %s skips it: the line never shows, the claim is written once" |
| The line is a polite live region with a status role | Dropped: a reader never sees the line. SPEC: "A screen reader counts as reduced motion for the growth", and `announce` speaks instead |
| The footprint's four corners, every building | Changed to three dust hosts, see the first row |

## iso-chantier

| Behaviour | Holder |
| --- | --- |
| A scaffold exists for every footprint, a plot beyond 2 cells wears the 2 x 2 enlarged | Changed: one generic scaffold sized from the footprint. SPEC: "a generic scaffold sized from its footprint". `village-engine-kinds-site` "wears a scaffold of its footprint's box, not its art's" (`Site` sizes its Svg from the footprint, its bottom on the diamond's far corner) |

## iso-moment

| Behaviour | Holder |
| --- | --- |
| Poses of a stage change at 0, 100, the swap, overshoot, lights, colour back, dust | `village-engine-moment` "stage pose at %i ms" (numbers changed with the swap at 270 ms and lights at 450 ms, SPEC: "a stage moment (1 000 ms pulse)") |
| Poses of a rank beat, no dust, no old stage | `village-engine-moment` "rank pose at %i ms", "the hosts carry the rank pose, no scale other than 1 anywhere, no dust, body still" |
| A skip is the final state; durations 1 000 and 450 | `village-engine-moment` "the durations and the swap instants", "a skip before the swap draws the new level at once and clears the scaffold" |
| Reduced motion swaps at once | `village-engine-moment` "VillageMap without a moment" |
| A new building or a new stage is a stage change, else a rank | `village-engine-growth` "a rank-only claim has a 450 ms moment"; `village-scene` "the bubble's button asks the map to grow" (stage ids). A building new from 0 cannot claim: SPEC Growth, Priming: "The first-run rule (`amorce`) is written into the reducer" (`village-engine-growth-rules` "a building the session built from 0 is not primed") |

## iso-montee-base

| Behaviour | Holder |
| --- | --- |
| An upgrade's own marker from its base rank, only on a tap; base never claimed is 0; a marked rank with the same stage | `village-engine-state` "rule B on the real watchtower", "a marked rank that leaves the stage unchanged", "base gates are bounded by the drawn rank and the direction of the base" |
| The look follows the own rank the map draws | `village-engine-state` "a base gate counts only when its rank gate is met at the drawn rank" |
| One writer, never down, beside the claimed stages | `parity` "claimBases" |
| The pending list is by rank, one source | Changed, the flag is gone. SPEC: "Ready to evolve by rank ... nothing evolves without the player's tap"; `village-engine-state` "claimableIds by rank" |
| The visit's automatic claim never evolves a ready building | `village-engine-growth-rules` "primes only the grown, built, unclaimed buildings at their pre-session level", "an unclaimed building is not primed when the claim key knows another" |

## iso-village-rang-on and iso-village-rang-off

| Behaviour | Holder |
| --- | --- |
| The map draws the claimed rank, never the live one | `village-engine-state` "drawn never exceeds level or claimed, and is the level when unclaimed"; `village-scene` "says it on the row and to TalkBack, draws the claimed level, writes nothing yet" |
| Nothing claimed: the live rank | `village-engine-state` (same test) |
| The base rank is the claimed base | `parity` "rule B at the claimed base". The screen provides the claimed bases through `ClaimedBasesContext`; `useScenes` passes them to `composeScene` |
| Flag off leaves the map as it was | Dropped, there is no flag. SPEC: "No engine flag: the iso map has one engine" (`src/engine/CLAUDE.md`). `village-scene` "paints the tier's image, not the iso map, while INTEGRATION is off" |

## village-claim

| Behaviour | Holder |
| --- | --- |
| Nothing claimable without a key; a building not built never | `village-engine-state` "claimableIds by rank: below level ready, equal not, level 0 never, unclaimed not" |
| A stage passed since the claim is claimable, a rank inside a stage is not | Changed to by rank. SPEC: "Ready to evolve by rank under `BATIMENT_MOTEUR`" |
| The map draws the lower of derived and claimed | `village-engine-state` "drawn never exceeds level or claimed" |
| Several codes, one write; two writes in flight; never down; `parseClaimed` | `parity` "claimStage", "parseClaimed" |
| An interrupted site writes nothing, written once at the end | `village-engine-use-growth` "a played stage claim calls onClaim once with its items, only after the whole sequence"; `village-engine-claim-doors` "unmounted mid-growth, the claim is written once, through the map's onClaim" |

## Wiring of captions and visual stages (answer of 2026-11-13)

`VillageScene` passes `GrowthContext.captions` (`captionLengths(legende)` of the current language,
`components/village/engine/runtime/captions.ts`) and `visualStages` (the ladder stage at each
building's level). Held by `village-scene` "hands the map the caption lengths of the language and
the stage each building shows", `village-engine-caption` (uses the same builder) and
`village-engine-claim-doors` "a second claim writes nothing extra" (`WHOLE` computed from the
forge's solid line).
