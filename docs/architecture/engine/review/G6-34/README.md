# G6-34 review: the nine rest poses as actor sheets

Captures, by day and by night:

| File | What it is |
| --- | --- |
| `level-*.diff.png` | `engine diff` against the G6-20 baselines, copied before the first `--update`: only the figures light up |
| `level-*.round2.diff.png` | `engine diff` after the audit fixes, against the first update: the snapped pose sizes and the pair moved to its drawer's cell |
| `level-12-{day,night}.figures.png` | `engine png --level 12 --scale 2`, cropped to the village: the poses drawn |

Changed share of the frame per baseline: 0.06 % (level 1) to 0.24 % (level 12), the figures alone.
Why each baseline moved: every inhabitant with a rest pose now draws its pose painting instead of
its trade's idle sheet, and every figure's box now stands its sheet's anchor (the feet) on the cell
centre instead of its bottom edge, so the idle figures drop by 64 art px (a sixth of a cell). The
`-2300` baselines move for the same reason (the figures are still).

## What I saw

- First pass, before the scale fix: the poses drew two to three times a walker's height (a sweeper
  as tall as the round tower). The paintings come from Blender canvases at `pxScale` 3.8 to 6.2,
  the trade sheets from the villager canvas at 2. Each pose sheet now carries
  `scale = 2 / pxScale`, snapped to 1/16 so the poses share four decode sizes (QUESTIONS item 6); after it, a sweeper, a reader and the barrel sitter stand about a door
  high, the same as the idle figures beside them.
- Level 12, day: the sweeper by the round tower with its broom, the reader in front of the tent
  holding a board, the basket carrier by the wall, the sleeper hunched by the arena, a seated figure
  against the watermill, and the talking pair on the square by the fountain, drawn once (two people,
  not four: the pair's second member has no body, see `QUESTIONS.md` item 2), standing on the
  drawer's cell so each talker is tapped at its own feet.
- Level 12, night: the same figures under the existing night pass (`NIGHT_FIGURE_BRIGHTNESS`), dark
  against the blue ground; none reads as a sticker.
- The mirror is not applied (a later `Entity` field): the sweeper faces left wherever it stands.

## Style bible §13, rows checked

- Row 13 (small and dark on a light path): size is now met for the poses, about a door high (it was
  not before the scale fix). Darker than the path: the robed figures are, by day and by night;
  a visual reading, not a measured luminance. Several poses stand on grass (sweeper, sleeper),
  as their places say.
- Row 12 (night is a palette): unchanged, the figures share the night pass of G6-20.
- Row 14 (depth by overlap): the sleeper against the mill and the pair by the fountain overlap
  correctly; nothing draws out of order.
- Rows 1 to 11 untouched: the figures are 0.24 % of the frame at most.

## Rubric (`docs/designs/village-loop/rubric.md`)

- Style 6: the pose paintings share the ink and flat tones of the buildings and walkers.
- Magic and life 5: the village now shows people doing things (sweeping, reading, talking,
  sleeping) instead of standing figures facing out; still frames only.
- Personal 4: unchanged, the trade comes from the nearest building.
- Finish 5: grounded on their anchors; no contact shadow under a figure yet (G6-25), no mirror.
