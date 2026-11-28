# G8L-24b: the moment it changes, second maker

Branch `g8l/24b-level-up-ritual`, from `17bf773e1` (G8L-24 pass 3). Against `rounds/g8l-24-ritual/verdict-anim-2.md`
(rank-ups 6, 5, 7, 6.5; level-ups 4, 5, 6, 6.5).

## Sheets (all read, full-colour JPEG)

- `rank-forge-l6-{day,night}.jpg` (forge 4 to 5, class m), `rank-heroes-hall-l6-{day,night}.jpg` (hall 4 to 5,
  class l), `rank-watchtower-l6-{day,night}.jpg` (watchtower 2 to 3, class s): 0 to 7200 ms every 200.
- `level-5-6-{day,night}.jpg` (0 to 5600), `level-8-9-{day,night}.jpg` (0 to 4600): every 200.
- `reveal-peak-forge-{day,night}.jpg`: 3000 to 5000 every 100, scale 0.75.
- `sheets.sh` regenerates them all; `caption.py` draws the caption the film lays where the app draws it.

JPEG on purpose: pass 3's 128 or 256-colour PNGs dimmed small warm lights at night (see below).

## The png tool bug (coordinator's question)

`tools/engine/png/draw.ts` `dimmed()` and `faded()` copied pixels with `Buffer.slice` (a view). Fixed alone in
`0f3f34f17` (`copyOf`, a real `new Uint8Array`); `silhouette()` does not exist on this branch. Pass 3's eight sheets
were re-rendered at `17bf773e1` plus that fix only (a throwaway detached worktree) and compared with what the judge
saw: no frame differs in more than 1 to 4 % of its pixels, spread evenly, which is palette noise. On this branch the
bug was latent: the actor art reaching `faded()` is a sheet cell, already copied into a `Uint8Array`, and
`dimmed()` is memoised, so a painting is dimmed exactly once in a film as in a single png. **None of the judge's
defects came from it**: the ghost through the dust, the dust that takes no light, the faint glint, the
cauliflowers, the forge framing, the beam and the halo were all real. The one tool artefact found is another: the
judged sheets were quantised to 128 or 256 colours, which dimmed small window lights at night (level-8-9 night,
1600). The new test (`engine-cli-film`: a night figure filmed while it fades, the next cell against the same time
drawn alone) passes with and without the fix here, for the reason above; it guards the day a raw decoded Buffer
reaches a fade.

## The six points

1. **Peak.** The glint and caption were real in the app; the glint was faint (0.5) and the film drew no caption.
   Now, after the dust clears (4150): the new body's windows and fires light one after the other from the bottom
   (`windowAt`, the points of its night lights, by day too); a glint crosses its own painting (screened; held at 0.4
   by night so it never reads as a pale cut-out); a warm painted light is screened on the body, its yard and the
   fronts either side (`spill.webp`, `lightAt`, 0.85 by day, 0.4 by night); the caption ("Forge, rank 5",
   `village.reward_title` + `village.buildings.<id>`) fades in at 4300 in the village's inked parchment cartouche
   (the legend's style, `Caption.tsx`) at the top of the map, clear of the building. The light falls from 5500, the
   caption goes at 6300, the camera eases back to 7100. A test sweeps 4150 to 6100: always light, glint or caption.
2. **Reveal.** Seven overlapping cover puffs, each opaque at the cut (3450, tested), swelling early so their union
   hides the body and chimney; lit warm from inside from 3070 (`litAt`, a painted lit copy cross-faded in, half
   strength at night); then each dissipates at its own pace. Three painted shapes: pass 3 paid for three Klein dust
   sheets and shipped one; the rounder cloud and the tall plume are now used too, mirrored on alternate puffs.
   Retouched (`dust.py`): rim feathered and coloured from inside (no keyed outline), dusty earth half-way to grey
   by day, night graded from the day (dark, never black).
3. **Level-up.** Beats only for buildings and wall runs (a district house, lantern or stall framed grass; they land
   with the main piece); at most three, 900, 750, 600 ms, dust 0.85, 1.05, 1.25, then 1.15 on the main piece; each
   shot at least 1.5 times the opening zoom and kept over the town (`keepOnTown`), never wide in the middle; the
   main piece gets the rank's peak; the last shot frames the town's painted bodies, held 1 s. 5 to 6: 5.35 s
   (watchtower, then the wall and gatehouse); 8 to 9: 4.45 s (the arena alone: that level adds no other building).
   No halo on a minor piece. The "thin vertical beam" of 8-9 day is the arena's own `light.beam` effect (content,
   in every frame of the village), not the ritual: not touched.
4. **Scaffold at night.** Repainted (Klein edit of pass 3's day scaffolds, 3 classes, 2 candidates each): a lit
   lantern on the front pole, slack ropes from the top rail, warm umber canvas darkened away from the lantern
   (`paint.py`, `cut.py`); the bare frame regraded the same way. Height: the film used both bodies' masks, **the
   app did not** (a claim's start had no `top`); `useRankStarts` now composes the new rank once per claim and takes
   the higher painted row of old and new. Seen on the three classes (watchtower s, forge m, hall l).
5. **Forge framing.** The camera centred on the 140 x 180 pose box, whose top third is air; it now centres on the
   painted body (`ritualBoxes().focus`, mask top to feet), up to 3.4 times the opening, in film and app
   (`focusOf`). Seen on the forge, hall, watchtower, and the gatehouse in the level sheet.
6. **Figures raising an arm: skipped.** Villagers are single painted cells per frame with no separate arm layer;
   rotating part of a cell needs a new cut per figure and pose. Not clean, so not done.

## Durations

Rank 7.1 s (before held to 1500, reveal 3450, clear 4150, peak to 6300, back 7100). Level 5 to 6: 5.35 s; 8 to 9:
4.45 s. Reduced motion unchanged (cross-fade, no camera).

## Spend

Klein, 6 images, **0.048 $**, probe `g8l_24b`, through `iso_loop.reserve/settle`; no other paint call running.
Everything else reuses pass 3's paid renders.

## Tests

`engine-ritual` (every cover puff opaque at the cut, dust lit before it, peak busy from clear to fall, windows one
after another, camera centred on the body, no wide shot mid-level, shots over the town, end held 1 s, under 7 s,
dust grows to the main piece), `village-engine-ritual` (`useRankStarts` gives the scaffold top and windows,
composed once; only a building is named at a level's peak), `village-engine-caption`, `reduced-motion`,
`village-engine-moment`, `village-engine-use-growth`, `engine-imports`, `iso-poc-flags`, `village-engine-map*`,
`engine-cli-film`. tsc and biome clean. Suites red on the base not run.

## Found, not fixed

- **The app's level ritual only ever sees decor.** `useLevelRitual` composes both levels with the same building
  ranks (`atLevel` only drops buildings without a plot, and each has one at every level), so in the app a level's
  pieces are districts, stalls and lanterns and its main piece is a district house (checked levels 2 to 12 in
  jest). The film's level uses `ranksAt(level - 1)` for the before, so it shows the wall and the arena rising. A
  building enters the app through Evolve (a rank ritual). Pre-existing (pass 2); a game-rules question for the owner.
- No device run: `mixBlendMode: "screen"`, the lit dust layer, the caption fade and the scaffold `top` are seen
  only through `film` and jest.
