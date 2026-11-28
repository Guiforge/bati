# Target picture track (G8 look): status 2026-11-24

What an 8.5 of this village, on this layout and this camera, could look like. Five paint-overs of the true first view, picked one per level and light, then sorted into what the engine and the art would have to become.

**Spent: 1.03 $** (ledger probe `g8_target` = 1.029 $, 13 batches of 3 images: Klein 0.011 $ an image, FLUX 3 Image 0.048 $ an image, both billed as expected). The guard never stopped a batch. V1 is at 128.97 $ by balance, with acknowledgements up to 120 $, so the next alert stop comes at 130 $, about 1 $ of headroom.

## Deliverables

- `target-01-day.png`, `target-06-day.png`, `target-12-day.png`, `target-01-night.png`, `target-12-night.png`: 864 x 1632, the whole 412 x 775 dp map box with no UI.
- `sheet-day.png`, `sheet-night.png`: each level's true first view today on the left (today's camera, `app.start` in `../framing/facts.json`) and the target on the right, at the framing track's proposed camera (zoom 1.05 / 0.66 / 0.62, village raised 57 dp). Both are on a 412 x 915 dp phone, with the scrims at their real values and the drawer and tab bar drawn as flat bars.
- `paints/`: all 39 candidates. `work/look-*.png`: the contact rows I judged from. `work/pair-*.png`: full-size pairs. `work/edges-check.png`: building edges, input against target.
- Scripts: `boxes.py` (camera boxes), `render_inputs.py` (engine renders through `../framing/render.ts`), `paint.py` (the paid calls, through `iso_loop.reserve/settle`), `sheet.py`.

## What existed already

`docs/designs/village/direction/` (04/11) holds a chosen target: direction A, "La Grand-Rue", `img/cible-t1/t6/t12-jour.jpg`, `cible-t12-nuit.jpg`, `cible-planche.jpg`, with 25 rules in `target.md`. It is still the best statement of *intent*: a dark, varied forest; the fire square as the brightest place; night as a palette rather than a veil; a calm filler. But it was painted on the old atelier layout. That layout had different placements, an S-street the engine never got, and quartier houses that do not exist. It is not a target for this layout. I built on its rules and on its lessons: "transform boldly" on FLUX 3, night from the painted day, no chains, sizes as fractions. I did not reuse its pictures. Where this track agrees with it: forest darker than the village, the heart lit, the roads with a hierarchy. Where it differs: it keeps every building of today's engine where it stands.

## Method

1. Inputs: engine renders of the map box at the target camera, 864 px wide (`render_inputs.py` calls the framing track's `render.ts`). Today's views are rendered the same way at today's camera, for the sheets.
2. Day, attempt 1, each level, two routes, 3 candidates each:
   - gentle: Klein, the prompt alone, image 1 = the render;
   - bold: FLUX 3 Image with "Image 1 is a rough layout, transform it boldly; keep only the camera and the buildings."
3. L1 day, attempt 2 (FLUX 3 only). One change: the ground paragraph now says "the brown grid of straight bands in image 1 is only a rough plan: paint over all of it and draw no grid". It also says that the scattered clumps become a continuous dark forest that covers the black corners.
4. Night: image 1 = the picked day target (one hop, as the 04/11 lesson says: a night edited from the engine night stays a blue filter). Klein and FLUX 3, 3 each. This is the only edit made on an edit, never a chain beyond it.

### Prompts that worked (full text in `paint.py`)

- **Day (FLUX 3, bold):**
  - `BOLD`;
  - a description of what is visible, named by its parts ("a dark longhouse with a carved dragon prow and a swirling orange fire on its roof", "a horned stone tower with blue flames"…);
  - `TOWN`: cobbled main street gate, then square, then bridge; lanes to each door; earth tracks outside the wall; a raised terrace edged by a stone bank and hedges; props at every foot; fields, hedgerows, orchard and dark forest filling the top;
  - `STYLE`: Belgian ink comic, near-black shadows, one warm accent family, "the whole picture is land, painted edge to edge";
  - `KEEP`: every building where it stands, add none, remove none.
- **L1:** `L01B`, the version that says the grid is only a plan (see above).
- **Night (Klein won):** `NIGHT` (a palette change, warm amber lamp light with no flames, irregular pools that are never white, the forest darkest) plus `N01` (the campfire as the heart, one eighth of the image wide) or `N12` (a lantern chain, cold cyan for the horned tower and the waterfall).

### Gentle versus bold

- **Klein by day** kept the plan *too well*: the scalloped island, the road grid and the sparse tree clumps all survived, only with texture. It answers "what if the same layers were painted", not "what is the 8.5".
- **FLUX 3 by day** did what was asked. The village is on a terrace with a hedge ring, the streets are cobbled, banners hang on the wall, the top is fields and forest, and the buildings stay where they are. It still kept today's mustard hill and its path at the top, painted as fields. That is land, so it passes the no-sky rule.
- One FLUX candidate (L12 c1) painted a strip of sky in the top-left corner and was rejected. L12 c1 and c2 added a moat.
- **Night:** Klein was better. It gives darker darks, the forest below the village in value, and warm light on the walls. FLUX 3 nights were greyer and flatter.

## The picks, honestly

| Target | Source | Would I screenshot it? | Still Bati? | Buildings moved or redrawn? |
| --- | --- | --- | --- | --- |
| 01 day | `l01-day-b_flux3_a2_c1` | Yes, mildly. A quiet, readable start: one path from the bridge to the fire, stumps, a woodpile and cart, a staked empty plot (the promise), smoke. The forest is still clumps of the shipped tree sprite rather than a mass, and a black map corner shows at the bottom left under the title scrim. | Yes | All five in place. The shed and tent are repainted with a little drift (a few px), not moved. |
| 06 day | `l06-day_flux3_a1_c0` | Yes. The village on a hedged terrace, cobbles, the farm below, a forest edge on top. It reads as a place. | Yes, closest to the house style of the five | In place (edge overlay: outlines coincide within 2 to 4 px). Every sprite is repainted, so fine detail differs. |
| 12 day | `l12-day_flux3_a1_c0` | Yes, the strongest. A walled town with banners on a hedged terrace, the farm leading in, dense and lived in. | Yes | In place, but with more repaint drift than at L6 (doubled edges on the longhouse and the tower). The arena at the left edge is cropped by the camera, as today. |
| 01 night | `l01-night_klein_a1_c1` | Yes. The fire is the heart and lights the three figures; the tent and shed are lamp-lit; the forest is the darkest thing. The stream stays too bright a blue. | Yes | In place (a light edit of the day target). |
| 12 night | `l12-night_klein_a1_c1` | Yes. Lit windows everywhere, warm wall lanterns, the forge glowing, cyan waterfall, black forest. The pool on the south wall is a little spotlight-like. | Yes | In place. Some lit windows are invented where the sprite has none. |

Growth reads across the three days: the same stream, bridge and fields; the clearing becomes a hedged terrace, then a walled town. L1 is the weakest of the five. It is pretty but not yet a "wow": the forest has no mass, and smallness reads as calm more than as a promise. A third attempt that asks only for the forest mass is what I would spend next.

What I would expect a reviewer to land on (my guess, not a score): days at 6.5 to 7.5, nights at 6.5 to 7. These are better than every current capture. They are not 9 on a still frame, because magic and life (smoke moving, people walking, the level-up moment) cannot show in a still.

## What differs from today's render, and who must make it

Categories:
- **(a)** art to paint that the engine can already draw: a ground painting, sprites, props;
- **(b)** something the engine cannot draw yet;
- **(c)** layout data to change;
- **(d)** only an image model does it.

Ranked by how much of the wow each carries, in my judgement.

| # | Difference (all three days unless noted) | Cat. | Notes |
| --- | --- | --- | --- |
| 1 | **The whole top of the frame is land with content**: fields with hedgerows and a dense dark forest edge instead of brown noise and the diamond edge | (a) + (c) | Repaint the 12 world terrain tiles (the noise outside the hexagon) as fields and forest; the framing track's camera does the rest. Placing shipped forest pieces outside the island is (c), `decor.ts` bounds. |
| 2 | **The village sits on a stage**: a terrace darker and greener than the meadow, ringed by hedges, shrubs and a low stone bank, its edge overlapping the meadow, no scalloped blob | (a) + (b) | The ground painting under the island is (a). The ring is either a painted ground band (a) or an **edge strip**: a sprite chain along the island outline, sorted in depth so it overlaps the buildings' feet. The engine has no edge-strip layer: (b). |
| 3 | **Roads with hierarchy and a painted material**: a wide cobbled main street from the gate to the square, lanes to doors, footpaths fading out; earth tracks with ruts outside; L1 has one curved path, not a grid | (b) + (c) | The road network data must change: fewer edges, curves, each one ending at a door, bridge or gate (c). Width classes, a cobble material and tapered ends need a **road renderer with classes and painted textures** in place of `ROAD_LOOKS` flat bands (b). |
| 4 | **Night as a palette with light that comes from things**: dark forest below the village in value, lit windows on every building, warm pools at doors, lanterns on the wall, cyan cold lights | (a) + (b) | Night sprites relit with windows (a, Klein as in the night track). A **light layer** with additive pools shaped by the ground, and a night grade per layer instead of the veil (b). |
| 5 | **Forest as a dark continuous mass** that closes the corners (L1 most) | (a) + (c) | Forest mass sprites or a painted forest band (a), placed densely to the frame edge (c). The engine already draws forest pieces; it lacks the mass art and the placement rule. |
| 6 | **Props at every foot**: crates, barrels, woodpiles, carts, fences, market stalls, banners on the wall; L1's woodpile, cart, stumps and staked plot | (a) + (c) | Prop sprites and placements per building and per level. Banners on the wall could be a stage-12 sprite variant (a); that also gives L11 and L12 a signature. |
| 7 | **The campfire as the L1 focal point**: smoke column, a warm ground glow by day, the only light by night | (a) + (b) | Smoke: not checked whether the engine already emits it at the campfire; it must rise high, a third of the frame. The ground glow by day is the light layer of #4 (b). |
| 8 | **Value order**: the clearing and the square brightest, roads lighter than grass, forest darkest, near-black under trees and eaves | (a) | Mostly falls out of #1 to #5 if the ground and forest art are painted dark enough; § 13 rows 3 and 4. |
| 9 | **The stream with banks**: stones, reeds, grassy banks; at L12 an optional moat round the wall (two candidates invented it) | (a) + (b) | Banks are a painted ground detail along the water (a). A moat is new water (b, and (c) if kept). Not picked, noted as an idea for L11 or L12. |
| 10 | **Hand-painted unity**: every surface in one ink hand, light and shadow continuous across buildings and ground, sprites and ground sharing one light | (d) | This is the part a sprite engine cannot hold: the model repaints buildings and ground in one pass, so seams, contact shadows and lighting agree. The engine can approach it with contact shadows, ground-tinted feet and a shared grade, but not reach it. Expect the built version to read one notch below these pictures. |
| 11 | Invented detail: extra windows lit at night, subtly redrawn facades, people in new poses | (d) | Do not chase it. Buildings stay the shipped sprites; the art jobs are #4 and #6. |

What the engine would need that it has not today, in order:
1. painted terrain tiles for the top of the frame;
2. a road renderer with width classes, textures and tapered ends;
3. an edge-strip layer along the island;
4. a night light layer with ground-shaped pools and a per-layer grade in place of the veil.

Layout data:
1. a pruned, curved road network;
2. forest placement beyond the island;
3. props and banners per level.

## Not done or not checked

- No L6 night. No other levels.
- No third L1 attempt (a forest mass ask).
- No score from a fresh reviewer: the picks are my judgement, and the next step is a fresh-eyes review of the two sheets.
- The camera is the framing track's proposal, not today's camera. A target at today's camera would show more empty top that the art would have to fill.

## Round 2 (after verdict-mara.md and verdict-theo.md)

**Spent in round 2: 0.82 $**: 0.675 $ in the new ledger probe `g8_target_r2`, plus the first L1 batch (0.144 $), which settled under `g8_target` before I split the probe. Track total: 1.85 $ (`g8_target` 1.173 + `g8_target_r2` 0.675). The guard did not stop me. V1 reads 129.90 $ by balance, so the next batch to settle will cross 130 $ and trip the alert.

### What was done

- **Inputs:** the same engine renders of the target camera, so no round 1 image was edited (no chain). Nights are one hop from their own round 2 day, as in round 1.
- **Day prompts:** the round 1 prompts plus five paragraphs in `paint.py`.
  - `LIGHT2`: golden late-afternoon light from the left, with cast shadows to the right at two thirds of the height, and the village warmer than the land.
  - `INK2`: bold outer contour, hatching only on shadow faces, calm grass.
  - `TOP2` / `TOP2B`: a structured top third.
  - `LIFE2`: smoke, villagers at work, a dog, crows, ducks, foam.
  - Growth per level: `GROW6` (half cleared, first fields), `GROW12` (main street paved out to the farms, orchards, mill pond, forest far back).
  - L1 has its own brief, `L01R2`: a wide open clearing, light birch groves, never a dark forest (bible §5 and §12). One path from the bridge to the fire and out of the bottom of the frame, three staked empty plots, logs, stumps, a handcart, turned earth, a dog, a crow, ducks.
  - L12 (`L12R2`): the swirl is removed, and the landmark is a dragon-head spire on the longhouse plus a great stone brazier on the square, "where the first campfire burned" (Theo's trace of the first night).
- **Attempts:**
  - L1, one FLUX 3 batch.
  - L6 and L12, two each. Attempt 2 changed one thing: the top-third paragraph now names "the large bare ochre patch and the pale slope at the top of image 1" and says to paint over them. In attempt 1 the model had kept them as an empty field at both levels.
- **Nights:** Klein, 3 candidates each, for L1, L6 (new) and L12. The night prompt adds pools on the ground of the square and streets, light on the farm road, and faint smoke.

### Picks

| Target | Source | Screenshot? | What changed | Still wrong |
| --- | --- | --- | --- | --- |
| `target-01-day-r2.png` | `l01-day-r2_flux3_a1_c0` | Yes, now. It is the most changed of the five. | An open golden clearing that fills the width, birch groves, a turned field at the top, one path leading off the bottom, three staked plots, a cart, logs. It reads as "here we will build". | The black map corner shows at the bottom left and right, under the title scrim. Light is warmer but not yet strongly raking. |
| `target-06-day-r2.png` | `l06-day-r2_flux3_a1_c2` | Yes, mildly better than round 1 | Warmer, real cast shadows to the right, first crop strips at the top left, forest pushed to the top corners. | The bare ochre patch at the top centre stays: attempt 2 removed it at L6 but painted farmland as rich as L12's, which inverted growth, so I kept attempt 1. Light is still more olive than golden. |
| `target-12-day-r2.png` | `l12-day-r2b_flux3_a2_c2` | Yes | Swirl gone. A brazier with a fire on the square and a spire on the longhouse as the landmark. The stream now rings the walls (a moat with a timber bridge, ducks and a jetty). Cobbled streets, banners on the wall, crop strips, a farm and a road leaving the top. | The model **added two dark spires** beside the longhouse; the brief asked for one. Patches of flat, smeared green inside the walls look unfinished. The arena is still cut at the left (it is the camera, as in today's view). Runner-up `a2_c1` keeps the buildings more faithfully but has no landmark and keeps the ochre patch. |
| `target-01-night-r2.png` | `l01-night-r2_klein_a1_c0` | Yes | The fire as the heart on the new clearing, the lit tent and shed, a lantern on the scarecrow shed, dark plots. | Black corners at the bottom, and the stream is still too bright. |
| `target-06-night-r2.png` (new) | `l06-night-r2_klein_a1_c1` | Yes | Windows lit on every building, warm square and forge, lit farmhouses, dark forest. | Pools still sit more on walls than on the ground. |
| `target-12-night-r2.png` | `l12-night-r2_klein_a1_c1` | Yes, but **below round 1** | The new layout at night: moat, brazier, lit farm at the top. | Less warm than round 1's 8.2. There are fewer wall lanterns, and the cyan moat takes over the lower half. Keep `target-12-night.png` (round 1) as the **palette** reference and r2 as the **layout** reference. |

Growth 1, 6, 12 now reads as three states of one place:
- 1: meadow and a first turned field;
- 6: hedged terrace, first crop strips, forest at the corners;
- 12: moat, paved streets, farmland to the frame, a farm at the top.

The weak link is L6 to L12 at the top of the frame: L6 still has the ochre patch, so the difference there is "patch becomes fields", which is the right story but drawn unevenly.

Sheets: `sheet-day-r2.png` and `sheet-night-r2.png` (today | round 1 | round 2, per level; L6 night has no round 1).

### Life, and what the engine already holds

Checked against bible §6 ("existe" there and in the night track's diagnosis), not in code this round.

| Life in the pictures | Engine today |
| --- | --- |
| Chimney and campfire smoke | Exists (`isoFumee`). The pictures want it taller and on more chimneys. |
| Banners on the wall | Exist as moving banners on sprites; the wall banners are new sprite art (a). |
| Birds in flight, crows on roofs | Exist. |
| Fireflies at night | Exist. |
| Villagers at work (smith, water, carrying) | Partly: villager sprites and `repos_*` rest sheets exist. Work poses are new sprite sheets (a). |
| Dog, ducks, sheep | Sheep are baked into the farm sprite. A dog and ducks would be new small sprites with a wander or float loop (a + small code). |
| Moving water, foam under bridges | Not yet: the stream is a flat band. A scrolling ripple and foam layer is (b). |
| Mill wheel turning | Bible §6 lists it; not seen in these pictures. |

### Ranked difference list, updated

Categories as before: (a) art the engine can draw, (b) engine capability missing, (c) layout data, (d) image model only.

| # | Difference | Cat. | Change since round 1 |
| --- | --- | --- | --- |
| 1 | **The top third is structured land**: crop strips, hedgerows, a farm, a road leaving the frame, forest only in the top corners | (a) + (c) | Now explicit. It needs the world terrain tiles repainted per level band (1-3, 4-8, 9-12), since the top must grow too. |
| 2 | **Golden light from the left, with cast shadows to the right**, the village warmer than the land | (a) + (b) | New, from both reviewers. Sprites are already lit from the left (bible §2). The ground painting must carry warm values. Building cast shadows exist as code shadows. A warm grade on the village versus the land is a **per-zone grade** the engine lacks (b). |
| 3 | **L1 as an open clearing**: meadow, light birch groves, staked plots, turned earth, cart, logs, a path leaving the frame | (a) + (c) | Was "forest mass" in round 1, now reversed, as bible §12 wants. The props are sprites (a); the plots and path are placements (c). The stakes double as the promise of the next level. |
| 4 | **The land grows with the level**: half-cleared land at 6; at 12 paved streets out to the farms, a moat or ring of water, a mill pond, farmland to the frame | (a) + (b) + (c) | New. The ground painting per level band (a); new water shapes (b, water exists only as a flat stream band); road classes (c). |
| 5 | **The village on a hedged terrace, darker and richer than the meadow** | (a) + (b) | Kept from round 1 (edge strip, b). |
| 6 | **Road hierarchy**: cobbled main street, lanes, earth tracks; one path at L1 | (b) + (c) | Kept. |
| 7 | **Night as a palette with window, lantern and ground pools** | (a) + (b) | Kept. Round 1's L12 night is still the best palette. |
| 8 | **A landmark at the centre of L12** (brazier from the first campfire, spire) instead of the swirl | (a) | New. The swirl is in the shipped mythic sprite of the longhouse (not an effect: `rg` finds no swirl effect in content or engine). Removing it is a sprite repaint. The brazier is a new prop or building stage. |
| 9 | **Life**: taller smoke, villagers at work, dog, ducks, foam | (a) + (b) | See the table above. |
| 10 | Props at every foot, banners on the wall | (a) + (c) | Kept. |
| 11 | Tonal unity between ground and sprites | (d) | Unchanged. Mara expects a rebuild 0.4 to 0.8 under the paint-over. |
| 12 | Invented buildings (L12's extra spires, the farm at the top) and smeared patches | (d) | New failure mode of a stronger brief. Do not copy the spires: the farm at the top is a filler building, not a player one. |

### Still short

- **The light:** the model gives the left-lit shadows but keeps an olive cast. A truly golden day may need a reference image of the palette (bible §3 hexes as a swatch) as image 2: a different input, not tried.
- **The bottom corners at L1:** the black map corners need the world tiles painted beyond the island (the same fix as #1).
- **L12 fidelity:** the added spires.
- **L12 night:** below round 1.
- **Not done:** a fresh review of round 2, and an L3 or L4 picture showing the forest being cleared (Mara's ask).
