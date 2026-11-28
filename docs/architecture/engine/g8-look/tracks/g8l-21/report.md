# G8L-21, the last levels are the best ones: report (2026-11-25)

Branch `g8l/21-finale` from `e09eaa1c2` (G8L-18c, portrait layout). Scenery only: eight decor props with `from`/`until`
(the G8L-07 mechanism), two new paintings. No game data, unlock rule, copy, earned building or road touched.

## 1. What a player saw before (renders `before/`)

Pixels changed between levels (`compare -fuzz 3%`, day, whole app frame):

| step | what changes | pixels |
|---|---|---|
| 9 to 10 | no new building; twelve buildings go legendary to mythic, last ground cells, a fenced farm far west (`piece_ferme3_f_v1`), 3 props | 3.4 % |
| 10 to 11 | a second farm off the frame's west edge, one more walker, five district pieces that draw nothing | 0.04 % |
| 11 to 12 | the hedged hamlet (`piece_bourg_f_v1`) in the fog band at the top left, a few houses, one walker, four undrawn district pieces | 0.13 % |

10 to 11 and 11 to 12 changed nothing a player can find in the heart of the frame.

## 2. What each step shows now (renders `after/`, strips `after/growth-09-12-{day,night}.webp`)

Everything stands on the **north street**, the drawn path from the square up past the sacred grove, which ends in the
open field between the grove and the wizard tower: the top of the portrait band, inside the opening frame, on the path
the eye already follows from the bonfire upward.

- **Level 10, the way is opened.** Four iron lanterns (`lanterne_2`) along the street, and two tall festival masts (the
  GROWTH `piece_mat`: red banners, lanterns, a fire pot at the foot) raised either side of an empty plot at the
  street's end. Red verticals read at a glance by day; lanterns and fire pots draw a lit line at night.
- **Level 11, the monument is being built.** Between the masts, a stepped stone pedestal under a timber scaffold,
  ladder and pulley, the statue wrapped in canvas with only the raised sword's blade showing: "something is coming".
- **Level 12, the crowning.** The scaffold is gone: a larger than life bronze hero with gold highlights raises a sword
  on a tall pedestal of warm cut stone hung with two crimson banners, two iron braziers burning at its foot, framed by
  the masts. The tallest thing in the village (about 190 dp from foot to sword tip; the wizard tower is under 180).
  At night the braziers light the pedestal, banners and statue warm against the blue village (`after/L12-night.webp`),
  the brightest point of the top half.

**Why a hero's statue.** The village is the reward for months of training; the strongest "you built this" is the
player's own figure raised above it, kin to the stone warriors flanking the Hall of Heroes' stairs (its mythic sprite
was Klein's style reference). Warm stone, bronze, banners and fire are the world's materials. A beacon or bell tower
was weighed: the village already has five slender towers, a sixth beside the wizard tower would read as one more.

**Why there and not the square.** The square is reserved for what the app draws and the CLI fixture does not: boss
statues (`earnedSlots.bossStatues`, [8,8] to [10,8]), trophies, season banners, the crest statue [13,12], the vocation
objects, banners and ground disc round the campfire, the hall's walk targets and the fire seats. A monument there would
sit on a real player's trophies. A search of every cell free of buildings, roads, decor, places, access paths and those
slots, inside the level 12 opening, left edge cells, cells hidden behind the training ground and quarry, and the
one-cell strip between the north street and the stream at its end. The monument takes [1,-5] (1x1, foot [2,-4]); the
wizard tower's access path on [0,-6..-4] beside it stays clear (a first 2x2 try at [0,-6] sat on it).

**The build-up.** 10 marks the plot, 11 raises the pedestal under scaffold, 12 unveils it, at the same place, so 10,
11, 12 read as one finale. Pixels changed (day / night): 9 to 10 4.6 / 2.3 % (was 3.4 % by day), 10 to 11 0.20 / 0.09 %
(was 0.04 %), 11 to 12 0.34 / 0.20 % (was 0.13 %). The shares stay small because the pieces are slender, but each step
is one object at the top centre, not a house in the fog. Honest limit: by day the statue between the two red masts is
busy; it wins clearly at night.

## 3. Pieces, cut-out and night

- `paint.py`, Klein (`flux-3-image-klein`), probe `g8l_21`, 448 x 960 (under the 768 x 768 tier, 0.008 $), through
  `iso_loop.reserve`/`settle`, one attempt each, 3 candidates:
  - `monument` a1: image 1 the blockout on green (`blockout.py`: same canvas, 4.5 px per dp, foot on the props' 212/220
    line, light from the upper left), image 2 the hall's mythic day sprite for style. Picked c1 (faces the viewer; c0
    helmeted and stiffer, c2 shows its back).
  - `chantier` a1: image 1 the picked monument on green, one edit, not chained: canvas over the statue, scaffold, banners
    off, bowls cold. Picked c1 (the blade shows above the canvas; c2 hides it all, c0 has no ladder).
- Keyed off the green, haze under alpha 48 dropped, faded 28 px from the canvas border; checked on magenta
  (`~/.cache/bati-art-loop/iso/g8l-21/*_sheet_a1.png`). A few faint specks remain beside the statue's head (no island
  filter without numpy, `shortcut:` in `paint.py`); invisible at 0.22 dp per px.
- Ground and shadow: each painting carries its own trodden earth and flagstones and a contact shadow to the lower right.
- Night: `relight.rallumer` (family grade, the day's fires kept by the emissive key, the warm rim of a ground pool at
  the foot), then for the monument the braziers' light added on the pedestal, banners and statue (Gaussians at the
  flames and up the statue, day colours times LUEUR). The scaffold's night has the rim only (cold bowls). Night alpha
  equals day alpha (asserted).
- Masts and lanterns are existing paintings with their nights (`piece_mat` was on disk since GROWTH, now in `art.json`).

**Spend: 0.048 $** (2 batches x 3 x 0.008 $), no guard stop, billed as expected. Ledger V1 real now 117.29 $.

## 4. Checks

- `validate`: ok (lanterns and a mast first put on the street's west side sat under the barn's shadow; moved east).
- `roads` at 10, 11, 12: 0 unreachable.
- Cover (`cover.ts.txt` over `tools/engine/cover.ts`) at 10, 11, 12: worst the quarry at 18.7 %, as on the base; grove
  4.2 % (4.1 before), wizard tower under 1 %. Masts moved down the street at 12 hid 19.8 % of the grove: dropped.
- Inside the opening: the sword tip at about Y = -228 dp, the level 12 frame top at -244.
- `profile --level 12` (day): objects `decodedMb` 108.91 against the committed reference 96.85. Mine is about +1.97 MB
  (monument 1.64, mast 0.33; monument and scaffold never stand together); the rest was already off on this base (base
  not measured). Objects `views` 127, unchanged. Ground and painted-forest lines also differ from the reference,
  untouched here. Night not profiled.

## 5. Tests (12 targeted suites, `rtk proxy npx jest --runTestsByPath`)

Passed: engine-cover, engine-decor-recede, engine-provenance, engine-scene-decor, iso-cache-images,
engine-content-index. Pins this track moves, not re-pinned:
- `engine-content-fresh` "order ... holds every static objects entity": 176 reads 183.
- `engine-agree` drawn entity counts at level 12 ("40 decor", the production variant "70 decor") and the runAgree lines
  after them. Its counts at 1, 3, 6, 9 differ too (152/186/211/234 read 130/163/196/217): base, my props start at 10.
- `engine-cli-profile` 12/night counters (objects `decodedMb`, plus the base's ground and forest drift).
Red on the base, not mine: `engine-content-fresh` zoom block and `paliers.py --check` (G8L-18b `openingSpan`),
`engine-content-art-square` (ages slot vs the moved arena's place), `engine-cli-scene` (`bosquet_b@-6,-7` moved),
`village-engine-a11y` (`isoLayout` reads `island.access.windmill`, gone since the move).
Expected to move, not run: level 10 to 12 baselines (day, night) and `look.json` rows, png hash fixtures at 10 to 12,
decor count pins at 10 to 12 in `engine-scene-*`, `engine-cli-budget`.

## 6. The other steps

Before renders of all twelve levels are in `before/`. Day pixels changed: 1 to 2 3.1 %, 2 to 3 5.1 %, 3 to 4 4.5 %,
4 to 5 5.0 %, 5 to 6 5.3 %, 6 to 7 3.2 %, 7 to 8 5.2 %, 8 to 9 5.7 %.
- **5 to 6** no longer flat: the rampart and watchtower close the south. Leave it.
- **7 to 8** no longer flat since G8L-18b: the dragon lair and the high road bridge stand whole in the frame.
- **6 to 7**, the flattest left: one small building (the tree tower) and stage swaps. Fix: dress the hall's forecourt
  on cells outside the earned slots (stall `etal_1`, a banner mast) from 7; zero paint.
- **1 to 2** reads modestly (forge and archery range, rough). Fix: the market stall `etal_1` on a free cell near the
  square from 2; zero paint.
Not done: time went to content bakes of 10 to 20 minutes each under the shared machine's load.

## 7. Not verified

No device, no fresh judge, no night profile, no full suite, `budget` not run. The CLI fixture never draws earned
statues or the vocation dressing, so the square at 12 in the app is not seen here; my pieces depend only on village
level and avoid every reserved cell. `render.sh` writes PNG; the committed renders were converted to WebP q85.

## Files

`content/village/map/{art,decor}.json`, regenerated `content/village/generated/*`, `scripts/provenance.json`,
`assets/images/village/iso/accessoires/piece_monument{,_chantier}{,.nuit}.webp`; here `apply.py` (rerun safe),
`blockout.py`, `paint.py`, `cover.ts.txt`, `render.sh`, `before/`, `after/`.

# Round 2, G8L-21b (after Théo's verdict, `rounds/g8l-21-finale/verdict-theo.md`)

Renders in `round2/` (`render.sh`): `after-{09..12}-{day,night}.webp`, `after-{01,02,06,07}-day.webp`, growth strips
before and after. The before images are `../before/` (the base, `e09eaa1c2`).

## The monument, its place

- **Site.** A pixel search (`site.py`-style scratch: every foot point in the level 12 opening, a broad monument
  silhouette, pixels of buildings in front that would hide it and of buildings behind it would hide) found no clear
  site near the vertical axis: the square and the hall's forecourt are reserved for earned slots, the vocation and the
  crest statue, and every other central cell is behind a building. The one clear column at the top is between the
  sacred grove (painted to X 110 dp) and the wizard tower (from X 190), above the training ground's iron figure (its
  top near Y -30). Round 1 stood 25 dp too low in it, so the figure ate the plinth. The square's front corner is now at
  grid (1.67, -4.83), X 156 dp (120 dp right of the axis), footprint (0, -7); the whole square, steps and statue are
  seen whole (0 px of it hidden, measured), and it hides 2.7 % of the wizard tower at most. Moving it to the axis needs
  an earned building moved (the training ground or the quarry): not done, as asked.
- **Size.** 205 dp from the square's front corner to the sword's tip, the tallest painted thing in the village (the
  farm 173, the grove and tent 169, the windmill 168, the wizard tower 163); its tip meets the opening's top. 128 dp
  wide with its square, braziers and banners; three broad steps, a pedestal, a 100 dp bronze figure.
- **Dressing.** Dark weathered bronze (bare-headed bearded warrior, cloak, round shield, sword raised), warm grey
  stone, a flagstone square, two black iron tripod braziers with log fires, two wine-red banners hanging behind the
  figure. No gold, no lamps, no masts (round 1's `piece_mat` is gone from the map).
- **Night.** No ground-pool rim any more, and the day's lights are kept only round the braziers (the emissive key had
  caught pale stone on the pedestal and lit it like windows); warm light is added round each fire and as an uplight
  on the figure, strongest at its feet. At night it is the brightest point of the village with the bonfire.

## Levels 10 and 11

- **10:** the square appears: flagstones, the lowest step and two open courses of the pedestal, squared blocks, a
  cart, a mason's bench, two iron lantern posts lit at night; the four street lanterns stay. Painted from a foundation
  blockout (`blockout2.py --fondation`) with the finished monument as material reference: a first edit of the
  finished sprite redrew the square at a steeper angle (`b_fondation_sheet_a1`), rejected.
- **11:** the scaffold, the canvas pulled down to the waist (head, sword arm and sword uncovered), a banner being hauled
  up its pole, a wheelbarrow, blocks and tools, the left brazier lit.

## Steps 1 to 2 and 6 to 7

A market stall (`etal_1`) by the bonfire from level 2 ([10, 9], outside every reserved cell), a second stall at the
foot of the north street from level 7 ([1, -1]). Crates were tried at [-1, -1] and [0, 3]: validate refused both
(barn and farm shadows). Honest result: both read only at full zoom (a few hundred px each), they do not lift those
steps; the real fix is a step-sized piece, not a prop.

## Measures

- Day pixels changed: 9 to 10 4.5 %, 10 to 11 0.23 %, 11 to 12 0.32 % (night 2.3, 0.13, 0.18 %). Level 12 is still a
  smaller step than 9 to 10 by pixels; it is the strongest single object, not the biggest change.
- Cover at 2, 7, 10, 11, 12: worst the quarry 18.7 % (base); wizard tower 2.7 % (10), 1.7 % (11), under 1 % (12).
- `roads` 0 unreachable at 2, 7, 10, 11, 12; `validate` ok.
- `profile --level 12`: objects `decodedMb` 108.93 (round 1 108.91, reference 96.85): the monument is 576 x 1024
  (2.25 MB decoded) and the masts are gone.
- Spend, round 2: 0.120 $ (5 Klein batches of 3 at 0.008 $: grand a1 rejected, verdigris and moss keyed out as holes;
  grand a2 picked c2; chantier a1 c2; fondation a1 rejected; fondation a2 c1). Track total 0.168 $ (ledger probe `g8l_21`).
- Keying: Klein painted the background a muted olive, not studio green; the key now cuts at a green lead of 18
  (measured on the candidates) instead of 40.

## Not verified (round 2)

No device, no judge, night profile, full suite. Walkers to the wizard tower cross the square's paving, which is drawn
in the object layer: one walking behind its centre line may have its feet drawn under the paving (not seen in renders).

# Round 3, G8L-21c (after `rounds/g8l-21-finale-2/verdict-theo.md`)

Same cell, no layout change. Renders in `round3/`: `before-NN-{day,night}.png` (the base `e09eaa1c2`) and
`after-NN-{day,night}.png` for levels 9 to 12 (`render.sh`). Scripts: `paint3.py` (prompts, keying, night).

1. **Day.** Repainted from the same blockout: a pale cream limestone pedestal and steps on pale flagstones, warm
   weathered bronze with golden brown highlights on the lit side (upper left) and blue grey patina in the shadowed
   folds. Against the dark grove it now reads as a pale plinth carrying a warm figure, at phone size.
2. **Night.** Modelled in `paint3.py night`: the family grade, the day's own lights kept only round the flames, then
   each brazier adds light with an uneven falloff (wide to the sides, short down, long and fading up), so plinth and
   legs take the most and the sword the least, and the pedestal throws a shadow on the paving away from each fire.
   No flicker: decor props have no effect anchor in the engine, and a baked sprite cannot carry one.
3. **Level 12 dressing**, in the same painting: pennant swags of wine red and old gold on iron posts round the square,
   wreaths, bread and offerings at the plinth, two more wine-red banners with old gold borders on the corners, the
   braziers burning by day too. The street to it keeps its four lanterns; a pennant line along the street needs a
   pennant sprite, not done.
4. **Level 10**, repainted from the foundation blockout: rope and stake fence with rag flags, a timber tripod hoist
   with a hanging block, stone stacks, a canvas tent, a cart, a bench, a notice board with a herald's pennant, two
   lantern posts.
5. **Level 11**, one edit of the new level 12: the dressing removed, the scaffold, a banner being raised, the statue
   uncovered above the waist, a wheelbarrow and blocks, one brazier lit.

Measures: the sword tip reached 7 dp higher, so the foot moved down 6 dp ((1.92, -4.58)); `validate` ok, `roads`
0 unreachable at 10 to 12; cover worst the quarry 18.7 % (base), the wizard tower now 9.8 % (10, the tent and banners)
and 12.4 % (12, the corner banner), under the 18.7 % gate. `decodedMb` objects 108.93, unchanged (same canvas).
Keying gained a pinhole closing (the patina) and a speck filter (`islands`). Spend round 3: 0.072 $ (3 Klein batches,
each first attempt picked: grand c2, chantier c2, fondation c0). Track total 0.240 $.
Tests (6 targeted): the same pins as round 2 move (order count 184, agree level 12 counts); provenance, image cache,
cover and scene-decor pass. Not checked: device, judge, full suite, night profile.
