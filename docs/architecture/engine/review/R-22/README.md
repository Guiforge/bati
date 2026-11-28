# R-22 look: slot parts drawn at their box

Images (from `npm run engine -- diff`, after the change; "before" is the baseline at d3311d701):

- `level-1-day.after.png`, `level-1-day.diff.png`: level 1 by day and what moved.
- `level-1-night.after.png`, `level-1-night.well-crop.before-after.png`: level 1 by night, the well before (top) and after (bottom), 2x.
- `level-12-day.after.png`, `level-12-day.diff.png`, `level-12-day.crop.png`: level 12 by day, what moved, the village 2x.
- `level-12-night.after.png`, `level-12-night.diff.png`, `level-12-night.crop.png`: level 12 by night, what moved (magenta), the village 2x.

What moved: only the gag and teaser sprites. Level 12 by night changes 0.07 % of pixels, all at building feet;
level 1 by night changes one 21 x 12 px spot, the well's plank pile (`elements/gag_1`). The parts now sit at the
box composeScene gives them (`SlotPart.box`, rounded to 1e-3), the same number png and EntityView read.

Checked against `docs/designs/village-style-bible.md` §13 and `docs/designs/village-loop/rubric.md`:

- Finish: the well's plank pile sits on the grass at the well's left foot, grounded, not floating or cut. At level 12 the
  crates, sacks and stones sit at building feet in front of the body, none over a door, depth order right (`agree` ok).
  Night parts use their own night painting, no saturated pixel added.
- Row 8 (no visible plinth): still failed. A few contact edges gain a prop, most stay bare. Not worse.
- Row 9 (density): still failed, the gaps between districts are unchanged. Not worse.
- Rows 3, 4 and 12 (value range, near-black, night palette): unchanged by this task, still below the reference.
- The parts are about 23 x 14 dp at map scale, small at the opening zoom; worth a closer camera before G8.

Scores (rubric /10): style 5, magic and life 4, personal 5, finish 6. The same as the baseline except finish, which
gains the props EntityView drew nowhere before.

## Audit round 1: duplicate `front` keys (commit 93d7200eb)

From level 6 up, eleven buildings show a teaser and a gag as two `front` parts. The first baselines of this task
caught React's dev error toast for their shared key ("Encountered two children with the same key",
`level-6-day.before-error-toast.png`) at the bottom of every level 6 and 9 capture. With each part keyed apart, the toast
is gone. `level-6-day.diff.png` and `level-9-night.diff.png` show that the toast is the only change (4.28 % of pixels,
the toast's area), so the six level 6 and 9 baselines were updated for that reason alone.
