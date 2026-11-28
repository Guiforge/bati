# Village targets

One painted target per key tier of the iso village: the north star that engine renders are compared against. They are targets, never assets: nothing is cut out of them.

| Tier | Engine level | Must show |
| --- | --- | --- |
| 1 | 1 | A humble wooden camp in a forest clearing. (to write once tier 1 exists) |
| 2 | 3 | A hamlet. (to write) |
| 3 | 6 | A small town. (to write) |
| 4 | 9 | A walled town. (to write) |
| 5 | 12 | A proud, dense walled town, one district of a painted city on the horizon. (to write once chosen) |

## Files

- `engine/level-N.png`: the engine skeleton, `python3 scripts/village/targets.py render` (`engine png --light day`, 1156 × 748, outside corners flattened on the ground green).
- `candidates/`: the 3 tier 12 candidates of step 2 and their sheet beside the engine render.
- `manifest.json`: the tier mapping and every paid image (model, prompt, inputs, cost, status). `cost-log.jsonl`: one line per paid call.
- Paid outputs land in `~/.cache/bati-village-targets/` and enter this folder only once kept.

## Comparing an engine render with its target

Render the same level in daylight with `targets.py render`, put it beside `tier-N.jpg` at the same size, and ask what is missing, in this order: every player building visible and in its place, the density between buildings, the surroundings, the light (the central square brightest), the palette. A gap is a list of things to add to the engine, never a reason to repaint the target.
