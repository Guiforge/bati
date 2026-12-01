# R5-NEW-01: observatory top stage over the windmill base

## Cause
Painted extent, not draw order. Layout plots: observatory [-6,4], windmill [-8,-1]; the observatory is five cells nearer
the camera, so ranking it after the windmill is right (rank by footprint front, src/engine/scene/buildings.ts poses it
by `art.anchor` on its front corner). Its new T7+ painting (dome plus a long telescope tube pointing up-left) reaches
past its own footprint and lands on the windmill's hut and base (render
`loop-r7/fix-R5-NEW-01/ov/render-t9-jour-5e6604b45-dirty.png`, top left; same at t7-t12).

## Options
1. Draw the windmill after the observatory: breaks ranking (a farther building over a nearer one), the tube would
   pass behind the hut while the dome stays in front; rejected.
2. Shift the observatory's anchor: the anchor is a measured foot point of the painting, no hand offset exists; any shift
   to clear the tube (about 80 px at zoom 1) un-grounds the tower from its pad. Rejected.
3. Move a building cell: forbidden here.
4. Retouch the painting (rotate or shorten the tube) or move the windmill/observatory: owner decision.

## Choice
Park (loop/PARKING.md). No code change.

## URLs
None needed (internal layout question).
