# Village loop: final report

Run of 2026-11-30 to 2026-12-01 on `feat/village-engine-clean`, following `loop/PROMPT.md`. Seven rounds.

**Stop condition met: (d), two rounds in a row with nothing kept (rounds 6 and 7).** Not met: no A or B left
(20 B remain, most need paint or an owner decision), round 8, image budget.

## What was fixed

0 A, 14 B, 0 C, each verified blind from before/after atelier renders (`loop/audit/round-N-verify.json`). No
A survived triage in any round: the five "A" of round 1 were re-graded once their evidence or callers were read
(`loop/DECISIONS.md`).

| Issue | What changed | Commit |
| --- | --- | --- |
| R1-GLI-01 | Rampart ends at the road openings finish on painted gate posts and turrets instead of ruin stubs (FLUX, 0.21 USD) | 749ee4070 |
| R1-GLI-05 (+ART-02, GLI-06, GLI-11) | Softer, warmer cast shadows; the quarry's plinth bake extended to five buildings | 7a156d1bd |
| R1-ART-06 | The market's four sourceless night pools removed, a painted lantern lights it | 0db021da7 |
| R1-GLI-02 | The well's gag (slab and wheel) stands on the platform | f46409f5d |
| R1-GLI-03 | The minstrel no longer stands in the air on the fountain scaffold | 02a36a112 |
| R1-GLI-04 | Idle villagers keep off the cells under a rank coin | 133166832 |
| R2-COMP-02 | The painted needle beam removed from the arena's mythic sprite | 7ae82ff9d |
| R2-GLI-01 (+02) | Stray hedge arcs and six stamped clovers removed from the tier 1-2 meadow | ad60cd0b8, 2caa2c86b |
| R2-GLI-04 (+05) | The archery gag stands on the range's pad, pale bases erased | b6fa701a6 |
| R2-PRO-04 (+GLI-06, COMP-03, PRO-05) | The central fountain finishes: legendary at tiers 7-8, a new mythic at 9-12 (FLUX, 0.24 USD); the audit map now claims bases so upgrades show their top stages | ce5b3d4ae |
| R3-CA-06 | The farm's rank 8 cob no longer floats on the grass (second option: hidden) | 85c644b1b |
| R2-COMP-01 | At night the outer keep and statue sit below the campfire | 737c9bee1 |
| R1-ART-07 | Roof beacons smaller, with a warm pool under them | 737c9bee1 |
| R3-CA-04 | The army tent's tiers 7-8 crimson calmed, still a visible upgrade | 9fcd86924 |

Best before/after pairs (renders are gitignored, under the session scratchpad and `loop/renders/`):
- Wall caps: `/home/guiforge/.cache/tmp/claude-1000/-home-guiforge-Documents-code-bati-engine/a970a3a7-7baf-4ec4-a554-d9df878fce33/scratchpad/loop-r1/fix-walls/pair_t6-jour_detail.png`
- Fountain: `loop/renders/round-3/t12-jour-z175.png` against `loop/renders/round-4/t12-jour-z175.png`
- Night focus: `loop/renders/round-4/t12-nuit-open.png` against `loop/renders/round-5/t12-nuit-open.png`
- Arena needle: `loop/renders/round-1/t12-jour-open.png` against `loop/renders/round-2/t12-jour-open.png`

Tooling fixed along the way: the dev route draws a max hero's claimed bases, and `agree`, png's max state and
the png wave share one `maxBases` (agree stays at 0.033 px); a day/night toggle and a level bar on the audit page.

## Reverted

Three reverts: R3-CA-06's first option (the cob moved onto the barn wall), R2-ART-03's retry and R3-CA-03 (both
dulled their trophies, and their bake moved every building's night copy through the relight's per-family colour
median). Lesson: a colour edit on one painting is not local at bake time.

## Parked, and questions for you (`loop/PARKING.md`)

- R3-CA-02: barn and farm flags painted into a cornfield; the two buildings sit too close. Move one, or retouch?
- R3-CA-08: the rampart cells (9..11,16) paint over the fountain basin at tier 6 and up. Change the rampart on every tier from 6?
- R3-CA-01: the giant corn with a ladder in the farm's legendary. Keep it, or repaint (about 0.30 USD)?
- R5-NEW-01: the observatory's telescope reaches over the windmill. Shorten it by retouch, move the windmill, or leave it?
- R3-GPC-05: an inhabitant and the campfire's minstrel wear the same sheet; a second minstrel painting would separate them.
- Parked after two attempts, cause not found: night lantern pools stay faint (R2-ART-02), pale pad fringes at night (R2-GLI-03).
- Need a ground repaint: path stubs and the windmill path (R1-GLI-08, R1-COMP-08), dark blobs on the tier 1-3 meadow (R1-ART-08).

## What remains

20 B open, almost all paint or reward work: tiers 10-12 change too little to read as a wow and the last tier is not
spectacular (R1-PRO-01/02), no densification of outer districts (R1-PRO-03/08), the centre cluster merging in the
squint test (R1-COMP-06), sprite saturation vs terrain (R1-ART-04), the uniform night wash (R1-ART-05).

C ideas ranked by impact for effort:
1. Lit windows glowing on their frames at night (R1-ART-10); pairs with the owner's idea of windows lighting slowly.
2. Red banners all one saturated red (R1-ART-15): a night and day tint per banner.
3. Bridge waterfalls read as white streaks (R1-ART-12): the parked `falls` effect could replace them.
4. The farm hamlet cut by the frame at tiers 6-12 (R1-COMP-10): the opening framing.
5. Defensive guards for empty lists in ritual, growth, life and trade (R1-CODE-01..04).

## Spend and time

- Images: 0.45 USD of 10 (0.21 wall caps, 0.24 fountain mythic), all FLUX.
- Time: about 15 hours over seven rounds; content bakes (10 to 25 minutes each) and the atelier dominated.

## Recommendation for the next loop

Lead with **progression and reward**, with a paint budget of 3 to 5 USD. The defects that blocked this loop are
almost all "needs paint": a spectacular tier 12 (the keep's crown, the monument), the fountain-like finishing of
other upgrades, district houses for the outer ring, and a ground repaint pass for paths and meadow blobs. Before
it, fix the night bake's per-family median so a single building's colour can be tuned without moving every night
copy, and find why lantern pools stay faint (something drawn over the ground at night swallows them).
