# G8L-13: tap padding for the trophies

Measured 2026-11-24 in jest on the real `pick()` path, portrait 400 x 800 dp, every building at
rank = level (`villageInput(n, "day", null, "standard", 1)`), dev content. Opening zoom: 0.773 (L1),
0.482 (L6), 0.467 (L12); the audit's 0.796 / 0.496 / 0.481 came from the device frame, so its dp
figures are about 3 % larger. Minimum zoom: 0.346 at every level.

## What changed

`src/engine/pick/pick.ts`, second pass only (a tap that hit nothing painted and no box):

- a masked building now offers its **opaque box** (the bounds of its mask's opaque cells), grown
  to 48 screen dp on each axis it lacks, centred; before, a masked building was skipped in the
  second pass, so its 48 dp growth never existed;
- every second-pass candidate (building, wall piece, statue, villager, hammer) is ranked by the
  **squared distance to its box centre** (was: distance to the box edge).

Order of the rules, all already true or now true:

1. Actors (villagers, traders) first, then hammers, then painted pixels front to back, then wall
   and statue boxes: a tap on any of those never reaches padding. So a building's own paint beats a
   neighbour's padding, and padding never steals a neighbour's paint.
2. Only on a full miss: every target grown to 48 dp competes, nearest centre wins.
3. Decor has no a11y door, so it is never a target: a tap on it falls through to whatever the rules
   above give (a building's padding or nothing).
4. Gestures untouched (`VillageMap.tsx`): the pick runs inside the tap gesture only, so a drag that
   starts on a building is still a pan, and pinch is unchanged.

The opaque bounds are measured once per mask (a `WeakMap`), a tap still allocates only its result.

## Feedback

Unchanged and shared: a padding tap returns the same `{ kind: "building", ownerId }` as a tap on
the art, through `usePick` to `VillageScene.onTap` (`haptics.selection()`, then `BuildingBubble`).
No highlight on the building itself (as the trophies audit found). Pinned by the new
`village-engine-pick` case "in the padding beside a thin building".

## Hall and gate: root cause

**Not a picking bug.** Every stage mask matches its painting (alpha of each `*.jour.webp`
box-sampled to the mask grid: all 21 buildings x 5 stages within the 8 px edge band), the mask key
is the drawn visual, and pick walks the masks in the exact order `Objects.tsx` draws them. The taps
are lost because the art really is drawn over them:

- **Castle gate** (`castle_wall`, plot [17,9], footprint 1 x 3, scale 1, pose 112 x 144): the
  `high_road` bridge (plot [19,11], footprint 1 x 2, scale 1.25, pose 140 x 180) is drawn in front,
  and its painting covers 97 % of the gate's opaque cells (3372 of ~3470 at L12). The gate is not
  visible either. Fix in content: move the gate or the bridge in `content/village/map/layout.json`,
  or repaint the bridge without the gatehouse it carries.
- **Heroes' hall** (plot [8,7], 3 x 3): the mythic campfire (plot [12,11], 1 x 1 footprint, a
  34 x 77 dp fire tornado) and the archery range's target rack are drawn in front of its facade;
  57 % of its cells stay its own at L12 (88 % at L6). The hall's box centre is under the tornado.
  Fix in content: the campfire's mythic art (`content/village/buildings/campfire`) or the layout.

Both are outside this task's files (`content/**`); padding cannot give a covered building back its
tap without breaking "painted pixels win".

## Targets before and after (dp, opening zoom)

Before = the opaque box, the only thing that took a tap. After = the contiguous run of taps that
resolve to the building through its box centre, horizontal x vertical (step 0.5 dp); "lost" = the
centre is a neighbour's paint. Bold: under 48 dp.

| building | L1 before | L1 after | L6 before | L6 after | L12 before | L12 after |
|---|---|---|---|---|---|---|
| training_dummy | **29** x **45** | 49 x 48 | 55 x 52 | 51 x 52 | 60 x 75 | 55 x 76 |
| tent | 66 x 51 | 66 x 52 | 57 x 57 | 54 x 56 | 60 x 80 | 59 x 59 |
| heroes_hall | 54 x 50 | **37** x 51 | 67 x 79 | 54 x 61 | 65 x 76 | lost |
| well | **47** x 50 | 49 x 51 | 53 x **47** | 48 x **47** | 60 x 79 | 53 x 78 |
| campfire | **46** x **30** | **47** x **37** | **33** x 48 | **17** x **21** | **34** x 77 | lost |
| totem (statue, grown to 48 before too) | **19** x **14** | **44** x **30** | **12** x **9** | lost | **11** x **8** | lost |
| druid_grove | | | 49 x 55 | 50 x 56 | 57 x 80 | 57 x 79 |
| barn | | | 54 x 55 | 53 x 55 | 52 x 53 | 52 x 54 |
| quarry | | | 57 x 55 | 53 x 55 | 56 x 76 | 48 x 77 |
| windmill | | | **44** x 56 | 48 x 56 | 58 x 79 | 58 x 79 |
| farm | | | 63 x 55 | 63 x 55 | 60 x 82 | 48 x 73 |
| wizard_tower | | | **20** x 54 | 48 x 55 | **29** x 77 | 49 x 78 |
| forge | | | 54 x 54 | **42** x **44** | 56 x 77 | **41** x 73 |
| watchtower | | | **38** x 52 | **34** x 50 | **37** x 51 | **33** x 49 |
| armory | | | 51 x 51 | **45** x **30** | 49 x 49 | **32** x **28** |
| fountain | | | 59 x 52 | **41** x 52 | 57 x 51 | **36** x 50 |
| archery_range | | | **36** x **40** | **29** x **41** | 64 x 69 | **40** x **38** |
| castle_wall (gate) | | | **39** x **34** | **43** x **40** | **37** x **33** | lost |
| observatory | | | | | **39** x 51 | 48 x 51 |
| dragon_lair | | | | | 59 x 74 | 53 x 73 |
| champion_arena | | | | | 58 x 71 | 54 x 47 |
| high_road | | | | | 64 x 69 | 58 x 49 |

Read the "after" column as a lower bound: the run is along one line through the centre and stops at
the first point that is someone else's (a villager's feet box, a wall piece's box, a neighbour's
paint or a nearer centre). An "after" smaller than "before" on a big building is not a loss: the old
"before" counted the whole box though villagers and neighbours already took parts of it.

Every building standing alone (training dummy, wizard tower, observatory, windmill, well) now
reaches 48 dp. In the core, neighbours' **paint** sets the limit, which padding must not cross:
the smallest free target at L12 is the armory (32 x 28), and the hall, campfire, gate and totem
have their centre under another building's paint.

## Zoomed out to the minimum (0.346)

The growth is in screen dp, recomputed at every zoom, so an isolated building keeps a 48 dp target
at any zoom (training dummy 48 x 48 at L1, druid grove 48 x 59, windmill 48 x 58 at L12). In the
core, the reach of neighbours overlaps more and the nearest-centre split decides: the floor is half
the screen distance between two centres, about 12 dp at L6 for the campfire (12 x 15) and 21 dp for
the armory at L12 (24 x 21). Same four covered targets as at the opening zoom.

## Not fixed here (and why)

- Hall, gate, campfire, totem covered by other paintings: content (`layout.json`, campfire and
  high_road art, gate scale 1 against 1.25 elsewhere).
- Wall pieces ship no mask, so their whole 64 x 80 pose box is hit in the first pass and takes
  padding next to the well, fountain and arena at L6 and L12. Wall masks from the mask generator
  (`tools/engine/**`, not in this task) fix it.
- Villagers win over a building's paint (the actors-first rule, unchanged) and their own 48 dp reach
  competes with buildings' padding by centre.

## By hand on an emulator

1. L1 opening view: tap 2 to 3 mm left and right of the training dummy and above and below the
   campfire; the bubble opens, haptic tick, same as a tap on the art.
2. L12: tap the hall's roof and its left wall; tap 1 mm outside the wizard tower and the
   observatory. Tap the bridge where the gate should be: it opens high_road (expected, see root cause).
3. Start a drag on a building and on its padding: the map pans, no bubble.
4. Pinch to the minimum zoom and repeat 1: the dummy still answers at about the same finger
   distance in mm.
5. Tap a decor prop (stall, scarecrow, cart) next to a building: the building's bubble or nothing,
   never a prop.
