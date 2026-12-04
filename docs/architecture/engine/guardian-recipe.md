# Guardian animals: the painting recipe

How the guardian creatures (bear, stag, horse, boar, ermine, salmon, and the eyes before the
first guardian) were painted and animated. Method and tools only; the rules a lot must follow
are in `src/engine/CLAUDE.md` (Visual lots). The scripts live outside the repo, in
`~/.cache/bati-art-loop/iso/gardien/`; this page is what survives them.

## Method

- One strip edit per animation: the pose tiled 3 or 4 times on a 2560 px wide canvas, painted in
  one model call, cells registered on the planted feet. Frame-by-frame edits drift in colour and
  size.
- Idles paste only what changed onto cell 0, so the body stays pixel-identical across frames.
- Repaints: one figure per edit, the adult pose as the identity reference, the stage's pose `a`
  as the regalia reference for `b` and `c`. A juvenile painted from the adult is not registered
  (grow young by 1.12).
- An in-between frame is painted as column 2 of a strip-sized canvas (A, empty, B, B), then its
  haze is cut (alpha 235 and up, clipped to the strip's silhouettes).
- Idle timelines run `0,1,2,3,hold,1,0` with per-species holds; a cell that will not paint cleanly
  is dropped from the timeline rather than shipped.
- Pose by band is a weighted draw (`byBand` weight 6 against 1), so a lying animal at dawn is
  the 1 in 4 draw, not a bug.

## Scripts (in the out-of-repo folder)

| Script | Job |
| --- | --- |
| `wow.py` | cost-ledger wrapper around every paid call (one cap and one log per round) |
| `fixrun.sh SCRIPT ARGS...` | one paid call in the background, logged; at most 3 in flight |
| `wow2.py SP ST POSE ATT SESSION` | repaint one figure |
| `young.py SP POSE ATT SESSION` | juveniles, adult pose as identity |
| `ermine.py ST POSE ATT SESSION` | ermine venerable and legendary |
| `take.py SP ST POSE ATT` | take an attempt into the figures folder |
| `anims.py` | the animation table; `picks.json` chooses attempts |
| `strip3.py SP ST ANIM ATT SESSION` | paint one strip |
| `inb.py SP ST ANIM A B NAME ATT SESSION` | paint an in-between |
| `build3.py SP [--ship]` | sheets and previews; passes for grade, dust, mist, soft base, scale |
| `lot3.py SP...` | ship the sheets and the life JSONs |
| `prov3.py SP...` | provenance rows (run on a reset `provenance.json`, then `npx biome check --write` it) |
| `contact.py SP OUT [night]` | contact sheet |
| `audit_renders.sh SP DAWN NIGHT DAY T5DUSK` | village renders, each centred on that band's spot |

Every call copies the style reference to its own file: parallel calls never share an input.

## Traps

- The paid-call reservation counts against the house total (about 1.5 to 2.3 USD for a 2560 x 1536
  strip), so with many calls in flight the ledger refuses before any charge. Keep at most 3.
- Never wait on a process with `pgrep -f lot3.py` from a shell whose own command line holds
  "lot3.py": it matches itself and never ends.
- Re-grading a building's night with any script rewrites the nights of its other stages too, and
  they are not byte-identical to the shipped ones: put those back from HEAD (`scripts/bld/relight.py`,
  which did this, was archived on 2026-12-04).
- Check every spot at every village level it is used at (a growing building hides the cell), and
  keep inhabitants off the shown guardian's cell and its 8 neighbours.
- A guardian before the first crest is the eyes figure (`crest: "none"`, `pinned: true`).
- Commit the bake before any atelier build; one writer in the tree during `npm run content`.
- The painter does not judge its own lot: independent auditors read the pack, each finding is
  checked on the image, two rounds at most.
