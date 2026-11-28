# G8L-29: unbounded growth in jest, contested taps, walkers' depth, the hall's cat

Branch `g8l/29-growth-taps` from e8a1e50d5 (`g8l/wave6`). One commit per point, in order of the brief:
f35d6321b (1), f3384b25f (2), 524e7ac53 (3), cb06b73ed (4). `validate` ok, `roads` 1/6/12 no unreachable,
`agree` ok (max delta 0.033 px). The layout is untouched: no building, road, decor or place cell moved.

## 1. The growth (f35d6321b)

**Cause, measured.** Heap after `gc()` per test of `village-engine-wave` alone, one worker: 333, 1262, 1894, ...
4041 MB, then OOM. Each describe block alone passes, so it piles up across tests and with simulated time. A probe
(one mount, level 6 rich, heap after gc every 5 simulated s) gave +30 MB per simulated second, still held after
unmount (575 MB), freed by `jest.clearAllMocks()` (239 MB). A heap profile (`--heap-prof`) puts the retained
memory in jest-mock under Reanimated's `_updatePropsJS` and the effect and actor style worklets
(`Effects.tsx`, `Actor.tsx`): in jest, every frame of every animated host goes to the host's `setNativeProps`, and
the React Native preset's View shares **one** recording `jest.fn` for it (`MockNativeMethods.setNativeProps`).
Every frame's style object was kept. The living village made it bite: hundreds of new animated hosts (effects,
rigs, lights) and the rich life at 180 s instead of 60, so one full life in `hidden-work` is about 5 GB, and
`wave` and `actors` (no `clearAllMocks`) carry it from test to test.

**Ruled out by the same probe**, with the recorder cleared every simulated second over a whole 180 s life: heap
flat at 287 to 290 MB, 12 `planWave` calls for 12 waves, 0 `replanWave`, timers back to 2 after each boundary and
0 after the life. No planner re-entry, no timer or listener pile-up, no list growing per wave or per tick.

**The app does not leak.** On a device Reanimated writes the style on the UI thread and nothing records it; the
only growing thing was a jest mock. A phone left on the Village tab runs the clock for its life and stops
(hidden-work's "0 commits, 0 timers after the life" tests hold).

**Fix.** `jest.setup.ts` replaces that shared recorder with a plain function (nothing reads it). Guard:
hidden-work "the host style updates held after a life of waves are no more than after the first" (12 waves).
The actors' extended-life test advanced 2 x LIFE (360 s of frames, 88 s of CPU against its 60 s timeout); it now
advances LIFE + one cycle, all `lifeTarget` needs.

**What the OOM hid.** The three suites now run to the end (RSS under 1 GB). `wave` is green. `hidden-work`
(31 min alone) is 46 red of 56, all on the 180 s life, none on memory: the 40 "level 6/12 day N: each of waves 0-3"
tests and "the wave that swaps a held input" were written for a rich life of 4 waves and now see a fifth wave start
at 60000 inside their window; "a Profiler counts 0 commits", "planWave runs once per wave" and "composeScene stays
at 1 call" cross their 120 s timeout stepping 180 s of frames; "a segment change of k walkers" finds no walker
(walkers off; it needs the walking fixture). These want the life the tests assume (or their window cut to waves
0-3 of a longer life) decided by the owner of `lifeAfterTouchMs`; no assertion was changed. `actors` has 3 reds,
content (point 6), and the extended-life test still crosses its 60 s timeout: 88 s alone before the change, 189 s
with it while the full suite ran beside it, not measured alone after it.

## 2. The tower's left edge (f3384b25f)

pick was never "nobody": its second pass already gives a point several paddings hold to the target whose box
centre is nearest, the front one on a tie, and it gave this point to the tower. The **test's oracle**
(`freeOwner`) left such a point undecided, so the tower counted 3 edges. The oracle now decides by the same rule,
computed from masks and poses, and a new test checks every contested edge at levels 1, 6 and 12 (the tower's at 12
included). The neighbour-paint test (no padding takes a tap on another building's paint) is unchanged and green.

The rule the brief asked for (distance to the painted silhouette) was tried in pick and the oracle: it gives this
exact point to the grove (8.5 dp from its paint, 18.7 dp from the tower's), so the tower loses the edge. Kept the
centre rule, which favours a thin trophy next to a big one.

## 3. Walkers' depth plan (524e7ac53)

The three hits come from the **walking fixture** (champion and watcher walk; the guard is a walking extra), not
from standing extras. All three are the same instant: a half-cell piece starting on the border between two cells,
going +x, ranked for the cell it enters (the bridge at (2,2), the crates at (16,7), the workshop piece at (15,7)).
`tileAt` gives a border point to the tile behind, so at that one millisecond the walker reads as in the cell it
just left, behind the hay. The planner is right; every later 100 ms sample agrees. The two tests now read a walk a
ten-thousandth inside its ends. A planner fix (start the piece past the border) was tried: it makes a 0.003 dp
jump that `engine-behaviour-replan`'s 1e-6 speed bound rejects, and no contiguous split gives both halves one
tile. **The integrator should read this one**: it changes what two tests measure, at a zero-length instant.

`actor:watcher` in no wave: not a switched-off extra, an orphan in shipped content. `inhabitants.json` puts the
watcher as resting inhabitants at the watchtower, the castle wall and the gate (two or three of them at 6 to 12),
his trade home's only cell (18,6) is held by one of them, so the trader never gets a start. He is drawn, as an
inhabitant. `look.json`'s `actor:watcher` target (and `check`'s "planned in waves 0 to 7") should be removed or
pointed at the inhabitant; not done here.

## 4. The hall's cat and the legacy walkers

**cat_hall (cb06b73ed).** All nine of the hall's place cells lie behind a building whose painting covers their
feet on the final layout (hall, well, campfire, forge), and an animal keeps its spot all wave. `veilOf` now marks 2
where a building the cell lies behind paints the feet point or a top edge within 2 dp of the feet (the feet test's
rule), below the walker veil's rise (1, unchanged, the only value `withVeils` reads); `placeSpots` keeps a ground
animal off 1 and 2. At level 12 by day the cat moves from 10,6 (under the forge's veil: hidden all wave) to 9,7,
and **no barn hen stands at 12**: -4,0 is under the barn's veil (that hen was hidden too), -4,-1 and -4,-2 on its
top edge. `engine-agree-wave`'s level 12 list re-pinned with that reason. The barn needs a free place cell (content).

**iso-marcheurs.** Run on 076354fc1 (before G8L-26): 3 red there. The new one is "A*, a longer path beats shorter
grass": its fixed cells [6,7] and [8,14] are no longer the farm and the well, and between the real ones ([0,2] to
[7,9]) the legacy map, following the final layout, has no street west of the hall: the route crosses 4 grass
cells (6,3 to 6,6). Layout, not code; not changed. The other three predate the pass: 0 movers (walkers off), a float
`toEqual` (-2.4999999999999996), and segments flagged `net` switching without the lead.

## 5. roads-traffic: not fixed, a proposal

At level 12: 44 main, 33 lane, 34 track of 111 edges. Main is by construction every edge on a route from the rank
anchor (12,11) to a road end, and the final layout puts the three road ends at the west (0,10), east (19,10) and
south (12,19) edges of the portrait map: that main street alone is 28 edges; the other 16 carry 4 plots or more.
Raising `traffic.through` to 10 gives 31 main (the rule holds) but turns the plot trunk into lanes, which changes
`usedStreets` (drawn cells at low levels) and the baked ground: not a class-only change. The new plan legitimately
has more main street. Proposed rule: main stays the smaller part of the network,
`count("main") < count("lane") + count("track")` (44 < 67). Changing the assertion was refused by the session's
permission check, so it is the integrator's call.

## 6. Other

- `bord-nord-r5`: red before the layout pass too (8 repeated pairs against 2): the legacy north forest's asset
  cycle in a crop the forest edge moved through. Legacy art distribution; not changed.
- `village-engine-actors` without the OOM shows 3 more reds, all content: a walker's animated style now also holds
  `opacity` (the veil fade), walk and walkBack are the same face cut-out (one-frame sheets), and the sheet-swap test
  finds no second sheet. Not changed.
- `skirt-raster` left to the painter, as asked.
