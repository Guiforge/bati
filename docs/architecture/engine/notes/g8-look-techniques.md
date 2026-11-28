# G8 look: techniques for ground, roads, top of frame and night

Research note, 2026-11-24. Answers: for the four defects the baseline verdicts agree on (`g8-look/rounds/baseline/verdict-env.md`, `verdict-mara.md`), what do shipped painted 2D and iso games do, and what is the cheapest technique that looks hand-painted in this engine.

## What the engine can do (checked in the repo)

- Renderer: React Native views, expo-image and react-native-svg 15.16.0 on RN 0.88.1 (`package.json`). No Skia, no WebGL, no shaders (SPEC § Decisions, § Hard rules).
- The ground is already raster. `npm run content` bakes the ground and the roads of every level and light into webp tiles of at most 1024 px at `groundPxPerDp: 4` (`tools/engine/bake-ground-main.ts`, `generate-ground-raster.ts`, `layout.json`): 160 tiles in `content/village/generated/ground-raster/`. What is drawn into them today is the vector of `ground.ts` (blobs, bulges, pebbles) and `ROAD_LOOKS` in `art.ts` (one fill per look).
- So anything composited at bake time costs nothing per frame and no more decoded memory than today, as long as it keeps the tile plan and the 4 px/dp scale. Only shipped bytes move (painted webp compresses worse than flat fills; not measured).
- Blending at run time: RN `mixBlendMode` (multiply, screen, plus-lighter, ...) exists on the New Architecture and Android 10+ only, and the app already uses `lighten` once (`components/journal/nocturne.tsx`). Its cost on the map is unmeasured. The budget forbids opacity below 1 on ground, forest and decor images, and animated group opacity (SPEC § Rendering rules 7, § Static budgets).
- Lights: buildings and props have painted `.night` variants; night is those plus a ground veil (`ambiances.json` `isoNuitVoile`) and SVG radial pools. The day "milky veil" the env reviewer flags (#11) is `isoJourLavis` at 0.14.
- Decision in the way of problem 3: Guillaume, 30/10, "dans l'iso y'a pas de ciel": no horizon, moon, stars, mist or mountains (`docs/designs/village-iso-v1/DECISIONS.md` line 88). Both reviewers ask for exactly that.

## 1. Ground: one painted ground under the whole map

**A. One large painting, cut into the existing tiles.** Paint the land once at the bake scale, slice it with the existing tile plan. This is how Pillars of Eternity (backgrounds rendered from Maya, then used as 2D images with depth and normal passes) and Disco Elysium (one painted world split into tiles, each projected from the fixed iso camera so tiles line up) work. To grow with the level: two paintings, "wild meadow" and "village ground" (trodden earth, worn grass), and the baker reveals the village one through a per-level mask taken from `layout.json` levels, its edge feathered and broken with noise.
- Cost: 2 paintings per light, about 5 600 x 2 800 px each (29 x 29 cells, 48 x 24 dp a cell, 4 px/dp), painted in overlapping pieces since FLUX works near 1 to 4 Mpx. Code: a mask composite in the baker, small. Memory and frame cost: as today.
- Failure: seams between AI pieces; the painting drifting off the grid (bridges, doors, stream); softness at the deepest zoom (decode 2.2 x density reaches about 6.6 px/dp, over the 4 baked: true today too); the two paintings must agree outside the mask or the reveal shows a seam (fix: paint the village layer by inpainting over the wild one).

**B. Splatting of 3 to 4 seamless painted materials plus decals.** Grass, earth, stones, tall grass tile under weight masks derived from the layout (earth near doors, stones at the rim), with painted decals scattered on top (the skirt kits in `dressing.json` already exist). Factorio does a version: a material texture laid under the whole world on a grid, cut by shared alpha masks, with 1x1 to 4x4 detail sprites and decals over it.
- Cost: 4 textures, a dozen decals, a blend in the baker (moderate code). Grows with the level for free.
- Failure: reads as procedural, repetition shows at this zoom; Factorio itself notes ground decoratives feel like stickers.

**C. Autotiles with transitions (Wang / Factorio transitions).** Rejected: the most art, and it brings back the grid the reviewers object to.

**Island edge.** Either way, the edge stops being a vector outline: the feathered mask gives the transition band, and the baker stamps edge pieces (stones, tufts, hedge and fence sprites) along the rim polygon `ground.ts` already computes, overlapping both sides. A raised plateau would need a bank strip of edge sprites along the outline (Unity Sprite Shape's edge sprites by angle range is the reference model); not needed if the island reads as trodden ground, which is what Mara asks for.

**Recommendation: A**, with the rim pieces. Experiment: bake a ground-only level 12 day capture (`engine png`), paint one quadrant over it with Klein, inpaint the village layer, composite the level 1, 6 and 12 masks in Python, then draw buildings over them. Kill it if the mask edge or a piece seam shows at 200 %, or a bridge or door is off by more than a tenth of a cell.

## 2. Roads: painted dirt that follows curves and grows by level

**A. Masked reveal of a pre-painted full network (recommended).** Inpaint the level 12 network, one pass per road kind, into the painted ground, with the mask being the network's own vector band (`buildRoads`, widths from `roads.json`). Because everything outside the mask is the untouched ground, any level's road set is a cut-out of these layers through that level's band, feathered: no seam by construction. Width changes by rank (earth, stones, paving) are three layers, each cut by its rank's band.
- Cost: 3 inpaint passes per light, the same mask composite as the ground. Zero frame cost.
- Failure: a road that later disappears or narrows leaves nothing to reveal (fine, roads only grow); the painted curve and the walkers' cell path (A*, 4 neighbours) disagree, so a villager cuts across grass; a staircase in the vector becomes a painted staircase.

**B. Spline strips with a repeating painted texture and alpha edge.** A seamless dirt texture mapped along a smoothed spline, tiled along its length, width by a curve, round caps: Godot's `Line2D` (tile mode, joint and cap modes, `width_curve`) and Unity's Sprite Shape (edge sprites by angle, corner sprites) are the documented models. Done in the baker, not at run time.
- Cost: 3 textures plus junction and end decals; texture mapping along a strip in the bake renderer (not there today; moderate code).
- Failure: stretching at tight bends, junctions that read as two overlapping strips unless a junction decal covers them, visible period of the texture.

**C. Painted segment kit (straight, bend, T, cross, cap).** The most art (kinds x pieces x lights), and on a 4-neighbour grid it reproduces the staircase.

**Rendering does not fix the layout.** Dead ends and the loop around nothing (env #2, Mara L1) are `layout.json` and `roads.json`; smooth the vector (more `wander`, curve fit through cells) and give every road a destination first.

**Recommendation: A**, B as the fallback if inpainting will not hold the band. Experiment: on the quadrant of problem 1, inpaint the earth network at level 12, cut levels 3 and 6 from it, place it beside the south farm road. Kill it if the painted edge leaves the band by more than a few px, or the cut ends read as cut.

## 3. Top of frame

**A. Extend the painted world beyond the map, seen from above (recommended).** Paint the land past the diamond, at the same iso angle and scale: a dense forest canopy closing the top and the corners, a ridge of rocks, a road leaving the frame. No horizon line, so it fits the 30/10 decision. It is the "world" art group already drawn by `World.tsx`, made larger. Outpainting from the edge of a real capture is what FLUX Fill documents.
- Cost: 2 to 4 paintings per light; no code beyond the area; decode a few MB at screen size.
- Failure: a seam where the outpaint meets the map; repetition of canopy.

**B. Backdrop with parallax.** A painted panorama (hills, forest, a ruin) in a view outside the camera transform, translated by the camera's offset times 0.2 to 0.6 in a Reanimated `useAnimatedStyle`, on the UI thread. Godot's `Parallax2D` documents the model (`scroll_scale` below 1 reads as far away) and its zoom trap: zooming out shrinks the layer below the viewport.
- Cost: 1 or 2 images, a small worklet. Pinch (0.3 to 1.0) needs its own scale rule.
- Failure: a horizon in a top-down view looks pasted; parallax under a ground seen from above is not physical. And it overrides Guillaume's 30/10 decision, so it needs his yes first.

**C. Framing.** Mara's own fix for L1 to L3: frame tighter, clamp the camera so the empty band is never in the opening view. Free, and worth doing with A.

**Recommendation: A plus C.** Experiment: outpaint the top third of the level 6 day capture with Fill, put it back as a world image, look at the opening frame on the reference screen. Kill it if the seam shows or the reviewers still read the top as empty.

## 4. Night

**A. Baked night grade and baked light pools in the night ground (recommended, ground).** The night raster is already baked separately. Make it from the painted day ground offline: a multiply and curve grade that keeps the value order (roads lightest, island under the buildings), then paint warm pools into it under every fixed source (windows, doors, forge, fire, lanterns) at bake time: a lightmap. Pillars of Eternity paints its shadows into the background and keeps run-time light for moving sources. Drop the run-time veil over the ground.
- Cost: a grade and a stamp of pool sprites in the baker, the light positions from `masks.json` points and `places.json`. Zero frame cost.
- Failure: pools are per level (fine, baked per level); a light that switches on and off during the night cannot be baked.

**B. Lit night paintings (buildings).** Per-sprite night variants already exist; regenerate them from the day painting with Klein, asking for lit windows and doors, warm spill on the walls. Obsidian uses an emissive, unlit shader for windows; this is the painted equivalent.
- Cost: one edit per stage per building; no code.
- Failure: the model repaints the whole building (known from the anim and paintover rounds); paste back under a window mask from the Blender export.

**C. Additive light sprites at run time.** Glow sprites at window and lantern points with `mixBlendMode: "plus-lighter"` or `"screen"`, as Godot's additive Light2D sprites. Adds the flicker that a bake cannot.
- Cost: a few image hosts. Failure: Android 10+ only, cost of the blend unmeasured on the Fairphone; keep to a handful, or fall back to normal-blend glow images, which read fine on a dark ground.

**Recommendation: A for the ground, B for the buildings, C only for the few live fires.** Experiment: grade the level 6 day ground into night offline, stamp pools at its light points, put the current night buildings on it; compare with the baseline night capture. Kill it if the blacks crush or the pools read as spotlights, Mara's complaint today.

## What I could not verify

- The cost of `mixBlendMode` over expo-image on the Fairphone: no measurement found, none run.
- Whether FLUX Klein or Fill holds a road band to a few px at this scale: only this repo's own rounds (Klein keeps the plan, OpenAI repaints everything) back it, and they are memory notes, not a measured test.
- Shipped bytes of a painted ground raster against today's flat one.
- I found no developer write-up of the masked-reveal road technique in a shipped game: it is derived from splatting and inpainting, not copied from a source. The Disco Elysium and Pillars posts cover backgrounds, not roads. Factorio is rendered, not painted.

## Sources

- React Native, View Style Props (`mixBlendMode`, `backgroundImage`): https://reactnative.dev/docs/view-style-props
- Reanimated, useAnimatedStyle: https://docs.swmansion.com/react-native-reanimated/docs/core/useAnimatedStyle/
- Godot, Line2D class reference: https://docs.godotengine.org/en/stable/classes/class_line2d.html
- Godot, 2D lights and shadows: https://docs.godotengine.org/en/stable/tutorials/2d/2d_lights_and_shadows.html
- Godot, 2D parallax: https://docs.godotengine.org/en/stable/tutorials/2d/2d_parallax.html
- Unity, Sprite Shape Profile: https://docs.unity3d.com/Packages/com.unity.2d.spriteshape@10.0/manual/SSProfile.html
- Obsidian, Pillars of Eternity Update #79, Graphics and Rendering: https://eternity.obsidian.net/news/update--79-graphics-and-rendering-
- ZA/UM, Disco Elysium devblog, Tiling of the world: https://discoelysium.com/devblog/2016/08/18/tiling-of-the-world
- Factorio, Friday Facts #214, Concrete rendering (material layer, shared masks): https://factorio.com/blog/post/fff-214
- Factorio, Friday Facts #199, The story of tile transitions: https://factorio.com/blog/post/fff-199
- Wikipedia, Texture splatting: https://en.wikipedia.org/wiki/Texture_splatting
- Black Forest Labs, FLUX.1 Fill (inpainting and outpainting, mask convention): https://docs.bfl.ai/flux_tools/flux_1_fill
- Black Forest Labs, FLUX.2 announcement (multi-reference editing): https://bfl.ai/blog/flux-2 (not opened; cited for Klein's editing only through its GitHub README, https://github.com/black-forest-labs/flux2, also not opened: weak)
