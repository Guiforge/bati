# Trophies versus decor (G8 look): status 2026-11-24

Sources: `engine scene --json` (all buildings at rank = level), `masks.json`, `../framing/facts.json` `app.frame`. Crops: `l12-*-annotated.png` (yellow: tap box under 48 dp; red: house-shaped decor, title scrim).

## 1. Inventory

Tappable = `pickable` (`src/engine/pick/pick.ts` 207-214): `building`, `wall` (owned by castle_wall) and `statue` (`src/engine/scene/kinds.ts` 45-72).

| | L1 | L6 | L12 |
|---|---|---|---|
| Trophies (bubble) | 5 | 17 | 21 |
| Wall stretches (go to castle_wall) / totem (crest sheet) | 0 / 1 | 18 / 1 | 18 / 1 |
| Visible decor props | 5 | 24 | 30 |
| District pieces, no art | 6 | 25 | 50 |
| Skirt pieces / forest pieces | 9 / 96 | 25 / 74 | 33 / 65 |

Decor that looks like a building:
- **Two red-roofed farm houses, a coop by a well, a sheep pen**, painted into the world terrain tiles from L4 (`.t4-6`). The only chimneys and red roofs on screen.
- **`district.house/shop/workshop/wall`** (`square.ts` 351-392). Their visuals (`training`, `crafts`, `calm`) have no art entry, so `paintingOf` returns nothing (`kinds/art.ts` 47-48) and `EntityView` mounts an empty `View` (113, 122). Invisible today, about 50 hosts at L12 (inferred); with house art, 50 dead houses inside the walls.
- `poulailler_2`, `etal_1` (stall), `ratelier_1/2` (racks), `charrette_1`, and `epouvantail_2` (L6+), a scarecrow twin of the L1 training_dummy trophy.

## 2. Where the confusion is

- **The farm houses outshine the trophies** (L12 day): luminance 0.41 and 0.44, saturation 0.30 and 0.33, against a trophy mean of 0.405 and 0.275., alone on the meadow under the title scrim.
- **Trophies are darker than their ground:** meadow 0.50 against trophies 0.405 by day, and 0.18 against 0.19 by night, so no separation.
- **A pile in the core:** at L12, 22 pairs of tap masks overlap. The heroes' hall, the bible's hero building (§7), is half covered.
- **Trophies that read as decor:** the L1 training dummy is a 30 x 47 dp scarecrow among bushes. The well and the fountain are low and grey. The castle gate vanishes behind the high road.
- **Night:** window lights on only 2 buildings (`NIGHT_LIT_BUILDINGS = 2`, `src/engine/lighting/entities.ts` 10, 50-51), and pools only at fires (7 at L12), so 14 of the 21 trophies are dark. The brightest saturated pixels at L6 and L12 are two orange orbs on bare grass east of the druid grove (circled). Source not traced.
- **Frame:** no trophy is under a scrim today (the lowest ends at screen y 534, the title scrim starts at 591). The G8L-09 camera (0.62 at L12) crops the arena and the wizard tower (framing report §5.3).
- **Targets:** better in the core (cobbled door aprons, wall banners, darker forest), worse at the edges: a new lit farmhouse with crates atop L12, both bottom farm houses lit like trophies at night, L1 plots, woodpile and cart as large and contrasted as the shed and tent, a moat and two untappable spires. Net worse unless rules 1, 6 and 7 enter the brief.

## 3. Tap, from the code

- **Buildings hit by their opaque mask only.** `masksPass` (173-184) runs in pass one. `rectsPass` skips masked entities (195), so `near()`'s 48 dp growth (35-41) never reaches a building.
- **Opaque box at the opening zoom** (0.796 / 0.496 / 0.481), entries under 48 dp:
  - **L1:** training_dummy **30** x 47, campfire 48 x **31**.
  - **L6:** wizard_tower **20**, campfire **33**, archery_range **37 x 42**, watchtower **39**, castle gate **40 x 35**, windmill **45**.
  - **L12:** wizard_tower **30**, campfire **35**, watchtower **38**, observatory **40**, castle gate **38 x 34**.
  - The totem is 19 x 14 dp (L1) and 12 x 9 dp (L12), grown to 48 only in pass two.
- **Overlaps:** the mask in front wins. Own art left tappable at L12:
  - heroes_hall **50 %** (the campfire takes 1377 dp²);
  - castle gate **4 %** (behind high_road; its wall rects still route to it);
  - armory 59 %, campfire 63 %, forge 66 %.
- **Decor never swallows a tap** (not pickable, so taps pass through to the building). **Actors win first**: a villager at a door takes the tap.
- **Feedback:** `haptics.selection()`, then `BuildingBubble` (`components/village/VillageScene.tsx` 701-722). No highlight, bounce or focus on the building (none found in `kinds/Building.tsx`). The door glow is off (106-107).
- **Before a tap:** only ready buildings get a hammer (22 dp min) and a glow on 4 at most (`src/engine/scene/overlay.ts` 8-10). Nothing marks a resting building as tappable.

## 4. Rules

All cost 0 host nodes (raster or skirt) unless noted. Check on `png --view app`.

1. **Value.**
   - Decor sits at least 15 % below the mean luminance of the nearest trophy's mask, at no more than 80 % of its saturation.
   - Each trophy is at least 0.05 L above a 1-cell ground ring around it, day and night.
   - Tasks: G8L-03, G8L-08 (offline regrade of props and forest), G8L-11.
   - Check: new **G8L-13**, a `check map` row "trophy contrast" (each mask against its ring and against decor within 3 cells).
2. **Size.**
   - Every trophy offers a 48 x 48 dp tap at its opening zoom.
   - No building-shaped decor is larger than half the smallest trophy.
   - Task: new **G8L-14**, in `pick.ts` pass two, offer masked buildings their opaque box grown to 48 dp.
   - Check: a jest case per level built from the masks.
3. **Ink.** Trophies keep the 8 px outer contour. Props, raster houses and fields use 4 px or none, and forest none. Amends bible §4 line 49.
   - Tasks: G8L-03, G8L-11, the G8-16 brief.
   - Check: 200 % crop.
4. **Apron.**
   - Each trophy has a cleared apron at least 0.3 cell beyond its contact polygon, lighter than the paint around it.
   - Under the footprint and apron: no field rows, no hedge, no road band except the one entering the door, and no denser ink.
   - Amend bible rule 8 (line 147): props hide at most a third of the contact line, never the door side.
   - Tasks: G8-14 and G8L-02 (cut the paint by skirt polygon), G8L-03.
5. **Door.**
   - 0.5 cell kept clear in front of the door.
   - At most 2 props, each under a quarter of the trophy's height.
   - No stall, tent, shed or crate stack.
   - Tasks: `generate-skirts.ts`, G8L-03 dressing, G8L-04 door taper.
6. **Forbidden shapes.**
   - No roof, chimney, window, spire, tower or tent within 3 cells of a trophy, or inside the opening safe band.
   - The farm houses become roofless (haystacks, orchard) or move below the title band.
   - Districts never get house art.
   - Task: G8L-11, plus an owner line on districts. Dropping the empty district hosts wins back about 50 nodes.
7. **Night light belongs to the trophies.**
   - Every trophy gets a lit door and a pool baked into its skirt.
   - A lantern is lit only within 1 cell of a trophy door. Fields, forest, raster houses and bare ground get no warm light.
   - The top 1 % of luminance falls inside trophy masks or pools.
   - Tasks: G8L-05a, G8L-05b, G8L-06 (drop `NIGHT_LIT_BUILDINGS`).
8. **Frame and sightlines.**
   - At the opening view, every trophy box lies between the top scrim (72 dp) and the title block (775 - 184 dp).
   - Each trophy keeps at least 70 % of its mask free of other trophies. Fails today: hall, gate, armory, campfire, forge.
   - No forest piece in front of a trophy within 2 cells.
   - Tasks: G8L-09 (the zoom table must pass), G8L-10 / G8-08 (layout).

## 5. Reviewer line

**Trophies read as trophies and invite a tap.**
- **4:** a decor house or field is the brightest thing. A trophy is lost in the pile or prop-sized. Most are dark at night.
- **7:** every trophy is found in 3 s and is clearly larger than any prop. One or two hide behind a neighbour, or a decor shape competes at an edge.
- **9:** the eye jumps trophy to trophy, each on a clear apron, lit at night and inked harder than its surroundings. Nothing building-shaped is left over, and they plainly ask to be tapped.

## 6. Cheapest changes, ranked

1. **G8L-14 tap slop:** about 10 lines, 0 nodes. It fixes every target under 48 dp.
2. **Regrade the decor and repaint the farm houses** in G8L-08's offline pass: props at about -15 % L and -25 % saturation, the farm houses roofless. Drop the 50 empty district hosts.
3. **A trophy-only night in G8L-06:** pools in every trophy skirt, none elsewhere, and the orbs traced and removed.

Not done: device taps, render audit, L1 and L6 night values, the orbs.
