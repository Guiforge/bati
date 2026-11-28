# Red suites before the securing pass (2026-11-28)

Full `npx jest --ci` through `scripts/iso/team/heavy.sh`, Node v26.13.1, on `feat/village-engine-clean` at f0be40279 plus the
crest fix (`crestFootprint` moved to `Crest.tsx`: 29 suites did not load because `tools/engine/png/app-ui.ts` pulled
tamagui into node through `crestGeometry.ts`; 18 of them went green, 11 are red below).

**113 red suites, 742 failing tests.** The letter is the `README.md` section 5 group, guessed from
the suite name; the securing pass corrects it. This list is the reference: a red not in it after the moves or the paint
is a regression to fix in the code, never to re-pin.

By group: A 5, B 2, C 7, D 42, E 20, F 10, G 9, H 9, I 5, J 3, K 1

| Suite | § 5 | Fails | First failing tests |
|---|---|---|---|
| `color-contrast.test.ts` | I | 1 | colour contrast › every token written as a colour has a floor |
| `engine-agree-lights.test.ts` | F | 4 | missingLights: the app's lights against png's drawing › level 6: every light is drawn, non / missingLights: the app's lights against png's drawing › level 12: every light is drawn, no |
| `engine-agree-look.test.ts` | G | 6 | png's look: wash and vignette over the ground, as the app's ambiance layer › the day token / png's look: wash and vignette over the ground, as the app's ambiance layer › the canvas ce |
| `engine-agree-parts.test.ts` | G | 3 | partBoxes: png's body, parts and effect sheets, each the art contained in its box › a one- / partBoxes: png's body, parts and effect sheets, each the art contained in its box › the /b |
| `engine-agree-wave.test.ts` | G | 3 | runAgree with the actors › png's actor boxes at level 12 are the traders, animals and bird / runAgree with the actors › an actor the app does not draw is a disagreement with app null |
| `engine-agree.test.ts` | G | 10 | drawnBoxes: the entities png draws, at their pose › a district house that smokes has a box / drawnBoxes: the entities png draws, at their pose › the number of drawn entities at levels |
| `engine-behaviour-placements.test.ts` | E | 23 | how many, and where › level 1 places countByLevel inhabitants on every day / how many, and where › level 2 places countByLevel inhabitants on every day |
| `engine-behaviour-plan.test.ts` | E | 3 | planWave, no teleport at a wave boundary › every actor's first segment starts at the previ / planWave, depth › a walk segment's rank applies 120 ms ahead of it, clamped at 0, unless t |
| `engine-behaviour-trade.test.ts` | E | 1 | planTrades › movers stay under the cap, are distinct shown roles, and eight move at rich |
| `engine-building-rules.test.ts` | C | 2 | the mask exception list (shrink only) › tent: without its line, that point is reported as  / the mask rule's by-design points › smoke starts over the roof: opaque straight below withi |
| `engine-camera.test.ts` | B | 30 | engine camera framing › the heart rule › a box that fits the band at the floor ignores the / engine camera framing › the heart rule › a box too big at the floor opens at the floor, ce |
| `engine-cli-assets.test.ts` | J | 2 | assets on the real repo › assets --json is clean / readAssetInput › walks the skirts of the node index so each skirt image is checked to exis |
| `engine-cli-budget.test.ts` | H | 5 | budget command output › the default is standard, one entry, with the envelope at density 3 / budget command output › --quality all lists rich, standard and lite, ok on the re-based co |
| `engine-cli-check-map.test.ts` | D | 2 | check map › a reference at the band fails exactly when a row is worse beyond the tolerance / check map › meets false alone never fails the command |
| `engine-cli-check.test.ts` | D | 7 | check building › measures both lights, writes the images and the json beside them / check building › the budget delta is what the building adds |
| `engine-cli-place.test.ts` | D | 2 | engine place: where a building fits › a walk target's cell is a place too: the forge at 7, / engine place: where a building fits › a cell whose shadow touches the well is not listed ( |
| `engine-cli-profile.test.ts` | G | 1 | profile command › the committed reference holds the key 12/night and the run's counters st |
| `engine-cli-run.test.ts` | D | 2 | engine run(): effects › a building effect using a missing preset exits 1 at building.effec / engine run(): validate runs the cross-file art rules › a rampart owner naming no building  |
| `engine-cli-scene.test.ts` | D | 6 | engine scene › level 6 night standard day 3 prints the composed scene / engine scene › no flags prints the max-level day standard day 1 scene |
| `engine-content-app-index.test.ts` | D | 3 | generated app and dev index text › the app index never mentions a blockout and requires bu / generated app and dev index text › the app (building, stage) set is exactly the judged and |
| `engine-content-app-typed.test.ts` | C | 12 | art tables › app exports art.buildings holding exactly the buildings with a judged product / composeScene over each index › level 12 on index.app draws only judged production stages |
| `engine-content-art-ground.test.ts` | D | 6 | ground art in the node index › decor holds the seven blockouts and every painted prop, sor / ground art in the node index › world holds every terrain tile and its baked band variant,  |
| `engine-content-art-square.test.ts` | D | 5 | square art in the node index › the rampart is owned by the castle wall and maps every stag / square art in the node index › each rampart stretch holds the six painted pieces, anchored |
| `engine-content-fresh.test.ts` | D | 4 | generated order modules › the order has no duplicate id and holds every static objects ent / typed content exports and a scene without casts › every type a scene file declares is on t |
| `engine-content-index.test.ts` | C | 2 | generated index, buildings › buildings.forge keeps building.json data and images carry the / generated index, buildings › ladders: forge ten-rank, dragon_lair deed, watchtower tier-3  |
| `engine-content-literals.test.ts` | K | 1 | no content id is a literal under src/engine or components/village/engine |
| `engine-decor-recede.test.ts` | F | 2 | decor recede › takes saturation and contrast out, keeps alpha / decor recede › the scenery houses, farms, huts and the cottage tile are receded, the hamle |
| `engine-effects-living.test.ts` | E | 2 | trophy signs › the forge smokes and sparks, the campfire burns a painted flame, the hall s / round 2: work, animals, sails › each level up adds animals: none at 1 beyond birds, hens a |
| `engine-figure-scale.test.ts` | F | 1 | a contact shadow is two thirds of a full figure's, cap included |
| `engine-ground-raster.test.ts` | F | 2 | ground paint › a road material lands only inside the road bands, never on the stream / ground paint › schema and sources › a changed source changes the digest of the levels that |
| `engine-licences.test.ts` | J | 2 | the shipped ledger › every iso image resolves to a provider / the shipped ledger › every building image resolves to bfl |
| `engine-lighting.test.ts` | F | 1 | ambiance › the day vignette, wash and night vignette are the literal tokens |
| `engine-living-19b.test.ts` | E | 3 | the high road's falls › foam slides down the mythic falls, glints on the pool / scenery smoke › a few houses smoke, one more every four levels, thinner than the forge, an |
| `engine-living-19c.test.ts` | E | 1 | nothing slides (WOW-CHECKLIST rule 5) › no trader walks, no animal leaves its spot, and th |
| `engine-loop-budget.test.ts` | H | 2 | profile on the level-12 fixture answers within 10 s / check on the level-12 fixture answers within 10 s |
| `engine-pick-padding.test.ts` | A | 3 | level 1 at the opening zoom › decor is never a target: a tap on it goes to the building wh / the thin buildings the audit named reach 48 dp on all four edges at their opening zoom |
| `engine-png-layers.test.ts` | G | 6 | png of the G4-20 fixtures › level-6-night-shadow.json: its sha256 as frozen, identical wit / png of the G4-20 fixtures › level-6-day-cloud.json: its sha256 as frozen, identical with a |
| `engine-png-lights.test.ts` | F | 2 | night lights › level 12 at t 0: the current door stops' first points, then the fireflies / night lights › level 12 drawn at night with its wave: an isoLueur pixel at every light cen |
| `engine-png-roads.test.ts` | G | 1 | png draws the scene's road entities › the road fixture's PNG sha256 is frozen, identical w |
| `engine-png-wave.test.ts` | E | 7 | actorsAt: what the app draws at time t › a trader mid-walk stands at pointAt(t) and its bo / actorsAt: what the app draws at time t › an idle trader, a hen and the birds: sheets, boxe |
| `engine-png.test.ts` | G | 6 | bodyKey › every body of a live level-6 scene with decor and forest art in production has a / png of the frozen fixtures › level-1-day-cut.json: with every non-body slot part dropped,  |
| `engine-provenance.test.ts` | J | 1 | the committed provenance › merging the folders gives scripts/provenance.json exactly |
| `engine-road-costs.test.ts` | E | 1 | walkerCosts › a free island cell costs by its ground: a drawn path and a bridge 1, grass a |
| `engine-roads-traffic.test.ts` | E | 1 | road traffic (G8L-04) › the full village has one main street network to its road ends, and |
| `engine-scene-art.test.ts` | D | 1 | one body-art lookup for the decoder and the png › decode's host asset equals the png bodyK |
| `engine-scene-budget.test.ts` | H | 76 | budget, the five fixture levels stay inside every quality › level 6, day, rich: ok, with t / budget, the five fixture levels stay inside every quality › level 6, day, standard: ok, wi |
| `engine-scene-buildings.test.ts` | C | 5 | building entities › keep draws its own painting at every ladder stage / building entities › monument draws its own painting at every ladder stage |
| `engine-scene-decode.test.ts` | H | 2 | imageHosts, level 12 day › there is one host per image the budget counts / imageHosts, level 12 day, decor and forest art flagged production: true › ground hosts are |
| `engine-scene-decor.test.ts` | D | 15 | forest-edge pieces › a piece tied to a building never shows at any level / props › the fountain stall shows from 6 and is gone from 8 |
| `engine-scene-effects.test.ts` | D | 3 | building effects in the scene › level 12 night: the forge entity lists its hearth's and it / building effects in the scene › the scene gates a building's effects by its drawn base |
| `engine-scene-order.test.ts` | D | 3 | objects layer depth order › with the order at level 12, objects ids are the order filtered / skirt pieces beside their building › the windmill's back piece is drawn after decor:clotur |
| `engine-scene-overlay.test.ts` | A | 10 | overlay entities › no growth gives an empty overlay layer / overlay entities › a ready building gets a hammer and a glow, sized and placed on its pose |
| `engine-scene-production.test.ts` | D | 3 | composeScene drops entities whose body art is not in production › the lookup above reaches / composeScene drops entities whose body art is not in production › the production flag deci |
| `engine-scene-properties.test.ts` | D | 6 | invariant 5, monotonic for a rising input › the real content: { / invariant 5, monotonic for a rising input › content with every decor, camp and forest art  |
| `engine-scene-shadows.test.ts` | C | 1 | the generated module of the forge › the solid stage is pinned as a literal, not recomputed |
| `engine-scene-skirt.test.ts` | F | 5 | skirt entities of composeScene › pieces whose art is production: false are absent, only th / skirt entities of composeScene › with pieces in production they sit in objects, id .../p<k |
| `engine-scene-slots.test.ts` | C | 3 | gag and teaser (real forge content) › an upgrade's teaser leaves when its base reaches unt / gag and teaser (real forge content) › the teaser shows between its from and until ranks, n |
| `engine-scene-square.test.ts` | D | 10 | districts › a piece is a one-cell entity of a genre, in a trade family, on a free grass ce / districts › raising the standing set building by building never loses a district piece |
| `engine-scene-water.test.ts` | D | 4 | reflections › only the island's open water offers shimmer candidates, of the one family wa / reflections › a ribbon candidate carries its id and the centre of the ribbon's pose |
| `engine-scene-world.test.ts` | D | 5 | terrain entities in the world layer › level 3 with the world art on: 12 terrain entities,  / terrain entities in the world layer › level 4 keeps the ids and poses and swaps every plac |
| `engine-schema-building.test.ts` | D | 2 | building.json schema › a building of id, footprint and stages parses to the one that state / building.json schema › `schema building` shows every default to an agent |
| `engine-schema-layout.test.ts` | D | 1 | layout.json zoom › the committed layout.json carries the zoom block and validates clean |
| `engine-schema-square.test.ts` | D | 11 | square.json schema › a well-formed square file has no error / square.json schema › an unknown key is reported at its object |
| `engine-shadow-rule.test.ts` | F | 1 | SHADOW_EXCEPTIONS (shrink only) › every line names a real code and, without it, still fail |
| `engine-shipped-walkers.test.ts` | E | 1 | the shipped qualities send nobody walking: walkersPerWave 0 everywhere, and a planned wave |
| `engine-skirt-raster.test.ts` | F | 8 | what is baked › skirtsToBake is every skirt id of level 12, once / one skirt's raster › every trophy has a painted yard whose box holds its footprint's centr |
| `engine-stream.test.ts` | E | 12 | stream ribbon, whole at every level › level 1: one ribbon id per chain cell, reflections o / stream ribbon, whole at every level › level 2: one ribbon id per chain cell, reflections o |
| `engine-worklet-lint.test.ts` | H | 1 | every function called from a UI-thread hook under components/village/engine is a worklet |
| `i18n-keys.test.ts` | I | 1 | i18n locale parity › village.buildings holds an entry for each code and no other |
| `iso-accroches.test.ts` | D | 2 | the attach points come from building.json and hand.json › a chimney is the smoke anchor of / what a village shows › tier 12: six hearths, four chimneys, four smokes |
| `iso-batiment-moteur.test.tsx` | D | 2 | at noon › what the building wears, rank by rank › a site teaser stands on the in-between r / at 23:30 › what the building wears, rank by rank › a site teaser stands on the in-between  |
| `iso-bld-contenu.test.ts` | D | 2 | campfire › stages follow the ten-rank ladder, five painted stages / campfire › a teaser from rank 2, one at a time, gone at the next stage's rank; the gag hol |
| `iso-bld-positions.test.ts` | D | 6 | druid_grove: positions › a light shows from the stage where the painting lights it: each k / quarry: positions › a light shows from the stage where the painting lights it: each kind f |
| `iso-bord-nord-r5.test.ts` | E | 1 | north edge, r5 › the tile box holds at most two assets repeated with the same mirror |
| `iso-building-stages.test.ts` | C | 3 | building stage table (PROMPT.md section 6) › ten-rank buildings, rule A / building stage table (PROMPT.md section 6) › ten-rank buildings, rule B |
| `iso-bulle-vue.test.tsx` | I | 3 | Bulle (T14) › a building is the parchment panel docked on the screen: no measure, no tail, / Bulle (T14) › offers Evolve only when ready: hammer, words and a 48 dp button that closes  |
| `iso-ciel-midi.test.tsx` | E | 7 | at noon › the whole map's animated nodes › a fully built village: no sky (T23), the animal / at noon › the whole map's animated nodes › L6-T13: the ready-to-evolve glow adds nothing a |
| `iso-ciel.test.tsx` | E | 7 | at 23:30 › the whole map's animated nodes › a fully built village: no sky (T23), the anima / at 23:30 › the whole map's animated nodes › L6-T13: the ready-to-evolve glow adds nothing  |
| `iso-creatures.test.tsx` | E | 4 | the roof points › only the farm and the forge have a bird, at the stages with a point / the roof points › each point sits on its painted sprite's mask, on the roof's top edge (no |
| `iso-donnees-contenu.test.ts` | D | 4 | donneesDepuisContenu › the campfire's content gives the legacy campfire data / donneesDepuisContenu › the watchtower's content gives the legacy data, rule-B fromBase on  |
| `iso-familles-midi.test.tsx` | E | 1 | animation families (T16), at noon › the worst case by day: the roof birds' family joins, 8 |
| `iso-layout.test.ts` | D | 1 | layout.json, the master grid (L0-T03) › all 21 buildings are placed, once |
| `iso-marcheurs.test.ts` | E | 4 | A* › a longer path beats shorter grass / waves › any three shown roles give 2 or 3 movers a wave, whichever buildings they come fro |
| `iso-worklets.test.tsx` | H | 2 | worklets: nothing called from the UI thread lacks "worklet" › the dev screen at noon / worklets: nothing called from the UI thread lacks "worklet" › the dev screen at 23:30 |
| `react-compiler-coverage.test.ts` | H | 1 | React Compiler coverage › compiles every component and hook, except the listed ones |
| `ru-untranslated.test.ts` | I | 1 | ru.json is translated › no value equals its English one |
| `village-engine-a11y.test.tsx` | D | 3 | the map's hidden root reaches Android › level 12: every host the map renders sits under th / the mounted Village tab at noon, its accessible hosts outside a hidden root › none of the  |
| `village-engine-actors.test.tsx` | E | 6 | hosts of the plan's actors › an actor present in two waves keeps its host instance, never  / a walker moves by transform from the clock › its animated style holds only transform and m |
| `village-engine-atelier-page.test.tsx` | D | 2 | at noon › the page's ready() pends until the last image host loaded, then the scene has ob / at 23:30 › the page's ready() pends until the last image host loaded, then the scene has o |
| `village-engine-bridge.test.tsx` | D | 2 | the bridge ready() › is pending until the last image host loaded / the bridge ready() › counts an image error as settled and reports it |
| `village-engine-bubble.test.tsx` | A | 6 | at noon › the bubble on the iso village › the docked panel's Evolve goes through the claim / at noon › the bubble on the iso village › the session panel opens on the ready building af |
| `village-engine-camera.test.tsx` | B | 1 | VillageMap rotation and memory › a rotation clamps a pose the new area cannot hold |
| `village-engine-claim-doors.test.tsx` | A | 4 | at noon › the claim doors, iso page, reduced motion › the bubble's Evolve, opened from a d / at noon › the claim doors, iso page, reduced motion › a drawer row opens the bubble on its |
| `village-engine-dev-route.test.tsx` | D | 12 | at noon › devSceneInput › palier 1..12 sets the village level and the standing buildings a / at noon › devSceneInput › a missing or invalid palier means 12 |
| `village-engine-effects.test.tsx` | D | 2 | level 12 at night › each seated light group is one host in its building, holding one glow  / level 12 at night › the forge's smoke and sparks move with the clock |
| `village-engine-finite-guard.test.tsx` | H | 1 | Overlay glow throws non-finite on an entity whose width is Infinity |
| `village-engine-finite-svg.test.tsx` | H | 1 | rendered VillageMap hosts › village level 1 day: every Svg, tile image and style number is |
| `village-engine-ground.test.tsx` | D | 2 | Ground and World layers › a building's shadow path is drawn only in the tile Svgs its ship / Ground and World layers › Ground draws its tile images and shadow paths from a cloned scen |
| `village-engine-hidden-work.test.tsx` | E | 45 | hidden work per wave on a ready map › level 6 day 1: each of waves 0-3 commits at most 1 + / hidden work per wave on a ready map › level 6 day 2: each of waves 0-3 commits at most 1 + |
| `village-engine-kinds.test.tsx` | D | 2 | kind table › Skirt renders one image for a skirt with art, at its pose, and nothing for on / contact shadow of a rest figure › traits.contact draws a testID shadow View, a soft disc c |
| `village-engine-layers.test.tsx` | D | 3 | VillageMap layers › the painted forest mounts only with its flag, the layer host always mo / VillageMap layers › a forest tree once mounted stays mounted as the village level rises |
| `village-engine-map.test.tsx` | D | 5 | VillageMap objects layer › level 1 image sources are { uri, width, height } at the decode  / VillageMap objects layer › level 6 image sources are { uri, width, height } at the decode  |
| `village-engine-moment.test.tsx` | D | 1 | VillageMap rank beat › a rank inks only the parts it adds or changes: the gag that stays k |
| `village-engine-overlay.test.tsx` | A | 2 | VillageMap claim overlay › an empty or missing claimable list mounts no overlay host / VillageMap claim overlay › five claimable buildings: five hammers, the first four glow, on |
| `village-engine-pick.test.tsx` | D | 3 | masks load when the scene is composed (the inhabitants' cover rule reads them) › never rea / masks load when the scene is composed (the inhabitants' cover rule reads them) › once read |
| `village-engine-render-audit.test.tsx` | G | 184 | render audit, level 1 day › every host type under the map is View, the image host, Svg or  / render audit, level 1 day › the View hosts are the sum of the hostViews rows |
| `village-engine-ritual.test.tsx` | D | 3 | a level's ritual › holds the new pieces hidden until the new level is drawn, plays, and is / a level's ritual › every piece is a rank-free beat: one main, the rest minor |
| `village-engine-skirt.test.tsx` | F | 4 | skirt patches in the ground layer, level 1 day › a building not drawn at level 1 has no sk / skirt patches in the ground layer, level 1 day › each skirt host is { uri, width, height } |
| `village-engine-state.test.ts` | D | 1 | village engine state › buildingDefinitions and the generated content name the same buildin |
| `village-engine-stream.test.tsx` | E | 2 | Ground draws the stream band › png of level 1 day › the pixels of the tile entity at the s / Ground draws the stream band › png of level 1 night › the pixels of the tile entity at the |
| `village-engine-world.test.tsx` | D | 3 | terrain hosts in the app › level 3, day: 12 Image hosts, testID = entity id, decode-sized  / terrain hosts in the app › level 4, night: 12 Image hosts, testID = entity id, decode-size |
| `village-journal-back.test.tsx` | I | 1 | back from a session › the rep-unit note is a footnote on the card and stays in the driver  |
| `village-scene.test.tsx` | D | 10 | VillageScene at noon › ready to improve (L6-T13) › a tap on a building of the map opens th / VillageScene at noon › ready to improve (L6-T13) › the end of a session opens the panel by |
