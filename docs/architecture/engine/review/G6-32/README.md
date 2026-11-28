# G6-32 captures

- `contact-level-12-{day,night}.png`: level 12 at t 1000, 4500, 7500, 10500 (row-major), each frame cropped to the village (x 180-1000, y 850-1490) so the air actors can be read: fireflies by night, birds by day.
- `level-12-{day,night}-rest.png`: no `--t`, at rest. `level-12-{day,night}-t*.png`: the single frames of the sheets. `level-12-night-t7500.png` is the mid-wave capture of the task's check.
- `short-stop-heroes-hall-night.png`: level 12 night, cropped to x 420-860, y 900-1400, at t 3900, 4300, 4700, 5100. The champion stops at the heroes hall from t 4130 for 736 ms: its door glow (warm dot at the foot of the tornado tower, about x 170, y 400 in each panel) is off in the first frame, lit in the second and third, off again in the fourth. The glow on the far left is the windmill's, whose stop lasts the whole wave.
- `*.diff.png`: each baseline against its old version, kept before `diff --update`. Why each one moved:
  - **Day baselines** (levels 1, 3, 6, 9, 12, at rest and at t 2300): the plan's birds, now drawn by the Air layer from the first frame of their sheet. The red marks are three specks of a few pixels (level 12 day: around 395,1035, 708,1283 and 843,1328), each a bird, about 0.014 % of the frame. No door glow by day: `planWave` sets `door` at night only. The trader gesture does not move a baseline: at the baseline instant every segment is at its start, where the gesture is at rest.
  - **Night baselines 3, 6, 9, 12**: the door glows of the stops running at the baseline instant (t 0), plus the fireflies on 6, 9 and 12. The glow mounts for the whole wave (SPEC Mounting 3, answer 3 B in `questions/G6-32.md`) and its scale is 1 inside a stop, 0 outside, so a stop that starts at t 0 shows in the baseline. Marked spots (pixel centres in the diff images; 0.04 % of the frame at level 3, 0.17 to 0.18 % at 6, 9, 12):
    - Level 3 night (no air actor): two glows, a large one around 460,1321 with its trader in front, and a small partial one around 712,1319.
    - Level 12 night: fireflies, the pair around 744,976 and 719,996 and the third around 681,1009; door glows around 550,1007, 437,1154, 643,1298 and 713,1318. Levels 6 and 9 night mark the same fireflies and most of the same glows.
  - **Level 1 night**: the diff is empty, the baseline did not move.
- The glow is drawn in the building's host as its last child, not as an entry of `entity.slot` (answer 4), and only for a stop the static order draws in front of its building (answer 5 C), so a glow never shows without its villager in front of it. `budget()` counts `DOOR_GLOW_COST` once per building with a door stop in the wave, not once per segment as answer 2 words it: that is the host the layer mounts under answer 3 B, so the host tree stays equal to `budget()`. The brief's "mounts during the stop only" is replaced by Mounting 3's reading: mounted for the wave, shown during the stop.

## Look, against the style bible §13 and the rubric

- Row 5 (one warm accent family): holds. The fireflies and glows use the warm lantern colour; that also makes fireflies read as small lamps more than insects (a G8 paint question).
- Row 11 (a light spills on the ground): partial. Glows and fireflies carry a soft box-shadow halo; they do not paint the ground or wall around them.
- Row 12 (warm saturation at night): slightly up. The night value range is unchanged and still below target, which predates this task.
- Rubric (style, magic and life, personal, finish): about 6, 5, 5, 6. The birds are small and drawn from a still frame; the plan holds 3 fireflies at level 12 night, not the spec's 10. Both counts and paths come from the life plan, outside this task.

## Re-captured on attempt 3 (2026-11-13)

The work was replayed on top of R-21 and R-22, whose baselines it had not seen, so every baseline and capture here was taken again: the diffs are against the R-21 baselines, and the spots above were re-read on the new diff images (same places). The gesture is now three scalar worklets (`gestureY`, `gestureRotate`, `gestureScale`), and the actor's transform is always four entries, its translateY being the position plus the gesture's lift.

## Fix: the orb on the barn wall (audit finding)

The orb at about 550,1007 was not a door glow: no plan stop has `door` on the barn. It was the firefly `air:fireflies@-4,-2`, a static act for the whole wave on the cell touching the barn's facade. `placeSpots` (plan.ts) now keeps a night air actor off every cell touching a building footprint, so no orb rests on a wall. The cause was on the plan side, not a cost row or a host. Night baselines 6, 9, 12 moved (that firefly gone, the others re-picked); day baselines 6, 9, 12 moved by a few bird pixels because birds draw from the cells fireflies leave free. Diff images of the night ones are `level-{6,9,12}-night.diff.png`; the level 12 night rest and t 1000/4500/7500/10500 singles were re-taken and read: no orb on the barn. `contact-level-12-night.png` and `short-stop-heroes-hall-night.png` were re-composed from the fixed code.
