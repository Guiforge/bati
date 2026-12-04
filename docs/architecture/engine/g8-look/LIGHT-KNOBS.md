# Light knobs: the golden day

The owner approved the "gold" day (late-afternoon sun, G8L-56; quieter countryside, G8L-60) on one condition: it must
be an effect that can be calibrated, recoloured or removed, never paint. Every grade below runs at bake time
(`npm run content`) over the source paintings and writes only generated output (`content/village/generated/`, the
`.recul` / `.nuit` derived files beside the world tiles); no source painting holds it (checked in wave 14, see BOARD.md).

**Off-switch:** `tools/engine/day-look.ts` holds every bake-time golden knob in `DAY_LOOK`, with two presets, `golden`
(current) and `neutral` (identity). `BATI_DAY_LOOK=neutral npm run content` bakes the day without the golden look;
any other value is refused. To recalibrate, edit `golden` in that file and rebake. Wave 14 proof:
`rounds/wave14/level-06-day-neutral.jpg` beside `rounds/wave14/level-06-day.jpg`.

## In `DAY_LOOK` (bake time)

| Knob | Stage (where it is applied) | What it does | Golden | Neutral |
|---|---|---|---|---|
| `land.tilt` | `day-land.ts` `dayLandPixel`: day ground raster, day yards (`generate-skirts.ts`), world tiles' and forest masses' `.recul` (`decor-recede.ts`) | grass channel gains, khaki to sap green | [0.98, 1.06, 0.72] | [1, 1, 1] |
| `land.contrast`, `land.mid` | same | value contrast round `mid` | 1.12, 92 | 1, 92 |
| `land.cool`, `land.warm` | same | split tone: added to darks / lights | [-2, 0, 3], [18, 11, -10] | 0, 0 |
| `land.sat` | same | saturation, island / countryside (G8L-60: wild 1.3 -> 1.05) | 1.45 / 1.05 | 1 / 1 |
| `land.value` | same | value, island / countryside (G8L-60: wild 1 -> 1.04) | 1.15 / 1.04 | 1 / 1 |
| `land.haze` | same | G8L-60 pale veil on the countryside, `a` at full wildness | [178, 188, 186] at 0.1 | a 0 |
| `land.gamma` | same | value curve on the island (sunlit grass lifted) | 0.72 | 1 |
| `land.yard` | `day-land.ts` `gradeDayYard` | day yards' earth (G8L-63: straw -> beaten earth, was [1.1, 1.02, 0.8]) | [0.93, 0.84, 0.81] | [1, 1, 1] |
| `land.yardSat` | same | G8L-63: the yards' saturation after the land grade (the island's 1.45 is for grass) | 0.95 | 1 |
| `trophy.pop` | `trophy-light.ts` `oneLight` (day) | trophy material value / saturation | 1.12 / 1.25 | 1 / 1 |
| `trophy.dayKnee` | same | painted flames over `from` keep `keep` | 180, 0.45 | 255, 1 |
| `trophy.split` | same | material lights to gold, darks to violet | warm [24, 12, -18], cool [-8, -7, 12] | 0, 0 |
| `trophy.rim` | `trophy-light.ts` `sunRim` (alpha-edge rim; colour `SUN_RIM.token` isoLueur, width 1/45, dir upper left) | lit edges / shaded edges (G8L-63: warm 0.6 -> 0.75) | 0.75 / 0.35 | 0 / 0 |
| `scenery.desat`, `scenery.contrast`, `scenery.value` | `decor-recede.ts` `RECEDE` (every decor prop's and hamlet's `.recul` day file) and `trophy-light.ts` `bakeOneLight` (the rampart's lit day pieces, toward their stretch's mean) | G8L-63: the scenery by day under the trophies (was G8L-15's 0.18 / 0.08 on the hamlets only) | 0.32 / 0.15 / 0.88 | same (not the gold: hierarchy) |
| `FLAMES` (`decor-recede.ts`: `fanal_1`) | `recul`, the scenery grade's weight | wave 15: a warm bright pixel (a flame) keeps its day value while the fire bowl's iron takes the scenery grade | on | same |
| `scenery.lantern` | `decor-recede.ts` `ironLantern` (`LANTERNS`: `lanterne_2`) | G8L-63: a lamp's teal metal to dark iron (`iron` of its value), its warm glass dimmed (`glass`) | 0.5 / 0.7 | same |
| `shadow.mul` | `cast-shadows.ts` `shadeRgb` (day; ground raster and skirts, `UNDER.day` where a yard thins) | G8L-63: the day's cast shadow is a violet multiply, ground x `mul` at full cover (was a mix toward isoOmbrePeinte: near black over dark grass) | [0.42, 0.44, 0.6] | same (not the gold) |
| `heart.lift`, `heart.warm` | `cast-shadows.ts` heart grade (`HEART.lift.day`, `HEART.warm.day`) | the heart lifted and warmed; `HEART.slope` (0.6, shared with night) multiplies the lift, so it is inert at lift 0 | 0.18, [1.08, 1.02, 0.86] | 0, [1, 1, 1] |
| `heart.sun` | same (`HEART.sun`, day only) | sunlit island's contrast / saturation | 0.14 / 0.12 | 0 / 0 |

The night never reads these: its grades (`ground-night.ts` `NIGHT_GRADE`, `night-light.ts`) start from the ungraded
day land, and the trophies' night copies skip `pop`, `split`, `dayKnee` and the sun rim.

## Outside `DAY_LOOK`, each in one place

| Knob | Where | What it does | Current | Neutral | Why not in the switch |
|---|---|---|---|---|---|
| day veil | `constants/rawColors.ts` `isoJourVoile` | cream veil over the day map (app) | rgba(242, 226, 180, 0.04) | alpha 0 | app-time token, no bake; one line |
| day wash | `content/village/map/ambiances.json` `day.washOpacity` (colour `isoJourLavis`) | wash over the day map (app) | 0.04 | 0 | same |
| day vignette | `constants/rawColors.ts` `isoJourVignette` | cool slate vignette (G8L-56, was warm olive) | rgba(22, 30, 38, 0.26) | alpha 0 | same |
| shadow length | `src/engine/scene/shadows.ts` `SUN.len` | cast length x height (G8L-56: 0.7 -> 1.25) | 1.25 | 0.7 (bible) | geometry, day and night alike: moves `castBox`, every skirt's pose and size, figure shadows |
| shadow density | `SUN.mix.day` (same file) | shadow mixed into the day ground | 0.85 | 0.72 | read by the app too (`art.ts`, figure shadows night/day ratio) |
| shadow softness, fade | `SUN.soft`, `cast-shadows.ts` `FADE` | blur radii, far-end fade | [1.5, 7], 0.6 | [1.5, 5], 0.35 | geometry, both lights |
| contact seam | `cast-shadows.ts` `CONTACT` | foot polygons blurred and added | r 2, add 0.45 | add 0 | both lights |
| shadow tint | `constants/rawColors.ts` `isoOmbrePeinte` | the shadows' colour by night (G8L-63: the day's is `DAY_LOOK.shadow.mul`) | rgba(46, 53, 82, 0.4) | - | the night's shadow, and the app's figure shadows |

## Night knobs moved or added by G8L-63 (beside the night constants)

| Knob | Where | What it does | Was | Now |
|---|---|---|---|---|
| `FIRELIGHT.falloff` | `night-light.ts` `lightAt` | one emitter's light: `core` x exp(-q `coreK`) + `tail` / (1 + q)^`tailPow`, faded to 0 from q `fade[0]` to `fade[1]` (no cut at 3 radii) | 0.86 exp(-1.6 q) + 0.14 / (1 + q)^2, cut at q 9 | core 0.82, coreK 1.4, tail 0.18, tailPow 1.6, fade [4, 9] |
| `FIRELIGHT.detailCap` | `night-light.ts` `firePixel` | the lit ground's detail soft-clipped (tanh) at this many levels: a path's edge no longer blazes against black grass | none | 24 |
| `FIRELIGHT.albedo`, `blurDp`, `under` | same | the day ground's broad value's weight, its blur, the night ground kept under full light | 0.3, 4, 0.35 | 0.2, 12, 0.28 |
| `FIRELIGHT.sat`, `amber` | `night-light.ts` | the light's colour power and its pull to isoLueur: amber, less saturated | 1.8, 0.6 | 1.65, 0.6 |
| `CAST_LIGHT.soft` | `night-light.ts` `inFront` | a trophy's occlusion edge, half width in cells | 0.2 | 0.45 |
| `LAMP.p` | `night-light.ts` | a street lamp's pool | 1.3 | 1.7 |
| `WATER_NIGHT` | `trophy-light.ts` `waterNight` (`fountain`) | the fountain's water by night: moon sheen x the day's value, glints on its bright strokes, part warm | - | sheen 0.7, glint 1 from 140, warm 0.3 |
| `SPILLS`, `FIRE_SPILL.strength` (0.8 -> 0.5) | `trophy-light.ts` `fireSpill` | the campfire's stages lit from below by night: its painted pad no longer a dark cut-out in its own pool | empty | `campfire/rough..mythic` |
| `MOON_CLOTH` | `decor-recede.ts` `moonCloth` (`.lune` night files: `fanion_or_1`, `etendard_or_1`) | the gold pennants' night cloth moonlit | - | mix 0.65, value 0.85, tilt [0.8, 0.92, 1.25] |

## Yards' edge (not light, both lights)

`generate-skirts.ts` `YARD_LAY.paint` [0.12, 0.6] (G8L-63): the painted yard's alpha through a smoothstep, so its edge is
a short painted fade on its own irregular outline, not a long feathered haze (brown over grass read as grey airbrush).
Neutral has no say on it: it is the yard's shape, not its light.

## Not light

The golden fields from level 7 are land paint (ripe wheat in `content/village/paint/ground/land-l07..12.webp` and the
`.t7-12` world tiles, G8L-55), not a grade: the neutral preset leaves them golden.

## Knobs moved or added by G8L-69 (firelight on grass, the rampart's foot)

| Knob | Where | What it does | Was | Now |
|---|---|---|---|---|
| `FIRELIGHT.albedo`, `mid`, `fineDp`, `blurDp` | `night-light.ts` `firePixel` | the lit ground's value: `floor` + `albedo` of the day ground's broad value (blur `blurDp`) + `mid` of its shapes between `fineDp` and `blurDp` + the capped grain under `fineDp`; a path and the grass beside it lit nearly alike | 0.2 over 12 dp, the detail the value less that blur | 0.06 over 24 dp, mid 0.08, fine 3 dp |
| `FIRELIGHT.detail`, `detailCap` | same | the fine grain's gain and soft clip | 1.4, 24 | 1.3, 20 |
| `FIRELIGHT.hue` | same | the day ground's own colour kept under the light: grass warm olive, earth ochre, told apart by hue | 0.1 | 0.2 |
| `FIRELIGHT.flatten` | same | the night ground's own mid-scale shapes (a moonlit path paler than the grass) flattened by `share` where the light reaches 1 / `k` of full | - | share 0.85, k 2.5 |
| `FIRELIGHT.k` | same | the summed light's strength curve: the heart's many pools no longer one flat plateau (`bright` kept at 2.6, 2.1 lost the glow) | 1.1 | 0.95 |
| `LAMP.p` | `night-light.ts` | a street lamp's pool, now that it no longer rides on a blazing path | 1.7 | 2.2 |
| `FIRELIGHT.edgeDp` | `night-light.ts` `edgeMask` (ground raster only) | the light fades to 0 over about 2 x this before the land's outline, where the unlit countryside tiles show (level 1's stepped edge under the campfire) | - | 16 |
| reach of an emitter | `night-light.ts` `layFirelight` | a tile takes every light within 3 radii x (1 + wobble) (was 3 radii, the last of a pool lost at a tile's edge) | 3 r | 3.48 r |
| `EDGE_FEATHER` | `generate-ground-raster.ts` `featherEdge` (both lights) | the land's outline over the countryside faded over about 2 x `dp` inside it (alpha only) | crisp, cell-stepped | 7 dp |
| `LAND_SHARE` | `cast-shadows.ts` `islandShareWide` (the day land grade only) | the island share, tent-weighted over `reach` steps of `step` dp, read bilinearly: the lawn's grade fades into the countryside's with no line or lobe | 5 x 5 box at 15 dp, 8 dp blocks | reach 4, step 16 |
| `DAY_LOOK.land.sat.island` | `day-look.ts` | the island grass's saturation | 1.45 | 1.27 (neutral 1) |
| `DAY_LOOK.scenery.wall` | `day-look.ts`, applied in `trophy-light.ts` `wallFoot` | a rampart piece's value by day on top of `scenery.value` (0.88 x 0.84 = 0.74) | - | 0.84 (shared by neutral: hierarchy, not gold) |
| `WALL_FOOT` | `trophy-light.ts` `wallFoot` (both lights) | each column's lowest `band` of a rampart piece darkened to `mul` at its foot | - | band 0.09, mul 0.5 |
| `WALL_SEAM` | `cast-shadows.ts` `seamOf` (casters of kind wall) | a rampart piece's foot as a contact seam on the ground, into `CONTACT` | - | up 2 dp, core 0.95 |
| outside shadows | `cast-shadows.ts` `shadeGround` | where the ground raster thins past the land's outline, the walls' shadows show as themselves (as a skirt's do) | stopped at the outline | `wallCasters` |
| `YARD_PAVED` | `generate-skirts.ts` `yardRaster` | stages drawn only over a paved heart lay no yard: the land shows | - | campfire mythic |
| `VEIL_NIGHT` | `trophy-light.ts` `veilNight` | the monument's red veil (11) by night: red cloth above `below` of the height x `value`, `mix` toward the moon | - | value 0.6, mix 0.45, below 0.6 |

Lanterns (not light): six `lanterne_2` of the outer streets parked in `src/engine/scene/parked.ts` (18 -> 12 drawn at 11 and 12,
the ones by the square, the main streets and the gates kept); their rows stay in `decor.json`, so un-parking one is
one line.

## Knobs moved or added by G8L-83 (night light on the ground)

| Knob | Where | What it does | Was | Now |
|---|---|---|---|---|
| `FIRELIGHT.pool.focus` | `night-light.ts` `emitterLight` | one emitter's light divided by 1 + `focus` x its distance's share of the radius: the flame is the hottest point, the square's edge about a third of it | - (flat top) | 1 |
| `FIRELIGHT.others` | `night-light.ts` `lightAt` | every source but the strongest joins at this share of its strength: a second source is a bump, not a floor | 1 | 0.5 |
| `FIRELIGHT.bright`, `sat`, `hue` | `night-light.ts` `firePixel` | the added light's strength, its colour power, the day ground's colour kept under it (grass green, earth ochre) | 2.6, 1.65, 0.2 | 3.4, 1.4, 0.6 |
| `FIRELIGHT.surface.grass` | `night-light.ts` `surfaceOf` | grass's answer to the light (earth 1): the street and the grass beside it lit alike, told apart by colour | 0.55 | 0.85 |
| `FIRELIGHT.beyond` | `night-light.ts` `layFirelight`, `generate-ground-raster.ts` `underOf` | past the land's outline the light lights a copy of the countryside tiles (their night file over the day source it was graded from) by the land's own function, laid where the light reaches `fade` | glaze: a flat colour at the light's strength, as grass | the lit copy, fade 0.03 |
| `lamps` | `content/village/map/ground-paint.json`, schema `groundPaint.ts`, read by `emittersOf(entities, level)` | a lamp painted into the ground or the countryside, no sprite: a street lamp's pool (`LAMP`) at `at` (map dp) from `from` to `until` | - | the market's three, 8 to 12 |
| `NIGHT_GRADE.water` | `ground-night.ts` `moonPixel` (ground raster's stream) | the brook by night: value, sheen, glints from `glint.from` | 0.85, [22, 34, 52], from 60 add [40, 55, 80] | 0.72, [18, 28, 43], from 70 add [34, 46, 66] |
| `ONE_LIGHT.nightLift` | `trophy-light.ts` `tonePixel` | by night a painting's material (not its painted lights) x this after the family's gain | 1 | 1.1 |
| `NIGHT_GRADE.shoulder.wild` | `ground-night.ts` `moonPixel` | the shoulder's start in the countryside (lerped by wildness): the market's pale earth and awnings no longer one value, the stalls read as shapes | 60 | 72 |
| plate cache | `plate-light.ts` `lightPlates` | each plate kept under its unplated lit files' bytes, pose, footprint and lights (by value) | not cached (145 s a bake) | cached |

## Baking fast: the bake cache (G8L-73)

`npm run content` keeps each stage's encoded output in a cache (`tools/engine/bake-cache.ts`, under
`$ENGINE_CACHE/bake`, else `node_modules/.cache/bake`) and reuses it while the stage's key holds. A key hashes two
things: every byte of the bake's own code (`tools/engine`, `tools/render`, `src/engine`, `constants` and any other repo
module the process loaded, plus `BATI_DAY_LOOK`), so any knob on this page or any code change rebakes everything; and
the stage's content inputs (the scenes it reads, the map without its decor, the bytes of every painting, yard and tile
it decodes), so a content change rebakes only what it reaches: a decor prop added from level 6 leaves levels 1 to 5 and
every skirt it does not touch as they were. Each stage prints one `bake: <stage> <s> s` line on stderr.

- `BATI_BAKE_FULL=1`: ignore every kept output and recompute everything (the cache is still refilled). The assembly
  step bakes this way.
- `BATI_BAKE_JOBS=n` (default 6): the ground raster's missing levels bake in `n` children, and every codec call (the
  relight, the receded and night-graded decor, the skirts) splits its images across `n` children. A ground child peaks
  near 390 MB; the whole bake's process tree peaked at 2.1 GB at 6 (2026-11-27). `1` is the old serial bake.

**Rule: an incremental bake equals a full bake, byte for byte.** A key that misses an input breaks it silently, so a
stage that starts reading something new puts it in its key (`bakeKey(stage, ...parts)`). The proof to rerun after
touching a key: a `BATI_BAKE_FULL=1` bake and an incremental bake of the same edited tree give the same sha256 for every
file under `content/village/generated`, `assets/images/village/iso` and `scripts/provenance.json`.
`__tests__/engine-bake-cache.test.ts` holds the code half: the key moves with one byte of a bake source and with
`BATI_DAY_LOOK`.
