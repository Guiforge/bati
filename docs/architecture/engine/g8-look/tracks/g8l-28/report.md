# G8L-28: the walkers' tests, and a cost model that counts what is drawn

Branch `g8l/28-walkers-costs` from f2e00e66a (`g8l/wave6`). Commits: 35af04d41 (cost model, preset cost removed),
051fdfb09 (walkers), deba079fa (re-base, every figure in its message). `validate` green. No baseline re-captured.

## Job 1: the walkers

- **One fixture**: `__tests__/helpers/walkingContent.ts` (G8L-19b's counts, lite 3, standard 6, rich 8). It now
  also puts the counts on `mapMeta.quality`, which `budget()` reads. Moved onto it with `jest.mock`: behaviour-plan,
  behaviour-band, behaviour-replan, roads-walkers, cli-film (trade, veil and png-wave already were). scene-budget's
  walker-line test calls `budget()` with it (lite + 1 walkers pass at standard, fail at lite, ceilings read from
  `WALKERS`). No assertion deleted; the rank-lead walk counts are re-pinned on the fixture (36162 walks, 4464 hold).
- **The pin**: `engine-shipped-walkers.test.ts`, one test: walkersPerWave 0 at every level and quality (mapMeta and
  mapAt), and an ordinary wave (levels 1, 6, 12, day and night, three qualities) plans no walker and no trader walk.
  The comment names the owner's rule and what turns it back on (a painted walk cycle, then WALKERS back in quality.json).
- **maxMovers 8 stays; the test was the wrong side.** maxMovers is the planner's own ceiling when walkers are on
  (`min(maxMovers or the band's movers, walkersPerWave)`); whether anyone walks is said once, by walkersPerWave.
  Setting maxMovers to 0 would say it twice (and the schema refuses 0). schema-trade now checks it equals the walking
  fixture's rich count and is at or above the shipped one; its "legacy numbers" pin follows G8L-19b (8) and G8L-25b
  (the fire no longer a shared place).
- **Budget lines**: walkersPerWave ceilings 0 tell the truth; cli-budget's TODAY table says 0 too.
- **Birds** (behaviour-feet): by day each bird is one shadow glide over the whole wave, `FLIGHT.reach` either side
  of its cell, slope within `FLIGHT.rise`, never raised, no roof act; by night none. These replace the three
  roof-perch tests.
- **A bug found and fixed** (`replanWave`, plan.ts): a replan after a bird's glide had ended bridged it from the far
  end back to the next glide's start, so its shadow glided backward over the whole island for 14 s. It no longer
  bridges a bird past its glide (mid-glide it still does); replan's no-jump test checks the skipped jump is the
  off-island one (2 x FLIGHT.reach).
- behaviour-life: the hand-built homes had none for cat_hall and hen_barn (added in G8L-19), so their rare act never
  played; given homes (and the barn and hall stages), the hen filters read `hen#`, one float sum given 1e-9 ms.
- road-costs, grass 12: **intended** (G8L-19c report: "walkers keep to roads when they return, grass 3 to 12").
  cli-life, 12 waves a session: **intended** (G8L-19 round 2, "longer clock life": rich lifeAfterTouchMs 60 s to 180 s).
  Both re-pinned with the reason.

### Reachable by a user, and wrong or dead

- **The party still walks.** After a session that raised something, the next wave is the party, and `party()` in
  plan.ts lifts the walkers cap: on shipped content 5 traders (rich) and 6 (lite) walk to the square at level 12,
  sliding, against the owner's rule. Not changed (a product call); scene-budget pins it as "the one wave above the
  walkers cap" with a comment. Smallest fix if wanted: skip `party()` when walkersPerWave is 0.
- Dead in the app while nobody walks, left alive for the mechanism: trade.json `maxMovers`, `headStartMs`,
  `rankLeadMs` (for walks), `longWalkCells`, `nudge`, `speedJitter`, styles' speeds, roads.json's grass price, the veil
  (`veilOf`, WaveActor.veils), the walk back sheets. None is a control a user can reach. `favoured` was already
  unwired (useWave passes null).

## Job 2: the cost model

- `costs.ts effectCost(candidate, preset, light, painted)` prices a seat as `BuildingEffects` mounts it: a rig (its
  View, `count` views, `hosts` animated, `images`), a light group (host + a glow per point; none for an unknown light),
  a painted flame (clip, sliding host, image, and a torch's post), a particle layer (host + `count` discs, each a clip
  View and an image when painted), nothing for a particle with no look. `budget()` sums it; `LIGHT_POINT_COST` and
  `rigCost` went into it. The animated counts were already right; views and images were short (poles, painted cells).
- Render audit: every "rows" test passes at levels 1, 3, 6, 9, 12, day and night; the live-plan block now runs at
  rich, standard and lite (248 tests, all green). The "250 against 40" of the board did not reproduce: the plan-less
  tree mounts no effect (BuildingEffects needs a wave, or reduced motion).
- **`cost` removed.** The 83 preset `cost` values copied `EFFECT_COSTS[kind]`, validate required them, nothing read
  them. Reading them in the model would have been wrong (a flame is 2 to 3 views, a smoke layer 1 + count). Gone: the
  field, the schema key (a preset with a cost is now off the schema), the validate rule, `EFFECT_COSTS` (now
  `EFFECT_KINDS`), `EffectCandidate.cost`, SPEC's lines.

### Re-based (deba079fa, measure x 1.10)

| figure | old | new | measure |
| --- | --- | --- | --- |
| rich activeAnimatedHosts | 15 | 125 | 113 |
| rich mountedAnimatedHosts | 18 | **126** | 114 |
| standard activeAnimatedHosts | 14 | 125 | 113 |
| standard mountedAnimatedHosts | 18 | 126 | 114 |
| lite activeAnimatedHosts | 8 | **94** | 85 |
| lite mountedAnimatedHosts | 13 | 96 | 87 |
| render audit, 12 night rich, mounted animated | 68 | 127 | 115 |
| ratchets.json views | 1410 | **1646** | 1496 (the integrator's measure; engine-ratchets writes into the shared node_modules/.cache, so not run here) |
| iso-perf-compteur nodes | 1410 | 1637 | 1488 |

**For the phone, first: lite mountedAnimatedHosts 96 (from 13: lite was meant for weak phones and now animates
about as much as rich did before the stage), rich mountedAnimatedHosts 126, and the 1646 views at level 12 by night.**

## Not mine, still red in my suites

- behaviour-feet "ground animals do not stand on a painting drawn in front": cat_hall's spots behind the forge,
  campfire and hall (content placement, G8L-19b noted it).
- behaviour-plan depth (2 tests): red before G8L-19c too (19b report), now visible again on the walking fixture.
- iso-marcheurs (3): the legacy iso walkers; the edge rock moved by G8L-27 (`lisiere:-10,2` to `-10,3`) changes their
  routes, and one is a float equality (-2.4999999999999996). Not walkers of the engine; left.
- profile, check and loop-budget against the stale `profile.json`; engine-cli-run's missing-preset test now also sees a
  hand point error (content); scene-effects, building-defaults, partBoxes, png sha (lineage content).

## Full suite

51 suites red of 796 (118 tests), against 65 on the base. Of mine, only behaviour-feet's cat_hall test and the two plan
depth tests stay red. village-engine-actors and village-engine-wave crashed out of memory under the shared load (rerun
alone); village-engine-effects (level 1: 19 animated hosts against "more than 20") and content-fresh's `budget.ts:Seat`
pin were not read against the base.

## Not checked

`agree` (nothing drawn changed but the replanned birds), no device, engine-ratchets not run (it writes the shared
cache). tsc ran once outside the hooks and so rewrote the shared `node_modules/.cache/tsbuildinfo`, as every hook does.
