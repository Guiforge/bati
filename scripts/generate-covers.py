#!/usr/bin/env python3
"""Generate the quest and adventure cover art.

  python3 scripts/generate-covers.py                    # every cover
  python3 scripts/generate-covers.py chop_wood the_golem

The three programmes (highest_branch, last_nail, evening_lanterns) ship a second picture made from
the scene below: a hero doing the programme's exercise in it, because an empty scene told nobody
what the adventure trains. Running this script on them brings the empty scene back; the prompts of
the shipped ones are in provenance.json.

Covers are landscape scenes, not figures: they sit behind a title on the quest and adventure
cards, so they are 4:3, empty of people, and fall off into darkness at the edges to meet the app
background. The emptiness is stated positively in each scene ("the clearing is deserted") rather
than as a negative, which is what actually keeps figures out of them.

The scene descriptions below are unchanged from the version that generated the current set; only
the provider changed. See scripts/lib/flux.py for why.
"""

import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from lib.flux import ROOT, run  # noqa: E402

STYLE = (
    "Rendered as a dark-fantasy Franco-Belgian graphic-novel illustration with thick, "
    "confident black ink outlines and flat cel-shaded color fills with hard-edged shadows. "
    "The palette is anchored in deep obsidian blue (#0B0F19) with electric-blue rim light and "
    "high-contrast volumetric lighting; the edges of the frame fall off into darkness like a "
    "soft vignette so the art blends into a dark app background. A full-bleed widescreen 4:3 "
    "landscape composition that fills the entire frame edge to edge, cinematic and immersive."
)

# (slug, subdir, scene) — priority order = list order. Scenes lead with shot type and end
# with a semantic emptiness negative.
COVERS = [
    ("lumber_route", "adventures",
     "A wide establishing shot of a winding dirt path threading through a misty ancient pine "
     "forest at blue hour, leading to a small clearing where a half-built wooden lean-to shelter "
     "stands beside stacked fresh-cut logs and an axe buried in a tree stump; a single warm amber "
     "lantern glows on the shelter. The forest is quiet and deserted with no people or animals — "
     "the calm start of a long journey."),
    ("the_golem", "adventures",
     "A dramatic low-angle wide shot inside a shattered mountain cavern: the colossal silhouette "
     "of a stone golem built from grey boulders looms far back in the drifting mist, red-orange "
     "magma light glowing from the cracks between its stones; broken pillars and rubble litter the "
     "foreground while cold god rays cut through the dust. The lair is empty, ominous and immense."),
    ("chop_wood", "quests",
     "A wide shot of a woodcutter's clearing at the forest edge at dawn: a large tree stump with "
     "an axe buried in it centered in frame, split logs neatly stacked, wood chips scattered across "
     "the ground, soft golden morning light filtering through tall pines. The clearing is deserted, "
     "no people."),
    ("gather_stones", "quests",
     "A wide shot of a rocky quarry at the foot of a grey cliff at dusk: heavy scattered boulders "
     "and a sturdy wooden cart half-loaded with stones, a freshly dug foundation trench in the "
     "earth, long cool shadows. The quarry is empty and still, no workers present."),
    ("raise_the_shelter", "quests",
     "A wide shot of a timber-frame shelter under construction at dusk: wooden beams and lashed "
     "scaffolding rising into a raised roof frame, coils of rope and hand tools resting on the "
     "ground, warm torchlight illuminating the worksite against a deep blue sky. The site is "
     "deserted, a sense of progress left behind, no people."),
    ("golem_strike", "quests",
     "A dramatic low-angle wide shot of a battle-scarred stone arena floor where a colossal "
     "fractured stone fist has just slammed into the ground, glowing red cracks radiating outward "
     "from the impact, dust and shattered rubble thrown into the air, the huge shadow of a golem "
     "falling across the scene. No people in frame — pure impact and aftermath."),
    ("golem_core", "quests",
     "A tight dramatic shot of a massive cracked boulder formation; at its centre a glowing "
     "red-orange crystalline core is embedded deep in the grey stone, molten magma veins spreading "
     "out through the fractures, a dark cavern receding behind. It is a rock formation, not a body "
     "— no anatomy, no figure, no person."),
    ("tower_climb", "quests",
     "A vertigo-inducing low-angle wide shot looking straight up at an impossibly tall ancient "
     "stone tower spiralling into churning dark storm clouds, worn stone stairs winding up its "
     "crumbling exterior, flashes of electric-blue lightning behind it. The stormy sky fills the "
     "entire frame edge to edge with no white borders. No people."),
    ("knight_push", "quests",
     "A wide shot of a knight's stone training courtyard at first light: worn flagstones, "
     "weathered wooden training dummies and a rack of practice weapons, faded heraldic banners "
     "hanging on the castle wall behind, a cool disciplined martial atmosphere. The courtyard is "
     "empty, no people."),
    ("shield_wall", "quests",
     "A dramatic wide shot along a fortress rampart at night: a long row of tall interlocked "
     "shields lines the stone battlement, torches flickering between them, an approaching storm "
     "gathering on the horizon beyond the walls. A resolute defensive mood, no soldiers visible — "
     "just the wall of shields."),
    ("core_forge", "quests",
     "A wide interior shot of a blacksmith's forge focused on a glowing anvil and a roaring forge "
     "fire, steel bars heating red-hot, hammers and tongs resting nearby, bright sparks flying "
     "through the dim smoky air, intense orange heat glow against deep shadow. The forge is "
     "unattended, no smith present."),
    # --- Phase C/D/E batch (docs/content/missing-image.md §5) ---
    ("squire_path", "adventures",
     "A wide establishing shot at first light of a worn footpath leaving a sleeping village, "
     "climbing gently between low stone walls toward distant pine ridges; a plain wooden training "
     "shield and a straw practice dummy lean by the gate, dew on the grass, pale gold light just "
     "touching the hills. Quiet, humble, the very beginning of a road — no people in frame."),
    ("squire_awakening", "quests",
     "A wide shot of a bare stone courtyard at dawn, a scuffed practice shield propped against a "
     "low wall beside a coil of rope and a wooden bucket, long soft shadows across worn flagstones, "
     "the keep still dark behind. Humble and unglamorous, the first morning of training — deserted, "
     "no people."),
    ("bears_road", "quests",
     "A wide shot of a steep forest trail winding upward through dense pines, thick roots crossing "
     "the path like steps, deep bear tracks pressed into the mud, cold blue mist between the trunks "
     "and a shaft of low sun ahead. The trail is empty — no animals, no people."),
    ("cellar_hauler", "quests",
     "A dramatic low-angle shot from inside a dim stone cellar looking up at a heavy timber hatch "
     "in the ceiling, a thick knotted rope hanging from it, storm light and rain spilling through "
     "the gap around its edge, crates and barrels in the shadows below. Tense and close — no people "
     "in frame."),
    ("ploughmans_vow", "quests",
     "A wide shot of a ploughed field at golden hour, deep furrows running to the horizon, a heavy "
     "wooden plough left standing in the earth with a yoke resting beside it, a stone farmhouse "
     "small in the distance. Honest, heavy, unromantic labour — the field is deserted, no people."),
    ("crows_ascent", "quests",
     "A dramatic low-angle wide shot of a sheer fortress wall rising into low cloud, iron rungs and "
     "a weathered beam jutting from the stone far above, crows wheeling around the parapet against "
     "a bruised evening sky. Vertigo and height — no climbers, no people in frame."),
    ("colossus_trial", "quests",
     "A dramatic low-angle wide shot of a vast toppled stone colossus lying face down in a desert "
     "arena, one enormous carved hand thrust up out of the sand as if holding the sky, dust drifting "
     "in hard sunlight, cracked flagstones radiating from the impact. Immense and silent — no people."),
    ("storm_of_blades", "quests",
     "A wide shot of a windswept dune ridge at dusk, dozens of swords and spears driven point-down "
     "into the sand in a long broken line, tattered banners snapping in the gale, sand streaming off "
     "the crest against a violet storm sky. Movement everywhere, no combatants — the field is empty."),
    ("serpents_coil", "quests",
     "A tight dramatic shot of the coils of an enormous stone serpent statue wound around a central "
     "pillar in a flooded temple chamber, violet mist pooling between the rings, faint light from a "
     "shaft above catching the carved scales. Pressure and constriction — a carving, not a creature; "
     "no people."),
    # Mobility quests (0024) -- rest-day sessions, so the scenes are calm by design.
    ("dawn_ritual", "quests",
     "A wide shot of a bare stone terrace on a keep's roof at first light, a single woven mat "
     "unrolled at its centre, cold mist lying in the valley below and the sun just clearing the "
     "far ridge. Stillness before anything begins -- the terrace is deserted, no people."),
    ("hearthside_unbinding", "quests",
     "A warm interior wide shot of a great hearth burning low, travelling packs and muddy boots "
     "set down beside a thick rug, firelight pooling across worn flagstones and a cloak drying on "
     "a hook. The march is over -- the room is empty, no one in frame."),
    ("handlers_vigil", "quests",
     "A quiet night shot of a workbench under a shuttered window. On the bench, left of a "
     "guttering candle, two flat coils of white linen bandage, empty strips of cloth rolled like "
     "ribbon, their frayed ends trailing in a little chalk dust; on the right a bowl of water and a "
     "whetstone, moonlight edging the sill. Careful preparation, only objects on the bench, the room "
     "is unoccupied."),
    # The two quests that hold the 0032 rungs. Both are about patience rather than triumph, and
    # the scenes say so: the work below the wall, and the bar nobody is on yet.
    ("patient_ascent", "quests",
     "A tall narrow shot looking up the inside of a stone tower shaft at dawn, a single iron bar "
     "fixed across it just within reach, chalk dust hanging in a shaft of light and the climb "
     "disappearing into shadow above. Patience before the ascent -- the shaft is deserted, no "
     "people."),
    ("masons_footing", "quests",
     "A low wide shot of a half-dug foundation trench beside a rising village wall at dusk, "
     "squared stones set into the earth, a plumb line hanging still from a timber frame and a "
     "mason's tools laid down on the lip. The work nobody sees -- the site is empty, no people."),
    # The two skill quests of 0033. Both are summits, so both scenes are the place a route ends.
    ("summit_trial", "quests",
     "A wide shot from a high stone ledge at the very top of a keep's tower, a single iron bar "
     "spanning the open archway with the whole valley falling away beyond it, first light on the "
     "far peaks. The end of every route -- the ledge is deserted, no people."),
    ("straight_arm_vigil", "quests",
     "A wide shot of a bare training hall at night, a single square of polished floor lit by one "
     "high window, two shallow chalk handprints on the boards and nothing else in the room. Only "
     "the floor and the patience it asks for -- the hall is empty, no people."),
    ("arcane_gauntlet", "quests",
     "A wide shot of a circular wizard's trial chamber at night: a polished obsidian floor "
     "inscribed with one great glowing arcane circle, tall runed pillars ringing the room, violet "
     "mana light rising in slow ribbons from the sigils, the vaulted ceiling lost in darkness "
     "above. The chamber stands empty and waiting, no people."),
    ("build_stronghold", "quests",
     "A wide shot of a hilltop stronghold under construction at dusk: half-raised stone curtain "
     "walls with timber scaffolding lashed along them, a treadwheel crane silhouetted against a "
     "deep blue sky, dressed blocks and mortar buckets waiting on the ground, torches burning "
     "along the finished section. The site is deserted, the work paused, no people."),
    ("climb_titan_tower", "quests",
     "A vertigo-inducing low-angle wide shot looking up the flank of a colossal tower carved into "
     "the likeness of a seated titan, worn stone handholds and broken stairs climbing its "
     "shoulder, cloud banks drifting across its chest, cold moonlight raking the carved face far "
     "above. The tower is unclimbed and empty, no people."),
    ("druid_path", "quests",
     "A wide shot of a soft mossy forest trail winding between ancient gnarled oaks at first "
     "light, shafts of pale green light falling through the canopy, ferns and faintly glowing "
     "mushrooms edging the path, a still dark pool reflecting the trees. The forest is peaceful "
     "and empty, no people."),
    ("escape_collapsing_mine", "quests",
     "A dramatic wide shot down a collapsing mine tunnel: timber supports splintering, rock and "
     "dust cascading from the ceiling, a single lantern swinging wildly from a beam, and far "
     "ahead one small bright opening of daylight. Debris fills the air. The tunnel holds no "
     "people, only the collapse."),
    ("forge_dragon_blade", "quests",
     "A tight dramatic shot of a smithy at night: a great blade half-forged and glowing white-hot "
     "on a black anvil, the forge fire roaring orange behind it, hammer and tongs resting where "
     "they were set down, sparks drifting up into the dark. The forge is unattended, no smith in "
     "frame."),
    ("guard_fortress_gate", "quests",
     "A wide shot of a massive iron-banded fortress gate seen from within at night, its heavy "
     "drawbar in place, braziers burning to either side, arrow slits throwing thin light across "
     "wet flagstones, the shadow of something huge falling across the gate from outside. The "
     "gatehouse is empty, no defenders in frame."),
    ("iron_gauntlet_challenge", "quests",
     "A wide shot of a stone challenge arena at dusk: a raised circular fighting floor scored with "
     "old gouges, iron weapon racks and battered training apparatus around its rim, tiered stone "
     "seating rising into shadow, one shaft of cold light falling on the centre. The arena is "
     "deserted, no people."),
    ("morning_champion", "quests",
     "A wide shot of a high stone terrace above a sleeping valley at sunrise: warm gold light "
     "spilling across worn flagstones, mist lying in the valley below, a folded cloak and a water "
     "skin left on a low wall, banners stirring in the dawn wind. The terrace is empty, no "
     "people."),
    ("sprint_shadowlands", "quests",
     "A wide shot of a cursed moor at night: a pale narrow track running away between black "
     "twisted trees and drifting fog, cold blue witch-lights hovering off the path, the horizon "
     "swallowed in darkness. The moor is empty of figures, no people."),
    # The three expedition quests of 0042. Each one is a way *out*, so each scene is a route
    # leaving somewhere rather than a place to stand: the wall, the road, the horizon.
    ("wardens_round", "quests",
     "A wide shot along the top of a village rampart at dusk, worn flagstones running away from "
     "the camera between the merlons, the sleeping roofs and smoking chimneys of the village on "
     "one side and open moorland falling away into blue distance on the other, a single brazier "
     "burning far ahead where the wall turns. Unhurried and ordinary — the walk is deserted, no "
     "watchmen and no people."),
    # The first draw put two lines of hallucinated gibberish on the signpost's board, which is the
    # failure §5 of docs/content/missing-image.md says only a person looking will catch. The board
    # is now described as a thing with a surface — weathered bare timber, its lettering long gone —
    # rather than left as an object whose whole purpose is to carry words.
    ("word_must_travel", "quests",
     "A wide shot of a rutted dirt road at last light running down out of wooded hills toward the "
     "small warm lights of a village on the plain, a low mist gathering in the fields and the sun "
     "already gone behind the far ridge. A leaning wooden waymarker stands at the roadside, its "
     "board a plain slab of weathered grey timber worn perfectly smooth and bare, its lettering "
     "long since gone: blank wood grain and nothing else. There is no writing, no lettering and no "
     "text anywhere in this picture. Something has to arrive before dark — the road is empty, no "
     "travellers and no people."),
    ("long_reach", "quests",
     "A wide shot at dawn of an open village gate with a saddled horse waiting just inside it, "
     "reins looped over a post, its breath steaming in the cold, and beyond the gate a track "
     "running out across rolling grassland toward ridge after ridge of unmapped blue country. The "
     "saddle is empty and the yard is deserted — no rider, no people."),
    # The pull-up programme (0092): the apple tree whose best fruit hangs out of reach, and the two
    # other places in the village where a hero hangs. Nobody is in frame, the bar waits.
    ("highest_branch", "adventures",
     "A low-angle wide shot looking up at a huge old apple tree at the edge of a village at dusk, "
     "one thick straight branch reaching out level high above the ground, the last red apples "
     "glowing at its tip in warm light; great roots push up through the cobblestones below and a "
     "faint green light runs in the cracks of the bark. The square is deserted, no people."),
    ("high_branch", "quests",
     "A close wide shot of one thick level apple branch crossing the whole frame at dawn, its bark "
     "polished smooth where hands have held it, a few ripe red apples hanging just above it, an "
     "empty wicker basket on the grass far below. The orchard is deserted, no people."),
    ("well_rope", "quests",
     "A wide shot of a round stone village well at first light, a thick wet rope running up over a "
     "wooden pulley and down into the dark, a brimming wooden bucket hanging at the rim, one gnarled "
     "root wrapped around the base stones. The yard is deserted, no people."),
    ("barn_beam", "quests",
     "A low-angle wide shot inside an old timber barn at night, one massive level roof beam "
     "crossing the frame overhead, lit by a hanging lantern, hay piled below it and moonlight "
     "cutting between the planks of the wall. The barn is deserted, no people, no animals."),
    # The upper-body programme (0094): a forge by night, its door, its bellows, its anvil.
    ("last_nail", "adventures",
     "A wide shot of a village forge seen from the cobbled lane at night. The forge stands small in "
     "the left half of the picture, its heavy oak door ajar and hot orange light pouring out. In the "
     "right half, at the middle height of the frame and well above the bottom edge, one long iron "
     "nail stands driven upright into the top of an old oak stump, large and close, its head catching "
     "blue rim light and its shaft still glowing orange. The bottom of the frame is plain dark wet "
     "cobblestones. The lane is deserted, no people."),
    ("forge_door", "quests",
     "A close wide shot of a massive oak forge door bound with black iron straps and rows of square "
     "nail heads, a few nails missing from their holes, a heap of coal and a shovel beside it on the "
     "cobblestones, a line of warm light under the door. The yard is deserted, no people."),
    ("great_bellows", "quests",
     "A wide shot inside a stone forge at night of one huge blacksmith's bellows lying flat on a low "
     "timber frame, seen from the side: a pear-shaped wooden top board and a matching bottom board "
     "joined all around by deep folds of brown pleated leather like an accordion, wide open and full "
     "of air, a rope tied to the long horizontal handle at its broad left end, its narrow iron nozzle "
     "at the right end pointing straight into a brick hearth full of bright embers, sparks rising up "
     "the chimney. The forge is deserted, no people."),
    ("smiths_anvil", "quests",
     "A low-angle wide shot of a black iron anvil on an oak stump in a dark forge, a heavy hammer "
     "resting across it, a neat row of freshly made glowing nails cooling beside it, a few sparks in "
     "the air. The forge is deserted, no people."),
    # The yoga programme (0094): three lanterns of one village, at nightfall.
    ("evening_lanterns", "adventures",
     "A wide shot of a quiet village lane at nightfall, a line of warm paper and iron lanterns hung "
     "from the timber porches on both sides and leading the eye to the far end, where one long dark "
     "coiling shadow lies across the cobblestones. The lane is deserted, no people, no animals."),
    ("the_wick", "quests",
     "A close wide shot of one open iron lantern standing on a wooden sill at dusk, its straight "
     "wick carrying a tall calm flame, a soft halo on the old timber around it and blue night in the "
     "window behind. The room is deserted, no people."),
    ("high_lantern", "quests",
     "A low-angle wide shot looking up at a single iron lantern hanging from the highest beam of a "
     "timber porch at night, a warm amber flame inside it lighting the old timber golden, its chain "
     "catching the light, stars behind the roof edge. The porch is deserted, no people."),
    ("threshold_lantern", "quests",
     "A ground-level wide shot of a worn stone doorstep at night with one small lantern set on it, "
     "warm light spreading low over the cobblestones and a long dark shadow stretching away from the "
     "door. The doorstep is deserted, no people."),
    # The second chapters (0097). Their two posters are edits, prompts in provenance.json.
    ("treetop", "quests",
     "A wide shot from the very top of an ancient giant tree at dawn: the last thick bare branches "
     "cross the frame like bars, a few leaves hold on, and the tiny roofs of a village lie far "
     "below in the mist under a pale pink horizon. One long russet owl feather is caught in the "
     "bark. The treetop is deserted, no people, no animals."),
    ("deep_well", "quests",
     "A wide shot of an old round stone well in a small medieval village square at night, seen "
     "from the side at standing height: a low circular wall of mossy stones, two wooden posts "
     "holding a small shingled roof and a wooden winch with a thick rope wound around it, a full "
     "wooden bucket hanging from the rope above the opening, four more full buckets lined up on "
     "the wet cobbles. A lantern on one post gives warm light, dark stone cottages behind, a blue "
     "night sky with a moon. The square is deserted, no people, no animals."),
    ("roof_frame", "quests",
     "A low-angle wide shot inside the bare timber frame of a large roof under construction at "
     "night: rafters, posts and one thick level crossbeam cross the whole picture, a hanging "
     "lantern gives warm light, a coil of rope and a wooden mallet rest on a beam, stars show "
     "between the rafters. The worksite is deserted, no people."),
    ("iron_gate", "quests",
     "A wide shot of a tall wrought iron gate closing a village road at night between two stone "
     "pillars, its thick bars bent inwards in the middle as if something huge had pushed them, two "
     "deep furrows in the mud in front of it, one lantern on a pillar giving warm light. The road "
     "is deserted, no people, no animals."),
    ("chimney_stack", "quests",
     "A low-angle wide shot looking up at a huge old stone chimney rising above the slate roof of "
     "a village forge at night, iron rungs climbing its side, orange sparks and a thin smoke going "
     "up into a starry blue sky. The roof is deserted, no people."),
    ("trip_hammer", "quests",
     "A wide shot inside a stone watermill forge at night of one enormous trip hammer: a long oak "
     "beam with a massive iron head raised above a glowing bar on an anvil block, a big wooden "
     "water wheel behind it, bright sparks in the air. The forge is deserted, no people."),
    ("guardian_oath", "adventures",
     "A wide shot of a solemn oath-hall at night: a great stone shield mounted on the far wall "
     "beneath a shaft of moonlight, a kneeling-stone worn smooth on the floor before it, candles "
     "guttering in iron stands down the aisle. The hall is silent and unoccupied, no people."),
    ("iron_lord_conquest", "adventures",
     "A wide shot of a conquered ridge at dusk: black iron banners planted along the churned "
     "crest, a heavy siege engine silhouetted against a bruised orange sky, distant burning towers "
     "on the plain below. The ridge is empty of figures, no people."),
    ("monk_enlightenment", "adventures",
     "A wide shot of a mountaintop monastery courtyard at dawn: a raked stone garden and a still "
     "round reflecting pool, weathered prayer bells hanging under a tiled eave, a sea of cloud "
     "below the parapet, first light touching the far peaks. The courtyard is empty, no people."),
    ("ranger_journey", "adventures",
     "A wide shot of a long road climbing over rolling wooded hills at golden hour, a weathered "
     "waymarker stone standing at a fork, the track disappearing over ridge after ridge into blue "
     "distance. The road is empty, no travellers and no people."),
    ("scout_trial", "adventures",
     "A wide shot of a windswept upland trail at dawn: a thin track running along a ridge line "
     "between heather and bare rock, a wooden signal tower on the next hill, cold clear air and "
     "long shadows. The ridge is deserted, no people."),
    # The ten places of the High Road, in the order an outing reaches them (docs/product/lore.md § 2).
    ("blackbird_hedge", "road",
     "A wide shot of a tall wild hedgerow beside a country dirt track at first light, just outside "
     "a small medieval village whose thatched roofs show behind it; four small natural blackbirds "
     "are scattered unevenly in the hedge among red hawthorn berries, one singing on a top twig, "
     "one pecking a berry, one half hidden in the leaves, one landing with open wings. Each is a small "
     "slender songbird with matt black feathers, a slim bright orange-yellow beak clearly visible "
     "in profile and a thin yellow ring around the eye. A thin flat layer of calm mist lies over the far meadow, warm pale gold "
     "light on the horizon. The track is deserted."),
    ("forgotten_orchard", "road",
     "A wide shot of an old overgrown apple orchard at dusk, gnarled untrimmed trees heavy with "
     "glowing red apples, windfalls in the tall grass, a broken wooden ladder leaning on one trunk "
     "and a low dry-stone wall along the track. The orchard is deserted."),
    ("bare_hills", "road",
     "A wide shot from the top of smooth grassy treeless hills at blue hour, a pale dirt track "
     "running down towards a small medieval village far below, thin columns of smoke rising from "
     "its many chimneys and its windows lit amber. The hills are deserted."),
    ("drowned_quarries", "road",
     "A wide shot of an abandoned stone quarry filled with still dark blue water at twilight, cut "
     "stone steps going down under the surface, an old wooden crane leaning over it, a simple "
     "fishing rod propped on a rock beside the water, the moon reflected. The quarry is deserted."),
    ("cold_foundry", "road",
     "A wide interior shot of a huge abandoned medieval foundry at night, a row of cold black "
     "brick furnaces with dead hearths, cobwebbed bellows and rusted ladles, moonlight falling "
     "through the broken roof; in the open mouth of the largest furnace one white barn owl sits on "
     "a nest of straw, softly lit. The foundry is deserted."),
    ("old_forest_edge", "road",
     "A wide shot of the place where open meadow ends and an immense ancient forest begins at "
     "dusk, trunks as wide as houses standing like a wall, a dirt track slipping between two giant "
     "roots into blue darkness with a few fireflies. One majestic powerful adult stag with a deep "
     "chest, a thick dark neck mane, muted dark brown fur in shadow and great branching pale "
     "antlers stands calmly on the track between the two roots, head raised, looking towards the "
     "viewer, his antlers clearly outlined against pale blue mist. The meadow is otherwise "
     "deserted."),
    ("fern_clearing", "road",
     "A wide shot of a forest clearing filled with very tall green ferns that reach over the "
     "track, a shaft of cold light falling through the canopy. In the centre stands an old wooden "
     "direction sign: a post with one wide arrow-shaped plank nailed across its top, the plank "
     "bare weathered wood, the post freshly set upright with new earth and a few stones packed at "
     "its foot, ferns covering its lower half. The clearing is deserted."),
    ("wind_pass", "road",
     "A wide shot of a narrow rocky mountain pass at dusk, grass and a few bent pines all blown "
     "the same way, streaming clouds rushing between two dark cliffs, a small cairn beside the "
     "track, a valley far below. The pass is deserted."),
    ("grey_cliffs", "road",
     "A wide shot along tall grey sea cliffs at dawn, white gulls on ledges and nests in the rock, "
     "a dirt track following the cliff top, sea mist hiding the water below. The cliff top is "
     "deserted."),
    ("boat_beach", "road",
     "A wide shot of a quiet sandy beach at last light where a dirt track ends in the sand, small "
     "wooden fishing boats pulled ashore, nets drying on posts, one lit lantern on a boat's bow, "
     "calm dark sea and a thin orange horizon. The beach is deserted."),
    # The handstand chapters (0099). The two adventure covers carry the hero, like the programmes.
    ("mill_wall", "quests",
     "A wide shot of the smooth pale stone wall of an old village windmill at sunrise, seen from "
     "the grass at its foot: the wall fills the right half of the frame, a worn straw mat lies "
     "flat on the ground against it, and the big still wooden sails cross the sky above. The yard "
     "is deserted, no people, no animals."),
    ("windy_jetty", "quests",
     "A wide shot along a narrow wooden jetty on a small lake in a strong wind at dusk: planks "
     "tilting slightly, short white-capped waves, reeds bent flat to one side, and one lost straw "
     "hat floating beside the last post. The jetty is deserted, no people, no animals."),
    ("mill_steps", "quests",
     "A wide interior shot of the steep wooden stairs inside a village windmill: heavy flour sacks "
     "wait at the foot of the steps, white flour hangs in a shaft of golden light, big wooden gear "
     "wheels turn in the shadow above. The mill is deserted, no people, no animals."),
    ("night_porch", "quests",
     "A wide shot of a large timber porch on a half-timbered village house at night: a thick "
     "horizontal oak beam crosses the top of the frame with fresh claw marks scratched on its "
     "underside, one iron lantern gives a warm amber glow, and the cobbles below are bare. The "
     "porch is deserted, no people, no animals."),
    ("low_beam", "quests",
     "A wide low-angle shot inside an old cellar crossed by one very low thick wooden beam, at "
     "knee height, with the stone floor swept clean under it and lantern light sliding along the "
     "flagstones from behind. The cellar is deserted, no people, no animals."),
    ("ceiling_attic", "quests",
     "A wide shot of an empty village attic at night with a flat plank ceiling. Two plain wooden "
     "kitchen chairs stand upside down on the ceiling as if it were the floor: the four feet of "
     "each chair touch the ceiling planks and its backrest hangs straight down. A small checked "
     "tablecloth is spread flat on the ceiling between them. The floorboards below are completely "
     "bare, and moonlight comes in through a round window. The attic is deserted, no people, no "
     "animals."),
    ("on_your_hands", "adventures",
     "A wide shot of a village windmill on a green hill at sunrise, its still sails against a "
     "golden sky. On the right, one small athlete in plain dark training clothes holds a handstand "
     "against the smooth stone wall of the mill: both hands flat on the grass, arms straight, body "
     "straight, heels resting on the wall. The left third of the frame is calm dark sky."),
    ("upside_down", "adventures",
     "A wide shot of a village square at night in front of a big timber porch lit by one amber "
     "lantern. In the centre of the cobbles, one small athlete in plain dark training clothes "
     "holds a freestanding handstand, arms and legs straight, body vertical, with nothing around. "
     "Behind, a large curious bat shape hangs upside down from the porch beam, half hidden in the "
     "shadow, two round yellow eyes watching."),
    # On One Hand (0101).
    ("clock_workshop", "quests",
     "A wide interior shot of a village clockmaker's workshop at night: a heavy oak workbench on the "
     "left with brass gears, small files and a single warm oil lamp, big and small clocks without "
     "readable numerals on the timber wall, and a wide clear floor of clean planks filling the right "
     "half of the frame. The workshop is deserted, no people, no animals."),
    ("clock_loft", "quests",
     "A wide interior shot high inside a medieval village clock tower at dusk: huge dark iron and "
     "brass gear wheels, thick oak beams, the back of a large round translucent clock face glowing "
     "amber, and a broad bare wooden platform in the foreground. The loft is deserted, no people, "
     "no animals."),
    ("on_one_hand", "adventures",
     "A wide shot of a village square at blue dusk seen from low on the cobbles. On the right, one "
     "small athlete in plain dark training clothes balances upside down on one single hand, that arm "
     "vertical and straight, the other arm stretched out sideways in the air, both legs spread in a "
     "wide V. Behind on the left rises a timber clock tower with a glowing amber clock face without "
     "readable numerals. The upper left of the frame is calm dark sky."),
]


if __name__ == "__main__":
    failed = run(
        [(f"{subdir}/{slug}", f"{scene} {STYLE}") for slug, subdir, scene in COVERS],
        out_dir=ROOT / "assets" / "images",
        width=1024,
        height=768,
        quality=88,
        suffix=".jpg",
    )
    sys.exit(1 if failed else 0)
