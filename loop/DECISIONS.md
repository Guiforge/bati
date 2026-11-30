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
