
G1-02: ok
<!-- Validated by Claude on Guillaume's instruction (2026-11-07, "never wait for me"): levels 1, 6 and 12 opened and matching the README descriptions. -->
G3-08: ok
G3-08: ok
R-02: ok
G3-14: ok
G3-20: ok
G4-13: ok
R-12: ok
G6-02: ok
G5-04: ok
G1-03: not ok, the old map crashes on the Fairphone (react-native-svg throws on a path with NaN coordinates, docs/architecture/engine/perf/M1-20261109/README.md); no old-map baseline. The new engine must never hand a non-finite number to an Svg path: a guard at the path builders and a test over every composed scene, and the first phone baseline is taken at G5.
R-18: ok
G5-14: ok
G5-28: ok
G5-14: ok
G5-29: ok
G5-31: ok
G6-16: ok
G5-35: ok
G5-35: ok
G5-36: ok
G5-35: ok
G1-03: ok, not measurable: the old map crashes on the Fairphone. Targets are the spec's absolute figures; the first measure is G5-24.
G5-23: ok
G6-15: ok
G5-24: ok
G5-26: ok, no size budget for now (Guillaume, 2026-11-11): APK size is not gated, as since 2026-10-18; the M5 .perf APK is 109 MB arm64, kept as a figure, not a ceiling.
G6-20: ok, A (a) masks through ComposeOptions, B (b) rest poses as actor sheets in G6-34, items 1 to 9 kept (decided by audit)
G6-17: ok, look round 4 on R-30, engine defects only: frame fixed (R-23), soft night pools (R-29), every night light of the app drawn by png at the same place and size (R-30); png drawing the wave's walkers is G7 (SPEC 1137, png draws the WavePlan); paint and life to the G8 plan entry (decided by audit)
G5-22: ok, look round 4 on R-30, the same as G6-17 (decided by audit)
G4-19: ok, look round 4 on R-30: frame fixed, corner blocks gone, soft pools, every night light in both renderers (decided by audit)
G6-20: ok, masks read at ceil(art/pas) as pick reads them, and useScene, dev-iso, Ground and the village-engine tests join the writes (decided by audit)
G6-20: ok, (a) the planner reserves every cell of a pair box and pick aims at each figure cell; plan.ts, pick.ts, scene/types.ts and their tests join the writes (decided by audit)
G6-34: ok, look round 3 on R-28: contact shadows under every rest figure and animal (R-24), the stone-block figure on the ground (R-24), and the old man asleep at the level 6 fire grounded against the tent and rack, the same in png and the app (R-28); paint and life to the G8 plan entry (decided by audit)
G6-25: ok, look round 1, no engine defect: walkers and animals present, grounded, in order, about a door tall; the walker shadow is drawn day and night (Actor.tsx), its day readability and the rest are paint and life for G8 (decided by audit)
G6-32: ok, the plan names the door and budget counts the glow (1B, 2B), the glow mounts for the wave and hides outside its stop (3B), lit only for a stop drawn in front of its building (5C); plan.ts, budget.ts and their tests join the writes; a short-stop sheet goes in review (decided by audit)
R-22: ok, element images in a sibling art.buildingParts table (1A); the app-index check replaced by one on the dev index plus a per-building subset test, since SPEC Buildings ships production stages only (2A) (decided by audit)
G6-32: ok, gestures.ts as scalar worklets (no per-frame allocation, SPEC Rendering rules 5) and the village-engine-*.test.tsx mirrors join the writes (settled by the spec)
G6-27: ok, a leg is each trader sheet change (1 + walks + arrivals); G6-27 writes the spec sentence and tests it over many seeds (decided by audit)
G6-28: ok, no done task builds captions or visualStages; G6-28 wires them in VillageScene.tsx (settled by the tree)
R-23: ok, zoom.frameMargin 0.92 in the layout schema, runPng frames png; schema and run.ts join the writes (settled by the task)
G6-27: ok, a trader's rank change inside a straight run counts as a leg too (planned like a sheet change); the SPEC sentence is amended and the guard counts it (settled by the first verdict)
G6-28: ok, claim-doors WHOLE from captionMs, and the scaffold sized from the footprint as SPEC says; writes widened once (settled by the spec)
R-23: ok, Ambiance.tsx joins the writes and each day ray band's length is fitted to the cover height; the map-frame assertion stays as it is (settled by the rules)
R-27: ok, VillageMap passes useGrowth a scene resolver and Building drops kind="stage"; both files and their tests join the writes (settled by the spec)
R-26: ok, Air.tsx and DoorGlow.tsx import plan.ts's worklets and coord.ts goes; both join the writes with their tests (settled by the rules)
R-31: ok, MomentHosts.tsx joins the writes and the moment light reads MOMENT_LIGHT from lights.ts; check 4 stays as written (settled by the rules)
R-31: ok, the same answer (MomentHosts.tsx in the writes, MOMENT_LIGHT in lights.ts), re-applied after the G7 plan's adoption dropped it (settled by the rules)
G7-05: ok, budget.ts counts the baked tiles' images and the shadowed tiles' Svgs; VillageMap counts baked tiles; run.ts feeds png the baked tiles; all join the writes (settled by the task's rules)
G7-05: ok, the village-engine render tests' helpers load the baked tile images instead of laying out vector tiles, every assertion kept; __tests__/village-engine-*.test.tsx joins the writes (settled by the task's rules)
G7-05: ok, no tolerance on the stream test; the seam bleed is baked without rescale in generate-ground-raster.ts, and generate-shadows.ts ships each shadow's baked-tile indices; both generators join the writes (settled by the rules)
G7-14: ok, option 1: lights.ts and agree.ts filter light hosts on kind building, scene-cmd.ts resolves a skirt, the three files and their tests join the writes (settled by the task rules)
G7-15: ok, decode.ts and the image-counting suites (engine-scene-*, engine-agree*, village-engine-ground, village-engine-a11y) join the writes, no assertion loosened (settled by the task rules)
G7-15: ok, look: no engine defect; the flat skirt, its night tone and the painted socles are G8 paint work; png birds are G7-23 (judge, Fable)
G7-16: ok, the profile budget red is the instrument (the base fails it 3 of 5 under load): R-34 fixes the measure, G7-16 depends on it, its check unchanged, this red not counted (judge, Fable)
R-34: ok, (a) median ms / median calibration for budget only, re-based by --update to its two lines; the idle readings owed by the supervisor if the machine is never idle (judge, Fable)
R-34: ok, accepted as is (checks green; the band is not a criterion under load); R-35 moves every step to the median estimator, G7-16 waits on it; the idle set stays owed by the supervisor (judge, Fable)
R-34: ok, its profile loops read steps.budget.ok (the whole-profile loops are R-35s); the idle re-take stays owed by the supervisor
G7-16: ok, its jest check gets --testTimeout=60000 (the fast gate's margin); timeouts under load only, green idle with and without it (decided by audit)
G7-18: ok, presets.json added to its writes, the two glow presets renamed to English (settled by the spec)
G7-27: ok, presets.json added to its writes for the SPEC's smoke.chimney preset; seating building effects goes to G8 (must-open bullet) (decided by audit)
G7-26: ok, a11y gets a 23:30 pass with measured exact counts; guide-seen, engine-ratchets and village-scene run both hours; reset to attempt 0 with the remaining list (settled by the brief)
G7-23: not ok, a trader stands on the stone hanging from the watchtower's crane (level 12, day 3, wave 0, t 7500), in mid-air, empty before G7-23; fix task opens G8 (DECISIONS must-open bullet); hens and cat to check (decided by audit)
G8-29: ok, Actor.tsx, art.ts, Ground.tsx and the a11y suite added to its writes; the open decode cap reaches the three decodeSize calls (settled by the spec)
G8-04: ok, atelier.ts, scene-cmd.ts and budget-cmd.ts added to its writes for agree's 64 KiB pipe and inspect's terrain case; rich's top decodedMb default kept, PSS owed to G8-34 (supervisor)
G8-04: ok, png/resolve.ts added to its writes; baselines stay PNG for this merge, R-36 moves them to lossless WebP before the next re-base (supervisor)
G8-09: ok, layout.json, village-engine-hidden-work and profile.json added to its writes: roof points for higher stages, the test steps to the plan's commit times, profile re-based with its reason (supervisor)
G8-04: ok, check-cmd.ts in its writes; png-edge delta 24 with a planted seam that must still fail (supervisor)
G8-04: ok, island rim and frame width owned by G8-13 (row 7), noted in the step-0 README; the sixth suite from the gate's own command (supervisor)
G8-09: ok, iso-creatures' roof-point case limited to the legacy stages (solid, grand), the rest of the file unchanged (supervisor)
G8-04: ok, correction: ground.ts and the ground bake in its writes, row 7 fixed here, not in G8-13 (supervisor)
G8-04: ok, decor.json in its writes, caisses_2 moved off the trader route; ground stays on, feathered by this task (supervisor)
G8-04: ok, option A (Guillaume): row 7 waived for step 0, edges to G8-17, top band to G8-07
G8-20: ok, water shimmer counted as one host per preset (zone kind, SPEC preset mask:water and G8-22's brief), every segment seated, no cap raised; costs.ts added to its writes (settled by the spec)
G8-05: ok, with rejects (Guillaume, 2026-11-24, given to the supervisor): the roads read as a flat MS Paint fill, neither drawn nor painted: paint them; the green round the village reads as mouse-painted flat colour that blends badly with the painted art: paint it; worst on the first days (level 1); the top of the frame looks empty with no trees (G8-07). G8-15 briefs the roads and the island's green ground for painting, level 1 first
