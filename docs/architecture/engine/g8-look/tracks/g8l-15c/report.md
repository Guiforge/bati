# G8L-15c, trophy yards: report (2026-11-25)

Branch `g8l/15c-trophy-yards`, from `c41b8efe0` (G8L-15b landed).

**Spent: 0.56 $** of Klein (`flux-3-image-klein`), probe `g8l_15c`, all through `iso_loop.reserve` / `settle`:
attempt 1 (forge, campfire, 6 images, 0.048 $) and attempt 2 (21 yards x 3 candidates, 63 images, 0.51 $). No FLUX 3,
no OpenAI, no chained edit. One guard stop: a Klein billing stop on `castle_wall a2` (billed 0.008 $ against 0.009 $
expected: the input, 1104 x 544 px, sat just over the 768 x 768 tier line and was billed below it). The coordinator
acked it; `paint.py` now keeps every input under 97 % of the first tier, so the expected price is the billed one.

## 1. Day: a painted yard per trophy, in context

- `inputs.ts.txt` (kept as .txt so knip and tsc skip it; rename to run): for each skirt at level 12, the **day ground raster** of its pose box at 4 px per dp (the real painted
  ground, no yard, no building) and the yard mask: the footprint plus an irregular margin (0.24 cell on average,
  pushed in and out by up to 0.32 cell of a two-octave value noise, the back sides pulled under the building),
  feathered over 0.14 cell.
- `hint.py`: image 1 = that ground with the yard area tinted a flat muted brown, the only place the painter changes.
- `paint.py`: Klein, 3 candidates per building, one image, the yard named by its visible parts (forge: dark trodden
  earth, soot, cinders, one squat stone block; archery range: thin trodden straw; hall: worn flagstones with grass in
  the joints; well: wet dark cobbles, puddles, moss; arena: raked pale sand; grove: moss and half-sunk stones; and so
  on, the table is in the script), its size given as a fraction of the image width, "muted, low contrast, close to the
  grass", "keep everything outside the patch exactly". Every call starts from the engine's own ground: no chain.
- `cut.py`: I picked one candidate per building by eye (the quietest that still says its trade; picks below), cut it
  under the feathered mask only, so the ground around stays the engine's and the edge melts, and wrote
  `content/village/paint/yards/<id>.webp` (straight alpha), `yards.json` (the dp box) and `provenance.json`.
- The bake (`tools/engine/generate-skirts.ts`): the day skirt is the yard resampled into the skirt pose, at
  `YARD_LAY.opacity` 0.82 (quieter than its building, at level 1 too) and faded toward the footprint's back corner
  (where a small rank 1 sprite would show a straight back edge). The generated flagstone plinth and its kerb are gone.

Picks (attempt 2): archery_range c1, armory c2, barn c0, campfire c1, castle_wall c0, champion_arena c1, dragon_lair c0,
druid_grove c1, farm c1, forge c2, fountain c0, heroes_hall c1, high_road c1, observatory c1, quarry c1, tent c1,
training_dummy c0, watchtower c0, well c1, windmill c2, wizard_tower c1.

## 2. Night: light that is cast, one warm family

- The night skirt is the painted yard through `gradeNightGround` (the night ground's own grade, island side), so the
  yard and the ground around it agree by night.
- On it, `castLight`: two or three warm spills (three from four cells up) on the ground in front of the building's two
  front faces, where its doors, windows and fires face the viewer; each spill sits at a seeded place along its face,
  0.27 to 0.45 cell wide along it, falling off exponentially over 0.55 cell outward, broken by a 0.18 cell grain.
  Nothing behind or under the footprint: no ring, no outline, no crescent.
- One warm family, `POOL_LIGHT`: fire (forge, armory, campfire, dragon lair) `isoFlamme` at 0.8 to 0.95; hall and
  tent `isoLueur`; stone and water (arena, wall, quarry, watchtower, high road, fountain, well) the pale gold
  `isoFlammeCoeur` at 0.35 to 0.5; the magic three (grove, observatory, wizard tower) `isoLueur` at 0.35 to 0.4. No
  cyan, blue or green light on the ground (a test holds every tint to red > green > blue). The magic buildings keep
  their own window colours on their sprites, untouched.
- Not done: cutting the spill by the building's cast shadow. The spills start at the face and only fall outward,
  which is where the shadow would not be at night anyway.

## 3. The sheds on the island

The four `piece_a1b` huts the island reaches at level 11 and 12 (`decor.json` props) are now existing non-building
decor, same cells, same feet: `@-7,-3` a woodpile (`tas_de_bois_1`), `@-7,-2` a cart (`charrette_1`), `@-6,7` barrels
(`tonneaux_3`), `@16,19` crates (`caisses_1`). The camp props (`tas_de_bois_2`, `tonneaux_1`, `caisses_2`) were not
usable: the content generator holds camp props to level 1 cells. The three huts that stay off the island
(`@-6,12`, `@-6,13`, `@-7,15`) are unchanged. No `layout.json` or `roads.json` change.

## Strengths tried

- Night spill: boost 1.5 (read as too faint against the old rings), 1.9 kept; reach 0.42 -> 0.55, spread 0.3 -> 0.36.
- Yard mask: a sine-wobbled margin (read as the same diamond), then the noise margin with the back pulled in (kept).
- Yard opacity 1 (level 1 hall flagstones as strong as the shed) -> 0.82 with the back fade.

## Memory and nodes

Skirts stay at 2 px per dp in the same boxes: 5.79 MB decoded at level 12, ground `decodedMb` 46.49 day and night
(`profile --level 12`), unchanged. The yard sources (21 webp, 0.5 MB on disk) are read at bake time only, never
shipped as hosts. No entity or view added: nodes unchanged by construction (profile objects views 124 day, 127 night).

`profile.json` must be re-based **downward** by the integrator: level 12 `objects.decodedMb` 95.81 -> 95.36, the four
huts on the island are now smaller props. `engine-cli-profile` asserts the counters exactly, so it is red until then.

## Files

`tools/engine/generate-skirts.ts`, `content/village/paint/yards/` (21 webp, `yards.json`, `provenance.json`),
`content/village/map/decor.json`, regenerated skirts, map data, order, indexes, `scripts/provenance.json`; the scripts
`inputs.ts`, `hint.py`, `paint.py`, `cut.py`, `render.sh` here. Tests: `engine-skirt-raster` (every trophy has a yard,
day is the yard, night is the graded yard with a warm light only in front of the footprint, every light is warm).

## Baselines expected to move

Every skirt image, so every `level-*-day` and `level-*-night` baseline and the `look.json` `map:*` rows; levels 11 and
12 where the huts became props (order and map data move with the decor ids); the png fixtures that hash skirts.

## Not verified

No device. The full suite. A fresh judge. Rank-specific yards (one skirt per building across ranks).
