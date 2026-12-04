# The open's JS thread at rung 0 (G7-08)

M5's opening trace (`M5-20261111/traces.md`) counts **611 ms** of JS thread during the open and has no JS sections, so it cannot say what they were. This page ranks the open's JS work as rung 0 sees it (jest and Node), and names what to fix. It changes no code beyond the marks.

**Every time here is V8, not Hermes.** Node and jest have a JIT, Hermes does not (SPEC.md, The ladder): the figures rank the steps against each other, they are not phone figures. Jest adds its own module loader and a test renderer, so its cold figures are upper bounds of V8's and its render figure has no native mount in it.

## The marks

`components/village/engine/dev/perfMarks.ts` now writes seven marks per open, in this order:

| Mark | Taken | Where |
| --- | --- | --- |
| `mount` | `useHeldInput`'s first state, before the first compose (the clock, growth and bridge-override hooks VillageMap calls before it stay outside) | `runtime/useWave.ts` |
| `content` | the content the first compose reads is in hand (index touched, static order required) | `runtime/useScene.ts` |
| `compose` | the first `composeScene` returned | `runtime/useScene.ts` |
| `first commit` | VillageMap's first effect | `VillageMap.tsx` |
| `ground loaded` | the ground's images laid or settled | `VillageMap.tsx` |
| `ready` | every image of the first frame settled | `VillageMap.tsx` |
| `plan` | the first `planWave` | `runtime/useWave.ts` |

Each name is written once per open, so `plan` is the first wave's alone. The atelier bridge returns them in `__BATI__.marks`; the `.perf` build logs them with the `[bati-perf]` prefix as before. VillageMap's own `mark("mount")`, after `bridgeArm()` empties the bridge, is now a restore: it puts this open's marks back and logs nothing. Deleting that call loses `mount`, `content` and `compose` from the bridge.

**`content` cannot bracket the eager graph.** That graph is evaluated at JS start, before `mount` (row 5 below), so `content - mount` is only the compose options and the static order, about 1 ms by construction. The eager graph shows on the phone as the time from JS start to `mount`, not in this interval.

**`mount` moved.** At M5 it was taken in VillageMap's gate, which runs after the first compose, so M5's map delta (ready minus mount, +846 ms) left the compose out. It is now taken before it, so the next phone report's map delta includes the compose: compare it with M5's knowing that.

**A risk the atelier does not show.** On the phone the clock starts as soon as the screen-reader query answers, so the wave start can be known before `ready`. Then the commit that sets `loaded` runs useWave's plan effect before VillageMap's `ready` effect (it is declared first), and `plan` lands a moment before `ready`: the first `planWave` would run before `ready()`, against the Open-time budget. The atelier never chains the clock before `ready`, so jest shows `plan` after it. Fix for G8: plan from the `ready` effect, or declare the `ready` effect above `useWave`; the phone's marks will say whether it happens.

## Rung 0 timeline, level 12, rich, day

One open under the atelier bridge in jest, three runs: `mount +0, content +1, compose +495 to 518, first commit +579 to 599, ground loaded +1 007 to 1 034, ready +1 057 to 1 085, plan +1 133 to 1 162` ms. The step from `first commit` to `ground loaded` is the test firing a load event on every image host, not the map; the rest is the map's own work.

## The open's JS work, ranked

| Rank | Step | Rung-0 time | What it does | Proposed fix |
| --- | --- | --- | --- | --- |
| 1 | Mask decode inside the first `composeScene` | **about 335 ms** of the cold compose (jest: 470 ms with cold masks, 135 ms with them decoded beforehand); 0 once cached | `placeInhabitants` (`compose.ts:208`) places the inhabitants with its cover and painting rules (`behaviour/placements.ts:82` and `:127`), which read the drawn stage's mask of the buildings near a figure. `maskOf` decodes **every stage** of a building on its first read, one `parseInt` per cell: all 21 standing buildings at level 12 are 102 stages and 1.65 M cells, 390 to 400 ms to decode, where one stage per building is read. The cold compose falls from about 470 ms to 135 ms when the masks are decoded beforehand, so it reads most of them. The cover and painting results are part of the first scene, so the reads are needed; the decode of every stage is not | **Plainly wasted at open: G8's planner should take it first.** Bake the cover result (which inhabitant spots a building hides) at content build time, so compose reads no mask; or decode one stage on demand. Then masks load after `ready()` or on the first tap, as the Open-time budget already says. `engine profile` misses it: its content step leaves mask decode out (its shortcut comment) and its compose steps read cached masks, so rung 0 needs a cold-mask step |
| 2 | The rest of the first `composeScene`, cold | about 135 ms (jest); 17 ms warm (jest), about 7 ms (Node profile, sum of `compose.*`) | first run of the compose code plus the lazy content it requires: kind configs 71 ms, `buildingOf` × 21 19 ms, `shadowsOf` × 21 18 ms, roads 11 ms, ground rasters 11 ms, map 4 ms | Load the kind configs the open reads in one generated module per level, or precompute what compose takes from them (Rules that pay, 4). Measure again once the masks are gone: this row is the next one |
| 3 | First render and commit | 80 to 85 ms (jest, `compose` to `first commit`) | React renders and commits about 1 000 host nodes; jest's renderer creates no native view, so the phone's mount (94 ms of `mountViews` on the UI thread, `traces.md`) is not in it | None from rung 0 yet: the host-node ratchet is the lever; the phone's marks will say how much JS this is on Hermes |
| 4 | First `planWave` | 48 ms cold, 27 to 31 ms warm (jest); 5.5 ms (Node profile); `ready` to `plan` 75 ms in jest with its render | plans the first wave's walkers (A\* on 29 × 29) and commits the plan | After `ready`, so not in the map delta, but in the 611 ms. Keep it after `ready` (the risk above) |
| 5 | Eager graph evaluation | profile `content` step 23 ms (Node, the content tables cold); `village-engine-eager`: 114 modules, 1.93 MB of source, of which the six locale JSONs 1.28 MB and `generated/config.ts` 82 KB | evaluates the modules VillageMap imports statically. Metro runs with `inlineRequires: false` and expo-router imports routes synchronously on native, so this happens at JS start, before `mount`: it is in the 611 ms only if the trace window covers JS start | The locales are the app's, loaded at start anyway: load one language, an app task, not the engine's. `config.ts` is the largest engine module in the static graph; move what the open does not read behind an accessor |
| 6 | Other lazy-module loads before the first frame | `groundAt(12)` 6 ms, `staticOrder()` under 1 ms (jest, cold) | per-level ground and order modules reached through accessors | None: small |

## What to fix for the 611 ms, in order

1. **Masks out of the first compose** (row 1). It is the one step that is plainly wasted, and the largest: on V8 it is about 70 % of the cold compose, and Hermes, with no JIT, pays a per-cell loop like this one worse.
2. **The plan after `ready`** on the phone path (the risk above), since a plan that runs inside the opening commit adds to the frame the player waits for.
3. Then the cold compose (row 2), measured again without the masks.

The next phone report reads `compose - content`, `first commit - compose` and `plan - ready` from the marks and puts each beside this table's row, as the ladder asks (Rung 0 learns from rung 2).
