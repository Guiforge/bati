# G6-34: decisions the spec does not settle (defaults applied)

The harness only lets this task write under `review/G6-34/`, so the questions sit here rather than in
`questions/G6-34.md`. Each default is undone inside `generate.ts` and `placements.ts`.

1. **Where the nine pose sheets ride.** `tools/engine/schema/actor.ts` (outside the writes) allows
   only `walk`, `walkBack` and `idle` under an actor's `sheets`, so the poses are not written into
   the seven `actors/<id>.json`. Applied: the generator registers every pose of
   `placements/inhabitants.json` as a sheet of every actor in `actorSheets`, keyed by the pose id
   (`smith.sweeps`), its image `assets/images/village/iso/<image>.webp` for day and night, its anchor
   and size from the image's sidecar JSON, one frame, production when `scripts/provenance.json` names
   a licensed provider for the image (all nine: BFL).
   Option: widen the actor schema to a `poses` block (a schema task), then move them into the files.
2. **The talking pair is one painting of two people.** `repos_discutent` draws both talkers. Drawn
   on each member of a pair it shows four people. Applied: the first member of the pair carries the
   body `<role>.talking`; the second keeps its id, cell and footprint and a box of the same size on
   its own cell, but no body part (`slot: []`), so png and the app draw it once. The painting stands
   on the drawer's own cell, not on the footprint centre: there, the drawer's feet (the bottom centre
   `pick` reads) sat half a tap box from the second talker's, and `engine-pick` picked the wrong one.
   The painted pair is therefore half a cell off the two cells' midpoint. Options: a pick rule that
   reads a pose's anchor (`pick.ts`), then the footprint centre; a two-frame pose sheet split per
   member; one entity per pair (changes the count).
3. **The box follows the anchor.** Until now the figure's box stood its bottom centre on the cell
   centre, ignoring the sheet anchor. `pick` still reads the box's bottom centre as the feet: a few dp
   below the anchor for a pose, a sixth of a cell for idle; a pick rule on the anchor is a later task. With the poses registered with their anchors, the box puts
   the anchor on the cell centre (`idle` included, anchor `[384, 704]` of 768: the figure drops
   by 64 art px, a sixth of a cell).
4. **`src/engine/scene/art.ts` is outside the writes.** `artEntryOf` still returns the role's
   `idle` entry for an inhabitant. It is read for the production filter (every pose sheet is
   production, as is every `idle`) and for the decode size (all nine are 768 × 768, as is every
   `idle`), so nothing drawn changes; png draws through `bodySheet`, which reads the pose. A later
   task should point it at `<role>.<pose>`.
6. **The decode-pair ceiling (resolved in the task).** At their exact scales the nine poses drew at
   nine sizes, and `distinctDecodePairs` rose from 21 to 27 at `rich`, over its ceiling of 26 (the
   ceiling sits in `content/village/quality.json`, outside the writes, and SPEC says ceilings only go
   down). Applied: the scales snap to 1/16, so the nine share four sizes, each height within 8 % of
   its Blender scale; the count is 24 at `rich` and `lite`, 23 at `standard`. Option: exact scales
   and a raised ceiling.
7. **Scale of a pose painting.** The nine were rendered on Blender canvases at `pxScale` 3.8 to 6.2;
   the trade sheets on the villager canvas at 2 (`constants/isoSpec.json`). Drawn at the same art scale
   a sweeper stood three walkers high. Applied: each pose sheet carries `scale = 2 / pxScale`, read
   from `scripts/iso/blockouts/renders/repos/<image>.anchor.json` (the sidecar in `assets/` dropped
   `pxScale`), snapped per item 6, and placements sizes the box with it.
5. **Mirror** stays out (a later `Entity` field), as `questions/G6-20.md` answer B decided.
