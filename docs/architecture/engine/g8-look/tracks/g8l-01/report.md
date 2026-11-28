# G8L-01, host-node diet (2026-11-24)

**Done and integrated** on `feat/village-engine` (from `g8l/01-host-diet`, `e3b9ac873`). This page replaces the
first report (`86732604b`), written when the change was blocked on `costs.ts` and `bridge.ts`; those files were
then opened to the task.

## What changed

- A forest tree, decor, wall, hedge, bridge or statue whose only slot part is one painted `body` image, with no
  contact shadow, renders that `Image` as its host at the pose (`EntityView.tsx`), as a skirt already did. Its
  `testID` and load key stay `<id>/body`, so `useLoadReport` keys are unchanged; a hidden or held one gets
  `display: none` on the image.
- `src/engine/scene/costs.ts` `isLoneImage(e, painted)` and `kindCost` are the one rule: `budget()` gives such an
  entity 0 host views when its body has art in the light (`budget.ts`), so the render audit's "tree equals budget"
  checks keep their strictness.
- An unpainted entity of the same shape (50 decor, 3 hedges, 1 statue at level 12) keeps its empty `View`: the
  hold and hide contract mounts every entity under its id. These 54 are the next nodes to free, with a contract
  change.
- `Building` gives a wall no children (no door stop names a wall). `dev/bridge.ts` `boxesOf` finds a lone entity's
  box under `<id>/body`, so `agree` still pairs png and atelier boxes.

## Measured at integration

- Render audit host nodes at level 12 night: **605 to 490** (115 freed: 65 forest, 30 painted decor, 18 wall
  stretches, 2 bridges). Level 1 frees 103, level 6 118, by the task's count.
- `docs/architecture/engine/profile.json`, re-based with `profile --update` at 12/day and 12/night:
  `paintedForest` views 65 to 0, `objects` views 174 to 124 by day and 177 to 127 by night. No other counter moved.
- `engine png` is not a React renderer, so its pictures cannot move; the task found levels 1, 6 and 12 in both
  lights byte-identical to `ef6f0cbe1`, and `agree` at 0 disagreements (max delta 0.0335 px, as on the base).
- `engineViews` in `docs/architecture/engine/ratchets.json` stays at 605 on purpose: it is set to the measured
  count at the end of the stage, after the tasks that spend nodes (BUILD-PLAN.md, G8L-01).

## Left to check on a device

Forest in front of buildings at levels 6 and 12 (z order), taps on buildings behind trees (picking is in map
coordinates and reads no host), held trees staying hidden after a level rise, and the first-frame gate (every lone
image reports its load under `<id>/body`). An entity that switches between lone and not lone remounts its image,
one blank frame at worst.
