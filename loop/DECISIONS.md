# Loop decisions

One line each: date, decision, why.

- 2026-11-30: renders (`loop/renders/`, `loop/golden/`) are gitignored; commits carry their paths. The repository is public and F-Droid clones it; 72 renders a round at 4.5 MB would put about 320 MB a round into history.
- 2026-11-30: render command is the atelier, `node scripts/atelier/atelier.js render --tier N --light jour|nuit --query zoom=Z` (scripts/atelier/atelier.js header, docs/designs/village/PIPELINE.md section 6), wrapped by `loop/render-round.sh N`: 12 tiers x day/night x {opening, zoom 1.75, zoom 2.667}.
- 2026-11-30: the five round auditors run at once as the brief asks; they only read images and crop with Python, no heavy command, so CLAUDE.md's two-heavy-commands limit still holds. Fixers and renders stay at two at a time.
- 2026-11-30: the atelier draws the dev route's village (every building at the highest rank its level allows), not a real hero's state; findings tied to that state are triaged as such.
- 2026-11-30 R1 triage: no A survives verification. PRO-01/02 (top tiers no wow) are B: tiers 10 to 12 differ (monument grows, braziers) but too little to read, and a spectacular top tier needs paint. CODE-01 to 04 are C: every caller guards the empty list in practice. GLI-01 (raw wall ends at road openings) is B: ugly, nothing hidden or broken.
- 2026-11-30 R1 batch (B, six, four file groups): walls GLI-01; ground bake GLI-05 (hard plinth shadow polygons) and ART-06 (market lit at night with no source); placements GLI-02 (well slab off the plinth) and GLI-03 (villager in the air on the fountain scaffold); overlay GLI-04 (rank coins cover passing villagers). Picked for pillar impact at effort S or M without paint.
- 2026-11-30 R1: COMP-01 (empty forest under the village at the opening) is held: the app lays its title block over the foot of the map, so the atelier view without UI may overstate it.
- 2026-11-30 R1: duplicates merged into their lead issue (status parked, duplicate_of).
- 2026-11-30 R1 ART-06: option 3 then 1 (research R1-ART-06.md): painted lanterns that already exist (decor lanterne_*, some parked) motivate the market's light; the four sourceless `lamps` of ground-paint.json go. If no existing lantern fits without crowding the stalls, the pools go with no replacement.
- 2026-11-30 R1 GLI-04: option 2 for idle figures only, not the recommended per-coin fade: the fade is a per-frame worklet over ~20 coins times walkers while coin animation during pans is already a perf suspect (G8L-90), and no still can verify it. Idle stop spots avoid the cells under a coin; passers-by crossing for a second are accepted.
- 2026-11-30 R1 GLI-02: option (a), the well's `gagSlot` moves inboard onto the plinth (checked for gag_1, gag_6 and gag_10, day and night); hiding the gag would lose it.
- 2026-11-30 R1 GLI-03: confirm the walker's cell on a tier 3 render first; then close that ring cell at tier 3 (squareBlocks or the fountain's place) rather than reorder the figure.
- 2026-11-30 R1: the side worktree borrows the main checkout's tools/atelier/node_modules by symlink, so fixers there can render.
- 2026-11-30 R1 GLI-05 (+ART-02, GLI-06, GLI-11): research options B + C: cast-shadow blur weights only (no geometry, so no skirt pose moves) and a warmer shadow tint, then the quarry's plinth step extended to other buildings in batches of two or three, a tier 12 render after each batch. Option A (wider soft radius) only if edges still read hard.
- 2026-11-30 R1 GLI-01: option 3, paint gate-post or tower end caps for the rampart's road-gap flanks with FLUX (estimate 1 to 2 USD of the 10), second wave; option 2 (reuse the gatehouse sprite) as the fallback if the paint fails twice.
- 2026-11-30 R1 fix waves: wave 1 = GLI-04 (worktree) + GLI-02/03 (main); wave 2 = GLI-05 + ART-06 (main, ground bake) + GLI-01 (worktree, paint). Two at a time.
- 2026-11-30 R1 verify: all six kept (blind verifier, loop/audit/round-1-verify.json). Its two minor regressions become R2 issues instead of reverts: the night market lost all light (R2-NEW-01, B, from ART-06: the un-parked lantern bakes no pool) and a fence-like glyph around a figure east of the gate (R2-NEW-02, C, unsure). PRO-09 (rampart reads as a fragment) is re-opened: the wall caps fixed the ends, not the enclosure.
- 2026-11-30 R1: no tier goes to golden/, every tier still has open B issues.
