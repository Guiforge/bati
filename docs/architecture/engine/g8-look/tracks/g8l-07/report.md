# G8L-07: growth pieces for levels 10 to 12

Ported from `0fe7945e5` (`pieces-at-625.patch`), on `feat/village-engine` 205af6af2. Branch `g8l/07-growth-pieces`.

## What changed
- `src/engine/scene/decor.ts`: a `piece_*` prop draws at 0.2223 dp per px on its own canvas, foot on the props' 212/220 line.
- `content/village/map/decor.json` (10 props) and `art.json` (4 paintings, day and night): levels 10 (2 pieces), 11 (4), 12 (4).
- `docs/architecture/engine/profile.json`: objects layer `decodedMb` 91.63 to 95.81 (12 day and night). The patch's `views` raise (177 to 187) is NOT carried: the file now says 127 and the profile test shows the pieces leave it at 127.
- Not raised: `ratchets.json` `engineViews` stays 605.

## Files outside the lot's write list, needed by the patch
- `tools/engine/generate.ts`: `checkDecorCanvases` would throw on the `piece_*` canvases without the exemption.
- `scripts/provenance.json`: 8 entries for the piece sprites (the asset test reads it).
- `content/village/generated/{kinds/decor.ts,map/data.ts,order/global.ts,index.app.ts,index.dev.ts}`: output of `npm run -s content`, the content-fresh test reads them.
- Seven test pins (entity counts) in `__tests__/engine-*.test.ts` and `village-engine-a11y.test.tsx`, as the patch does.

## Renders (this folder)
`L10/L11/L12-day-before.jpg` (taken from the main checkout, so it also carries other tracks' uncommitted ground work), `L10/L11/L12-day-after.jpg`, `L12-night-after.jpg`.
Pixels changed above 8/255 (whole frame): before to after 0.26 % (L10), 0.62 % (L11), 1.51 % (L12); level to level after: 10 to 11 0.38 %, 11 to 12 0.91 %.
- L10: a fenced farm with a barn, north-west, plus a house.
- L11: a second farm beside it and houses on the west edge.
- L12: the hedged bourg of eleven houses in the north-west, plus more houses.
No piece covers a game building: all stand off the island, on the painted ground, the bourg in the outer fog.

Is it a reward? Honestly modest. Each step now adds something new and readable (a farm, a second farm, a bourg), where it added nothing before. But the pieces are small, far off the island, and the bourg sits in the dark fog band at the top; it reads as the world growing around the village, not as a landmark the player points at. District pieces (win 2) are still not painted.

## What moves (the integrator re-captures, I did not)
The level-12 day and night baselines, `look.json` entries for 12 (and 10, 11 if any), `profile.json` was edited by hand for `decodedMb` only.

## Checks
See the final reply for the command results.

## Measured results
- Host nodes at level 12 (render-audit, temporary print, reverted): day 475, night 500 (night was 490 before, so +10 as expected). Ratchet `engineViews` 605, untouched, 105 of room left.
- jest `engine- village-engine`, 188 suites, 4825 tests, all green (one earlier run showed the profile counter pin red on `decodedMb`, fixed in profile.json; `engine-loop-budget` was red once under load, green on the full rerun).
- `npm run -s engine -- validate`: ok. `npm run -s content`: ran (generated files in the commit). `check map --level 10|11|12 --light day`: ok true (the look-target rows were already off target before).
- biome and tsc: clean (pre-commit).
