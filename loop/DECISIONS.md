# Loop decisions

One line each: date, decision, why.

- 2026-11-30: renders (`loop/renders/`, `loop/golden/`) are gitignored; commits carry their paths. The repository is public and F-Droid clones it; 72 renders a round at 4.5 MB would put about 320 MB a round into history.
- 2026-11-30: render command is the atelier, `node scripts/atelier/atelier.js render --tier N --light jour|nuit --query zoom=Z` (scripts/atelier/atelier.js header, docs/designs/village/PIPELINE.md section 6), wrapped by `loop/render-round.sh N`: 12 tiers x day/night x {opening, zoom 1.75, zoom 2.667}.
- 2026-11-30: the five round auditors run at once as the brief asks; they only read images and crop with Python, no heavy command, so CLAUDE.md's two-heavy-commands limit still holds. Fixers and renders stay at two at a time.
- 2026-11-30: the atelier draws the dev route's village (every building at the highest rank its level allows), not a real hero's state; findings tied to that state are triaged as such.
