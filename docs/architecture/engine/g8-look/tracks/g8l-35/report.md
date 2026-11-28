# G8L-35, the heart becomes the monument: report (2026-11-26)

Branch `g8l/35-monument-heart` from `g8l/34-heart-opening` (92e631777). 0 $ spent, no paid call, no emulator, no
Gradle. Under the owner's rule of 2026-11-26 (design first), no test was written, run or re-pinned: see the last section.

## The mechanism: a building's `crowns`

`building.json` takes a new optional list, `crowns` (`tools/engine/schema/building.ts`): a body a building wears **from a
village level on, whatever its rank**. Each crown names a painting of the building's folder, its `scale` and `anchor`,
and its own `effects` and `lights`, which replace the ladder's. The last crown the level reaches is drawn (`crownAt`,
`src/engine/scene/buildings.ts`).

The campfire has three: `monument_fondation` from 10, `monument_chantier` from 11, `monument` from 12: G8L-21's three
paintings, moved (git mv, provenance carried) from `assets/images/village/iso/accessoires/piece_monument*` into
`content/village/buildings/campfire/`, drawn at the size they had as decor (0.2223 dp per px, `scale` 1.7784, 128 x 228
dp). `apply.py` here writes all the content and reruns cleanly.

What follows the crown:
- the entity stays `building:campfire`: tap (the crown's mask in `masks.json`, from `integrate.py masque`), 48 dp
  padding, `a11yDoor`, ranks sheet, Evolve and trophy rules carry over. `traits.crown` names the crown.
- its effects: two `brazier.small` flames on the painted bowls at 11 and 12 (the cold right bowl of 11 lit), on the
  square's two front edges at 10; by night a `light.fire` on each, nothing `byDay`. The ladder's smoke, stoker, mythic
  braziers, gag and teasers are not drawn under a crown.
- no generated contact shadow (the painting has its own), no yard props (the skirt patch stays as plaza ground);
  `windowsOf` reads the crown's lights for the ritual's peak.
- `openingCore` counts a building crowned at this level among the newest, so G8L-34's heart rule keeps it whole.
- `levelPieces` sees a new crown as a new piece, and `levelPlan` now gives the main beat to a building over decor
  (before this, level 12's main beat went to the hamlet district in the north-west).
- `validate` checks each crown: a mask, its points in `hand.json` inside it, its presets, its provenance.

Gone: the three `piece_monument*` decor props at (-3, -5), their `art.json` entries, `zoom.landmarks`, and the flagstone
square's ground dressing (`square.webp`, its `ground-paint.json` entry and provenance). The square was a separate
dressing layer of levels 10 to 12, so removing it painted it out at 0 $. The north street G8L-30 ran to it still ends
there (no road moved, as asked).

## Place

The painting's foot (its square's front corner) stands 12 dp right and 36 dp down from the plot's front corner (grid
14.75, 13.25). Swept with `tools/engine/cover.ts` (static sprites, villagers left out):

| foot (dp) | monument hidden at 10 / 11 / 12 | worst other trophy |
| --- | --- | --- |
| spike's P8 (-12, 28) | 13.8 / 6.7 / 9.3 % (fountain, bridge) | well 25.5 % at 11 |
| plot corner (0, 0) | 1.4 / 0.7 / 1.8 % | heroes hall 28.9 % at 11 |
| (12, 12) | 0.2 / 0.5 / 0.3 % | heroes hall 25.2 % at 11 |
| **(12, 36), kept** | **8.2 / 6.2 / 6.9 %** (bridge, fountain) | **heroes hall 18.4 % at 11** |
| (12, 44) | 12.5 / 9.8 / 10.1 % | heroes hall 17.1 % |

Tall and wide at the heart, the monument hides the hall and well behind it the further back it stands, and the bridge
and fountain cover its square's front the further forward. (12, 36) keeps every trophy under engine-cover's 18.7 %
ceiling with the monument at least 91.8 % shown.

## Visible share and box in the opening frame (`visible.ts.txt`)

Drawn as png draws the app's opening (wave 0 start, figures and flames included), with and without the campfire's
entity, counted over its painting's opaque pixels inside the band the scrims leave.

| level | stage | box on screen | visible, max | visible, player | static cover only |
| --- | --- | --- | --- | --- | --- |
| 10 | worksite | 106 x 103 dp | 82.7 % | 92.0 % | 91.8 % |
| 11 | scaffold | 95 x 186 dp | 89.4 % | 95.5 % | 93.8 % |
| 12 | bronze hero | 106 x 184 dp | 87.2 % | 94.8 % | 93.1 % |

Zoom 0.85, whole in the band at all three. **Under 90 % in the max state**, because of villagers: the fire's gathering
(the fire seats, the minstrels and smiths placed `at building:campfire`) still sits and stands round the plot, now on and
in front of the monument's square; at 10 two figures sit on nothing in front of the worksite
(`after-level-10-max-day.png`). Not changed here: it is the life plan's fire place (owner point below).

## Level and rank

The crown follows the **village level**, so every player sees worksite at 10, scaffold at 11, bronze hero at 12
(`after-level-12-player-*`: the player fixture's campfire is rank 9 at 10, 10 at 11 and 12). No product decision was
needed to build it. What it does to the campfire's own ranks:
- In the game the campfire tops out at rank 10 (`MAX_BUILDING_LEVEL`), reached at hero level 50, and rank 10 is its
  mythic stage; village level 12 is hero level 40. So the mythic fire painting (and its stoker, braziers, smoke, magic
  anchor, gag 10) can now never be drawn.
- Ranks 6 to 9 (hero levels 18 to 42) still change the fire below village 10. From village 10 a campfire rank-up still
  offers Evolve and plays the rank ritual (scaffold, dust, reveal, caption "Campfire, rank N"), over the same monument
  stage: nothing changes on screen.

**For the owner**: should a campfire rank-up under the monument mean something (braziers growing, offerings at the
foot), leave Evolve, or stay a ritual over an unchanged monument? Keep or drop the mythic fire art? The level ritual's
caption names "Campfire", not the monument. Should the fire's gathering (seats, resting villagers) move off the
monument's square from 10?

## Night and the ritual

Night: G8L-21c's night paintings (lit by their own braziers, alpha equal to day's, checked) plus the two flames and their
glow; nothing lit by day. `ritual-level-{10,11,12}-day.jpg`, `ritual-level-12-night.jpg` (`film --ritual level`, 0 to
4400 ms): the camera goes to the heart, dust covers it, the new stage is revealed and peaks there, then out to the town.
The old stage disappears when the ritual holds the new piece hidden, before the dust, as any held piece does.

## Renders

`before-*` (base 92e631777, drawn from a detached worktree `bati-harness/g8l-35-base`) and `after-*`: levels 9 to 12,
day and night, states max and player, `png --view app --ui scrims` (`render.sh`). Level 9 is unchanged.

## Checks run

`engine validate` ok. `engine agree` ok (level 12: 417 entities, was 421; max delta 0.033 px). `npm run content` twice
through heavy.sh. `tsc` clean, biome clean on the changed code. Not run: jest (no suite), `roads`, `cover` as a command,
`deadcode`, `diff`, `check map`, `profile`.

## Spend

0 $: the square was a removable dressing layer and the plaza is the campfire's yard plus the painting's own paving.

## Left for the securing pass

The four tests of the first brief, none written:
1. visible share at 10, 11, 12 in the opening frame at least 90 % with only its braziers in front (fails today in the
   max state because of the figures, passes on the static cover);
2. tap target 48 dp or more and owned by it alone (95 to 106 dp across; the villagers in front take about 15 % of its
   painted cells' taps at 10 and 12, the bridge about 6 %);
3. no `piece_monument` and no old square anywhere;
4. a player-state village at 12 shows the bronze hero.

Moved and not updated:
- `engine-content-fresh` "layout zoom block" (`landmarks` gone), its static order count.
- `engine-content-art-ground` `PROPS` (three `piece_monument*` gone).
- `engine-camera` `newestOf` at 10 to 12 (reads landmarks, now none; the newest is the crowned campfire); opening box
  heights at 10 to 12 (the sword at the back no longer sets the top).
- `engine-agree*` level 12 counts (421 to 417 entities: three monument decors and two yard props out, crown body in);
  `engine-scene-order` / `engine-scene-properties` decor counts at 10 to 12.
- `engine-ritual`, `village-engine-ritual`: any pin of the main piece at 10 to 12; no test yet for building over decor.
- any test reading the campfire's effects or lights in a level 10 to 12 scene.
- baselines `docs/architecture/engine/baselines/engine/level-12-*`, `look.json` map:12 and crop rows, `profile.json`
  level 12.
- `engine-cover`: by my measure still under its ceiling (hall 18.4 % at 11), not run.
- `engine-provenance` (ledger rebuilt with `mergeProvenance`, should match), generated-content freshness.
